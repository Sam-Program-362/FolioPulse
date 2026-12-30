"use client";

import { AlertTriangle, ArrowUpRight } from "lucide-react";
import { SECTOR_LABELS } from "@/engine/companies";
import { calcReturnPct, formatBaseMoney, type CurrencyCode } from "@/engine/currency";
import type { PortfolioSummary, SectorId, SimulationState } from "@/engine/types";

interface PortfolioViewProps {
  sim: SimulationState;
  summary: PortfolioSummary;
  onSelectTicker: (ticker: string) => void;
  currency?: CurrencyCode;
}

export function PortfolioView({ sim, summary, onSelectTicker, currency = "USD" }: PortfolioViewProps) {
  const positions = Object.values(sim.portfolio.positions);
  const recentTxs = [...sim.portfolio.transactions].reverse().slice(0, 12);
  const autopsies = [...sim.portfolio.lossAutopsies].reverse().slice(0, 6);
  const sectorEntries = Object.entries(summary.sectorAllocationPct) as [SectorId, number][];

  return (
    <div className="space-y-6">
      {/* Holdings List */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
          <h3 className="text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
            Open Positions ({positions.length})
          </h3>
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
            No active positions yet. Research a company&apos;s Quarterly Filings and open your first
            long-term stake from the Trade tab.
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
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-white">
                        {pos.ticker}
                      </span>
                      <span className="text-xs text-[#8B95A5]">{pos.shares} sh</span>
                      <ArrowUpRight className="h-3 w-3 text-[#8B95A5]" />
                    </div>
                    <div className="mt-0.5 text-xs text-[#9AA5B4]">
                      Avg {formatBaseMoney(pos.avgCostBasisCents, false, currency)} · Now{" "}
                      {formatBaseMoney(co.priceCents, false, currency)}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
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

      {/* Sector Allocation */}
      {sectorEntries.length > 0 && (
        <div className="border-t border-white/[0.07] pt-4">
          <div className="text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
            Sector Exposure
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-2 text-xs">
            {sectorEntries.map(([sec, pct]) => (
              <div key={sec} className="flex items-center gap-2">
                <span className="text-[#C2CBD8]">{SECTOR_LABELS[sec]}</span>
                <span className="font-mono text-white tabular-nums">{pct.toFixed(1)}%</span>
              </div>
            ))}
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
