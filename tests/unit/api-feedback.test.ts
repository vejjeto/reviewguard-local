import { GET as getAnalytics } from "@/app/api/analytics/route";
import { PATCH as patchBusiness } from "@/app/api/businesses/[slug]/route";
import {
  GET as getBusinesses,
  POST as postBusiness,
} from "@/app/api/businesses/route";
import { POST as postCampaign } from "@/app/api/campaigns/route";
import { POST as resolveFeedback } from "@/app/api/feedback/[id]/resolve/route";
import {
  GET as getFeedback,
  POST as postFeedback,
} from "@/app/api/feedback/route";
import { GET as getQrPoster } from "@/app/api/qr/[slug]/route";
import { feedbackRateLimiter } from "@/core/rate-limit";
import { resetDbContext } from "@/db";
import { resetReadyState } from "@/db/ensure-ready";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("ReviewGuard Local API Integration", () => {
  const originalDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    resetDbContext();
    resetReadyState();
    feedbackRateLimiter.reset();
  });

  afterEach(() => {
    resetDbContext();
    resetReadyState();
    feedbackRateLimiter.reset();
    if (originalDbUrl === undefined) {
      Reflect.deleteProperty(process.env, "DATABASE_URL");
    } else {
      process.env.DATABASE_URL = originalDbUrl;
    }
  });

  it("seeds 2 businesses and 18 feedback entries idempotently and exposes analytics", async () => {
    const bizRes = await getBusinesses(
      new Request("http://localhost:3010/api/businesses"),
    );
    expect(bizRes.status).toBe(200);
    expect(bizRes.headers.get("x-request-id")).toBeTruthy();

    const bizBody = (await bizRes.json()) as {
      businesses: Array<{ slug: string }>;
    };
    expect(bizBody.businesses.map((b) => b.slug)).toEqual([
      "cafe-bruma",
      "clinica-sonrisa",
    ]);

    const anRes = await getAnalytics(
      new Request("http://localhost:3010/api/analytics"),
    );
    expect(anRes.status).toBe(200);
    const anBody = (await anRes.json()) as {
      analytics: {
        totalFeedback: number;
        openTickets: number;
        resolvedTickets: number;
        series: unknown[];
      };
    };
    expect(anBody.analytics.totalFeedback).toBe(18);
    expect(anBody.analytics.openTickets).toBe(3);
    expect(anBody.analytics.resolvedTickets).toBe(2);
    expect(anBody.analytics.series).toHaveLength(14);
  });

  it("routes 5★ to google_redirect and 2★ to open private_ticket, then resolves the ticket", async () => {
    // Positive 5★ submission
    const posRes = await postFeedback(
      new Request("http://localhost:3010/api/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.10",
        },
        body: JSON.stringify({
          businessSlug: "cafe-bruma",
          rating: 5,
          customerName: "Marco Silva",
          comment: "Café espectacular",
          channel: "qr",
        }),
      }),
    );
    expect(posRes.status).toBe(201);
    const posBody = (await posRes.json()) as {
      entry: { id: string; routeOutcome: string; ticketStatus: string };
      routing: { outcome: string; googleReviewUrl: string | null };
    };
    expect(posBody.entry.routeOutcome).toBe("google_redirect");
    expect(posBody.entry.ticketStatus).toBe("none");
    expect(posBody.routing.googleReviewUrl).toContain("google.com");

    // Negative 2★ submission
    const negRes = await postFeedback(
      new Request("http://localhost:3010/api/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.11",
        },
        body: JSON.stringify({
          businessSlug: "cafe-bruma",
          rating: 2,
          customerName: "Laura Vega",
          customerContact: "+525500011122",
          comment: "Servicio lento en barra",
          channel: "qr",
        }),
      }),
    );
    expect(negRes.status).toBe(201);
    const negBody = (await negRes.json()) as {
      entry: { id: string; routeOutcome: string; ticketStatus: string };
      routing: { googleReviewUrl: string | null };
    };
    expect(negBody.entry.routeOutcome).toBe("private_ticket");
    expect(negBody.entry.ticketStatus).toBe("open");
    expect(negBody.routing.googleReviewUrl).toBeNull();

    // Resolve the private ticket
    const resolveRes = await resolveFeedback(
      new Request(
        `http://localhost:3010/api/feedback/${negBody.entry.id}/resolve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resolutionNote: "Llamamos a Laura y enviamos cortesía.",
          }),
        },
      ),
      { params: Promise.resolve({ id: negBody.entry.id }) },
    );
    expect(resolveRes.status).toBe(200);
    const resolvedBody = (await resolveRes.json()) as {
      entry: {
        ticketStatus: string;
        resolutionNote: string;
        resolvedAt: string;
      };
    };
    expect(resolvedBody.entry.ticketStatus).toBe("resolved");
    expect(resolvedBody.entry.resolutionNote).toContain("Laura");
    expect(resolvedBody.entry.resolvedAt).toBeTruthy();

    // Attempting to resolve a non-ticket (5★ entry) returns RFC 7807 400
    const badResolve = await resolveFeedback(
      new Request(
        `http://localhost:3010/api/feedback/${posBody.entry.id}/resolve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resolutionNote: "Intento inválido" }),
        },
      ),
      { params: Promise.resolve({ id: posBody.entry.id }) },
    );
    expect(badResolve.status).toBe(400);
    expect(badResolve.headers.get("content-type")).toContain(
      "application/problem+json",
    );
  });

  it("returns RFC 7807 400 on invalid rating and enforces 429 rate limit", async () => {
    const invalidRes = await postFeedback(
      new Request("http://localhost:3010/api/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "203.0.113.5",
        },
        body: JSON.stringify({
          businessSlug: "cafe-bruma",
          rating: 7,
          customerName: "Test",
        }),
      }),
    );
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.headers.get("content-type")).toContain(
      "application/problem+json",
    );

    // Exhaust rate limit (25 req/min) for one IP
    let lastStatus = 201;
    for (let i = 0; i < 26; i += 1) {
      const res = await postFeedback(
        new Request("http://localhost:3010/api/feedback", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "203.0.113.99",
          },
          body: JSON.stringify({
            businessSlug: "cafe-bruma",
            rating: 5,
            customerName: `Guest ${i}`,
          }),
        }),
      );
      lastStatus = res.status;
      if (lastStatus === 429) {
        expect(res.headers.get("retry-after")).toBeTruthy();
        break;
      }
    }
    expect(lastStatus).toBe(429);
  });

  it("creates and updates white-label business branding, generates QR SVG, and builds WhatsApp campaigns", async () => {
    const createRes = await postBusiness(
      new Request("http://localhost:3010/api/businesses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "bistro-norte",
          name: "Bistró Norte",
          category: "Restaurante",
          accentColor: "#0ea5e9",
          googleReviewUrl: "https://g.page/r/bistro-norte/review",
          whatsappNumber: "+525590001111",
        }),
      }),
    );
    expect(createRes.status).toBe(201);

    const patchRes = await patchBusiness(
      new Request("http://localhost:3010/api/businesses/bistro-norte", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Bistró Norte Cocina",
          accentColor: "#ec4899",
        }),
      }),
      { params: Promise.resolve({ slug: "bistro-norte" }) },
    );
    expect(patchRes.status).toBe(200);

    const qrRes = await getQrPoster(
      new Request("http://localhost:3010/api/qr/bistro-norte"),
      { params: Promise.resolve({ slug: "bistro-norte" }) },
    );
    expect(qrRes.status).toBe(200);
    expect(qrRes.headers.get("content-type")).toContain("image/svg+xml");
    const svg = await qrRes.text();
    expect(svg).toContain("Bistró Norte Cocina");
    expect(svg).toContain("#ec4899");

    const campRes = await postCampaign(
      new Request("http://localhost:3010/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessSlug: "bistro-norte",
          customerName: "Diana",
          customerPhone: "+52 55 8899 7766",
          channel: "whatsapp",
        }),
      }),
    );
    expect(campRes.status).toBe(201);
    const campBody = (await campRes.json()) as {
      whatsappUrl: string;
      reviewPageUrl: string;
    };
    expect(campBody.whatsappUrl).toContain("https://wa.me/525588997766");
    expect(campBody.reviewPageUrl).toContain("/r/bistro-norte");

    const listRes = await getFeedback(
      new Request(
        "http://localhost:3010/api/feedback?businessSlug=cafe-bruma&status=open",
      ),
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { entries: unknown[] };
    expect(listBody.entries).toHaveLength(2);
  });
});
