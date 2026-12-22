import { calculateAnalytics } from "@/core/routing";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { businesses, feedbackEntries, reviewCampaigns } from "@/db/schema";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { requestId, log } = getRequestLogger(request);
  const url = new URL(request.url);
  const businessSlug = url.searchParams.get("businessSlug")?.trim();

  try {
    const { db } = await ensureDatabaseReady();

    let businessId: string | null = null;
    if (businessSlug) {
      const matched = await db
        .select()
        .from(businesses)
        .where(eq(businesses.slug, businessSlug));
      if (!matched[0]) {
        return problemResponse({
          status: 404,
          title: "Business Not Found",
          detail: `No business found with slug '${businessSlug}'.`,
          code: "BUSINESS_NOT_FOUND",
          requestId,
        });
      }
      businessId = matched[0].id;
    }

    const entries = businessId
      ? await db
          .select()
          .from(feedbackEntries)
          .where(eq(feedbackEntries.businessId, businessId))
      : await db.select().from(feedbackEntries);

    const campaigns = businessId
      ? await db
          .select()
          .from(reviewCampaigns)
          .where(eq(reviewCampaigns.businessId, businessId))
      : await db.select().from(reviewCampaigns);

    const analytics = calculateAnalytics(entries, 14);

    return jsonResponse(
      {
        scope: businessSlug ?? "all",
        analytics,
        campaignsSent: campaigns.length,
      },
      { requestId },
    );
  } catch (error) {
    log.error({ err: error }, "Failed to compute analytics");
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "Unable to compute analytics summary.",
      requestId,
    });
  }
}
