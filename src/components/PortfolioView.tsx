"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BookmarkCheck,
  Clock,
  Layers,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { SECTOR_LABELS } from "@/engine/companies";
import { calcReturnPct, formatBaseMoney, type CurrencyCode } from "@/engine/currency";
import { resolveBenchmark } from "@/engine/investingTools";
import { evaluateInvestorScorecard, type ScorecardGrade } from "@/engine/scenariosAndScorecard";
import type { CorporateActionType, PortfolioSummary, SectorId, SimulationState } from "@/engine/types";
import { EquityCurveChart } from "./EquityCurveChart";

interface PortfolioViewProps {
  sim: SimulationState;
  summary: PortfolioSummary;
  onSelectTicker: (ticker: string) => void;
  onBuyEtf?: (shares: number) => string | null;
  onSellEtf?: (shares: number) => string | null;
  onCancelLimitOrder?: (orderId: string) => void;
  currency?: CurrencyCode;
}

const WHOLE_NUMBER_RE = /^\d+$/;

const SECTOR_BAR_COLORS: Record<SectorId | "FPX24", string> = {
  TECH: "#38BDF8",
  ENERGY: "#22C55E",
  CONSUMER: "#F59E0B",
  HEALTHCARE: "#EC4899",
  FINANCE: "#A855F7",
  STARTUPS: "#FB7185",
  FPX24: "#64748B",
};

const GRADE_TONES: Record<ScorecardGrade, string> = {
  S: "border-accent/50 bg-accent/20 text-accent",
  A: "border-gain/50 bg-gain/15 text-gain",
  B: "border-accent/35 bg-accent/10 text-[#EDF2F7]",
  C: "border-warn/40 bg-warn/15 text-warn",
  D: "border-loss/40 bg-loss/15 text-loss",
};

const ACTION_BADGE_STYLES: Record<CorporateActionType, { label: string; tone: string }> = {
  BUYBACK: { label: "BUYBACK", tone: "bg-accent/15 text-accent" },
  DIVIDEND_HIKE: { label: "DIV HIKE", tone: "bg-gain/15 text-gain" },
  DIVIDEND_CUT: { label: "DIV CUT", tone: "bg-loss/15 text-loss" },
  STOCK_SPLIT: { label: "2:1 SPLIT", tone: "bg-warn/15 text-warn" },
};

export function PortfolioView({
  sim,
  summary,
  onSelectTicker,
  onBuyEtf,
  onSellEtf,
  onCancelLimitOrder,
  currency = "USD",
}: PortfolioViewProps) {
  const [etfQtyInput, setEtfQtyInput] = useState<string>("5");
  const [etfFeedback, setEtfFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const positions = Object.values(sim.portfolio.positions);
  const openOrders = sim.portfolio.limitOrders ?? [];
  const recentTxs = [...sim.portfolio.transactions].reverse().slice(0, 12);
  const autopsies = [...sim.portfolio.lossAutopsies].reverse().slice(0, 6);
  const corporateActions = (sim.corporateActions ?? []).slice(0, 6);
  const sectorEntries = Object.entries(summary.sectorAllocationPct) as [SectorId, number][];

  const benchmark = resolveBenchmark(sim);
  const etfPos = sim.portfolio.etfPosition ?? null;
  const etfPnlCents = etfPos ? summary.etfValueCents - etfPos.totalInvestedCents : 0;
  const etfPnlPct = etfPos ? calcReturnPct(etfPos.totalInvestedCents, summary.etfValueCents) : 0;
  const autoDrip = Boolean(sim.portfolio.autoDrip);
  const scorecard = evaluateInvestorScorecard(sim);

  const allocationSegments: { key: SectorId | "FPX24"; label: string; pct: number; color: string }[] = [
    ...sectorEntries.map(([sec, pct]) => ({
      key: sec,
      label: SECTOR_LABELS[sec],
      pct,
      color: SECTOR_BAR_COLORS[sec],
    })),
    ...(summary.etfValueCents > 0 && summary.investedValueCents > 0
      ? [
          {
            key: "FPX24" as const,
            label: "FPX 24 Index ETF",
            pct: Number(((summary.etfValueCents / summary.investedValueCents) * 100).toFixed(1)),
            color: SECTOR_BAR_COLORS.FPX24,
          },
        ]
      : []),
  ].sort((a, b) => b.pct - a.pct);

  const parsedEtfQty = WHOLE_NUMBER_RE.test(etfQtyInput.trim()) ? Number(etfQtyInput.trim()) : 0;

  const handleEtfAction = (action: "BUY" | "SELL") => {
    if (!Number.isSafeInteger(parsedEtfQty) || parsedEtfQty <= 0) {
      setEtfFeedback({ kind: "err", text: "Enter a whole number of FPX24 shares." });
      return;
    }
    const fn = action === "BUY" ? onBuyEtf : onSellEtf;
    if (!fn) return;
    const err = fn(parsedEtfQty);
    if (err) {
      setEtfFeedback({ kind: "err", text: err });
    } else {
      setEtfFeedback({
        kind: "ok",
        text: `${action === "BUY" ? "Bought" : "Sold"} ${parsedEtfQty} FPX24 @ ${formatBaseMoney(
          benchmark.priceCents,
          false,
          currency
        )}.`,
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Dual-Line Portfolio vs FPX 24 Equity Curve */}
      <EquityCurveChart
        netWorthHistory={sim.portfolio.netWorthHistory}
        startingCashCents={sim.portfolio.startingCashCents}
        benchmarkHistory={benchmark.priceHistory}
      />

      {/* FPX 24 Market Index Benchmark & Tradable ETF */}
      <div className="rounded-md border border-white/[0.08] bg-surface/50 p-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
              <Layers className="h-3.5 w-3.5 text-accent" />
              <span>FPX 24 Index ETF</span>
              <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] text-[#9AA5B4]">
                Equal-Weight 24
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums">
              <span className="text-white">
                {formatBaseMoney(benchmark.priceCents, false, currency)}
              </span>
              <span className={summary.benchmarkReturnPct >= 0 ? "text-gain" : "text-loss"}>
                Index {summary.benchmarkReturnPct >= 0 ? "+" : ""}
                {summary.benchmarkReturnPct.toFixed(2)}%
              </span>
              <span className={summary.alphaPct >= 0 ? "text-accent" : "text-warn"}>
                Your Alpha {summary.alphaPct >= 0 ? "+" : ""}
                {summary.alphaPct.toFixed(2)}%
              </span>
            </div>
          </div>

          {etfPos && (
            <div className="text-right font-mono tabular-nums">
              <div className="text-xs font-semibold text-white">
                {etfPos.shares} sh · {formatBaseMoney(summary.etfValueCents, false, currency)}
              </div>
              <div className={`text-[11px] ${etfPnlCents >= 0 ? "text-gain" : "text-loss"}`}>
                {etfPnlCents >= 0 ? "+" : ""}
                {formatBaseMoney(etfPnlCents, false, currency)} ({etfPnlPct >= 0 ? "+" : ""}
                {etfPnlPct.toFixed(1)}%)
              </div>
            </div>
          )}
        </div>

        {(onBuyEtf || onSellEtf) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-2.5">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              aria-label="FPX24 ETF share quantity"
              value={etfQtyInput}
              onChange={(e) => {
                setEtfQtyInput(e.target.value);
                setEtfFeedback(null);
              }}
              className="w-16 rounded border border-white/[0.12] bg-canvas px-2 py-1 font-mono text-xs text-white tabular-nums focus:border-accent focus:outline-none"
            />
            {onBuyEtf && (
              <button
                type="button"
                onClick={() => handleEtfAction("BUY")}
                className="rounded bg-accent px-2.5 py-1 text-xs font-semibold text-[#081018] transition-opacity hover:opacity-90"
              >
                Buy FPX24
              </button>
            )}
            {onSellEtf && (
              <button
                type="button"
                disabled={!etfPos || etfPos.shares === 0}
                onClick={() => handleEtfAction("SELL")}
                className="rounded border border-white/[0.12] bg-elevated px-2.5 py-1 text-xs font-medium text-white transition-colors hover:border-white/25 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Sell FPX24
              </button>
            )}
            {etfFeedback && (
              <span
                role="status"
                className={`text-[11px] ${
                  etfFeedback.kind === "ok" ? "text-gain" : "text-loss"
                }`}
              >
                {etfFeedback.text}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Investor Style Scorecard */}
      <div className="rounded-md border border-white/[0.08] bg-surface/50 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 shrink-0 text-accent" />
            <div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#8B95A5]">
                Investor Style Scorecard
              </div>
              <div className="text-xs font-semibold text-white">{scorecard.archetype}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 font-mono tabular-nums">
            <span className="text-[11px] text-[#9AA5B4]">{scorecard.overallScore}/100</span>
            <span
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md border text-xs font-bold ${GRADE_TONES[scorecard.grade]}`}
              aria-label={`Investor grade ${scorecard.grade}`}
            >
              {scorecard.grade}
            </span>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
          {scorecard.pillars.map((pillar) => (
            <div key={pillar.id}>
              <div className="flex items-baseline justify-between gap-1 text-[11px]">
                <span className="font-medium text-[#C2CBD8]">{pillar.label}</span>
                <span className="font-mono text-[10px] text-white tabular-nums">
                  {pillar.score}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                <div
                  className={`h-full rounded-full ${
                    pillar.score >= 75
                      ? "bg-gain"
                      : pillar.score >= 55
                      ? "bg-accent"
                      : "bg-warn"
                  }`}
                  style={{ width: `${pillar.score}%` }}
                />
              </div>
              <div className="mt-0.5 truncate text-[10px] text-[#8B95A5]">{pillar.detail}</div>
            </div>
          ))}
        </div>

        <p className="mt-3 border-t border-white/[0.06] pt-2 text-[11px] leading-relaxed text-[#A3AEBE]">
          <span className="font-semibold text-accent">Tip:</span> {scorecard.coachingTip}
        </p>
      </div>

      {/* Holdings List */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
              Open Positions ({positions.length})
            </h3>
            {autoDrip && (
              <span className="inline-flex items-center gap-1 rounded bg-accent/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent">
                <RefreshCw className="h-2.5 w-2.5" />
                DRIP On
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[#8B95A5] tabular-nums">
            <span>Divs: {formatBaseMoney(summary.totalDividendsCents, false, currency)}</span>
            <span>Taxes: {formatBaseMoney(summary.totalTaxesPaidCents, false, currency)}</span>
            {summary.taxLossCarryforwardCents > 0 && (
              <span className="text-gain">
                Loss Credit: {formatBaseMoney(summary.taxLossCarryforwardCents, false, currency)}
              </span>
            )}
          </div>
        </div>

        {positions.length === 0 ? (
          <p className="py-5 text-sm text-[#8B95A5]">
            No active stock positions yet. Research a company&apos;s Quarterly Filings or allocate
            broadly into the FPX 24 Index ETF above.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {positions.map((pos) => {
              const co = sim.companies[pos.ticker];
              if (!co) return null;
              const mv = co.status === "ACTIVE" ? co.priceCents * pos.shares : 0;
              const pnl = mv - pos.totalInvestedCents;
              const pct = calcReturnPct(pos.totalInvestedCents, mv);
              return (
                <button
                  key={pos.ticker}
                  type="button"
                  onClick={() => onSelectTicker(pos.ticker)}
                  className="flex w-full items-center justify-between py-3 text-left transition-colors hover:bg-surface/40"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-white">
                        {pos.ticker}
                      </span>
                      <span className="text-xs text-[#8B95A5]">{pos.shares} sh</span>
                      {pos.thesisNote && (
                        <BookmarkCheck
                          className="h-3 w-3 shrink-0 text-accent"
                          aria-label="Has investment thesis note"
                        />
                      )}
                      <ArrowUpRight className="h-3 w-3 text-[#8B95A5]" />
                    </div>
                    <div className="mt-0.5 text-xs text-[#9AA5B4]">
                      Avg {formatBaseMoney(pos.avgCostBasisCents, false, currency)} · Now{" "}
                      {formatBaseMoney(co.priceCents, false, currency)}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <div className="text-sm text-white">{formatBaseMoney(mv, false, currency)}</div>
                    <div className={`text-xs ${pnl >= 0 ? "text-gain" : "text-loss"}`}>
                      {pnl >= 0 ? "+" : ""}
                      {formatBaseMoney(pnl, false, currency)} ({pct >= 0 ? "+" : ""}
                      {pct.toFixed(1)}%)
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Visual Sector Allocation Bar */}
      {allocationSegments.length > 0 && (
        <div className="border-t border-white/[0.07] pt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium uppercase tracking-wider text-[#8B95A5]">
              Sector Allocation
            </span>
            <span className="font-mono text-[11px] text-[#8B95A5] tabular-nums">
              {allocationSegments.length} {allocationSegments.length === 1 ? "sleeve" : "sleeves"}
            </span>
          </div>
          <div
            className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-surface"
            role="img"
            aria-label="Portfolio sector allocation bar"
          >
            {allocationSegments.map((seg) => (
              <div
                key={seg.key}
                style={{ width: `${seg.pct}%`, backgroundColor: seg.color }}
                title={`${seg.label}: ${seg.pct.toFixed(1)}%`}
                className="h-full border-r border-canvas/70 last:border-r-0"
              />
            ))}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
            {allocationSegments.map((seg) => (
              <div key={seg.key} className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="text-[#C2CBD8]">{seg.label}</span>
                <span className="font-mono text-white tabular-nums">{seg.pct.toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Open GTC Limit Orders */}
      {openOrders.length > 0 && (
        <div className="border-t border-white/[0.07] pt-4">
          <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
            <Clock className="h-3.5 w-3.5 text-accent" />
            Open GTC Limit Orders ({openOrders.length})
          </div>
          <div className="mt-2 divide-y divide-white/[0.06] font-mono text-xs tabular-nums">
            {openOrders.map((ord) => (
              <div key={ord.id} className="flex items-center justify-between gap-2 py-2">
                <button
                  type="button"
                  onClick={() => onSelectTicker(ord.ticker)}
                  className="flex flex-wrap items-center gap-x-2 text-left hover:text-accent"
                >
                  <span className={ord.side === "BUY" ? "text-accent" : "text-warn"}>
                    {ord.side}
                  </span>
                  <span className="font-semibold text-white">{ord.ticker}</span>
                  <span className="text-[#8B95A5]">×{ord.shares}</span>
                  <span className="text-[#C2CBD8]">
                    @ {formatBaseMoney(ord.limitPriceCents, false, currency)}
                  </span>
                  <span className="text-[10px] text-[#7A8494]">D{ord.createdDay}</span>
                </button>
                {onCancelLimitOrder && (
                  <button
                    type="button"
                    onClick={() => onCancelLimitOrder(ord.id)}
                    aria-label={`Cancel ${ord.side} limit order for ${ord.ticker}`}
                    className="rounded p-1 text-[#8B95A5] transition-colors hover:bg-white/10 hover:text-loss"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Corporate Actions (Buybacks, Dividend Hikes/Cuts, 2-for-1 Splits) */}
      {corporateActions.length > 0 && (
        <div className="border-t border-white/[0.07] pt-4">
          <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            Recent Corporate Actions ({corporateActions.length})
          </div>
          <div className="mt-2 divide-y divide-white/[0.06]">
            {corporateActions.map((ev) => {
              const badge = ACTION_BADGE_STYLES[ev.type];
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectTicker(ev.ticker)}
                  className="flex w-full items-start justify-between gap-2 py-2 text-left transition-colors hover:bg-surface/40"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] text-[#8B95A5]">D{ev.day}</span>
                      <span className="font-mono text-xs font-semibold text-white">
                        {ev.ticker}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${badge.tone}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#9AA5B4]">{ev.summary}</p>
                  </div>
                  <ArrowUpRight className="mt-0.5 h-3 w-3 shrink-0 text-[#8B95A5]" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Loss Autopsies (Generated strictly on realized losses & bankruptcies) */}
      {autopsies.length > 0 && (
        <div className="border-t border-white/[0.07] pt-4">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-warn">
            <AlertTriangle className="h-3.5 w-3.5" />
            Loss Autopsies ({sim.portfolio.lossAutopsies.length})
          </div>
          <div className="mt-3 divide-y divide-white/[0.06]">
            {autopsies.map((a) => (
              <div key={a.id} className="py-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-white">
                    {a.ticker} · {a.cause === "BANKRUPTCY" ? "Bankruptcy" : "Realized Loss"}
                  </span>
                  <span className="font-mono text-loss tabular-nums">
                    {formatBaseMoney(a.lossCents, false, currency)} ({a.lossPct.toFixed(1)}%)
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#C2CBD8]">{a.summary}</p>
                {a.thesisNote && (
                  <div className="mt-2 rounded-md border border-accent/25 bg-accent/5 p-2.5 text-[11px] leading-relaxed text-[#D2DAE6]">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-accent">
                      Your Original Thesis
                    </div>
                    <p className="mt-0.5 italic">&ldquo;{a.thesisNote}&rdquo;</p>
                  </div>
                )}
                {a.infoWarfareClues.length > 0 && (
                  <div className="mt-2.5 space-y-1.5 rounded-md border border-warn/25 bg-warn/5 p-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-warn">
                      Media &amp; Hype Revealed
                    </div>
                    {a.infoWarfareClues.map((clue, idx) => (
                      <div key={`${a.id}-${clue.day}-${idx}`} className="text-[11px] leading-snug text-[#D2DAE6]">
                        <span className="font-mono text-warn">
                          [{clue.truth.replaceAll("_", " ")}]
                        </span>{" "}
                        <span className="text-[#8B95A5]">
                          Day {clue.day} · {clue.sourceName}:
                        </span>{" "}
                        &ldquo;{clue.headline}&rdquo;
                        <div className="mt-0.5 text-[#9AA5B4]">{clue.takeaway}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Ledger */}
      {recentTxs.length > 0 && (
        <div className="border-t border-white/[0.07] pt-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
            Recent Ledger
          </div>
          <div className="mt-2 divide-y divide-white/[0.06] font-mono text-xs tabular-nums">
            {recentTxs.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-2 py-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[#8B95A5]">D{tx.day}</span>
                  <span
                    className={
                      tx.type === "BUY"
                        ? "text-accent"
                        : tx.type === "DIVIDEND"
                        ? "text-gain"
                        : "text-[#EDF2F7]"
                    }
                  >
                    {tx.type}
                  </span>
                  <span className="text-white">{tx.ticker}</span>
                  <span className="text-[#8B95A5]">×{tx.shares}</span>
                  {(tx.dripShares ?? 0) > 0 && (
                    <span className="rounded bg-accent/15 px-1 py-0.5 text-[10px] text-accent">
                      DRIP +{tx.dripShares} sh
                    </span>
                  )}
                  {(tx.feeCents ?? 0) > 0 && (
                    <span className="text-[10px] text-[#8B95A5]">
                      Fee {formatBaseMoney(tx.feeCents!, false, currency)}
                    </span>
                  )}
                  {(tx.taxCents ?? 0) > 0 && (
                    <span className="text-[10px] text-warn">
                      {tx.taxTerm ?? (tx.type === "DIVIDEND" ? "Div Tax" : "Tax")}{" "}
                      {formatBaseMoney(tx.taxCents!, false, currency)}
                    </span>
                  )}
                </div>
                <span className="shrink-0 text-[#EDF2F7]">
                  {formatBaseMoney(tx.totalCents, false, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
