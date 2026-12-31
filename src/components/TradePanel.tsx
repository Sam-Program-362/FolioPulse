"use client";

import { useEffect, useState } from "react";
import { AlertCircle, BookmarkCheck, Clock, X } from "lucide-react";
import {
  calcReturnPct,
  CURRENCY_CONFIGS,
  convertBaseCentsToDisplay,
  formatBaseMoney,
  type CurrencyCode,
} from "@/engine/currency";
import { MAX_THESIS_NOTE_LENGTH } from "@/engine/investingTools";
import {
  calcMaxAffordableShares,
  estimateBuyOrder,
  estimateSellOrder,
  resolveTaxConfig,
} from "@/engine/taxes";
import type { CompanyState, LimitOrder, Position, TaxConfig } from "@/engine/types";

interface TradePanelProps {
  company: CompanyState;
  position: Position | undefined;
  cashCents: number;
  currentDay?: number;
  taxConfig?: TaxConfig;
  taxLossCarryforwardCents?: number;
  limitOrders?: LimitOrder[];
  onBuy: (ticker: string, shares: number) => string | null;
  onSell: (ticker: string, shares: number) => string | null;
  onPlaceLimitOrder?: (params: {
    ticker: string;
    side: "BUY" | "SELL";
    shares: number;
    limitPriceCents: number;
  }) => string | null;
  onCancelLimitOrder?: (orderId: string) => void;
  onSaveThesis?: (ticker: string, note: string) => void;
  currency?: CurrencyCode;
}

const WHOLE_NUMBER_RE = /^\d+$/;

function formatBpsPct(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed((pct * 10) % 1 === 0 ? 1 : 2)}%`;
}

function formatDefaultLimitDisplay(
  priceCents: number,
  side: "BUY" | "SELL",
  currency: CurrencyCode
): string {
  const cfg = CURRENCY_CONFIGS[currency] ?? CURRENCY_CONFIGS.USD;
  const targetCents = Math.max(5, Math.round(priceCents * (side === "BUY" ? 0.95 : 1.05)));
  const displayVal = convertBaseCentsToDisplay(targetCents, currency);
  return cfg.decimals === 0 ? String(Math.round(displayVal)) : displayVal.toFixed(2);
}

export function TradePanel({
  company,
  position,
  cashCents,
  currentDay = 1,
  taxConfig,
  taxLossCarryforwardCents = 0,
  limitOrders = [],
  onBuy,
  onSell,
  onPlaceLimitOrder,
  onCancelLimitOrder,
  onSaveThesis,
  currency = "USD",
}: TradePanelProps) {
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [orderMode, setOrderMode] = useState<"MARKET" | "LIMIT">("MARKET");
  const [qtyInput, setQtyInput] = useState<string>("5");
  const [limitPriceInput, setLimitPriceInput] = useState<string>(() =>
    formatDefaultLimitDisplay(company.priceCents, "BUY", currency)
  );
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [thesisDraft, setThesisDraft] = useState<string>(position?.thesisNote ?? "");
  const [thesisSavedFlash, setThesisSavedFlash] = useState<boolean>(false);

  // Sync thesis draft if position note changes externally (e.g., save import)
  useEffect(() => {
    setThesisDraft(position?.thesisNote ?? "");
  }, [position?.thesisNote]);

  // Reset limit price default when currency or active ticker changes
  useEffect(() => {
    setLimitPriceInput(formatDefaultLimitDisplay(company.priceCents, side, currency));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currency, company.ticker]);

  const currencyCfg = CURRENCY_CONFIGS[currency] ?? CURRENCY_CONFIGS.USD;
  const resolvedTax = resolveTaxConfig(taxConfig);
  const isBankrupt = company.status === "BANKRUPT";
  const ownedShares = position?.shares ?? 0;

  const trimmed = qtyInput.trim();
  const isStrictWhole = WHOLE_NUMBER_RE.test(trimmed);
  const parsedQty = isStrictWhole ? Number(trimmed) : NaN;
  const validQty = Number.isSafeInteger(parsedQty) && parsedQty > 0 ? parsedQty : 0;

  const parsedLimitDisplay = Number(limitPriceInput.replace(/,/g, "").trim());
  const parsedLimitCents =
    Number.isFinite(parsedLimitDisplay) && parsedLimitDisplay > 0
      ? Math.round((parsedLimitDisplay / currencyCfg.ratePerUsd) * 100)
      : 0;
  const validLimitCents = parsedLimitCents >= 5 ? parsedLimitCents : 0;

  const effectivePriceCents =
    orderMode === "LIMIT" && validLimitCents > 0 ? validLimitCents : company.priceCents;

  const maxBuyShares =
    !isBankrupt && effectivePriceCents > 0
      ? calcMaxAffordableShares(cashCents, effectivePriceCents, resolvedTax)
      : 0;

  const buyEst = estimateBuyOrder(effectivePriceCents, validQty, resolvedTax);
  const sellQtyForPreview = position ? Math.min(validQty, position.shares) : 0;
  const sellEst =
    position && sellQtyForPreview > 0
      ? estimateSellOrder({
          priceCents: effectivePriceCents,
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
    (orderMode === "LIMIT" && validLimitCents < 5) ||
    (orderMode === "MARKET" && side === "BUY" && validQty > maxBuyShares) ||
    (side === "SELL" && validQty > ownedShares);

  const cashAfterOrderCents =
    side === "BUY"
      ? cashCents - buyEst.totalCashOutCents
      : cashCents + (sellEst ? sellEst.netProceedsCents : 0);

  const tickerLimitOrders = limitOrders.filter((o) => o.ticker === company.ticker);

  const handleSubmit = () => {
    if (!isStrictWhole || validQty <= 0) {
      setFeedback({ kind: "err", text: "Enter a whole number of shares (1 or more)." });
      return;
    }

    if (orderMode === "LIMIT") {
      if (validLimitCents < 5) {
        setFeedback({ kind: "err", text: "Enter a valid positive limit price." });
        return;
      }
      if (!onPlaceLimitOrder) {
        setFeedback({ kind: "err", text: "Limit orders are unavailable." });
        return;
      }
      const err = onPlaceLimitOrder({
        ticker: company.ticker,
        side,
        shares: validQty,
        limitPriceCents: validLimitCents,
      });
      if (err) {
        setFeedback({ kind: "err", text: err });
      } else {
        setFeedback({
          kind: "ok",
          text: `Placed GTC ${side} limit for ${validQty} ${company.ticker} @ ${formatBaseMoney(
            validLimitCents,
            false,
            currency
          )}.`,
        });
      }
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

  const handleSaveThesisClick = () => {
    if (!onSaveThesis || !position) return;
    onSaveThesis(company.ticker, thesisDraft);
    setThesisSavedFlash(true);
    window.setTimeout(() => setThesisSavedFlash(false), 2000);
  };

  const thesisDirty = (position?.thesisNote ?? "") !== thesisDraft.trim();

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
                setLimitPriceInput(formatDefaultLimitDisplay(company.priceCents, "BUY", currency));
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
                setLimitPriceInput(formatDefaultLimitDisplay(company.priceCents, "SELL", currency));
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

          {/* Order Type: Market vs Limit (GTC) */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#8B95A5]">Order Type</span>
            <div
              className="inline-flex rounded-md border border-white/[0.08] bg-surface p-0.5"
              role="group"
              aria-label="Order type"
            >
              <button
                type="button"
                aria-pressed={orderMode === "MARKET"}
                onClick={() => {
                  setOrderMode("MARKET");
                  setFeedback(null);
                }}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  orderMode === "MARKET"
                    ? "bg-elevated text-white"
                    : "text-[#8B95A5] hover:text-white"
                }`}
              >
                Market
              </button>
              <button
                type="button"
                aria-pressed={orderMode === "LIMIT"}
                onClick={() => {
                  setOrderMode("LIMIT");
                  setLimitPriceInput(formatDefaultLimitDisplay(company.priceCents, side, currency));
                  setFeedback(null);
                }}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  orderMode === "LIMIT"
                    ? "bg-accent/20 text-accent"
                    : "text-[#8B95A5] hover:text-white"
                }`}
              >
                Limit (GTC)
              </button>
            </div>
          </div>

          {/* Limit Price Input (shown only in Limit GTC mode) */}
          {orderMode === "LIMIT" && (
            <div className="rounded-md border border-accent/25 bg-accent/5 p-2.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="limit-price-input" className="font-medium text-[#C2CBD8]">
                  Target Limit Price ({currencyCfg.code})
                </label>
                <span className="font-mono text-[11px] text-[#8B95A5] tabular-nums">
                  Now {formatBaseMoney(company.priceCents, false, currency)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-[#8B95A5]">
                    {currencyCfg.symbol}
                  </span>
                  <input
                    id="limit-price-input"
                    type="text"
                    inputMode="decimal"
                    value={limitPriceInput}
                    onChange={(e) => {
                      setLimitPriceInput(e.target.value);
                      setFeedback(null);
                    }}
                    className="w-full rounded-md border border-white/[0.12] bg-surface py-1.5 pl-6 pr-2.5 font-mono text-sm text-white tabular-nums focus:border-accent focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1">
                  {(side === "BUY" ? [-5, -10] : [5, 15]).map((pctOffset) => (
                    <button
                      key={pctOffset}
                      type="button"
                      onClick={() => {
                        const targetCents = Math.max(
                          5,
                          Math.round(company.priceCents * (1 + pctOffset / 100))
                        );
                        const val = convertBaseCentsToDisplay(targetCents, currency);
                        setLimitPriceInput(
                          currencyCfg.decimals === 0 ? String(Math.round(val)) : val.toFixed(2)
                        );
                        setFeedback(null);
                      }}
                      className="rounded border border-white/[0.08] bg-surface px-2 py-1.5 font-mono text-[11px] text-[#C2CBD8] hover:border-white/20 hover:text-white"
                    >
                      {pctOffset > 0 ? `+${pctOffset}%` : `${pctOffset}%`}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-1.5 text-[11px] text-[#9AA5B4]">
                Good-Til-Cancelled: auto-executes during active play or AFK when {company.ticker}{" "}
                trades {side === "BUY" ? "at or below" : "at or above"} your target.
              </p>
            </div>
          )}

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
                {orderMode === "LIMIT"
                  ? side === "BUY"
                    ? "Est. Limit Cost"
                    : "Est. Limit Proceeds"
                  : side === "BUY"
                  ? "Share Value"
                  : "Gross Proceeds"}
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

            {orderMode === "MARKET" && (
              <div className="flex items-center justify-between">
                <span className="text-[#8B95A5]">Cash After Order</span>
                <span className="font-mono text-[#C2CBD8] tabular-nums">
                  {formatBaseMoney(cashAfterOrderCents, false, currency)}
                </span>
              </div>
            )}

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
            {orderMode === "LIMIT"
              ? side === "BUY"
                ? `Place GTC Buy Limit · ${validQty} ${company.ticker}`
                : ownedShares === 0
                ? `No ${company.ticker} Shares Held`
                : `Place GTC Sell Limit · ${validQty} ${company.ticker}`
              : side === "BUY"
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

      {/* Open GTC Limit Orders for Active Ticker */}
      {tickerLimitOrders.length > 0 && (
        <div className="rounded-md border border-white/[0.08] bg-surface/50 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#8B95A5]">
            <Clock className="h-3 w-3 text-accent" />
            Open GTC Orders ({tickerLimitOrders.length})
          </div>
          <div className="mt-2 divide-y divide-white/[0.06]">
            {tickerLimitOrders.map((ord) => (
              <div
                key={ord.id}
                className="flex items-center justify-between gap-2 py-1.5 font-mono text-xs tabular-nums"
              >
                <div className="flex flex-wrap items-center gap-x-2">
                  <span className={ord.side === "BUY" ? "text-accent" : "text-warn"}>
                    {ord.side}
                  </span>
                  <span className="text-white">{ord.shares} sh</span>
                  <span className="text-[#9AA5B4]">
                    @ {formatBaseMoney(ord.limitPriceCents, false, currency)}
                  </span>
                  <span className="text-[10px] text-[#7A8494]">D{ord.createdDay}</span>
                </div>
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

      {/* Per-Position Investment Thesis Note */}
      {position && onSaveThesis && (
        <div className="rounded-md border border-white/[0.08] bg-surface/50 p-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="investment-thesis-input"
              className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#8B95A5]"
            >
              <BookmarkCheck className="h-3.5 w-3.5 text-accent" />
              Investment Thesis Note
            </label>
            <span className="font-mono text-[10px] text-[#7A8494] tabular-nums">
              {thesisDraft.length}/{MAX_THESIS_NOTE_LENGTH}
            </span>
          </div>
          <textarea
            id="investment-thesis-input"
            rows={2}
            maxLength={MAX_THESIS_NOTE_LENGTH}
            value={thesisDraft}
            onChange={(e) => setThesisDraft(e.target.value)}
            placeholder={`Why do you own ${company.ticker}? (e.g., 18% rev growth, low debt — revisited in Loss Autopsies if wrong)`}
            className="mt-2 w-full resize-none rounded-md border border-white/[0.1] bg-canvas px-2.5 py-2 text-xs leading-relaxed text-[#EDF2F7] placeholder-[#6E7888] focus:border-accent focus:outline-none"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#8B95A5]">
              {thesisSavedFlash
                ? "Thesis saved to your position."
                : "Surfaced in Loss Autopsies if exited at a loss."}
            </span>
            <button
              type="button"
              disabled={!thesisDirty}
              onClick={handleSaveThesisClick}
              className="rounded border border-accent/40 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent transition-colors hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Save Thesis
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
