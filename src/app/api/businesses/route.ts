import { randomUUID } from "node:crypto";
import { createBusinessSchema } from "@/core/validation";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { businesses } from "@/db/schema";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";
import { asc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { requestId, log } = getRequestLogger(request);
  try {
    const { db, sqlite } = await ensureDatabaseReady();
    const list = await db
      .select()
      .from(businesses)
      .orderBy(asc(businesses.createdAt));

    const statsRows = sqlite
      .prepare(
        `SELECT
          business_id,
          COUNT(*) as total_feedback,
          SUM(CASE WHEN ticket_status = 'open' THEN 1 ELSE 0 END) as open_tickets,
          AVG(rating) as avg_rating
        FROM feedback_entries
        GROUP BY business_id`,
      )
      .all() as Array<{
      business_id: string;
      total_feedback: number;
      open_tickets: number | null;
      avg_rating: number | null;
    }>;

    const statsMap = new Map(statsRows.map((r) => [r.business_id, r]));
    const items = list.map((b) => {
      const s = statsMap.get(b.id);
      return {
        ...b,
        stats: {
          totalFeedback: s?.total_feedback ?? 0,
          openTickets: s?.open_tickets ?? 0,
          avgRating: s?.avg_rating ? Number(s.avg_rating.toFixed(2)) : 0,
        },
      };
    });

    return jsonResponse({ businesses: items }, { requestId });
  } catch (error) {
    log.error({ err: error }, "Failed to list businesses");
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "Unable to fetch businesses.",
      requestId,
    });
  }
}

export async function POST(request: Request) {
  const { requestId, log } = getRequestLogger(request);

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

  const parsed = createBusinessSchema.safeParse(body);
  if (!parsed.success) {
    return problemResponse({
      status: 400,
      title: "Validation Error",
      detail: "One or more business fields are invalid.",
      code: "VALIDATION_ERROR",
      errors: parsed.error.flatten().fieldErrors,
      requestId,
    });
  }

  try {
    const { db } = await ensureDatabaseReady();
    const existing = await db
      .select()
      .from(businesses)
      .where(eq(businesses.slug, parsed.data.slug));

    if (existing.length > 0) {
      return problemResponse({
        status: 409,
        title: "Conflict",
        detail: `A business with slug '${parsed.data.slug}' already exists.`,
        code: "SLUG_CONFLICT",
        requestId,
      });
    }

    const record = {
      id: `biz_${randomUUID().slice(0, 12)}`,
      slug: parsed.data.slug,
      name: parsed.data.name,
      category: parsed.data.category,
      accentColor: parsed.data.accentColor,
      googleReviewUrl: parsed.data.googleReviewUrl,
      whatsappNumber: parsed.data.whatsappNumber,
      createdAt: new Date().toISOString(),
    };

    await db.insert(businesses).values(record);
    log.info({ businessId: record.id, slug: record.slug }, "Business created");
    return jsonResponse({ business: record }, { status: 201, requestId });
  } catch (error) {
    log.error({ err: error }, "Failed to create business");
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "Unable to create business.",
      requestId,
    });
  }
}
