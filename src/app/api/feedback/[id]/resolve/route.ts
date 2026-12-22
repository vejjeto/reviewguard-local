import { resolveFeedbackSchema } from "@/core/validation";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { feedbackEntries } from "@/db/schema";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { requestId, log } = getRequestLogger(request);
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problemResponse({
      status: 400,
      title: "Invalid JSON",
      detail: "Request body must be valid JSON.",
      code: "INVALID_JSON",
      requestId,
    });
  }

  const parsed = resolveFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return problemResponse({
      status: 400,
      title: "Validation Error",
      detail: "A resolution note (3–500 chars) is required.",
      code: "VALIDATION_ERROR",
      errors: parsed.error.flatten().fieldErrors,
      requestId,
    });
  }

  try {
    const { db } = await ensureDatabaseReady();
    const rows = await db
      .select()
      .from(feedbackEntries)
      .where(eq(feedbackEntries.id, id));
    const existing = rows[0];

    if (!existing) {
      return problemResponse({
        status: 404,
        title: "Feedback Not Found",
        detail: `No feedback entry found with id '${id}'.`,
        code: "FEEDBACK_NOT_FOUND",
        requestId,
      });
    }

    if (existing.routeOutcome !== "private_ticket") {
      return problemResponse({
        status: 400,
        title: "Not a Private Ticket",
        detail: "Only private resolution tickets (1–3★) can be resolved.",
        code: "NOT_A_TICKET",
        requestId,
      });
    }

    const resolvedAt = new Date().toISOString();
    await db
      .update(feedbackEntries)
      .set({
        ticketStatus: "resolved",
        resolutionNote: parsed.data.resolutionNote,
        resolvedAt,
      })
      .where(eq(feedbackEntries.id, id));

    const updated = {
      ...existing,
      ticketStatus: "resolved",
      resolutionNote: parsed.data.resolutionNote,
      resolvedAt,
    };

    log.info({ feedbackId: id }, "Private ticket resolved");
    return jsonResponse({ entry: updated }, { requestId });
  } catch (error) {
    log.error({ err: error, feedbackId: id }, "Failed to resolve ticket");
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "Unable to resolve private ticket.",
      requestId,
    });
  }
}
