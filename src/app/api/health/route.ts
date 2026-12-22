import { getDbContext } from "@/db";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { requestId, log } = getRequestLogger(request);
  const startedAt = performance.now();

  try {
    const { sqlite } = getDbContext();
    sqlite.prepare("SELECT 1").get();
    const latencyMs = Number((performance.now() - startedAt).toFixed(2));

    return jsonResponse(
      {
        status: "ok",
        service: "reviewguard-local",
        db: { ok: true, engine: "node:sqlite", latencyMs },
        timestamp: new Date().toISOString(),
      },
      { requestId },
    );
  } catch (error) {
    log.error({ err: error }, "Health check failed");
    return problemResponse({
      status: 503,
      title: "Service Unavailable",
      detail: "SQLite database probe failed.",
      code: "DB_UNAVAILABLE",
      requestId,
    });
  }
}
