"use client";

import type { Business } from "@/db/schema";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquareHeart,
  ShieldCheck,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

interface PublicRatingCardProps {
  business: Business;
}

const RATING_LABELS: Record<number, string> = {
  1: "Muy mala experiencia",
  2: "Puede mejorar mucho",
  3: "Experiencia regular",
  4: "¡Muy buena visita!",
  5: "¡Excelente! 100% recomendado",
};

export function PublicRatingCard({ business }: PublicRatingCardProps) {
  const [selectedRating, setSelectedRating] = useState<number | null>(null);
  const [hoveredRating, setHoveredRating] = useState<number | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [positiveLogged, setPositiveLogged] = useState(false);

  // Private ticket form state (1-3★)
  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [ticketSubmitted, setTicketSubmitted] = useState<{
    id: string;
    rating: number;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const reviewPrompt = `Excelente visita en ${business.name}. Muy buena atención, calidad impecable y ambiente súper agradable. ¡Totalmente recomendado!`;

  const displayRating = hoveredRating ?? selectedRating ?? 0;
  const isPositive = selectedRating !== null && selectedRating >= 4;
  const isNegative = selectedRating !== null && selectedRating <= 3;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(reviewPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRecordPositiveClick = async () => {
    if (positiveLogged || !selectedRating || selectedRating < 4) return;
    setPositiveLogged(true);
    try {
      await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessSlug: business.slug,
          rating: selectedRating,
          customerName: "Cliente verificado (QR)",
          comment: "Redirigido a Google Maps Review",
          channel: "qr",
        }),
        keepalive: true,
      });
    } catch {
      // best-effort telemetry on outbound link
    }
  };

  const handleSubmitPrivateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRating || selectedRating > 3) return;
    setSubmitting(true);
    setFormError(null);

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessSlug: business.slug,
          rating: selectedRating,
          customerName: customerName.trim() || "Cliente anónimo",
          customerContact: customerContact.trim() || null,
          comment: comment.trim(),
          channel: "qr",
        }),
      });
      const data = (await res.json()) as {
        entry?: { id: string; rating: number };
        detail?: string;
      };
      if (!res.ok || !data.entry) {
        setFormError(
          data.detail ?? "No pudimos enviar tu mensaje. Intenta nuevamente.",
        );
      } else {
        setTicketSubmitted({ id: data.entry.id, rating: data.entry.rating });
      }
    } catch {
      setFormError("Error de red temporal. Intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 py-10 dark:bg-[#09090b]">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
        {/* Branded Accent Header */}
        <div
          className="px-6 py-7 text-center text-white"
          style={{
            background: `linear-gradient(135deg, ${business.accentColor} 0%, #0f172a 100%)`,
          }}
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/85">
            {business.category}
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight">
            {business.name}
          </h1>
          <p className="mt-1 text-xs text-white/85">
            ¿Cómo estuvo tu visita hoy? Toma menos de 15 segundos.
          </p>
        </div>

        <div className="p-6">
          {ticketSubmitted ? (
            <div className="space-y-4 py-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h2 className="text-lg font-bold">
                ¡Gracias por avisarnos directamente!
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Hemos abierto el ticket privado{" "}
                <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                  {ticketSubmitted.id}
                </span>{" "}
                para que gerencia de <strong>{business.name}</strong> te atienda
                cuanto antes.
              </p>
              <div className="pt-2">
                <Link
                  href="/demo"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Ver en la bandeja del dashboard
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* 1–5 Star Selector */}
              <div className="text-center">
                <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  Toca las estrellas para calificar
                </p>
                <div
                  className="mt-4 flex items-center justify-center gap-2"
                  aria-label="Calificación de 1 a 5 estrellas"
                >
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= displayRating;
                    return (
                      <button
                        key={star}
                        type="button"
                        aria-pressed={selectedRating === star}
                        aria-label={`${star} estrellas`}
                        onMouseEnter={() => setHoveredRating(star)}
                        onMouseLeave={() => setHoveredRating(null)}
                        onClick={() => {
                          setSelectedRating(star);
                          setPositiveLogged(false);
                          setFormError(null);
                        }}
                        className="rounded-xl p-1.5 transition-transform hover:scale-110 focus:outline-none"
                      >
                        <Star
                          className={`h-10 w-10 transition-colors ${
                            active
                              ? "fill-amber-400 text-amber-400"
                              : "text-zinc-300 dark:text-zinc-700"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 h-5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {displayRating > 0 ? RATING_LABELS[displayRating] : ""}
                </p>
              </div>

              {/* 4–5★ Flow: Google Maps Review CTA + Copyable Review Prompt */}
              {isPositive ? (
                <div className="mt-6 space-y-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                  <div className="flex items-start gap-3">
                    <MessageSquareHeart className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                    <div>
                      <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        ¡Qué alegría que hayas disfrutado!
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                        Compartir tu reseña en Google ayuda muchísimo a nuestro
                        equipo local. Puedes copiar esta idea o escribir la
                        tuya:
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                    <p className="text-xs italic leading-relaxed text-zinc-700 dark:text-zinc-300">
                      “{reviewPrompt}”
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyPrompt}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    >
                      {copiedPrompt ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {copiedPrompt ? "¡Texto copiado!" : "Copiar sugerencia"}
                    </button>
                  </div>

                  <a
                    href={business.googleReviewUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={handleRecordPositiveClick}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-md transition hover:opacity-90"
                    style={{ backgroundColor: business.accentColor }}
                  >
                    Publicar reseña en Google Maps
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              ) : null}

              {/* 1–3★ Flow: Private Resolution Form */}
              {isNegative ? (
                <form
                  onSubmit={handleSubmitPrivateTicket}
                  className="mt-6 space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4"
                >
                  <div>
                    <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      Sentimos que no haya sido perfecto
                    </h2>
                    <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                      Cuéntanos qué pasó y gerencia te responderá en privado hoy
                      mismo para compensártelo.
                    </p>
                  </div>

                  <label className="block text-xs">
                    <span className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      Tu nombre
                    </span>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ej. Luis Martínez"
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                    />
                  </label>

                  <label className="block text-xs">
                    <span className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      WhatsApp o correo (opcional para seguimiento)
                    </span>
                    <input
                      type="text"
                      value={customerContact}
                      onChange={(e) => setCustomerContact(e.target.value)}
                      placeholder="+52 55 1234 5678"
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                    />
                  </label>

                  <label className="block text-xs">
                    <span className="mb-1 block font-medium text-zinc-700 dark:text-zinc-300">
                      ¿Qué podemos mejorar?
                    </span>
                    <textarea
                      required
                      rows={3}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Cuéntanos brevemente qué sucedió..."
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                    />
                  </label>

                  {formError ? (
                    <p className="text-xs font-medium text-rose-500">
                      {formError}
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-amber-500 dark:text-zinc-950 dark:hover:bg-amber-400"
                  >
                    {submitting
                      ? "Enviando a gerencia..."
                      : "Enviar mensaje privado a gerencia"}
                  </button>
                </form>
              ) : null}
            </>
          )}
        </div>

        {/* Ethical Transparency Footer */}
        <div className="border-t border-zinc-100 bg-zinc-50/70 px-6 py-3.5 text-center dark:border-zinc-800/80 dark:bg-zinc-900/40">
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            ReviewGuard Local ·{" "}
            <a
              href={business.googleReviewUrl}
              target="_blank"
              rel="noreferrer"
              className="underline decoration-zinc-400 underline-offset-2 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              Ir directo a Google Maps
            </a>
          </p>
        </div>
      </div>

      <Link
        href="/demo"
        className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Volver al Dashboard Demo
      </Link>
    </div>
  );
}
