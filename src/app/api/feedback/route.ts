import { randomUUID } from "node:crypto";
import { extractClientIp, feedbackRateLimiter } from "@/core/rate-limit";
import { determineRouteOutcome, initialTicketStatus } from "@/core/routing";
import { createFeedbackSchema } from "@/core/validation";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { businesses, feedbackEntries } from "@/db/schema";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";
import { and, desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { requestId, log } = getRequestLogger(request);
  const url = new URL(request.url);
  const businessSlug = url.searchParams.get("businessSlug")?.trim();
  const status = url.searchParams.get("status")?.trim();
  const outcome = url.searchParams.get("outcome")?.trim();

  try {
    const { db } = await ensureDatabaseReady();
    const allBusinesses = await db.select().from(businesses);
    const bizById = new Map(allBusinesses.map((b) => [b.id, b]));
    const bizBySlug = new Map(allBusinesses.map((b) => [b.slug, b]));

    const conditions = [];
    if (businessSlug) {
      const targetBiz = bizBySlug.get(businessSlug);
      if (!targetBiz) {
        return jsonResponse({ entries: [] }, { requestId });
      }
      conditions.push(eq(feedbackEntries.businessId, targetBiz.id));
    }
    if (status && ["none", "open", "resolved"].includes(status)) {
      conditions.push(eq(feedbackEntries.ticketStatus, status));
    }
    if (outcome && ["google_redirect", "private_ticket"].includes(outcome)) {
      conditions.push(eq(feedbackEntries.routeOutcome, outcome));
    }

    const rows =
      conditions.length > 0
        ? await db
            .select()
            .from(feedbackEntries)
            .where(and(...conditions))
            .orderBy(desc(feedbackEntries.createdAt))
        : await db
            .select()
            .from(feedbackEntries)
            .orderBy(desc(feedbackEntries.createdAt));

    const enriched = rows.map((row) => {
      const biz = bizById.get(row.businessId);
      return {
        ...row,
        businessName: biz?.name ?? "Unknown",
        businessSlug: biz?.slug ?? "",
      };
    });

    return jsonResponse({ entries: enriched }, { requestId });
  } catch (error) {
    log.error({ err: error }, "Failed to list feedback entries");
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "Unable to load feedback entries.",
      requestId,
    });
  }
}

export async function POST(request: Request) {
  const { requestId, log } = getRequestLogger(request);
  const clientIp = extractClientIp(request);
  const limit = feedbackRateLimiter.check(clientIp);

  if (!limit.allowed) {
    return problemResponse({
      status: 429,
      title: "Too Many Requests",
      detail:
        "Rate limit exceeded for feedback submissions. Please retry shortly.",
      code: "RATE_LIMITED",
      requestId,
      headers: {
        "Retry-After": String(limit.retryAfterSeconds),
        "X-RateLimit-Remaining": "0",
      },
    });
  }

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

  const parsed = createFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return problemResponse({
      status: 400,
      title: "Validation Error",
      detail: "Feedback payload failed validation.",
      code: "VALIDATION_ERROR",
      errors: parsed.error.flatten().fieldErrors,
      requestId,
    });
  }

  try {
    const { db } = await ensureDatabaseReady();
    const matchedBusinesses = parsed.data.businessSlug
      ? await db
          .select()
          .from(businesses)
          .where(eq(businesses.slug, parsed.data.businessSlug))
      : await db
          .select()
          .from(businesses)
          .where(eq(businesses.id, parsed.data.businessId!));

    const business = matchedBusinesses[0];
    if (!business) {
      return problemResponse({
        status: 404,
        title: "Business Not Found",
        detail: "Target business does not exist.",
        code: "BUSINESS_NOT_FOUND",
        requestId,
      });
    }

    const routeOutcome = determineRouteOutcome(parsed.data.rating);
    const ticketStatus = initialTicketStatus(routeOutcome);
    const nowIso = new Date().toISOString();

    const entry = {
      id: `fb_${randomUUID().slice(0, 12)}`,
      businessId: business.id,
      rating: parsed.data.rating,
      customerName: parsed.data.customerName,
      customerContact: parsed.data.customerContact ?? null,
      comment: parsed.data.comment,
      channel: parsed.data.channel,
      routeOutcome,
      ticketStatus,
      resolutionNote: null,
      resolvedAt: null,
      createdAt: nowIso,
    };

    await db.insert(feedbackEntries).values(entry);

    log.info(
      {
        feedbackId: entry.id,
        businessSlug: business.slug,
        rating: entry.rating,
        routeOutcome,
      },
      "Feedback recorded",
    );

    return jsonResponse(
      {
        entry,
        routing: {
          outcome: routeOutcome,
          googleReviewUrl:
            routeOutcome === "google_redirect"
              ? business.googleReviewUrl
              : null,
          businessName: business.name,
        },
      },
      {
        status: 201,
        requestId,
        headers: {
          "X-RateLimit-Remaining": String(limit.remaining),
        },
      },
    );
  } catch (error) {
    log.error({ err: error }, "Failed to save feedback");
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "Unable to record feedback submission.",
      requestId,
    });
  }
}
