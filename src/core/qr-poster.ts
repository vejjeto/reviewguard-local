import QRCode from "qrcode";
import { isValidHexColor } from "./routing";

export interface QrPosterOptions {
  businessName: string;
  slug: string;
  accentColor: string;
  targetUrl: string;
  category?: string;
}

export function escapeXml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function extractSvgInner(rawSvg: string): { viewBox: string; inner: string } {
  const viewBoxMatch = rawSvg.match(/viewBox="([^"]+)"/);
  const viewBox = viewBoxMatch?.[1] ?? "0 0 33 33";
  const inner = rawSvg
    .replace(/^[\s\S]*?<svg[^>]*>/i, "")
    .replace(/<\/svg>\s*$/i, "")
    .trim();
  return { viewBox, inner };
}

/**
 * Generates a print-ready 600x840 branded counter card SVG embedding a real QR code.
 */
export async function generateQrPosterSvg(
  options: QrPosterOptions,
): Promise<string> {
  const accent = isValidHexColor(options.accentColor)
    ? options.accentColor
    : "#10b981";
  const safeName = escapeXml(options.businessName.trim().slice(0, 42));
  const safeCategory = escapeXml(
    (options.category ?? "Experiencias Verificadas")
      .trim()
      .slice(0, 44)
      .toUpperCase(),
  );
  const safeUrlLabel = escapeXml(
    options.targetUrl.replace(/^https?:\/\//, "").slice(0, 52),
  );

  const rawQrSvg = await QRCode.toString(options.targetUrl, {
    type: "svg",
    margin: 1,
    errorCorrectionLevel: "M",
    color: {
      dark: "#09090b",
      light: "#ffffff",
    },
  });

  const qr = extractSvgInner(rawQrSvg);

  const stars = [0, 1, 2, 3, 4]
    .map((idx) => {
      const x = 198 + idx * 44;
      return `<path d="M${x} 214l5.2 10.6 11.7 1.7-8.5 8.2 2 11.6-10.4-5.5-10.4 5.5 2-11.6-8.5-8.2 11.7-1.7z" fill="#f59e0b"/>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="840" viewBox="0 0 600 840" role="img" aria-label="QR Counter Poster for ${safeName}">
  <defs>
    <linearGradient id="rg-header" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${accent}"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <filter id="rg-shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#020617" flood-opacity="0.16"/>
    </filter>
  </defs>

  <rect width="600" height="840" rx="32" fill="#ffffff"/>
  <rect x="16" y="16" width="568" height="808" rx="26" fill="#f8fafc" stroke="#e2e8f0" stroke-width="2"/>

  <!-- Branded Header -->
  <path d="M16 42a26 26 0 0 1 26-26h516a26 26 0 0 1 26 26v142H16z" fill="url(#rg-header)"/>
  <text x="300" y="72" text-anchor="middle" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="13" font-weight="700" letter-spacing="2.4" fill="#ffffff" fill-opacity="0.88">${safeCategory}</text>
  <text x="300" y="122" text-anchor="middle" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="30" font-weight="800" fill="#ffffff">${safeName}</text>
  <text x="300" y="156" text-anchor="middle" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="15" font-weight="500" fill="#ffffff" fill-opacity="0.92">Tu opinión nos ayuda a mejorar cada día</text>

  <!-- 5-Star Accent Row -->
  ${stars}

  <!-- Main CTA -->
  <text x="300" y="294" text-anchor="middle" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="24" font-weight="800" fill="#0f172a">Escanea y califica tu visita</text>
  <text x="300" y="322" text-anchor="middle" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="14" font-weight="500" fill="#475569">Toma menos de 15 segundos desde tu cámara</text>

  <!-- Printable QR Frame -->
  <rect x="136" y="352" width="328" height="328" rx="24" fill="#ffffff" stroke="${accent}" stroke-width="4" filter="url(#rg-shadow)"/>
  <svg x="160" y="376" width="280" height="280" viewBox="${qr.viewBox}">
    ${qr.inner}
  </svg>

  <!-- Footer Pill -->
  <rect x="96" y="710" width="408" height="44" rx="22" fill="#0f172a"/>
  <text x="300" y="737" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="13" font-weight="600" fill="#f8fafc">${safeUrlLabel}</text>

  <text x="300" y="792" text-anchor="middle" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="12" font-weight="600" fill="#64748b">Powered by ReviewGuard Local · Ethical Feedback Autopilot</text>
</svg>`;
}
