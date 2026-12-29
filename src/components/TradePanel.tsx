"use client";

import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { calcReturnPct, formatBaseMoney } from "@/engine/currency";
import type { CompanyState, Position } from "@/engine/types";

interface TradePanelProps {
  company: CompanyState;
  position: Position | undefined;
  cashCents: number;
  onBuy: (ticker: string, shares: number) => string | null;
  onSell: (ticker: string, shares: number) => string | null;
}

export function TradePanel({
  company,
  position,
  cashCents,
  onBuy,
  onSell,
}: TradePanelProps) {
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [qtyInput, setQtyInput] = useState<string>("5");
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const isBankrupt = company.status === "BANKRUPT";
  const maxBuyShares =
    !isBankrupt && company.priceCents > 0 ? Math.floor(cashCents / company.priceCents) : 0;
  const ownedShares = position?.shares ?? 0;

  const parsedQty = Number.parseInt(qtyInput, 10);
  const validQty = Number.isInteger(parsedQty) && parsedQty > 0 ? parsedQty : 0;
  const orderTotalCents = validQty * company.priceCents;

  const marketValueCents = position && !isBankrupt ? position.shares * company.priceCents : 0;
  const unrealizedPnlCents = position ? marketValueCents - position.totalInvestedCents : 0;
  const unrealizedPct = position
    ? calcReturnPct(position.totalInvestedCents, marketValueCents)
    : 0;

  const handleSubmit = () => {
    if (validQty <= 0) {
      setFeedback({ kind: "err", text: "Enter a whole number of shares (1 or more)." });
      return;
    }
    const err =
      side === "BUY" ? onBuy(company.ticker, validQty) : onSell(company.ticker, validQty);
    if (err) {
      setFeedback({ kind: "err", text: err });
    } else {
      setFeedback({
        kind: "ok",
        text: `${side === "BUY" ? "Bought" : "Sold"} ${validQty} share${
          validQty === 1 ? "" : "s"
        } of ${company.ticker} at ${formatBaseMoney(company.priceCents)}.`,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Current Position Strip */}
      {position ? (
        <div className="grid grid-cols-3 divide-x divide-white/[0.07] border-b border-white/[0.07] pb-4">
          <div className="pr-3">
            <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Your Shares</div>
            <div className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
              {position.shares}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-[#8B95A5] tabular-nums">
              Avg {formatBaseMoney(position.avgCostBasisCents)}
            </div>
          </div>
          <div className="px-3">
            <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Market Value</div>
            <div className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
              {formatBaseMoney(marketValueCents)}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-[#8B95A5] tabular-nums">
              Divs {formatBaseMoney(position.dividendsReceivedCents)}
            </div>
          </div>
          <div className="pl-3">
            <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Unrealized P/L</div>
            <div
              className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                unrealizedPnlCents >= 0 ? "text-gain" : "text-loss"
              }`}
            >
              {unrealizedPnlCents >= 0 ? "+" : ""}
              {formatBaseMoney(unrealizedPnlCents)}
            </div>
            <div
              className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                unrealizedPnlCents >= 0 ? "text-gain" : "text-loss"
              }`}
            >
              {unrealizedPct >= 0 ? "+" : ""}
              {unrealizedPct.toFixed(1)}%
            </div>
          </div>
        </div>
      ) : (
        <div className="border-b border-white/[0.07] pb-3 text-xs text-[#8B95A5]">
          You don&apos;t own any shares of <span className="font-mono text-[#EDF2F7]">{company.ticker}</span> yet.
        </div>
      )}

      {/* Order Ticket */}
      {isBankrupt ? (
        <div className="flex items-start gap-2.5 rounded-md border border-loss/30 bg-loss/10 p-3.5 text-xs text-[#EDF2F7]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-loss" />
          <div>
            <div className="font-semibold text-loss">{company.ticker} declared bankruptcy</div>
            <p className="mt-1 text-[#C2CBD8]">
              Trading is permanently halted. Review the Quarterly Filings tab or your Portfolio Loss
              Autopsies to study the warning signs.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Buy / Sell Segmented Toggle */}
          <div className="grid grid-cols-2 rounded-md border border-white/[0.08] bg-surface p-1">
            <button
              type="button"
              onClick={() => {
                setSide("BUY");
                setFeedback(null);
              }}
              className={`rounded py-2 text-xs font-semibold transition-colors ${
                side === "BUY"
                  ? "bg-accent text-[#081018]"
                  : "text-[#8B95A5] hover:text-white"
              }`}
            >
              Buy {company.ticker}
            </button>
            <button
              type="button"
              onClick={() => {
                setSide("SELL");
                setFeedback(null);
              }}
              className={`rounded py-2 text-xs font-semibold transition-colors ${
                side === "SELL"
                  ? "bg-elevated text-white"
                  : "text-[#8B95A5] hover:text-white"
              }`}
            >
              Sell ({ownedShares} held)
            </button>
          </div>

          {/* Quantity Input & Quick Presets */}
          <div>
            <div className="flex items-center justify-between text-xs text-[#8B95A5]">
              <label htmlFor="share-qty-input">Shares</label>
              <span className="font-mono tabular-nums">
                {side === "BUY" ? `Max affordable: ${maxBuyShares}` : `Available: ${ownedShares}`}
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id="share-qty-input"
                type="number"
                min={1}
                step={1}
                value={qtyInput}
                onChange={(e) => {
                  setQtyInput(e.target.value);
                  setFeedback(null);
                }}
                className="w-28 rounded-md border border-white/[0.12] bg-surface px-3 py-2 font-mono text-sm text-white tabular-nums focus:border-accent focus:outline-none"
              />
              <div className="flex flex-1 flex-wrap items-center gap-1.5">
                {[1, 5, 10, 25].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setQtyInput(String(preset));
                      setFeedback(null);
                    }}
                    className="rounded border border-white/[0.08] bg-surface px-2.5 py-2 font-mono text-xs text-[#C2CBD8] hover:border-white/20 hover:text-white"
                  >
                    {preset}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const max = side === "BUY" ? maxBuyShares : ownedShares;
                    setQtyInput(String(Math.max(1, max)));
                    setFeedback(null);
                  }}
                  className="rounded border border-white/[0.08] bg-surface px-2.5 py-2 font-mono text-xs text-accent hover:border-accent/50"
                >
                  Max
                </button>
              </div>
            </div>
          </div>

          {/* Order Summary Strip */}
          <div className="space-y-1.5 border-y border-white/[0.07] py-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#8B95A5]">
                {side === "BUY" ? "Estimated Total" : "Estimated Proceeds"}
              </span>
              <span className="font-mono text-sm font-semibold text-white tabular-nums">
                {formatBaseMoney(orderTotalCents)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#8B95A5]">Cash After Order</span>
              <span className="font-mono text-[#C2CBD8] tabular-nums">
                {formatBaseMoney(
                  side === "BUY" ? cashCents - orderTotalCents : cashCents + orderTotalCents
                )}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            className={`w-full rounded-md px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 ${
              side === "BUY"
                ? "bg-accent text-[#081018]"
                : "border border-white/[0.15] bg-elevated text-white"
            }`}
          >
            {side === "BUY"
              ? `Confirm Buy · ${validQty} ${company.ticker}`
              : `Confirm Sell · ${validQty} ${company.ticker}`}
          </button>

          {feedback && (
            <div
              role="status"
              className={`rounded-md px-3 py-2 text-xs ${
                feedback.kind === "ok"
                  ? "bg-gain/10 text-gain"
                  : "bg-loss/10 text-loss"
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
