import { escapeXml, generateQrPosterSvg } from "@/core/qr-poster";
import { createRateLimiter } from "@/core/rate-limit";
import {
  buildWhatsAppReviewUrl,
  calculateAnalytics,
  calculateNps,
  determineRouteOutcome,
  initialTicketStatus,
  isSafeHttpUrl,
} from "@/core/routing";
import { describe, expect, it } from "vitest";

describe("Ethical Smart Routing & NPS Domain", () => {
  it("routes 4-5 star ratings to google_redirect and 1-3 star ratings to private_ticket", () => {
    expect(determineRouteOutcome(5)).toBe("google_redirect");
    expect(determineRouteOutcome(4)).toBe("google_redirect");
    expect(determineRouteOutcome(3)).toBe("private_ticket");
    expect(determineRouteOutcome(2)).toBe("private_ticket");
    expect(determineRouteOutcome(1)).toBe("private_ticket");

    expect(initialTicketStatus("google_redirect")).toBe("none");
    expect(initialTicketStatus("private_ticket")).toBe("open");
  });

  it("rejects out-of-range or non-integer ratings", () => {
    expect(() => determineRouteOutcome(0)).toThrow(RangeError);
    expect(() => determineRouteOutcome(6)).toThrow(RangeError);
    expect(() => determineRouteOutcome(4.5)).toThrow(RangeError);
  });

  it("calculates NPS accurately across promoters (5★), passives (4★), and detractors (1-3★)", () => {
    expect(calculateNps([])).toEqual({
      nps: 0,
      promoters: 0,
      passives: 0,
      detractors: 0,
      total: 0,
    });

    // 3 promoters (5★), 1 passive (4★), 1 detractor (2★) => ((3 - 1) / 5) * 100 = 40
    expect(calculateNps([5, 5, 5, 4, 2])).toEqual({
      nps: 40,
      promoters: 3,
      passives: 1,
      detractors: 1,
      total: 5,
    });

    // All detractors => -100
    expect(calculateNps([1, 2, 3]).nps).toBe(-100);
    // All promoters => +100
    expect(calculateNps([5, 5]).nps).toBe(100);
  });

  it("computes 14-day analytics series, avg rating, conversion rate, and ticket breakdown", () => {
    const now = new Date("2026-05-15T12:00:00.000Z");
    const analytics = calculateAnalytics(
      [
        {
          rating: 5,
          routeOutcome: "google_redirect",
          ticketStatus: "none",
          createdAt: "2026-05-15T10:00:00.000Z",
        },
        {
          rating: 4,
          routeOutcome: "google_redirect",
          ticketStatus: "none",
          createdAt: "2026-05-14T10:00:00.000Z",
        },
        {
          rating: 2,
          routeOutcome: "private_ticket",
          ticketStatus: "open",
          createdAt: "2026-05-14T11:00:00.000Z",
        },
        {
          rating: 3,
          routeOutcome: "private_ticket",
          ticketStatus: "resolved",
          createdAt: "2026-05-10T09:00:00.000Z",
        },
      ],
      14,
      now,
    );

    expect(analytics.totalFeedback).toBe(4);
    expect(analytics.avgRating).toBe(3.5);
    expect(analytics.googleRedirects).toBe(2);
    expect(analytics.privateTickets).toBe(2);
    expect(analytics.openTickets).toBe(1);
    expect(analytics.resolvedTickets).toBe(1);
    expect(analytics.googleConversionRate).toBe(50);
    expect(analytics.nps).toBe(-25); // (1 promoter - 2 detractors) / 4 = -25
    expect(analytics.series).toHaveLength(14);

    const may14 = analytics.series.find((s) => s.date === "2026-05-14");
    expect(may14?.googleRedirects).toBe(1);
    expect(may14?.privateTickets).toBe(1);
    expect(may14?.total).toBe(2);
  });

  it("builds valid wa.me links and rejects invalid phone numbers or unsafe URLs", () => {
    const url = buildWhatsAppReviewUrl({
      phone: "+52 (55) 1234-5678",
      businessName: "Café Bruma",
      customerName: "Ana",
      reviewPageUrl: "http://localhost:3010/r/cafe-bruma",
      lang: "es",
    });

    expect(url.startsWith("https://wa.me/525512345678?text=")).toBe(true);
    expect(decodeURIComponent(url)).toContain("Café Bruma");
    expect(decodeURIComponent(url)).toContain(
      "http://localhost:3010/r/cafe-bruma",
    );

    expect(() =>
      buildWhatsAppReviewUrl({
        phone: "123",
        businessName: "Café Bruma",
        customerName: "Ana",
        reviewPageUrl: "http://localhost:3010/r/cafe-bruma",
      }),
    ).toThrow();

    expect(isSafeHttpUrl("https://g.page/r/example/review")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
  });

  it("generates a printable branded SVG poster and escapes XML injection payloads", async () => {
    expect(escapeXml(`<script>"a"&'b'</script>`)).toBe(
      "&lt;script&gt;&quot;a&quot;&amp;&apos;b&apos;&lt;/script&gt;",
    );

    const svg = await generateQrPosterSvg({
      businessName: "Café <Bruma> & Co",
      slug: "cafe-bruma",
      accentColor: "#10b981",
      targetUrl: "http://localhost:3010/r/cafe-bruma",
    });

    expect(svg).toContain("<svg");
    expect(svg).toContain("Café &lt;Bruma&gt; &amp; Co");
    expect(svg).toContain("#10b981");
    expect(svg).not.toContain("<Bruma>");
  });

  it("enforces IP rate limiting and automatically prunes expired buckets", () => {
    const limiter = createRateLimiter({ windowMs: 1_000, maxRequests: 2 });
    const t0 = 10_000;

    expect(limiter.check("10.0.0.1", t0)).toMatchObject({
      allowed: true,
      remaining: 1,
    });
    expect(limiter.check("10.0.0.1", t0 + 100)).toMatchObject({
      allowed: true,
      remaining: 0,
    });
    expect(limiter.check("10.0.0.1", t0 + 200)).toMatchObject({
      allowed: false,
      remaining: 0,
    });

    // After window expires, bucket resets and stale entries are pruned
    expect(limiter.check("10.0.0.2", t0 + 1_500).allowed).toBe(true);
    expect(limiter.size()).toBe(1);
  });
});
