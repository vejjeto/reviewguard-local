import { randomUUID } from "node:crypto";
import { buildWhatsAppReviewUrl } from "@/core/routing";
import { createCampaignSchema } from "@/core/validation";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { businesses, reviewCampaigns } from "@/db/schema";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { requestId } = getRequestLogger(request);
  const url = new URL(request.url);
  const businessSlug = url.searchParams.get("businessSlug")?.trim();

  const { db } = await ensureDatabaseReady();
  let rows = await db
    .select()
    .from(reviewCampaigns)
    .orderBy(desc(reviewCampaigns.sentAt));

  if (businessSlug) {
    const biz = await db
      .select()
      .from(businesses)
      .where(eq(businesses.slug, businessSlug));
    const bizId = biz[0]?.id;
    rows = bizId ? rows.filter((r) => r.businessId === bizId) : [];
  }

  return jsonResponse({ campaigns: rows.slice(0, 25) }, { requestId });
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

  const parsed = createCampaignSchema.safeParse(body);
  if (!parsed.success) {
    return problemResponse({
      status: 400,
      title: "Validation Error",
      detail: "Invalid campaign request payload.",
      code: "VALIDATION_ERROR",
      errors: parsed.error.flatten().fieldErrors,
      requestId,
    });
  }

  try {
    const { db } = await ensureDatabaseReady();
    const matched = await db
      .select()
      .from(businesses)
      .where(eq(businesses.slug, parsed.data.businessSlug));
    const business = matched[0];

    if (!business) {
      return problemResponse({
        status: 404,
        title: "Business Not Found",
        detail: `No business found with slug '${parsed.data.businessSlug}'.`,
        code: "BUSINESS_NOT_FOUND",
        requestId,
      });
    }

    const origin = (
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      new URL(request.url).origin ||
      "http://localhost:3010"
    ).replace(/\/$/, "");
    const reviewPageUrl = `${origin}/r/${business.slug}`;

    const whatsappUrl = buildWhatsAppReviewUrl({
      phone: parsed.data.customerPhone,
      businessName: business.name,
      customerName: parsed.data.customerName,
      reviewPageUrl,
      lang: parsed.data.lang,
    });

    const campaign = {
      id: `cmp_${randomUUID().slice(0, 12)}`,
      businessId: business.id,
      customerName: parsed.data.customerName,
      customerPhone: parsed.data.customerPhone,
      channel: parsed.data.channel,
      sentAt: new Date().toISOString(),
    };

    await db.insert(reviewCampaigns).values(campaign);

    log.info(
      { campaignId: campaign.id, businessSlug: business.slug },
      "Review campaign link generated",
    );

    return jsonResponse(
      {
        campaign,
        whatsappUrl,
        reviewPageUrl,
      },
      { status: 201, requestId },
    );
  } catch (error) {
    log.error({ err: error }, "Failed to create review campaign");
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "Unable to create campaign request.",
      requestId,
    });
  }
}
