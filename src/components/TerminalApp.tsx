"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Briefcase,
  ChevronRight,
  FastForward,
  FileText,
  Globe,
  GraduationCap,
  Pause,
  Play,
  Search,
  StepForward,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  buyShares,
  createInitialSimulation,
  formatBaseMoney,
  getCalendarDate,
  getPortfolioSummary,
  SECTOR_LABELS,
  sellShares,
  stepTradingDay,
} from "@/engine";
import type { ClockSpeed, MacroPhase, SectorId, SimulationState } from "@/engine/types";
import { PortfolioView } from "./PortfolioView";
import { PriceChart } from "./PriceChart";
import { QuarterlyFilings } from "./QuarterlyFilings";
import { TradePanel } from "./TradePanel";

type MobileTab = "portfolio" | "market" | "desk" | "wire";
type DeskSubTab = "trade" | "filings" | "portfolio";

interface FeedEvent {
  id: string;
  day: number;
  kind: "EARNINGS" | "DIVIDEND" | "MACRO" | "BANKRUPTCY" | "SYSTEM";
  headline: string;
  ticker?: string;
}

const MACRO_LABELS: Record<MacroPhase, { label: string; tone: string }> = {
  EXPANSION: { label: "Expansion", tone: "text-gain" },
  BOOM: { label: "Boom", tone: "text-accent" },
  SLOWDOWN: { label: "Slowdown", tone: "text-warn" },
  RECESSION: { label: "Recession", tone: "text-loss" },
  RECOVERY: { label: "Recovery", tone: "text-gain" },
};

const SECTOR_PILLS: { id: "ALL" | SectorId; shortLabel: string }[] = [
  { id: "ALL", shortLabel: "All" },
  { id: "TECH", shortLabel: "Tech" },
  { id: "ENERGY", shortLabel: "Energy" },
  { id: "CONSUMER", shortLabel: "Consumer" },
  { id: "HEALTHCARE", shortLabel: "Health" },
  { id: "FINANCE", shortLabel: "Finance" },
  { id: "STARTUPS", shortLabel: "Startups" },
];

const DESK_TABS: { id: DeskSubTab; label: string }[] = [
  { id: "trade", label: "Trade & Position" },
  { id: "filings", label: "Quarterly Filings" },
  { id: "portfolio", label: "Portfolio & Ledger" },
];

// Active-play tick intervals (ms per in-game trading day):
// 1x = 12s (lively yet tests patience), 2x = 6s, 4x = 2.5s
const SPEED_INTERVAL_MS: Record<Exclude<ClockSpeed, 0>, number> = {
  1: 12_000,
  2: 6_000,
  4: 2_500,
};

export function TerminalApp() {
  const [sim, setSim] = useState<SimulationState>(() =>
    createInitialSimulation({
      seed: 20261229,
      nowTimestampMs: 1_767_000_000_000,
    })
  );
  // Keep a ref synced to latest simulation state so trade handlers & ticks
  // execute purely outside state updaters (safe under React 18 batching & StrictMode).
  const simRef = useRef<SimulationState>(sim);
  simRef.current = sim;

  const [selectedTicker, setSelectedTicker] = useState<string>("VLTG");
  const [mobileTab, setMobileTab] = useState<MobileTab>("portfolio");
  const [deskTab, setDeskTab] = useState<DeskSubTab>("trade");
  const [sectorFilter, setSectorFilter] = useState<"ALL" | SectorId>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [speed, setSpeed] = useState<ClockSpeed>(0);
  const [feed, setFeed] = useState<FeedEvent[]>([
    {
      id: "init-1",
      day: 1,
      kind: "SYSTEM",
      headline:
        "Market open. Inspect quarterly filings before buying—short-term buzz often hides balance-sheet risk.",
    },
    {
      id: "init-2",
      day: 1,
      kind: "EARNINGS",
      ticker: "VLTG",
      headline:
        "VoltGrid Storage (VLTG) enters Year 1 with +20% YoY revenue growth and 0.25x debt-to-equity.",
    },
    {
      id: "init-3",
      day: 1,
      kind: "EARNINGS",
      ticker: "HYPR",
      headline:
        "HyperNova AI Cloud (HYPR) filings flag 2.98x leverage and negative operating cash flow despite heavy buzz.",
    },
    {
      id: "init-4",
      day: 1,
      kind: "MACRO",
      headline:
        "Macro baseline: Expansion regime with 4.00% base lending rate across all 6 market sectors.",
    },
  ]);

  const advanceOneDay = useCallback(() => {
    const prev = simRef.current;
    const res = stepTradingDay(prev);
    simRef.current = res.state;
    setSim(res.state);

    const nextEvents: FeedEvent[] = [];

    if (res.macroChangedTo) {
      nextEvents.push({
        id: `macro-${res.state.currentDay}`,
        day: res.state.currentDay,
        kind: "MACRO",
        headline: `Economy shifted into ${MACRO_LABELS[res.macroChangedTo].label} (base rate ${(
          res.state.interestRateBps / 100
        ).toFixed(2)}%).`,
      });
    }

    if (res.bankruptTickers.length > 0) {
      for (const t of res.bankruptTickers) {
        const co = res.state.companies[t];
        nextEvents.push({
          id: `bk-${res.state.currentDay}-${t}`,
          day: res.state.currentDay,
          kind: "BANKRUPTCY",
          ticker: t,
          headline: `${co?.name ?? t} (${t}) filed for bankruptcy; shares wiped out.`,
        });
      }
      if (prev.clock.autoPauseOnMajorEvent) {
        setSpeed(0);
      }
    }

    if (res.dividendsPaidCents > 0) {
      nextEvents.push({
        id: `div-${res.state.currentDay}`,
        day: res.state.currentDay,
        kind: "DIVIDEND",
        headline: `Quarterly dividends credited: +${formatBaseMoney(res.dividendsPaidCents)} cash.`,
      });
    }

    if (res.earningsPublishedTickers.length > 0) {
      const cal = getCalendarDate(res.state.currentDay);
      nextEvents.push({
        id: `earn-${res.state.currentDay}`,
        day: res.state.currentDay,
        kind: "EARNINGS",
        headline: `Year ${cal.year} Q${cal.quarter} filings published for ${res.earningsPublishedTickers.length} companies.`,
      });
    }

    if (nextEvents.length > 0) {
      setFeed((curr) => [...nextEvents, ...curr].slice(0, 30));
    }
  }, []);

  useEffect(() => {
    if (speed === 0) return;
    const ms = SPEED_INTERVAL_MS[speed];
    const timer = window.setInterval(advanceOneDay, ms);
    return () => window.clearInterval(timer);
  }, [speed, advanceOneDay]);

  const summary = useMemo(() => getPortfolioSummary(sim), [sim]);
  const cal = useMemo(() => getCalendarDate(sim.currentDay), [sim.currentDay]);
  const activeCompany = sim.companies[selectedTicker] ?? sim.companies[sim.companyOrder[0]];
  const latestReport = activeCompany.quarterlyReports[activeCompany.quarterlyReports.length - 1];

  const dayChangePct =
    activeCompany.status === "ACTIVE" && activeCompany.prevDayPriceCents > 0
      ? ((activeCompany.priceCents - activeCompany.prevDayPriceCents) /
          activeCompany.prevDayPriceCents) *
        100
      : 0;

  const filteredTickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sim.companyOrder.filter((ticker) => {
      const co = sim.companies[ticker];
      if (!co) return false;
      if (sectorFilter !== "ALL" && co.sector !== sectorFilter) return false;
      if (!q) return true;
      return (
        co.ticker.toLowerCase().includes(q) ||
        co.name.toLowerCase().includes(q) ||
        SECTOR_LABELS[co.sector].toLowerCase().includes(q)
      );
    });
  }, [sim.companyOrder, sim.companies, sectorFilter, searchQuery]);

  const handleBuy = useCallback((ticker: string, shares: number): string | null => {
    const prev = simRef.current;
    const res = buyShares(prev, ticker, shares);
    if (!res.ok) {
      return res.error ?? "Order failed.";
    }
    simRef.current = res.state;
    setSim(res.state);
    return null;
  }, []);

  const handleSell = useCallback((ticker: string, shares: number): string | null => {
    const prev = simRef.current;
    const res = sellShares(prev, ticker, shares);
    if (!res.ok) {
      return res.error ?? "Order failed.";
    }
    simRef.current = res.state;
    setSim(res.state);
    if (res.autopsy) {
      const autopsy = res.autopsy;
      setFeed((curr) =>
        [
          {
            id: autopsy.id,
            day: prev.currentDay,
            kind: "SYSTEM" as const,
            ticker,
            headline: `Loss Autopsy ready for ${ticker} — open Portfolio tab to review missed signals.`,
          },
          ...curr,
        ].slice(0, 30)
      );
    }
    return null;
  }, []);

  const selectCompany = (ticker: string) => {
    setSelectedTicker(ticker);
    setMobileTab("desk");
  };

  const handleDeskTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = DESK_TABS[(idx + 1) % DESK_TABS.length];
      setDeskTab(next.id);
      document.getElementById(`desk-tab-${next.id}`)?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prevTab = DESK_TABS[(idx - 1 + DESK_TABS.length) % DESK_TABS.length];
      setDeskTab(prevTab.id);
      document.getElementById(`desk-tab-${prevTab.id}`)?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      setDeskTab(DESK_TABS[0].id);
      document.getElementById(`desk-tab-${DESK_TABS[0].id}`)?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      const last = DESK_TABS[DESK_TABS.length - 1];
      setDeskTab(last.id);
      document.getElementById(`desk-tab-${last.id}`)?.focus();
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-[#EDF2F7]">
      {/* Compact Top Terminal Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent/15 text-accent">
              <Activity className="h-4 w-4" strokeWidth={2.2} />
            </div>
            <span className="truncate text-sm font-semibold tracking-tight text-white sm:text-base">
              FolioPulse
            </span>
            <span className="hidden items-center gap-1.5 border-l border-white/[0.08] pl-3 text-xs text-[#8B95A5] md:inline-flex">
              <GraduationCap className="h-3.5 w-3.5 text-accent" />
              Academy Mode
            </span>
            <span className="hidden items-center gap-1.5 border-l border-white/[0.08] pl-3 text-xs lg:inline-flex">
              <span className="text-[#8B95A5]">Macro:</span>
              <span className={`font-medium ${MACRO_LABELS[sim.macroPhase].tone}`}>
                {MACRO_LABELS[sim.macroPhase].label}
              </span>
            </span>
          </div>

          {/* Clock & Speed Controls */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <div className="whitespace-nowrap text-right font-mono tabular-nums">
              <div className="text-[11px] text-[#EDF2F7] sm:text-xs">
                Y{cal.year} Q{cal.quarter} D{cal.dayOfQuarter}
              </div>
              <div className="hidden text-[11px] text-[#8B95A5] sm:block">
                Rate {(sim.interestRateBps / 100).toFixed(2)}%
              </div>
            </div>

            <div
              className="flex items-center rounded-md border border-white/[0.08] bg-surface p-0.5"
              role="group"
              aria-label="Simulation speed controls"
            >
              {(
                [
                  { spd: 0, label: "Pause" },
                  { spd: 1, label: "1x" },
                  { spd: 2, label: "2x" },
                  { spd: 4, label: "4x" },
                ] as const
              ).map(({ spd, label }) => {
                const active = speed === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSpeed(spd)}
                    aria-label={label}
                    className={`flex items-center gap-1 rounded px-1.5 py-1 font-mono text-[11px] transition-colors sm:px-2 ${
                      active
                        ? "bg-accent font-semibold text-[#081018]"
                        : "text-[#8B95A5] hover:text-white"
                    }`}
                  >
                    {spd === 0 ? (
                      <Pause className="h-3 w-3" />
                    ) : spd === 1 ? (
                      <Play className="h-3 w-3" />
                    ) : (
                      <FastForward className="h-3 w-3" />
                    )}
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={advanceOneDay}
              title="Advance 1 trading day"
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.1] bg-surface px-2 py-1.5 font-mono text-[11px] text-[#EDF2F7] transition-colors hover:bg-elevated sm:px-2.5"
            >
              <StepForward className="h-3 w-3 text-accent" />
              <span>+1d</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col pb-20 lg:grid lg:grid-cols-12 lg:pb-0">
        {/* LEFT RAIL: Net Worth + 24-Company Market Watchlist */}
        <aside
          className={`border-white/[0.07] lg:col-span-3 lg:flex lg:max-h-[calc(100vh-3.5rem)] lg:flex-col lg:border-r ${
            mobileTab === "portfolio" || mobileTab === "market" ? "flex flex-col" : "hidden"
          }`}
        >
          {/* Net Worth Hero Strip */}
          <div
            className={`border-b border-white/[0.07] px-5 py-4 ${
              mobileTab === "market" ? "hidden lg:block" : "block"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
                Total Net Worth
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  summary.totalReturnPct >= 0 ? "text-gain" : "text-loss"
                }`}
              >
                {summary.totalReturnPct >= 0 ? "+" : ""}
                {summary.totalReturnPct.toFixed(2)}%
              </span>
            </div>
            <div className="mt-1 font-mono text-3xl font-semibold tracking-tight text-white tabular-nums">
              {formatBaseMoney(summary.totalNetWorthCents)}
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-4 border-t border-white/[0.06] pt-3 text-xs">
              <div>
                <div className="text-[#8B95A5]">Cash Reserve</div>
                <div className="mt-0.5 font-mono text-sm text-[#EDF2F7] tabular-nums">
                  {formatBaseMoney(summary.cashCents)}
                </div>
              </div>
              <div>
                <div className="text-[#8B95A5]">Invested Equity</div>
                <div className="mt-0.5 font-mono text-sm text-[#EDF2F7] tabular-nums">
                  {formatBaseMoney(summary.investedValueCents)}
                </div>
              </div>
            </div>
          </div>

          {/* Mobile-Only Portfolio Summary when on Portfolio Tab */}
          {mobileTab === "portfolio" && (
            <div className="px-5 py-5 lg:hidden">
              <PortfolioView
                sim={sim}
                summary={summary}
                onSelectTicker={selectCompany}
              />
            </div>
          )}

          {/* Market Watchlist (Always visible on Desktop; Mobile on Market tab) */}
          <div
            className={`flex flex-1 flex-col overflow-hidden ${
              mobileTab === "portfolio" ? "hidden lg:flex" : "flex"
            }`}
          >
            <div className="space-y-2 border-b border-white/[0.07] px-4 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#8B95A5]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search 24 tickers or sectors..."
                  aria-label="Search companies"
                  className="w-full rounded-md border border-white/[0.08] bg-surface py-1.5 pl-8 pr-3 text-xs text-white placeholder-[#7A8494] focus:border-accent focus:outline-none"
                />
              </div>

              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label="Sector filter"
              >
                {SECTOR_PILLS.map((sec) => {
                  const active = sectorFilter === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSectorFilter(sec.id)}
                      className={`rounded px-2 py-0.5 text-[11px] transition-colors ${
                        active
                          ? "bg-elevated font-medium text-white"
                          : "text-[#8B95A5] hover:text-[#EDF2F7]"
                      }`}
                    >
                      {sec.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 divide-y divide-white/[0.06] overflow-y-auto">
              {filteredTickers.map((ticker) => {
                const co = sim.companies[ticker];
                const isSelected = co.ticker === activeCompany.ticker;
                const held = sim.portfolio.positions[ticker];
                const chg =
                  co.status === "ACTIVE" && co.prevDayPriceCents > 0
                    ? ((co.priceCents - co.prevDayPriceCents) / co.prevDayPriceCents) * 100
                    : 0;
                const pos = chg >= 0;

                return (
                  <button
                    key={ticker}
                    type="button"
                    onClick={() => selectCompany(ticker)}
                    className={`flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors ${
                      isSelected ? "bg-surface" : "hover:bg-surface/40"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-white">
                          {co.ticker}
                        </span>
                        {held && (
                          <span className="font-mono text-[10px] text-accent">
                            {held.shares}sh
                          </span>
                        )}
                        {co.status === "BANKRUPT" && (
                          <span className="font-mono text-[10px] text-loss">BANKRUPT</span>
                        )}
                      </div>
                      <div className="truncate text-xs text-[#9AA5B4]">{co.name}</div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-sm text-white">
                        {formatBaseMoney(co.priceCents)}
                      </div>
                      <div
                        className={`text-[11px] ${
                          co.status === "BANKRUPT"
                            ? "text-loss"
                            : pos
                            ? "text-gain"
                            : "text-loss"
                        }`}
                      >
                        {co.status === "BANKRUPT"
                          ? "Halted"
                          : `${pos ? "+" : ""}${chg.toFixed(2)}%`}
                      </div>
                    </div>
                  </button>
                );
              })}

              {filteredTickers.length === 0 && (
                <div className="px-4 py-8 text-center text-xs text-[#8B95A5]">
                  No companies match &ldquo;{searchQuery}&rdquo;.
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* CENTER DESK: Active Company Chart, Fundamentals, Trade, Filings & Portfolio */}
        <section
          className={`px-4 py-4 sm:px-6 lg:col-span-5 lg:block lg:max-h-[calc(100vh-3.5rem)] lg:overflow-y-auto lg:px-6 ${
            mobileTab === "desk" ? "block" : "hidden"
          }`}
        >
          {/* Company Header (Side-by-side title + price for clean above-the-fold density) */}
          <div className="border-b border-white/[0.07] pb-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <h1 className="truncate text-lg font-semibold tracking-tight text-white sm:text-xl">
                    {activeCompany.name}
                  </h1>
                  <span className="shrink-0 font-mono text-xs text-[#8B95A5]">
                    {activeCompany.ticker}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#8B95A5]">
                  {SECTOR_LABELS[activeCompany.sector]} · Founded {activeCompany.foundedYear}
                </p>
              </div>

              <div className="shrink-0 text-right font-mono tabular-nums">
                <div className="text-xl font-semibold text-white sm:text-2xl">
                  {formatBaseMoney(activeCompany.priceCents)}
                </div>
                <div
                  className={`mt-0.5 inline-flex items-center gap-1 text-xs ${
                    activeCompany.status === "BANKRUPT"
                      ? "text-loss"
                      : dayChangePct >= 0
                      ? "text-gain"
                      : "text-loss"
                  }`}
                >
                  {activeCompany.status === "BANKRUPT" ? (
                    <span>Bankrupt</span>
                  ) : (
                    <>
                      {dayChangePct >= 0 ? (
                        <TrendingUp className="h-3.5 w-3.5" />
                      ) : (
                        <TrendingDown className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {dayChangePct >= 0 ? "+" : ""}
                        {dayChangePct.toFixed(2)}%
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#A3AEBE]">
              {activeCompany.tagline}
            </p>
          </div>

          {/* Interactive Price Chart */}
          <div className="mt-4">
            <PriceChart
              key={activeCompany.ticker}
              ticker={activeCompany.ticker}
              priceHistory={activeCompany.priceHistory}
              isBankrupt={activeCompany.status === "BANKRUPT"}
            />
          </div>

          {/* Hairline Fundamental Strip */}
          {latestReport && (
            <div className="mt-4 grid grid-cols-2 gap-y-2.5 border-y border-white/[0.07] py-3 sm:grid-cols-4 sm:divide-x sm:divide-white/[0.07]">
              <div className="sm:pr-3">
                <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">P/E Ratio</div>
                <div className="mt-0.5 font-mono text-sm font-medium text-white tabular-nums">
                  {latestReport.peRatio !== null ? `${latestReport.peRatio.toFixed(1)}x` : "N/A"}
                </div>
              </div>
              <div className="sm:px-3">
                <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Debt / Eq</div>
                <div
                  className={`mt-0.5 font-mono text-sm font-medium tabular-nums ${
                    latestReport.debtToEquity >= 1.8 ? "text-warn" : "text-white"
                  }`}
                >
                  {latestReport.debtToEquity.toFixed(2)}x
                </div>
              </div>
              <div className="sm:px-3">
                <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Rev YoY</div>
                <div
                  className={`mt-0.5 font-mono text-sm font-medium tabular-nums ${
                    latestReport.revenueGrowthYoYPct >= 0 ? "text-gain" : "text-loss"
                  }`}
                >
                  {latestReport.revenueGrowthYoYPct >= 0 ? "+" : ""}
                  {latestReport.revenueGrowthYoYPct.toFixed(1)}%
                </div>
              </div>
              <div className="sm:pl-3">
                <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Div / Sh</div>
                <div className="mt-0.5 font-mono text-sm font-medium text-white tabular-nums">
                  {latestReport.dividendPerShareCents > 0
                    ? formatBaseMoney(latestReport.dividendPerShareCents)
                    : "None"}
                </div>
              </div>
            </div>
          )}

          {/* Desk Sub-Tabs: Trade | Quarterly Filings | Portfolio */}
          <div className="mt-4 border-b border-white/[0.08]">
            <div
              className="flex items-center gap-6"
              role="tablist"
              aria-label="Company desk sections"
            >
              {DESK_TABS.map((tab, idx) => {
                const active = deskTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`desk-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    tabIndex={active ? 0 : -1}
                    aria-selected={active}
                    aria-controls={`desk-panel-${tab.id}`}
                    onClick={() => setDeskTab(tab.id)}
                    onKeyDown={(e) => handleDeskTabKeyDown(e, idx)}
                    className={`border-b-2 pb-2 text-xs font-medium transition-colors ${
                      active
                        ? "border-accent text-white"
                        : "border-transparent text-[#8B95A5] hover:text-[#EDF2F7]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            id={`desk-panel-${deskTab}`}
            role="tabpanel"
            aria-labelledby={`desk-tab-${deskTab}`}
            className="mt-4"
          >
            {deskTab === "trade" && (
              <TradePanel
                key={activeCompany.ticker}
                company={activeCompany}
                position={sim.portfolio.positions[activeCompany.ticker]}
                cashCents={sim.portfolio.cashCents}
                onBuy={handleBuy}
                onSell={handleSell}
              />
            )}
            {deskTab === "filings" && <QuarterlyFilings company={activeCompany} />}
            {deskTab === "portfolio" && (
              <PortfolioView
                sim={sim}
                summary={summary}
                onSelectTicker={selectCompany}
              />
            )}
          </div>
        </section>

        {/* RIGHT RAIL: Market Activity & The Wire */}
        <aside
          className={`border-white/[0.07] lg:col-span-4 lg:flex lg:max-h-[calc(100vh-3.5rem)] lg:flex-col lg:border-l ${
            mobileTab === "wire" ? "flex flex-col" : "hidden"
          }`}
        >
          <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-semibold tracking-tight text-white">Market Wire</h2>
            </div>
            <span className="font-mono text-[11px] text-[#8B95A5] tabular-nums">
              Day {sim.currentDay}
            </span>
          </div>

          <div className="flex-1 divide-y divide-white/[0.06] overflow-y-auto">
            {feed.map((item) => (
              <article key={item.id} className="px-5 py-3.5 hover:bg-surface/40">
                <div className="flex items-center justify-between text-[11px]">
                  <span
                    className={`font-medium ${
                      item.kind === "BANKRUPTCY"
                        ? "text-loss"
                        : item.kind === "DIVIDEND"
                        ? "text-gain"
                        : item.kind === "MACRO"
                        ? "text-warn"
                        : "text-accent"
                    }`}
                  >
                    {item.kind}
                  </span>
                  <span className="font-mono text-[#8B95A5] tabular-nums">Day {item.day}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#D2DAE6]">{item.headline}</p>
                {item.ticker && (
                  <button
                    type="button"
                    onClick={() => selectCompany(item.ticker!)}
                    className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] text-accent hover:underline"
                  >
                    Inspect ${item.ticker}
                    <ChevronRight className="h-3 w-3" />
                  </button>
                )}
              </article>
            ))}
          </div>
        </aside>
      </main>

      {/* Mobile Native-Style Bottom Navigation */}
      <nav
        aria-label="Primary mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/[0.08] bg-canvas/95 backdrop-blur lg:hidden"
      >
        <div className="grid grid-cols-4">
          {(
            [
              { id: "portfolio", label: "Portfolio", icon: Briefcase },
              { id: "market", label: "Market", icon: TrendingUp },
              { id: "desk", label: "Desk", icon: FileText },
              { id: "wire", label: "Wire", icon: Globe },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = mobileTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setMobileTab(id)}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors ${
                  active ? "text-accent" : "text-[#8B95A5]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
