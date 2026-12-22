import type { FeedbackListItem } from "@/components/ReviewGuardDashboard";
import { calculateAnalytics } from "@/core/routing";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { businesses, feedbackEntries, reviewCampaigns } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";

export async function loadDashboardInitialData() {
  const { db } = await ensureDatabaseReady();
  const allBusinesses = await db
    .select()
    .from(businesses)
    .orderBy(asc(businesses.createdAt));

  const activeBiz = allBusinesses[0];
  const rows = activeBiz
    ? await db
        .select()
        .from(feedbackEntries)
        .where(eq(feedbackEntries.businessId, activeBiz.id))
        .orderBy(desc(feedbackEntries.createdAt))
    : [];

  const campaigns = activeBiz
    ? await db
        .select()
        .from(reviewCampaigns)
        .where(eq(reviewCampaigns.businessId, activeBiz.id))
    : [];

  const bizMap = new Map(allBusinesses.map((b) => [b.id, b]));
  const initialEntries: FeedbackListItem[] = rows.map((r) => ({
    ...r,
    businessName: bizMap.get(r.businessId)?.name ?? "Unknown",
    businessSlug: bizMap.get(r.businessId)?.slug ?? "",
  }));

  const initialAnalytics = calculateAnalytics(rows, 14);

  return {
    initialBusinesses: allBusinesses,
    initialEntries,
    initialAnalytics,
    initialCampaignsSent: campaigns.length,
  };
}
