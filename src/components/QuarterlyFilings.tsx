"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatBaseMoney, type CurrencyCode } from "@/engine/currency";
import type { CompanyState, FundamentalRedFlag } from "@/engine/types";

interface QuarterlyFilingsProps {
  company: CompanyState;
  currency?: CurrencyCode;
}

const FLAG_DESCRIPTIONS: Record<FundamentalRedFlag, { label: string; detail: string }> = {
  RISING_DEBT: {
    label: "Elevated Leverage",
    detail: "Debt-to-Equity is 1.8x or higher—interest costs can squeeze cash during downturns.",
  },
  DECLINING_REVENUE: {
    label: "Shrinking Sales",
    detail: "Year-over-year revenue contracted by more than 3%.",
  },
  NEGATIVE_CASH_FLOW: {
    label: "Cash Burn",
    detail: "Operating cash flow is negative; the core business is spending more cash than it brings in.",
  },
  SHARE_DILUTION: {
    label: "Share Dilution",
    detail: "Company issued new shares this quarter, shrinking each existing shareholder's slice.",
  },
  EXTREME_VALUATION: {
    label: "Stretched P/E",
    detail: "Trading above 55x earnings—future growth expectations are priced for perfection.",
  },
  LOW_CASH_RUNWAY: {
    label: "Thin Cash Runway",
    detail: "Cash reserves cover fewer than 2.5 quarters of current cash burn.",
  },
  HYPE_DISCONNECT: {
    label: "Hype vs. Numbers Gap",
    detail: "High market buzz is outpacing actual revenue growth or profitability.",
  },
};

export function QuarterlyFilings({ company, currency = "USD" }: QuarterlyFilingsProps) {
  const reports = [...company.quarterlyReports].reverse().slice(0, 6);
  const latest = reports[0];

  if (!latest) {
    return (
      <div className="py-8 text-sm text-[#8B95A5]">
        No quarterly filings published yet.
      </div>
    );
  }

  // Filter out HYPE_DISCONNECT from official filing notes (that's discovered via The Wire in Phase 3)
  const filingSignals = latest.redFlags.filter((f) => f !== "HYPE_DISCONNECT");

  return (
    <div className="space-y-5">
      {/* Observable Filing Signals */}
      <div className="border-b border-white/[0.07] pb-4">
        <div className="text-xs font-medium uppercase tracking-wider text-[#8B95A5]">
          Latest Filing Check (Y{latest.year} Q{latest.quarter})
        </div>

        {filingSignals.length === 0 ? (
          <div className="mt-2.5 flex items-center gap-2 text-sm text-gain">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>No major balance-sheet red flags detected in the latest report.</span>
          </div>
        ) : (
          <ul className="mt-2.5 space-y-2">
            {filingSignals.map((flag) => {
              const info = FLAG_DESCRIPTIONS[flag];
              return (
                <li key={flag} className="flex items-start gap-2.5 text-xs leading-relaxed">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
                  <div>
                    <span className="font-medium text-[#EDF2F7]">{info.label}: </span>
                    <span className="text-[#9AA5B4]">{info.detail}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Desktop: Clean Tabular Financial Table */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-[#8B95A5]">
              <th className="py-2 pr-3 font-medium">Period</th>
              <th className="px-2 py-2 text-right font-medium">Revenue</th>
              <th className="px-2 py-2 text-right font-medium">YoY</th>
              <th className="px-2 py-2 text-right font-medium">Net Profit</th>
              <th className="px-2 py-2 text-right font-medium">Cash</th>
              <th className="px-2 py-2 text-right font-medium">Debt</th>
              <th className="pl-2 py-2 text-right font-medium">D/E</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] font-mono tabular-nums">
            {reports.map((r) => {
              const revPos = r.revenueGrowthYoYPct >= 0;
              const profPos = r.netProfitCents >= 0;
              const highDebt = r.debtToEquity >= 1.8;
              return (
                <tr key={`${r.year}-Q${r.quarter}`} className="hover:bg-surface/60">
                  <td className="py-2.5 pr-3 text-[#EDF2F7]">
                    Y{r.year} Q{r.quarter}
                  </td>
                  <td className="px-2 py-2.5 text-right text-[#EDF2F7]">
                    {formatBaseMoney(r.revenueCents, true, currency)}
                  </td>
                  <td className={`px-2 py-2.5 text-right ${revPos ? "text-gain" : "text-loss"}`}>
                    {revPos ? "+" : ""}
                    {r.revenueGrowthYoYPct.toFixed(1)}%
                  </td>
                  <td className={`px-2 py-2.5 text-right ${profPos ? "text-[#EDF2F7]" : "text-loss"}`}>
                    {formatBaseMoney(r.netProfitCents, true, currency)}
                  </td>
                  <td className="px-2 py-2.5 text-right text-[#A3AEBE]">
                    {formatBaseMoney(r.cashOnHandCents, true, currency)}
                  </td>
                  <td className="px-2 py-2.5 text-right text-[#A3AEBE]">
                    {formatBaseMoney(r.totalDebtCents, true, currency)}
                  </td>
                  <td className={`pl-2 py-2.5 text-right ${highDebt ? "text-warn" : "text-[#EDF2F7]"}`}>
                    {r.debtToEquity.toFixed(2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile: Purpose-Built Stacked Quarterly Ledger (Zero Horizontal Squeeze) */}
      <div className="divide-y divide-white/[0.07] sm:hidden">
        {reports.slice(0, 4).map((r) => {
          const revPos = r.revenueGrowthYoYPct >= 0;
          const profPos = r.netProfitCents >= 0;
          return (
            <div key={`${r.year}-Q${r.quarter}`} className="py-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-white">
                  Year {r.year} · Q{r.quarter}
                </span>
                <span className={`font-mono text-xs tabular-nums ${revPos ? "text-gain" : "text-loss"}`}>
                  {revPos ? "+" : ""}
                  {r.revenueGrowthYoYPct.toFixed(1)}% YoY
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#8B95A5]">Revenue</span>
                  <span className="font-mono text-[#EDF2F7] tabular-nums">
                    {formatBaseMoney(r.revenueCents, true, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8B95A5]">Net Profit</span>
                  <span
                    className={`font-mono tabular-nums ${
                      profPos ? "text-[#EDF2F7]" : "text-loss"
                    }`}
                  >
                    {formatBaseMoney(r.netProfitCents, true, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8B95A5]">Cash</span>
                  <span className="font-mono text-[#A3AEBE] tabular-nums">
                    {formatBaseMoney(r.cashOnHandCents, true, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8B95A5]">Debt / Eq</span>
                  <span
                    className={`font-mono tabular-nums ${
                      r.debtToEquity >= 1.8 ? "text-warn" : "text-[#EDF2F7]"
                    }`}
                  >
                    {r.debtToEquity.toFixed(2)}x
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
