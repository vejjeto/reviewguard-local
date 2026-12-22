import { generateQrPosterSvg } from "@/core/qr-poster";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { businesses } from "@/db/schema";
import { getRequestLogger } from "@/lib/logger";
import { problemResponse } from "@/lib/problem-details";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { requestId, log } = getRequestLogger(request);
  const { slug } = await context.params;
  const reqUrl = new URL(request.url);
  const download = reqUrl.searchParams.get("download") === "1";

  try {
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

    const baseUrl = (
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      reqUrl.origin ||
      "http://localhost:3010"
    ).replace(/\/$/, "");
    const targetUrl = `${baseUrl}/r/${business.slug}`;

    const svg = await generateQrPosterSvg({
      businessName: business.name,
      slug: business.slug,
      accentColor: business.accentColor,
      category: business.category,
      targetUrl,
    });

    const headers: Record<string, string> = {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "no-store",
      "x-request-id": requestId,
    };

    if (download) {
      headers["Content-Disposition"] =
        `attachment; filename="reviewguard-${business.slug}-poster.svg"`;
    }

    return new Response(svg, { status: 200, headers });
  } catch (error) {
    log.error({ err: error, slug }, "Failed to generate QR poster SVG");
    return problemResponse({
      status: 500,
      title: "Internal Server Error",
      detail: "Unable to render QR counter poster.",
      requestId,
    });
  }
}
