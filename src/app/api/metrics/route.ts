import { ensureDatabaseReady } from "@/db/ensure-ready";
import { getRequestLogger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { requestId, log } = getRequestLogger(request);
  let dbReady = 0;
  let feedbackTotal = 0;
  let openTickets = 0;
  let avgRating = 0;

  try {
    const { sqlite } = await ensureDatabaseReady();
    const stats = sqlite
      .prepare(
        `SELECT
          COUNT(*) as total,
          SUM(CASE WHEN ticket_status = 'open' THEN 1 ELSE 0 END) as open_tickets,
          AVG(rating) as avg_rating
        FROM feedback_entries`,
      )
      .get() as
      | {
          total: number;
          open_tickets: number | null;
          avg_rating: number | null;
        }
      | undefined;

    dbReady = 1;
    feedbackTotal = stats?.total ?? 0;
    openTickets = stats?.open_tickets ?? 0;
    avgRating = stats?.avg_rating ? Number(stats.avg_rating.toFixed(2)) : 0;
  } catch (error) {
    log.error({ err: error }, "Failed to collect Prometheus metrics");
  }

  const lines = [
    "# HELP reviewguard_db_ready Whether SQLite database is ready (1 = ready, 0 = unavailable)",
    "# TYPE reviewguard_db_ready gauge",
    `reviewguard_db_ready ${dbReady}`,
    "# HELP reviewguard_feedback_total Total feedback entries stored across all businesses",
    "# TYPE reviewguard_feedback_total gauge",
    `reviewguard_feedback_total ${feedbackTotal}`,
    "# HELP reviewguard_open_tickets Number of open private resolution tickets awaiting staff follow-up",
    "# TYPE reviewguard_open_tickets gauge",
    `reviewguard_open_tickets ${openTickets}`,
    "# HELP reviewguard_avg_rating Average 1-5 star rating across all stored feedback entries",
    "# TYPE reviewguard_avg_rating gauge",
    `reviewguard_avg_rating ${avgRating}`,
    "",
  ];

  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Cache-Control": "no-store",
      "x-request-id": requestId,
    },
  });
}
