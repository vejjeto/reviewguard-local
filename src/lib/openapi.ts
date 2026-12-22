import {
  createBusinessSchema,
  createCampaignSchema,
  createFeedbackSchema,
  resolveFeedbackSchema,
  updateBusinessSchema,
} from "@/core/validation";
import { type ZodTypeAny, z } from "zod";

interface OpenApiRouteDef {
  path: string;
  method: "get" | "post" | "put" | "patch" | "delete";
  tag: string;
  summary: string;
  requestSchema?: ZodTypeAny;
  responseDescription: string;
}

function zodToJsonSchema(schema: ZodTypeAny): {
  schema: Record<string, unknown>;
  optional: boolean;
} {
  let current: ZodTypeAny = schema;
  let optional = false;
  let nullable = false;

  while (
    current instanceof z.ZodOptional ||
    current instanceof z.ZodNullable ||
    current instanceof z.ZodDefault ||
    current instanceof z.ZodEffects
  ) {
    if (current instanceof z.ZodOptional) {
      optional = true;
      current = current.unwrap();
    } else if (current instanceof z.ZodNullable) {
      nullable = true;
      current = current.unwrap();
    } else if (current instanceof z.ZodDefault) {
      optional = true;
      current = current._def.innerType;
    } else if (current instanceof z.ZodEffects) {
      current = current._def.schema;
    }
  }

  let json: Record<string, unknown>;
  if (current instanceof z.ZodString) {
    json = { type: "string" };
    for (const check of current._def.checks) {
      if (check.kind === "url") json.format = "uri";
      if (check.kind === "min") json.minLength = check.value;
      if (check.kind === "max") json.maxLength = check.value;
    }
  } else if (current instanceof z.ZodNumber) {
    json = { type: current.isInt ? "integer" : "number" };
    for (const check of current._def.checks) {
      if (check.kind === "min") json.minimum = check.value;
      if (check.kind === "max") json.maximum = check.value;
    }
  } else if (current instanceof z.ZodBoolean) {
    json = { type: "boolean" };
  } else if (current instanceof z.ZodEnum) {
    json = { type: "string", enum: [...current.options] };
  } else if (current instanceof z.ZodObject) {
    const shape = current.shape as Record<string, ZodTypeAny>;
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const [key, fieldSchema] of Object.entries(shape)) {
      const converted = zodToJsonSchema(fieldSchema);
      properties[key] = converted.schema;
      if (!converted.optional) {
        required.push(key);
      }
    }
    json = {
      type: "object",
      properties,
      ...(required.length > 0 ? { required } : {}),
    };
  } else {
    json = { type: "object" };
  }

  if (nullable && typeof json.type === "string") {
    json = { ...json, type: [json.type, "null"] };
  }

  return { schema: json, optional };
}

export function buildOpenApiSpec(options: {
  title: string;
  version: string;
  description: string;
  serverUrl: string;
  routes: OpenApiRouteDef[];
}): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};

  for (const route of options.routes) {
    const pathEntry = paths[route.path] ?? {};
    paths[route.path] = pathEntry;
    const operation: Record<string, unknown> = {
      tags: [route.tag],
      summary: route.summary,
      responses: {
        "200": { description: route.responseDescription },
        "400": { description: "RFC 7807 Problem Details validation error" },
      },
    };

    if (route.requestSchema) {
      operation.requestBody = {
        required: true,
        content: {
          "application/json": {
            schema: zodToJsonSchema(route.requestSchema).schema,
          },
        },
      };
    }

    pathEntry[route.method] = operation;
  }

  return {
    openapi: "3.1.0",
    info: {
      title: options.title,
      version: options.version,
      description: options.description,
    },
    servers: [{ url: options.serverUrl }],
    paths,
  };
}

export function getReviewGuardOpenApiSpec(
  serverUrl = "http://localhost:3010",
): Record<string, unknown> {
  return buildOpenApiSpec({
    title: "ReviewGuard Local API",
    version: "2.0.0",
    description:
      "Local Google Review Autopilot, Ethical Feedback Smart Router (4-5★ Google CTA / 1-3★ Private Ticket Inbox), Printable QR Counter Posters, WhatsApp Campaign Links, and Prometheus Metrics.",
    serverUrl,
    routes: [
      {
        path: "/api/businesses",
        method: "get",
        tag: "Businesses",
        summary: "List all configured local businesses and summary counts",
        responseDescription: "Businesses array",
      },
      {
        path: "/api/businesses",
        method: "post",
        tag: "Businesses",
        summary: "Register a new white-label local business",
        requestSchema: createBusinessSchema,
        responseDescription: "Created business record",
      },
      {
        path: "/api/businesses/{slug}",
        method: "patch",
        tag: "Businesses",
        summary:
          "Update white-label branding (name, accentColor, googleReviewUrl, whatsappNumber)",
        requestSchema: updateBusinessSchema,
        responseDescription: "Updated business record",
      },
      {
        path: "/api/feedback",
        method: "get",
        tag: "Feedback",
        summary:
          "List feedback entries and private resolution tickets with optional filters",
        responseDescription: "Feedback entries list",
      },
      {
        path: "/api/feedback",
        method: "post",
        tag: "Feedback",
        summary:
          "Submit customer rating (1-5★), apply ethical smart routing, and persist entry (rate-limited)",
        requestSchema: createFeedbackSchema,
        responseDescription: "Persisted feedback entry and routing decision",
      },
      {
        path: "/api/feedback/{id}/resolve",
        method: "post",
        tag: "Feedback",
        summary:
          "Mark an open private ticket as resolved with an internal resolution note",
        requestSchema: resolveFeedbackSchema,
        responseDescription: "Resolved feedback ticket",
      },
      {
        path: "/api/analytics",
        method: "get",
        tag: "Analytics",
        summary:
          "Compute NPS, average rating, Google conversion rate, open/resolved tickets, and 14-day trend",
        responseDescription: "Analytics metrics and daily time-series",
      },
      {
        path: "/api/qr/{slug}",
        method: "get",
        tag: "QR Posters",
        summary:
          "Generate a branded printable QR counter card SVG for a business",
        responseDescription: "image/svg+xml printable poster",
      },
      {
        path: "/api/campaigns",
        method: "post",
        tag: "Campaigns",
        summary:
          "Log a review request campaign and generate a ready-to-open WhatsApp wa.me URL",
        requestSchema: createCampaignSchema,
        responseDescription: "Logged campaign and WhatsApp link",
      },
      {
        path: "/api/health",
        method: "get",
        tag: "Observability",
        summary: "Liveness probe with SQLite latency in ms",
        responseDescription: "Service health payload",
      },
      {
        path: "/api/ready",
        method: "get",
        tag: "Observability",
        summary: "Readiness probe verifying schema and seed availability",
        responseDescription: "Readiness status payload",
      },
      {
        path: "/api/metrics",
        method: "get",
        tag: "Observability",
        summary: "Prometheus text exposition metrics (reviewguard_* gauges)",
        responseDescription: "text/plain Prometheus metrics",
      },
    ],
  });
}

export function renderOpenApiDocsHtml(options: {
  title: string;
  specUrl: string;
  spec: Record<string, unknown>;
}): string {
  const safeTitle = options.title
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const specJson = JSON.stringify(options.spec).replaceAll("</", "<\\/");

  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle} — OpenAPI 3.1.0</title>
  <style>
    body { margin:0; background:#09090b; color:#e4e4e7; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
    .wrap { max-width:920px; margin:32px auto; padding:24px; }
    h1 { font-size:24px; margin:0 0 8px; }
    p.desc { color:#a1a1aa; margin:0 0 24px; line-height:1.5; }
    .card { background:#18181b; border:1px solid #27272a; border-radius:12px; padding:14px 16px; margin-bottom:10px; }
    .badge { display:inline-block; font-family:ui-monospace,monospace; font-size:11px; font-weight:700; padding:3px 8px; border-radius:6px; background:#10b981; color:#022c22; margin-right:10px; text-transform:uppercase; }
    .badge.post { background:#6366f1; color:#ffffff; }
    .badge.patch { background:#f59e0b; color:#1c1917; }
    code { font-family:ui-monospace,monospace; color:#34d399; font-size:13px; }
    .summary { color:#d4d4d8; font-size:13px; margin:8px 0 0; }
    .links { margin-bottom:20px; font-size:13px; }
    .links a { color:#34d399; text-decoration:none; margin-right:16px; }
  </style>
</head>
<body>
  <div id="docs-root" class="wrap">
    <h1>${safeTitle} · OpenAPI 3.1.0</h1>
    <div class="links">
      <a href="${options.specUrl}">Download OpenAPI JSON</a>
      <a href="/demo">Open Interactive Demo</a>
    </div>
    <div id="routes"></div>
  </div>
  <script>
    (function () {
      var spec = ${specJson};
      var host = document.getElementById("routes");
      if (!host) return;
      var html = '<p class="desc">' + (spec.info && spec.info.description ? spec.info.description : "") + '</p>';
      Object.entries(spec.paths || {}).forEach(function (entry) {
        var path = entry[0], methods = entry[1];
        Object.entries(methods).forEach(function (m) {
          var method = m[0].toLowerCase();
          var op = m[1];
          html += '<div class="card"><span class="badge ' + method + '">' + method + '</span><code>' + path + '</code><p class="summary">' + (op.summary || "") + '</p></div>';
        });
      });
      host.innerHTML = html;
    })();
  </script>
</body>
</html>`;
}
