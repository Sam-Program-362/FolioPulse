"use client";

import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { calcReturnPct, formatBaseMoney, type CurrencyCode } from "@/engine/currency";
import {
  calcMaxAffordableShares,
  estimateBuyOrder,
  estimateSellOrder,
  resolveTaxConfig,
} from "@/engine/taxes";
import type { CompanyState, Position, TaxConfig } from "@/engine/types";

interface TradePanelProps {
  company: CompanyState;
  position: Position | undefined;
  cashCents: number;
  currentDay?: number;
  taxConfig?: TaxConfig;
  taxLossCarryforwardCents?: number;
  onBuy: (ticker: string, shares: number) => string | null;
  onSell: (ticker: string, shares: number) => string | null;
  currency?: CurrencyCode;
}

const WHOLE_NUMBER_RE = /^\d+$/;

function formatBpsPct(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(pct * 10 % 1 === 0 ? 1 : 2)}%`;
}

export function TradePanel({
  company,
  position,
  cashCents,
  currentDay = 1,
  taxConfig,
  taxLossCarryforwardCents = 0,
  onBuy,
  onSell,
  currency = "USD",
}: TradePanelProps) {
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [qtyInput, setQtyInput] = useState<string>("5");
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const resolvedTax = resolveTaxConfig(taxConfig);
  const isBankrupt = company.status === "BANKRUPT";
  const maxBuyShares =
    !isBankrupt && company.priceCents > 0
      ? calcMaxAffordableShares(cashCents, company.priceCents, resolvedTax)
      : 0;
  const ownedShares = position?.shares ?? 0;

  const trimmed = qtyInput.trim();
  const isStrictWhole = WHOLE_NUMBER_RE.test(trimmed);
  const parsedQty = isStrictWhole ? Number(trimmed) : NaN;
  const validQty = Number.isSafeInteger(parsedQty) && parsedQty > 0 ? parsedQty : 0;

  const buyEst = estimateBuyOrder(company.priceCents, validQty, resolvedTax);
  const sellQtyForPreview = position ? Math.min(validQty, position.shares) : 0;
  const sellEst =
    position && sellQtyForPreview > 0
      ? estimateSellOrder({
          priceCents: company.priceCents,
          shares: sellQtyForPreview,
          position,
          currentDay,
          taxLossCarryforwardCents,
          taxConfig: resolvedTax,
        })
      : null;

  const marketValueCents = position && !isBankrupt ? position.shares * company.priceCents : 0;
  const unrealizedPnlCents = position ? marketValueCents - position.totalInvestedCents : 0;
  const unrealizedPct = position
    ? calcReturnPct(position.totalInvestedCents, marketValueCents)
    : 0;

  const maxForSide = side === "BUY" ? maxBuyShares : ownedShares;
  const submitDisabled =
    validQty <= 0 ||
    (side === "BUY" && validQty > maxBuyShares) ||
    (side === "SELL" && validQty > ownedShares);

  const cashAfterOrderCents =
    side === "BUY"
      ? cashCents - buyEst.totalCashOutCents
      : cashCents + (sellEst ? sellEst.netProceedsCents : 0);

  const handleSubmit = () => {
    if (!isStrictWhole || validQty <= 0) {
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
        } of ${company.ticker} at ${formatBaseMoney(company.priceCents, false, currency)}.`,
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Current Position Strip */}
      {position ? (
        <div className="grid grid-cols-3 divide-x divide-white/[0.07] border-b border-white/[0.07] pb-3.5">
          <div className="pr-3">
            <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Your Shares</div>
            <div className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
              {position.shares}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-[#8B95A5] tabular-nums">
              Avg {formatBaseMoney(position.avgCostBasisCents, false, currency)}
            </div>
          </div>
          <div className="px-3">
            <div className="text-[11px] uppercase tracking-wider text-[#8B95A5]">Market Value</div>
            <div className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
              {formatBaseMoney(marketValueCents, false, currency)}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-[#8B95A5] tabular-nums">
              Divs {formatBaseMoney(position.dividendsReceivedCents, false, currency)}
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
              {formatBaseMoney(unrealizedPnlCents, false, currency)}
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
        <div className="border-b border-white/[0.07] pb-2.5 text-xs text-[#8B95A5]">
          You don&apos;t own any shares of{" "}
          <span className="font-mono text-[#EDF2F7]">{company.ticker}</span> yet.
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
        <div className="space-y-3.5">
          {/* Buy / Sell Segmented Toggle */}
          <div
            className="grid grid-cols-2 rounded-md border border-white/[0.08] bg-surface p-1"
            role="group"
            aria-label="Order side"
          >
            <button
              type="button"
              aria-pressed={side === "BUY"}
              onClick={() => {
                setSide("BUY");
                setFeedback(null);
              }}
              className={`rounded py-1.5 text-xs font-semibold transition-colors ${
                side === "BUY"
                  ? "bg-accent text-[#081018]"
                  : "text-[#8B95A5] hover:text-white"
              }`}
            >
              Buy {company.ticker}
            </button>
            <button
              type="button"
              aria-pressed={side === "SELL"}
              onClick={() => {
                setSide("SELL");
                if (ownedShares === 0) {
                  setQtyInput("0");
                } else if (validQty > ownedShares || validQty === 0) {
                  setQtyInput(String(ownedShares));
                }
                setFeedback(null);
              }}
              className={`rounded py-1.5 text-xs font-semibold transition-colors ${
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
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={qtyInput}
                onChange={(e) => {
                  setQtyInput(e.target.value);
                  setFeedback(null);
                }}
                className="w-24 rounded-md border border-white/[0.12] bg-surface px-3 py-1.5 font-mono text-sm text-white tabular-nums focus:border-accent focus:outline-none"
              />
              <div className="flex flex-1 flex-wrap items-center gap-1.5">
                {[1, 5, 10, 25].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={side === "SELL" && ownedShares < preset}
                    onClick={() => {
                      setQtyInput(String(preset));
                      setFeedback(null);
                    }}
                    className="rounded border border-white/[0.08] bg-surface px-2.5 py-1.5 font-mono text-xs text-[#C2CBD8] hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {preset}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={maxForSide === 0}
                  onClick={() => {
                    setQtyInput(String(maxForSide));
                    setFeedback(null);
                  }}
                  className="rounded border border-white/[0.08] bg-surface px-2.5 py-1.5 font-mono text-xs text-accent hover:border-accent/50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Max
                </button>
              </div>
            </div>
          </div>

          {/* Order Summary Strip with Realistic Tax & Levy Preview */}
          <div className="space-y-1.5 border-y border-white/[0.07] py-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#8B95A5]">
                {side === "BUY" ? "Share Value" : "Gross Proceeds"}
              </span>
              <span className="font-mono text-[#EDF2F7] tabular-nums">
                {formatBaseMoney(
                  side === "BUY" ? buyEst.grossCostCents : sellEst?.grossProceedsCents ?? 0,
                  false,
                  currency
                )}
              </span>
            </div>

            {resolvedTax.enabled ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-[#8B95A5]">
                    Transaction Levy ({formatBpsPct(resolvedTax.transactionLevyBps)})
                  </span>
                  <span className="font-mono text-[#C2CBD8] tabular-nums">
                    {formatBaseMoney(
                      side === "BUY" ? buyEst.levyCents : sellEst?.levyCents ?? 0,
                      false,
                      currency
                    )}
                  </span>
                </div>

                {side === "SELL" && sellEst && sellEst.realizedPnlCents > 0 && (
                  <>
                    {sellEst.lossOffsetUsedCents > 0 && (
                      <div className="flex items-center justify-between">
                        <span className="text-gain">Tax-Loss Credit Applied</span>
                        <span className="font-mono text-gain tabular-nums">
                          -{formatBaseMoney(sellEst.lossOffsetUsedCents, false, currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-[#8B95A5]">
                        Est. {sellEst.taxTerm} Tax ({formatBpsPct(sellEst.effectiveRateBps)})
                      </span>
                      <span className="font-mono text-warn tabular-nums">
                        -{formatBaseMoney(sellEst.capitalGainsTaxCents, false, currency)}
                      </span>
                    </div>
                  </>
                )}

                {side === "SELL" && sellEst && sellEst.realizedPnlCents < 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#8B95A5]">Tax-Loss Credit Earned</span>
                    <span className="font-mono text-gain tabular-nums">
                      +{formatBaseMoney(Math.abs(sellEst.realizedPnlCents), false, currency)}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center justify-between text-[11px] text-[#8B95A5]">
                <span>Taxes &amp; Levies</span>
                <span className="font-mono">Off (Settings)</span>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-white/[0.06] pt-1.5">
              <span className="font-medium text-[#C2CBD8]">
                {side === "BUY" ? "Total Cash Out" : "Net Proceeds"}
              </span>
              <span className="font-mono text-sm font-semibold text-white tabular-nums">
                {formatBaseMoney(
                  side === "BUY" ? buyEst.totalCashOutCents : sellEst?.netProceedsCents ?? 0,
                  false,
                  currency
                )}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[#8B95A5]">Cash After Order</span>
              <span className="font-mono text-[#C2CBD8] tabular-nums">
                {formatBaseMoney(cashAfterOrderCents, false, currency)}
              </span>
            </div>

            {resolvedTax.enabled &&
              side === "SELL" &&
              sellEst &&
              sellEst.taxTerm === "STCG" &&
              sellEst.daysUntilLongTerm > 0 && (
                <div className="rounded border border-accent/25 bg-accent/10 px-2.5 py-1.5 text-[11px] text-[#C2CBD8]">
                  Held {sellEst.holdDays}d · Hold{" "}
                  <span className="font-mono font-semibold text-accent">
                    {sellEst.daysUntilLongTerm} more day{sellEst.daysUntilLongTerm === 1 ? "" : "s"}
                  </span>{" "}
                  for lower Long-Term rate ({formatBpsPct(resolvedTax.ltcgRateBps)} vs{" "}
                  {formatBpsPct(resolvedTax.stcgRateBps)}).
                </div>
              )}
          </div>

          <button
            type="button"
            disabled={submitDisabled}
            onClick={handleSubmit}
            className={`w-full rounded-md px-4 py-2 text-sm font-semibold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 ${
              side === "BUY"
                ? "bg-accent text-[#081018]"
                : "border border-white/[0.15] bg-elevated text-white"
            }`}
          >
            {side === "BUY"
              ? `Confirm Buy · ${validQty} ${company.ticker}`
              : ownedShares === 0
              ? `No ${company.ticker} Shares Held`
              : `Confirm Sell · ${validQty} ${company.ticker}`}
          </button>

          {feedback && (
            <div
              role="status"
              className={`rounded-md px-3 py-2 text-xs ${
                feedback.kind === "ok" ? "bg-gain/10 text-gain" : "bg-loss/10 text-loss"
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
