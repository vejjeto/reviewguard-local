export type RouteOutcome = "google_redirect" | "private_ticket";
export type TicketStatus = "none" | "open" | "resolved";
export type FeedbackChannel = "qr" | "whatsapp" | "link";

export interface NpsSummary {
  nps: number;
  promoters: number;
  passives: number;
  detractors: number;
  total: number;
}

export interface FeedbackMetricItem {
  rating: number;
  routeOutcome: string;
  ticketStatus: string;
  createdAt: string;
}

export interface DailySeriesPoint {
  date: string;
  label: string;
  total: number;
  googleRedirects: number;
  privateTickets: number;
  avgRating: number;
}

export interface AnalyticsSummary {
  totalFeedback: number;
  avgRating: number;
  nps: number;
  promoters: number;
  passives: number;
  detractors: number;
  googleRedirects: number;
  privateTickets: number;
  openTickets: number;
  resolvedTickets: number;
  googleConversionRate: number;
  series: DailySeriesPoint[];
}

export function determineRouteOutcome(rating: number): RouteOutcome {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new RangeError(
      `Rating must be an integer between 1 and 5, got ${rating}`,
    );
  }
  return rating >= 4 ? "google_redirect" : "private_ticket";
}

export function initialTicketStatus(outcome: RouteOutcome): TicketStatus {
  return outcome === "private_ticket" ? "open" : "none";
}

/**
 * NPS mapping for 1-5 star ratings:
 * 5★ = promoter, 4★ = passive, 1–3★ = detractor.
 */
export function calculateNps(ratings: readonly number[]): NpsSummary {
  let promoters = 0;
  let passives = 0;
  let detractors = 0;

  for (const r of ratings) {
    if (r === 5) promoters += 1;
    else if (r === 4) passives += 1;
    else if (r >= 1 && r <= 3) detractors += 1;
  }

  const total = promoters + passives + detractors;
  if (total === 0) {
    return { nps: 0, promoters: 0, passives: 0, detractors: 0, total: 0 };
  }

  const nps = Math.round(((promoters - detractors) / total) * 100);
  return { nps, promoters, passives, detractors, total };
}

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function calculateAnalytics(
  entries: readonly FeedbackMetricItem[],
  days = 14,
  now = new Date(),
): AnalyticsSummary {
  const safeDays = Math.max(1, Math.min(90, Math.floor(days)));
  const ratings: number[] = [];
  let ratingSum = 0;
  let googleRedirects = 0;
  let privateTickets = 0;
  let openTickets = 0;
  let resolvedTickets = 0;

  const buckets = new Map<
    string,
    {
      date: string;
      label: string;
      total: number;
      googleRedirects: number;
      privateTickets: number;
      ratingSum: number;
    }
  >();

  for (let i = safeDays - 1; i >= 0; i -= 1) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i),
    );
    const key = toUtcDateKey(d);
    const label = `${String(d.getUTCDate()).padStart(2, "0")}/${String(
      d.getUTCMonth() + 1,
    ).padStart(2, "0")}`;
    buckets.set(key, {
      date: key,
      label,
      total: 0,
      googleRedirects: 0,
      privateTickets: 0,
      ratingSum: 0,
    });
  }

  for (const entry of entries) {
    ratings.push(entry.rating);
    ratingSum += entry.rating;

    const isGoogle = entry.routeOutcome === "google_redirect";
    if (isGoogle) {
      googleRedirects += 1;
    } else {
      privateTickets += 1;
    }

    if (entry.ticketStatus === "open") openTickets += 1;
    if (entry.ticketStatus === "resolved") resolvedTickets += 1;

    const dayKey = entry.createdAt.slice(0, 10);
    const bucket = buckets.get(dayKey);
    if (bucket) {
      bucket.total += 1;
      bucket.ratingSum += entry.rating;
      if (isGoogle) bucket.googleRedirects += 1;
      else bucket.privateTickets += 1;
    }
  }

  const totalFeedback = entries.length;
  const npsSummary = calculateNps(ratings);
  const avgRating =
    totalFeedback > 0 ? Number((ratingSum / totalFeedback).toFixed(2)) : 0;
  const googleConversionRate =
    totalFeedback > 0
      ? Number(((googleRedirects / totalFeedback) * 100).toFixed(1))
      : 0;

  const series: DailySeriesPoint[] = Array.from(buckets.values()).map((b) => ({
    date: b.date,
    label: b.label,
    total: b.total,
    googleRedirects: b.googleRedirects,
    privateTickets: b.privateTickets,
    avgRating: b.total > 0 ? Number((b.ratingSum / b.total).toFixed(2)) : 0,
  }));

  return {
    totalFeedback,
    avgRating,
    nps: npsSummary.nps,
    promoters: npsSummary.promoters,
    passives: npsSummary.passives,
    detractors: npsSummary.detractors,
    googleRedirects,
    privateTickets,
    openTickets,
    resolvedTickets,
    googleConversionRate,
    series,
  };
}

export function sanitizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function buildWhatsAppReviewUrl(options: {
  phone: string;
  businessName: string;
  customerName: string;
  reviewPageUrl: string;
  lang?: "es" | "en";
}): string {
  const digits = sanitizePhoneDigits(options.phone);
  if (digits.length < 7 || digits.length > 15) {
    throw new Error("Phone number must contain between 7 and 15 digits");
  }
  const customer =
    options.customerName.trim() || (options.lang === "en" ? "there" : "hola");
  const text =
    options.lang === "en"
      ? `Hi ${customer}! Thanks for visiting ${options.businessName}. It takes 15 seconds to share your feedback here: ${options.reviewPageUrl}`
      : `¡Hola ${customer}! Gracias por visitar ${options.businessName}. ¿Nos regalas 15 segundos para contarnos tu experiencia aquí? ${options.reviewPageUrl}`;

  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

export function isSafeHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
