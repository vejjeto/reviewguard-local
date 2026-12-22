import fs from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { type SqliteRemoteDatabase, drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "./schema";

export type ReviewGuardDatabase = SqliteRemoteDatabase<typeof schema>;

export interface DatabaseContext {
  sqlite: DatabaseSync;
  db: ReviewGuardDatabase;
}

const MIGRATION_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS businesses (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    accent_color TEXT NOT NULL DEFAULT '#10b981',
    google_review_url TEXT NOT NULL,
    whatsapp_number TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS feedback_entries (
    id TEXT PRIMARY KEY,
    business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    customer_name TEXT NOT NULL,
    customer_contact TEXT,
    comment TEXT NOT NULL DEFAULT '',
    channel TEXT NOT NULL DEFAULT 'qr' CHECK (channel IN ('qr', 'whatsapp', 'link')),
    route_outcome TEXT NOT NULL CHECK (route_outcome IN ('google_redirect', 'private_ticket')),
    ticket_status TEXT NOT NULL DEFAULT 'none' CHECK (ticket_status IN ('none', 'open', 'resolved')),
    resolution_note TEXT,
    resolved_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS review_campaigns (
    id TEXT PRIMARY KEY,
    business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'email')),
    sent_at TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS idx_feedback_business_created ON feedback_entries(business_id, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_feedback_ticket_status ON feedback_entries(ticket_status, created_at DESC)",
  "CREATE INDEX IF NOT EXISTS idx_campaigns_business_sent ON review_campaigns(business_id, sent_at DESC)",
];

export function runMigrations(sqlite: DatabaseSync): void {
  sqlite.exec("PRAGMA foreign_keys = ON;");
  for (const stmt of MIGRATION_STATEMENTS) {
    sqlite.exec(stmt);
  }
}

function toSqlParams(params: unknown[]): SQLInputValue[] {
  return params.map((value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "boolean") return value ? 1 : 0;
    if (
      typeof value === "number" ||
      typeof value === "bigint" ||
      typeof value === "string" ||
      value instanceof Uint8Array
    ) {
      return value;
    }
    return String(value);
  });
}

export function resolveDbPath(rawUrl = process.env.DATABASE_URL): string {
  const raw = rawUrl?.trim();
  if (!raw) {
    return path.resolve(process.cwd(), "data", "reviewguard.db");
  }
  if (/^postgres(?:ql)?:\/\//i.test(raw)) {
    throw new Error(
      "Unsupported DATABASE_URL protocol (postgres://). ReviewGuard Local runs on node:sqlite WAL — use file:./data/reviewguard.db or :memory: with a persistent volume.",
    );
  }
  if (raw === ":memory:") return raw;
  const cleaned = raw.startsWith("file:") ? raw.slice(5) : raw;
  return path.isAbsolute(cleaned)
    ? cleaned
    : path.resolve(process.cwd(), cleaned);
}

export function createDatabase(dbPath: string): DatabaseContext {
  if (/^postgres(?:ql)?:\/\//i.test(dbPath)) {
    throw new Error(
      "Unsupported DATABASE_URL protocol (postgres://). ReviewGuard Local runs on node:sqlite WAL — use file:./data/reviewguard.db or :memory:.",
    );
  }
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec(
    "PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA temp_store = MEMORY;",
  );
  if (dbPath !== ":memory:") {
    sqlite.exec(
      "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA cache_size = -16000; PRAGMA journal_size_limit = 67108864;",
    );
  }
  runMigrations(sqlite);

  const db = drizzle(
    async (sqlText, params, method) => {
      const stmt = sqlite.prepare(sqlText);
      const bound = toSqlParams(params);

      if (method === "run") {
        stmt.run(...bound);
        return { rows: [] };
      }

      stmt.setReturnArrays(true);
      if (method === "get") {
        const row = stmt.get(...bound);
        return { rows: (row ?? undefined) as unknown as unknown[] };
      }

      return { rows: stmt.all(...bound) as unknown as unknown[][] };
    },
    { schema },
  );

  return { sqlite, db };
}

const globalForDb = globalThis as unknown as {
  __reviewGuardDbCtx?: DatabaseContext | undefined;
  __reviewGuardDbPath?: string | undefined;
};

export function getDbContext(): DatabaseContext {
  const targetPath = resolveDbPath();
  if (
    !globalForDb.__reviewGuardDbCtx ||
    globalForDb.__reviewGuardDbPath !== targetPath
  ) {
    globalForDb.__reviewGuardDbCtx?.sqlite.close();
    globalForDb.__reviewGuardDbCtx = createDatabase(targetPath);
    globalForDb.__reviewGuardDbPath = targetPath;
  }
  return globalForDb.__reviewGuardDbCtx;
}

export function resetDbContext(): void {
  if (globalForDb.__reviewGuardDbCtx) {
    try {
      globalForDb.__reviewGuardDbCtx.sqlite.close();
    } catch {
      // Ignore already-closed handles in test teardown
    }
    globalForDb.__reviewGuardDbCtx = undefined;
    globalForDb.__reviewGuardDbPath = undefined;
  }
}
