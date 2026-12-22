import { updateBusinessSchema } from "@/core/validation";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { businesses } from "@/db/schema";
import { getRequestLogger } from "@/lib/logger";
import { jsonResponse, problemResponse } from "@/lib/problem-details";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { requestId } = getRequestLogger(request);
  const { slug } = await context.params;

  const { db } = await ensureDatabaseReady();
  const rows = await db
    .select()
    .from(businesses)
    .where(eq(businesses.slug, slug));
  const business = rows[0];

  if (!business) {
    return problemResponse({
      status: 404,
      title: "Business Not Found",
      detail: `No business found with slug '${slug}'.`,
      code: "BUSINESS_NOT_FOUND",
      requestId,
    });
  }

  return jsonResponse({ business }, { requestId });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { requestId, log } = getRequestLogger(request);
  const { slug } = await context.params;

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

  const parsed = updateBusinessSchema.safeParse(body);
  if (!parsed.success) {
    return problemResponse({
      status: 400,
      title: "Validation Error",
      detail: "Invalid branding update payload.",
      code: "VALIDATION_ERROR",
      errors: parsed.error.flatten().fieldErrors,
      requestId,
    });
  }

  try {
    const { db } = await ensureDatabaseReady();
    const existingRows = await db
      .select()
      .from(businesses)
      .where(eq(businesses.slug, slug));
    const existing = existingRows[0];

    if (!existing) {
      return problemResponse({
        status: 404,
        title: "Business Not Found",
        detail: `No business found with slug '${slug}'.`,
        code: "BUSINESS_NOT_FOUND",
        requestId,
      });
    }

    const updates: Partial<typeof businesses.$inferInsert> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.category !== undefined)
      updates.category = parsed.data.category;
    if (parsed.data.accentColor !== undefined)
      updates.accentColor = parsed.data.accentColor;
    if (parsed.data.googleReviewUrl !== undefined)
      updates.googleReviewUrl = parsed.data.googleReviewUrl;
    if (parsed.data.whatsappNumber !== undefined)
      updates.whatsappNumber = parsed.data.whatsappNumber;

    await db
      .update(businesses)
      .set(updates)
      .where(eq(businesses.id, existing.id));

    const updatedRows = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, existing.id));

    log.info({ slug, updatedFields: Object.keys(updates) }, "Business updated");
    return jsonResponse(
      { business: updatedRows[0] ?? existing },
      { requestId },
    );
  } catch (error) {
    log.error({ err: error, slug }, "Failed to update business");
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "Unable to update business.",
      requestId,
    });
  }
}
