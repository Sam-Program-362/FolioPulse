"use client";

import { useState } from "react";
import {
  Activity,
  Briefcase,
  FileText,
  Globe,
  Pause,
  Play,
  FastForward,
  ShieldAlert,
  TrendingUp,
  TrendingDown,
  GraduationCap,
} from "lucide-react";
import { formatBaseMoney } from "@/engine/currency";

type MobileTab = "portfolio" | "market" | "wire" | "desk";
type ClockSpeed = "PAUSED" | "1x" | "2x" | "4x";

interface PreviewCompany {
  ticker: string;
  name: string;
  sector: string;
  priceCents: number;
  changePct: number;
  peRatio: string;
  debtToEquity: string;
  revenueTrend: string;
  summary: string;
  points: number[];
}

const PREVIEW_COMPANIES: PreviewCompany[] = [
  {
    ticker: "VLTG",
    name: "VoltGrid Storage",
    sector: "Clean Energy",
    priceCents: 6840,
    changePct: 4.2,
    peRatio: "16.4x",
    debtToEquity: "0.34",
    revenueTrend: "+24% YoY",
    summary:
      "Grid-scale battery manufacturer with 4 consecutive quarters of positive operating cash flow and minimal media hype.",
    points: [51, 54, 53, 57, 60, 59, 63, 66, 68.4],
  },
  {
    ticker: "HYPR",
    name: "HyperNova AI Cloud",
    sector: "Technology",
    priceCents: 14210,
    changePct: 11.8,
    peRatio: "89.2x",
    debtToEquity: "2.41",
    revenueTrend: "+3% YoY",
    summary:
      "Viral social-feed favorite after a high-budget product keynote, while quarterly filings show flat sales and rising debt.",
    points: [94, 98, 106, 118, 114, 129, 134, 127, 142.1],
  },
  {
    ticker: "KRNL",
    name: "Kernel Foods Group",
    sector: "Consumer Staples",
    priceCents: 4125,
    changePct: -1.4,
    peRatio: "13.1x",
    debtToEquity: "0.48",
    revenueTrend: "+8% YoY",
    summary:
      "Boring pantry staple producer paying a 3.1% quarterly dividend; temporarily dipped on short-term supply headlines.",
    points: [42, 43.2, 42.8, 43.5, 42.1, 41.9, 41.8, 41.6, 41.25],
  },
  {
    ticker: "MDVX",
    name: "MedVex Diagnostics",
    sector: "Healthcare",
    priceCents: 2980,
    changePct: -6.7,
    peRatio: "N/A",
    debtToEquity: "3.15",
    revenueTrend: "-12% YoY",
    summary:
      "Issued two share dilutions in 6 months; CFO departed last quarter citing personal reasons.",
    points: [46, 44, 41, 39, 38, 35, 34, 31.9, 29.8],
  },
];

const WIRE_ITEMS = [
  {
    id: "w1",
    source: "PulseWire Filing",
    kind: "Official Filing",
    time: "Q2 · Day 14",
    ticker: "VLTG",
    headline: "VoltGrid Q2 operating margin expands to 18.4%; zero new debt issued",
    credibility: "Verified",
  },
  {
    id: "w2",
    source: "@AlphaRocket99",
    kind: "Social Feed",
    time: "Q2 · Day 14",
    ticker: "HYPR",
    headline: "HyperNova is the next 10x monopoly—everyone buying before Friday!",
    credibility: "Unverified / Sponsored?",
  },
  {
    id: "w3",
    source: "StreetLedger Desk",
    kind: "News Article",
    time: "Q2 · Day 13",
    ticker: "MDVX",
    headline: "MedVex announces secondary share offering to cover near-term liabilities",
    credibility: "Verified",
  },
  {
    id: "w4",
    source: "r/MarketFloor",
    kind: "Forum Thread",
    time: "Q2 · Day 12",
    ticker: "KRNL",
    headline: "Port strike delayed Kernel shipments 1 week—overreaction or real margin hit?",
    credibility: "Community Rumor",
  },
];

function MiniSparkline({ points, positive }: { points: number[]; positive: boolean }) {
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * 280;
      const y = 76 - ((p - min) / span) * 64;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg viewBox="0 0 280 84" className="h-24 w-full overflow-visible" aria-label="Price trend chart">
      <polyline
        fill="none"
        stroke={positive ? "#22C55E" : "#EF4444"}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

export default function HomePage() {
  const [selectedTicker, setSelectedTicker] = useState<string>("VLTG");
  const [mobileTab, setMobileTab] = useState<MobileTab>("portfolio");
  const [clockSpeed, setClockSpeed] = useState<ClockSpeed>("1x");

  const activeCompany =
    PREVIEW_COMPANIES.find((c) => c.ticker === selectedTicker) ?? PREVIEW_COMPANIES[0];

  const netWorthCents = 1_248_500;
  const cashCents = 412_000;
  const investedCents = 836_500;

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-[#EDF2F7]">
      {/* Top Terminal Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent/15 text-accent">
              <Activity className="h-4 w-4" strokeWidth={2.2} />
            </div>
            <span className="text-base font-semibold tracking-tight text-white">FolioPulse</span>
            <span className="hidden items-center gap-1.5 border-l border-white/[0.08] pl-3 text-xs text-[#8B95A5] sm:inline-flex">
              <GraduationCap className="h-3.5 w-3.5 text-accent" />
              Academy Mode
            </span>
          </div>

          {/* Compressed Market Clock */}
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="font-mono text-xs text-[#EDF2F7] tabular-nums">Year 1 · Q2 · Day 14</div>
              <div className="text-[11px] text-[#8B95A5]">Active-Only Clock</div>
            </div>
            <div
              className="flex items-center rounded-md border border-white/[0.08] bg-surface p-0.5"
              role="group"
              aria-label="Simulation speed controls"
            >
              {(["PAUSED", "1x", "2x", "4x"] as ClockSpeed[]).map((spd) => {
                const active = clockSpeed === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setClockSpeed(spd)}
                    className={`flex items-center gap-1 rounded px-2 py-1 font-mono text-[11px] transition-colors ${
                      active
                        ? "bg-accent text-[#081018] font-semibold"
                        : "text-[#8B95A5] hover:text-white"
                    }`}
                  >
                    {spd === "PAUSED" ? (
                      <Pause className="h-3 w-3" />
                    ) : spd === "1x" ? (
                      <Play className="h-3 w-3" />
                    ) : (
                      <FastForward className="h-3 w-3" />
                    )}
                    <span className="hidden sm:inline">{spd === "PAUSED" ? "Pause" : spd}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col pb-20 lg:grid lg:grid-cols-12 lg:pb-0">
        {/* LEFT RAIL: Portfolio & Watchlist (Desktop always visible; Mobile on portfolio/market tabs) */}
        <section
          className={`border-white/[0.07] lg:col-span-3 lg:block lg:border-r ${
            mobileTab === "portfolio" || mobileTab === "market" ? "block" : "hidden"
          }`}
        >
          {/* Portfolio Summary Strip */}
          <div
            className={`border-b border-white/[0.07] px-5 py-5 ${
              mobileTab === "market" ? "hidden lg:block" : "block"
            }`}
          >
            <div className="text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
              Total Net Worth
            </div>
            <div className="mt-1.5 font-mono text-3xl font-semibold tracking-tight text-white tabular-nums">
              {formatBaseMoney(netWorthCents)}
            </div>
            <div className="mt-1 flex items-center gap-2 font-mono text-xs text-gain tabular-nums">
              <TrendingUp className="h-3.5 w-3.5" />
              <span>+$2,485.00 (+24.85%)</span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/[0.06] pt-3.5 text-xs">
              <div>
                <div className="text-[#8B95A5]">Invested Equity</div>
                <div className="mt-0.5 font-mono text-sm text-[#EDF2F7] tabular-nums">
                  {formatBaseMoney(investedCents)}
                </div>
              </div>
              <div>
                <div className="text-[#8B95A5]">Cash Reserve</div>
                <div className="mt-0.5 font-mono text-sm text-[#EDF2F7] tabular-nums">
                  {formatBaseMoney(cashCents)}
                </div>
              </div>
            </div>
          </div>

          {/* Market Watchlist */}
          <div className={`${mobileTab === "portfolio" ? "block" : "block"}`}>
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3">
              <span className="text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
                Market Watchlist
              </span>
              <span className="font-mono text-[11px] text-[#8B95A5]">4 Preview Tickers</span>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {PREVIEW_COMPANIES.map((co) => {
                const isSelected = co.ticker === activeCompany.ticker;
                const pos = co.changePct >= 0;
                return (
                  <button
                    key={co.ticker}
                    type="button"
                    onClick={() => {
                      setSelectedTicker(co.ticker);
                      setMobileTab("desk");
                    }}
                    className={`flex w-full items-center justify-between px-5 py-3.5 text-left transition-colors ${
                      isSelected ? "bg-surface" : "hover:bg-surface/50"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-white">
                          {co.ticker}
                        </span>
                        <span className="text-xs text-[#8B95A5]">{co.sector}</span>
                      </div>
                      <div className="mt-0.5 text-xs text-[#A3AEBE]">{co.name}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm text-white">{formatBaseMoney(co.priceCents)}</div>
                      <div className={`text-xs ${pos ? "text-gain" : "text-loss"}`}>
                        {pos ? "+" : ""}
                        {co.changePct.toFixed(1)}%
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* CENTER PANE: Active Company Desk & Fundamentals (Desktop always visible; Mobile on desk tab) */}
        <section
          className={`px-5 py-6 lg:col-span-5 lg:block lg:px-7 ${
            mobileTab === "desk" ? "block" : "hidden"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.07] pb-5">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight text-white">
                  {activeCompany.name}
                </h1>
                <span className="font-mono text-sm text-[#8B95A5]">{activeCompany.ticker}</span>
              </div>
              <p className="mt-1 text-xs text-[#8B95A5]">{activeCompany.sector}</p>
            </div>

            <div className="text-right font-mono tabular-nums">
              <div className="text-2xl font-semibold text-white">
                {formatBaseMoney(activeCompany.priceCents)}
              </div>
              <div
                className={`mt-0.5 inline-flex items-center gap-1 text-xs ${
                  activeCompany.changePct >= 0 ? "text-gain" : "text-loss"
                }`}
              >
                {activeCompany.changePct >= 0 ? (
                  <TrendingUp className="h-3.5 w-3.5" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" />
                )}
                {activeCompany.changePct >= 0 ? "+" : ""}
                {activeCompany.changePct.toFixed(1)}% this week
              </div>
            </div>
          </div>

          {/* Chart Area */}
          <div className="mt-6 rounded-lg bg-surface p-4">
            <div className="mb-2 flex items-center justify-between text-xs text-[#8B95A5]">
              <span>9-Week Price Trajectory</span>
              <span className="font-mono">Base Currency (USD)</span>
            </div>
            <MiniSparkline
              points={activeCompany.points}
              positive={activeCompany.changePct >= 0}
            />
          </div>

          {/* Hairline Fundamental Strip (Zero Card-itis) */}
          <div className="mt-6 grid grid-cols-3 divide-x divide-white/[0.07] border-y border-white/[0.07] py-4">
            <div className="pr-3">
              <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">P/E Ratio</div>
              <div className="mt-1 font-mono text-base font-medium text-white tabular-nums">
                {activeCompany.peRatio}
              </div>
            </div>
            <div className="px-3">
              <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Debt / Equity</div>
              <div className="mt-1 font-mono text-base font-medium text-white tabular-nums">
                {activeCompany.debtToEquity}
              </div>
            </div>
            <div className="pl-3">
              <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Revenue YoY</div>
              <div className="mt-1 font-mono text-base font-medium text-white tabular-nums">
                {activeCompany.revenueTrend}
              </div>
            </div>
          </div>

          {/* Analyst Desk Note */}
          <div className="mt-5">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
              <FileText className="h-3.5 w-3.5 text-accent" />
              Quarterly Filing Snapshot
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#C2CBD8]">{activeCompany.summary}</p>
          </div>

          {/* Primary Action Bar */}
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              className="flex-1 rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-[#081018] transition-opacity hover:opacity-90"
            >
              Buy {activeCompany.ticker}
            </button>
            <button
              type="button"
              className="flex-1 rounded-md border border-white/[0.12] bg-surface px-4 py-2.5 text-sm font-medium text-[#EDF2F7] transition-colors hover:bg-elevated"
            >
              Sell Position
            </button>
          </div>
        </section>

        {/* RIGHT RAIL: The Wire — In-Game Internet & Information Warfare Feed */}
        <section
          className={`border-white/[0.07] lg:col-span-4 lg:block lg:border-l ${
            mobileTab === "wire" ? "block" : "hidden"
          }`}
        >
          <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-semibold tracking-tight text-white">The Wire</h2>
            </div>
            <span className="text-xs text-[#8B95A5]">Filings · News · Social</span>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {WIRE_ITEMS.map((item) => (
              <article key={item.id} className="px-5 py-4 transition-colors hover:bg-surface/40">
                <div className="flex items-center justify-between text-[11px] text-[#8B95A5]">
                  <span className="font-medium text-[#C2CBD8]">
                    {item.source} · {item.kind}
                  </span>
                  <span className="font-mono tabular-nums">{item.time}</span>
                </div>
                <p className="mt-1.5 text-sm leading-snug text-[#EDF2F7]">{item.headline}</p>
                <div className="mt-2.5 flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTicker(item.ticker);
                      setMobileTab("desk");
                    }}
                    className="font-mono text-accent hover:underline"
                  >
                    ${item.ticker}
                  </button>
                  <span
                    className={`inline-flex items-center gap-1 ${
                      item.credibility === "Verified" ? "text-[#8B95A5]" : "text-warn"
                    }`}
                  >
                    {item.credibility !== "Verified" && <ShieldAlert className="h-3 w-3" />}
                    {item.credibility}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>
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
                onClick={() => setMobileTab(id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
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
