"use client";

import type { AnalyticsSummary } from "@/core/routing";
import type { Business } from "@/db/schema";
import { COPY, type Lang } from "@/lib/i18n";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  MessageSquare,
  Moon,
  Palette,
  QrCode,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface FeedbackListItem {
  id: string;
  businessId: string;
  businessName: string;
  businessSlug: string;
  rating: number;
  customerName: string;
  customerContact: string | null;
  comment: string;
  channel: string;
  routeOutcome: string;
  ticketStatus: string;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

interface ReviewGuardDashboardProps {
  initialBusinesses: Business[];
  initialEntries: FeedbackListItem[];
  initialAnalytics: AnalyticsSummary;
  initialCampaignsSent: number;
}

const ACCENT_PRESETS = [
  "#10b981",
  "#6366f1",
  "#0ea5e9",
  "#f59e0b",
  "#ec4899",
  "#14b8a6",
];

type InboxTab = "open" | "resolved" | "positive" | "all";

export function ReviewGuardDashboard({
  initialBusinesses,
  initialEntries,
  initialAnalytics,
  initialCampaignsSent,
}: ReviewGuardDashboardProps) {
  const [lang, setLang] = useState<Lang>("es");
  const [isDark, setIsDark] = useState(true);
  const [businesses, setBusinesses] = useState<Business[]>(initialBusinesses);
  const [selectedSlug, setSelectedSlug] = useState<string>(
    initialBusinesses[0]?.slug ?? "cafe-bruma",
  );
  const [scopeAll, setScopeAll] = useState<boolean>(false);
  const [entries, setEntries] = useState<FeedbackListItem[]>(initialEntries);
  const [analytics, setAnalytics] =
    useState<AnalyticsSummary>(initialAnalytics);
  const [campaignsSent, setCampaignsSent] =
    useState<number>(initialCampaignsSent);

  const [inboxTab, setInboxTab] = useState<InboxTab>("open");
  const [resolveNotes, setResolveNotes] = useState<Record<string, string>>({});
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // QR poster cache buster + copy state
  const [qrVersion, setQrVersion] = useState<number>(1);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // WhatsApp campaign state
  const [waCustomerName, setWaCustomerName] = useState("");
  const [waCustomerPhone, setWaCustomerPhone] = useState("+5255");
  const [waGenerating, setWaGenerating] = useState(false);
  const [generatedWaUrl, setGeneratedWaUrl] = useState<string | null>(null);
  const [waError, setWaError] = useState<string | null>(null);

  // White-label branding editor state
  const activeBusiness =
    businesses.find((b) => b.slug === selectedSlug) ?? businesses[0];
  const [brandName, setBrandName] = useState(activeBusiness?.name ?? "");
  const [brandAccent, setBrandAccent] = useState(
    activeBusiness?.accentColor ?? "#10b981",
  );
  const [brandGoogleUrl, setBrandGoogleUrl] = useState(
    activeBusiness?.googleReviewUrl ?? "",
  );
  const [brandWhatsapp, setBrandWhatsapp] = useState(
    activeBusiness?.whatsappNumber ?? "",
  );
  const [savingBrand, setSavingBrand] = useState(false);
  const [brandError, setBrandError] = useState<string | null>(null);

  const t = COPY[lang];

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  useEffect(() => {
    if (!activeBusiness) return;
    setBrandName(activeBusiness.name);
    setBrandAccent(activeBusiness.accentColor);
    setBrandGoogleUrl(activeBusiness.googleReviewUrl);
    setBrandWhatsapp(activeBusiness.whatsappNumber);
    setGeneratedWaUrl(null);
    setBrandError(null);
  }, [activeBusiness]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3500);
  }, []);

  const refreshData = useCallback(
    async (slugOverride?: string, allOverride?: boolean) => {
      const useAll = allOverride ?? scopeAll;
      const slug = slugOverride ?? selectedSlug;
      const query = useAll ? "" : `?businessSlug=${encodeURIComponent(slug)}`;

      const [bizRes, fbRes, anRes] = await Promise.all([
        fetch("/api/businesses", { cache: "no-store" }),
        fetch(`/api/feedback${query}`, { cache: "no-store" }),
        fetch(`/api/analytics${query}`, { cache: "no-store" }),
      ]);

      if (bizRes.ok) {
        const bizData = (await bizRes.json()) as { businesses: Business[] };
        setBusinesses(bizData.businesses);
      }
      if (fbRes.ok) {
        const fbData = (await fbRes.json()) as { entries: FeedbackListItem[] };
        setEntries(fbData.entries);
      }
      if (anRes.ok) {
        const anData = (await anRes.json()) as {
          analytics: AnalyticsSummary;
          campaignsSent: number;
        };
        setAnalytics(anData.analytics);
        setCampaignsSent(anData.campaignsSent);
      }
    },
    [scopeAll, selectedSlug],
  );

  const handleToggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem("rg-theme", nextDark ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  };

  const handleBusinessChange = async (value: string) => {
    if (value === "__all__") {
      setScopeAll(true);
      await refreshData(selectedSlug, true);
    } else {
      setScopeAll(false);
      setSelectedSlug(value);
      await refreshData(value, false);
    }
  };

  const handleResolveTicket = async (entryId: string) => {
    setResolvingId(entryId);
    const note = (resolveNotes[entryId] ?? "").trim() || t.defaultResolveNote;
    try {
      const res = await fetch(`/api/feedback/${entryId}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolutionNote: note }),
      });
      if (res.ok) {
        setResolveNotes((prev) => {
          const next = { ...prev };
          delete next[entryId];
          return next;
        });
        await refreshData();
        showToast(t.ticketResolvedMsg);
      }
    } finally {
      setResolvingId(null);
    }
  };

  const handleGenerateWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness) return;
    setWaGenerating(true);
    setWaError(null);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessSlug: activeBusiness.slug,
          customerName: waCustomerName.trim() || "Cliente",
          customerPhone: waCustomerPhone.trim(),
          channel: "whatsapp",
          lang,
        }),
      });
      const data = (await res.json()) as {
        whatsappUrl?: string;
        detail?: string;
      };
      if (!res.ok) {
        setWaError(data.detail ?? "Error generating link");
      } else if (data.whatsappUrl) {
        setGeneratedWaUrl(data.whatsappUrl);
        setCampaignsSent((c) => c + 1);
      }
    } finally {
      setWaGenerating(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness) return;
    setSavingBrand(true);
    setBrandError(null);
    try {
      const res = await fetch(`/api/businesses/${activeBusiness.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: brandName.trim(),
          accentColor: brandAccent.trim(),
          googleReviewUrl: brandGoogleUrl.trim(),
          whatsappNumber: brandWhatsapp.trim(),
        }),
      });
      const data = (await res.json()) as {
        business?: Business;
        detail?: string;
      };
      if (!res.ok) {
        setBrandError(data.detail ?? "Error saving branding");
      } else if (data.business) {
        const updated = data.business;
        setBusinesses((prev) =>
          prev.map((b) => (b.id === updated.id ? updated : b)),
        );
        setQrVersion((v) => v + 1);
        showToast(t.savedMsg);
      }
    } finally {
      setSavingBrand(false);
    }
  };

  const handleCopyPublicLink = async () => {
    if (!activeBusiness) return;
    const url = `${window.location.origin}/r/${activeBusiness.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // fallback noop
    }
  };

  const filteredEntries = entries.filter((entry) => {
    if (inboxTab === "open") return entry.ticketStatus === "open";
    if (inboxTab === "resolved") return entry.ticketStatus === "resolved";
    if (inboxTab === "positive")
      return entry.routeOutcome === "google_redirect";
    return true;
  });

  const activeSlug = activeBusiness?.slug ?? "cafe-bruma";
  const accentColor = activeBusiness?.accentColor ?? "#10b981";
  const qrPreviewSrc = `/api/qr/${activeSlug}?v=${qrVersion}`;

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-[#09090b] dark:text-zinc-100">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#09090b]/85">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm"
              style={{ backgroundColor: accentColor }}
            >
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight sm:text-base">
                  ReviewGuard Local
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <span className="status-live-dot rounded-full bg-emerald-500" />
                  LIVE
                </span>
              </div>
              <p className="hidden text-xs text-zinc-500 dark:text-zinc-400 sm:block">
                {t.brandSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Selector de negocio"
              value={scopeAll ? "__all__" : activeSlug}
              onChange={(e) => handleBusinessChange(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-sm focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            >
              <option value="__all__">{t.allBusinesses}</option>
              {businesses.map((b) => (
                <option key={b.id} value={b.slug}>
                  {b.name}
                </option>
              ))}
            </select>

            <Link
              href={`/r/${activeSlug}`}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-90"
              style={{ backgroundColor: accentColor }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {t.testPublicPage}
            </Link>

            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {t.apiDocs}
              <ExternalLink className="h-3 w-3" />
            </a>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === "es" ? "en" : "es"))}
              aria-label="Cambiar idioma"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Globe className="h-3.5 w-3.5" />
              {lang.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Cambiar tema claro u oscuro"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {isDark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {toast ? (
        <output className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-emerald-300 shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          {toast}
        </output>
      ) : null}

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* 4 KPI Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t.kpiNps}
              </span>
              <TrendingUp className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums">
              {analytics.nps >= 0 ? `+${analytics.nps}` : analytics.nps}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {t.kpiNpsSub(analytics.promoters, analytics.detractors)}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t.kpiAvg}
              </span>
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums">
              {analytics.avgRating.toFixed(2)}{" "}
              <span className="text-base font-medium text-zinc-400">/ 5</span>
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {t.kpiAvgSub(analytics.totalFeedback)}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t.kpiGoogle}
              </span>
              <CheckCircle2 className="h-4 w-4 text-sky-500" />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums">
              {analytics.googleRedirects}
            </p>
            <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
              {t.kpiGoogleSub(analytics.googleConversionRate)}
            </p>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t.kpiOpen}
              </span>
              <AlertCircle
                className={`h-4 w-4 ${
                  analytics.openTickets > 0
                    ? "text-amber-500"
                    : "text-emerald-500"
                }`}
              />
            </div>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums">
              {analytics.openTickets}
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {t.kpiOpenSub(analytics.resolvedTickets)}
            </p>
          </div>
        </section>

        {/* 14-Day Recharts Trend */}
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">{t.trendTitle}</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {t.trendSubtitle}
              </p>
            </div>
            <span className="rounded-full bg-zinc-100 px-2.5 py-1 font-mono text-[11px] text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
              {scopeAll ? t.allBusinesses : activeBusiness?.name}
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.series}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isDark ? "#27272a" : "#e4e4e7"}
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: isDark ? "#a1a1aa" : "#52525b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: isDark ? "#a1a1aa" : "#52525b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? "#18181b" : "#ffffff",
                    borderColor: isDark ? "#27272a" : "#e4e4e7",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  dataKey="googleRedirects"
                  name={t.legendGoogle}
                  fill={accentColor}
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="privateTickets"
                  name={t.legendPrivate}
                  fill="#f59e0b"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Main 2-Column Workspace */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Private Ticket Inbox */}
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4 dark:border-zinc-800/80">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <MessageSquare className="h-4 w-4 text-amber-500" />
                    {t.inboxTitle}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t.inboxSubtitle}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
                  {(
                    [
                      ["open", t.tabOpen],
                      ["resolved", t.tabResolved],
                      ["positive", t.tabPositive],
                      ["all", t.tabAll],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setInboxTab(key)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        inboxTab === key
                          ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                          : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {filteredEntries.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-zinc-200 py-10 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    {t.emptyInbox}
                  </p>
                ) : (
                  filteredEntries.map((entry) => (
                    <article
                      key={entry.id}
                      className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold">
                              {entry.customerName}
                            </span>
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                              {entry.rating}★
                            </span>
                            <span className="rounded-md bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                              {entry.channel}
                            </span>
                            {scopeAll ? (
                              <span className="text-xs text-zinc-500">
                                · {entry.businessName}
                              </span>
                            ) : null}
                          </div>
                          {entry.customerContact ? (
                            <p className="mt-0.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                              {entry.customerContact}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-2">
                          {entry.ticketStatus === "open" ? (
                            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                              {t.openBadge}
                            </span>
                          ) : entry.ticketStatus === "resolved" ? (
                            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              {t.resolvedBadge}
                            </span>
                          ) : (
                            <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                              {t.googleBadge}
                            </span>
                          )}
                          <time className="text-[11px] text-zinc-500">
                            {entry.createdAt.slice(0, 10)}
                          </time>
                        </div>
                      </div>

                      {entry.comment ? (
                        <p className="mt-2.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                          “{entry.comment}”
                        </p>
                      ) : null}

                      {entry.ticketStatus === "resolved" &&
                      entry.resolutionNote ? (
                        <div className="mt-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                          <span className="font-semibold">✓ </span>
                          {entry.resolutionNote}
                        </div>
                      ) : null}

                      {entry.ticketStatus === "open" ? (
                        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={resolveNotes[entry.id] ?? ""}
                            onChange={(e) =>
                              setResolveNotes((prev) => ({
                                ...prev,
                                [entry.id]: e.target.value,
                              }))
                            }
                            placeholder={t.resolvePlaceholder}
                            className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                          />
                          <button
                            type="button"
                            disabled={resolvingId === entry.id}
                            onClick={() => handleResolveTicket(entry.id)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {resolvingId === entry.id
                              ? t.resolving
                              : t.resolveBtn}
                          </button>
                        </div>
                      ) : null}
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right Column: QR Poster, WhatsApp Generator & White-Label Branding */}
          <div className="space-y-6 lg:col-span-5">
            {/* Printable QR Counter Poster */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <QrCode className="h-4 w-4 text-emerald-500" />
                    {t.qrTitle}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t.qrSubtitle}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col items-center rounded-xl border border-zinc-200 bg-zinc-100/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                <img
                  src={qrPreviewSrc}
                  alt={`QR Poster ${activeBusiness?.name ?? activeSlug}`}
                  className="h-72 w-auto rounded-xl shadow-md"
                />
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={`/api/qr/${activeSlug}?download=1&v=${qrVersion}`}
                  download={`reviewguard-${activeSlug}-poster.svg`}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t.downloadSvg}
                </a>
                <Link
                  href={`/r/${activeSlug}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  {t.openPublic}
                  {activeSlug}
                </Link>
                <button
                  type="button"
                  onClick={handleCopyPublicLink}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedLink ? t.copied : t.copyLink}
                </button>
              </div>
            </div>

            {/* WhatsApp Request Generator */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Send className="h-4 w-4 text-emerald-500" />
                    {t.waTitle}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t.waSubtitle}
                  </p>
                </div>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  {t.campaignsSent(campaignsSent)}
                </span>
              </div>

              <form
                onSubmit={handleGenerateWhatsApp}
                className="mt-4 space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs">
                    <span className="mb-1 block font-medium text-zinc-600 dark:text-zinc-400">
                      {t.customerNameLabel}
                    </span>
                    <input
                      type="text"
                      required
                      value={waCustomerName}
                      onChange={(e) => setWaCustomerName(e.target.value)}
                      placeholder="Ana Torres"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="mb-1 block font-medium text-zinc-600 dark:text-zinc-400">
                      {t.customerPhoneLabel}
                    </span>
                    <input
                      type="tel"
                      required
                      value={waCustomerPhone}
                      onChange={(e) => setWaCustomerPhone(e.target.value)}
                      placeholder="+525512345678"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-mono focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                    />
                  </label>
                </div>

                {waError ? (
                  <p className="text-xs text-rose-500">{waError}</p>
                ) : null}

                <button
                  type="submit"
                  disabled={waGenerating}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {waGenerating ? t.generating : t.generateWa}
                </button>
              </form>

              {generatedWaUrl ? (
                <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                  <p className="truncate font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                    {generatedWaUrl}
                  </p>
                  <a
                    href={generatedWaUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    {t.openWa}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ) : null}
            </div>

            {/* White-Label Branding Editor */}
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Palette className="h-4 w-4 text-indigo-500" />
                {t.brandTitle}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {t.brandSubtitleCard}
              </p>

              <form onSubmit={handleSaveBranding} className="mt-4 space-y-3">
                <label className="block text-xs">
                  <span className="mb-1 block font-medium text-zinc-600 dark:text-zinc-400">
                    {t.bizNameLabel}
                  </span>
                  <input
                    type="text"
                    required
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                  />
                </label>

                <div className="text-xs">
                  <span className="mb-1.5 block font-medium text-zinc-600 dark:text-zinc-400">
                    {t.accentLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Color ${hex}`}
                        onClick={() => setBrandAccent(hex)}
                        className={`h-7 w-7 rounded-full border-2 transition ${
                          brandAccent.toLowerCase() === hex
                            ? "scale-110 border-zinc-900 dark:border-white"
                            : "border-transparent"
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <input
                      type="text"
                      value={brandAccent}
                      onChange={(e) => setBrandAccent(e.target.value)}
                      className="w-24 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900"
                    />
                  </div>
                </div>

                <label className="block text-xs">
                  <span className="mb-1 block font-medium text-zinc-600 dark:text-zinc-400">
                    {t.googleUrlLabel}
                  </span>
                  <input
                    type="url"
                    required
                    value={brandGoogleUrl}
                    onChange={(e) => setBrandGoogleUrl(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block font-medium text-zinc-600 dark:text-zinc-400">
                    {t.waBizLabel}
                  </span>
                  <input
                    type="tel"
                    required
                    value={brandWhatsapp}
                    onChange={(e) => setBrandWhatsapp(e.target.value)}
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
                  />
                </label>

                {brandError ? (
                  <p className="text-xs text-rose-500">{brandError}</p>
                ) : null}

                <button
                  type="submit"
                  disabled={savingBrand}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
                  style={{ backgroundColor: brandAccent }}
                >
                  {savingBrand ? t.saving : t.saveBrand}
                </button>
              </form>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
