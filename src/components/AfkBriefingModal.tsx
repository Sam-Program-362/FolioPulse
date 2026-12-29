"use client";

import { useEffect } from "react";
import { AlertTriangle, Clock, Shield, TrendingDown, TrendingUp } from "lucide-react";
import { formatBaseMoney, type CurrencyCode } from "@/engine/currency";
import type { AfkBriefing } from "@/engine/types";

interface AfkBriefingModalProps {
  briefing: AfkBriefing;
  onDismiss: () => void;
  currency?: CurrencyCode;
}

export function AfkBriefingModal({ briefing, onDismiss, currency = "USD" }: AfkBriefingModalProps) {
  const positive = briefing.netWorthDeltaCents >= 0;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onDismiss]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="afk-briefing-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-white/[0.1] bg-[#0F141D] p-5 shadow-2xl sm:p-6">
        <div className="flex items-center gap-2 text-xs font-medium text-accent">
          <Clock className="h-4 w-4" />
          <span>Living Market · Return Briefing</span>
        </div>
        <h2
          id="afk-briefing-title"
          className="mt-2 text-lg font-semibold tracking-tight text-white"
        >
          While You Were Away ({briefing.daysSimulated} Trading Days)
        </h2>
        <p className="mt-1 font-mono text-xs text-[#8B95A5] tabular-nums">
          Day {briefing.startDay} → Day {briefing.endDay}
        </p>

        {briefing.wasCapped && (
          <div className="mt-3 flex items-start gap-2 rounded-md border border-accent/30 bg-accent/10 p-2.5 text-xs text-[#D2DAE6]">
            <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
            <span>
              Offline safety cap applied ({briefing.capDaysApplied} trading days max) to protect
              your portfolio from runaway unattended swings.
            </span>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 divide-x divide-white/[0.07] border-y border-white/[0.07] py-3.5 font-mono tabular-nums">
          <div className="pr-3">
            <div className="font-sans text-[11px] uppercase tracking-wider text-[#8B95A5]">
              Net Worth Change
            </div>
            <div className={`mt-1 text-lg font-semibold ${positive ? "text-gain" : "text-loss"}`}>
              {positive ? "+" : ""}
              {formatBaseMoney(briefing.netWorthDeltaCents, false, currency)}
            </div>
            <div className="text-[11px] text-[#8B95A5]">
              Now {formatBaseMoney(briefing.endNetWorthCents, false, currency)}
            </div>
          </div>
          <div className="pl-3">
            <div className="font-sans text-[11px] uppercase tracking-wider text-[#8B95A5]">
              Dividends &amp; Filings
            </div>
            <div className="mt-1 text-lg font-semibold text-white">
              +{formatBaseMoney(briefing.dividendsEarnedCents, false, currency)}
            </div>
            <div className="text-[11px] text-[#8B95A5]">
              {briefing.earningsReleasedCount} quarterly filings released
            </div>
          </div>
        </div>

        {(briefing.topGainer || briefing.topLoser) && (
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            {briefing.topGainer && (
              <div className="rounded-md border border-white/[0.07] bg-surface p-2.5">
                <div className="flex items-center gap-1 text-[11px] text-gain">
                  <TrendingUp className="h-3 w-3" />
                  Top Gainer
                </div>
                <div className="mt-1 font-mono font-semibold text-white">
                  {briefing.topGainer.ticker}{" "}
                  <span className="text-gain">+{briefing.topGainer.changePct.toFixed(1)}%</span>
                </div>
                <div className="truncate text-[11px] text-[#8B95A5]">{briefing.topGainer.name}</div>
              </div>
            )}
            {briefing.topLoser && (
              <div className="rounded-md border border-white/[0.07] bg-surface p-2.5">
                <div className="flex items-center gap-1 text-[11px] text-loss">
                  <TrendingDown className="h-3 w-3" />
                  Top Loser
                </div>
                <div className="mt-1 font-mono font-semibold text-white">
                  {briefing.topLoser.ticker}{" "}
                  <span className="text-loss">{briefing.topLoser.changePct.toFixed(1)}%</span>
                </div>
                <div className="truncate text-[11px] text-[#8B95A5]">{briefing.topLoser.name}</div>
              </div>
            )}
          </div>
        )}

        {briefing.bankruptcies.length > 0 && (
          <div className="mt-3 flex items-start gap-2 rounded-md border border-loss/30 bg-loss/10 p-2.5 text-xs text-[#EDF2F7]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-loss" />
            <span>
              Bankruptcies while away:{" "}
              <strong className="font-mono">{briefing.bankruptcies.join(", ")}</strong>. Check
              Portfolio &amp; Ledger for Loss Autopsies.
            </span>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md bg-accent px-5 py-2 text-xs font-semibold text-[#081018] hover:opacity-90"
          >
            Resume Terminal
          </button>
        </div>
      </div>
    </div>
  );
}
