import { getRequestId } from "@/lib/logger";
import {
  getReviewGuardOpenApiSpec,
  renderOpenApiDocsHtml,
} from "@/lib/openapi";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    new URL(request.url).origin ||
    "http://localhost:3010";
  const spec = getReviewGuardOpenApiSpec(origin);
  const html = renderOpenApiDocsHtml({
    title: "ReviewGuard Local API",
    specUrl: "/api/openapi.json",
    spec,
  });

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "x-request-id": requestId,
    },
  });
}
