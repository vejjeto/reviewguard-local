import { ensureDatabaseReady } from "@/db/ensure-ready";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { requestId, log } = getRequestLogger(request);
  try {
    const { sqlite } = await ensureDatabaseReady();
    const row = sqlite
      .prepare("SELECT COUNT(*) as count FROM businesses")
      .get() as { count: number } | undefined;

    return jsonResponse(
      {
        status: "ready",
        service: "reviewguard-local",
        businesses: row?.count ?? 0,
        timestamp: new Date().toISOString(),
      },
      { requestId },
    );
  } catch (error) {
    log.error({ err: error }, "Readiness probe failed");
    return problemResponse({
      status: 503,
      title: "Not Ready",
      detail: "Database is not ready to serve traffic.",
      code: "NOT_READY",
      requestId,
    });
  }
}
