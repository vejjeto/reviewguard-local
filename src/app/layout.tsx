import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title:
    "ReviewGuard Local — Google Review Autopilot & Ethical Feedback Filter",
  description:
    "Piloto automático de reseñas Google para negocios locales: enrutamiento ético 4–5★, bandeja de resolución privada 1–3★, pósters QR imprimibles y solicitudes por WhatsApp.",
};

const THEME_INIT_SCRIPT = `
(function () {
  try {
    var stored = localStorage.getItem("rg-theme");
    var isLight = stored === "light";
    document.documentElement.classList.toggle("dark", !isLight);
  } catch (e) {
    document.documentElement.classList.add("dark");
  }
})();
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className="dark" suppressHydrationWarning>
      <head>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: zero-FOUC theme initialization script with static literal string
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
      </head>
      <body className="min-h-screen bg-zinc-50 text-zinc-900 antialiased selection:bg-emerald-500/20 selection:text-emerald-600 dark:bg-[#09090b] dark:text-zinc-100 dark:selection:text-emerald-300">
        {children}
      </body>
    </html>
  );
}
