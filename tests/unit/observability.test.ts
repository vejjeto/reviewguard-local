import { GET as getDocs } from "@/app/api/docs/route";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getMetrics } from "@/app/api/metrics/route";
import { GET as getOpenApi } from "@/app/api/openapi.json/route";
import { GET as getReady } from "@/app/api/ready/route";
import { createDatabase, resetDbContext, resolveDbPath } from "@/db";
import { resetReadyState } from "@/db/ensure-ready";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("Observability, OpenAPI & SQLite Fail-Fast", () => {
  const originalDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    resetDbContext();
    resetReadyState();
  });

  afterEach(() => {
    resetDbContext();
    resetReadyState();
    if (originalDbUrl === undefined) {
      Reflect.deleteProperty(process.env, "DATABASE_URL");
    } else {
      process.env.DATABASE_URL = originalDbUrl;
    }
  });

  it("exposes /api/health with SQLite latency and /api/ready with seeded businesses", async () => {
    const healthRes = await getHealth(
      new Request("http://localhost:3010/api/health", {
        headers: { "x-request-id": "req-health-1" },
      }),
    );
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("x-request-id")).toBe("req-health-1");
    const health = (await healthRes.json()) as {
      status: string;
      db: { ok: boolean; latencyMs: number };
    };
    expect(health.status).toBe("ok");
    expect(health.db.ok).toBe(true);
    expect(health.db.latencyMs).toBeGreaterThanOrEqual(0);

    const readyRes = await getReady(
      new Request("http://localhost:3010/api/ready"),
    );
    expect(readyRes.status).toBe(200);
    const ready = (await readyRes.json()) as {
      status: string;
      businesses: number;
    };
    expect(ready.status).toBe("ready");
    expect(ready.businesses).toBe(2);
  });

  it("exposes Prometheus gauges at /api/metrics", async () => {
    const res = await getMetrics(
      new Request("http://localhost:3010/api/metrics"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    const text = await res.text();
    expect(text).toContain("reviewguard_db_ready 1");
    expect(text).toContain("reviewguard_feedback_total 18");
    expect(text).toContain("reviewguard_open_tickets 3");
    expect(text).toMatch(/reviewguard_avg_rating \d+\.\d+/);
  });

  it("serves OpenAPI 3.1.0 spec and interactive HTML documentation", async () => {
    const specRes = await getOpenApi(
      new Request("http://localhost:3010/api/openapi.json"),
    );
    expect(specRes.status).toBe(200);
    const spec = (await specRes.json()) as {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.paths["/api/feedback"]).toBeDefined();
    expect(spec.paths["/api/qr/{slug}"]).toBeDefined();
    expect(spec.paths["/api/metrics"]).toBeDefined();

    const docsRes = await getDocs(
      new Request("http://localhost:3010/api/docs"),
    );
    expect(docsRes.status).toBe(200);
    expect(docsRes.headers.get("content-type")).toContain("text/html");
    const html = await docsRes.text();
    expect(html).toContain("ReviewGuard Local API");
  });

  it("fails fast when configured with an unsupported postgres:// DATABASE_URL", () => {
    expect(() =>
      resolveDbPath("postgres://user:pass@localhost:5432/reviewguard"),
    ).toThrow(/Unsupported DATABASE_URL protocol/i);
    expect(() =>
      createDatabase("postgresql://user:pass@localhost:5432/reviewguard"),
    ).toThrow(/Unsupported DATABASE_URL protocol/i);
  });
});
