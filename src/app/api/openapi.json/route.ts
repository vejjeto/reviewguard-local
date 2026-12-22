import { getRequestId } from "@/lib/logger";
import { getReviewGuardOpenApiSpec } from "@/lib/openapi";
import { jsonResponse } from "@/lib/problem-details";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    new URL(request.url).origin ||
    "http://localhost:3010";
  const spec = getReviewGuardOpenApiSpec(origin);
  return jsonResponse(spec, { requestId });
}
