import { PublicRatingCard } from "@/components/PublicRatingCard";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { businesses } from "@/db/schema";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function PublicReviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { db } = await ensureDatabaseReady();
  const matched = await db
    .select()
    .from(businesses)
    .where(eq(businesses.slug, slug));
  const business = matched[0];

  if (!business) {
    notFound();
  }

  return <PublicRatingCard business={business} />;
}
