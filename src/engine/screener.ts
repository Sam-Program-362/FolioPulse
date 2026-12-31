import { getCalendarDate, TRADING_DAYS_PER_QUARTER } from "./marketEngine";
import type { CompanyState, ScreenerPresetId } from "./types";

export interface ScreenerPresetDef {
  id: ScreenerPresetId;
  label: string;
  description: string;
}

export const SCREENER_PRESETS: readonly ScreenerPresetDef[] = [
  { id: "ALL", label: "All", description: "Show all companies" },
  { id: "UNDERVALUED", label: "P/E < 15", description: "Profitable companies trading below 15× earnings" },
  { id: "DIVIDEND", label: "Div ≥ 2%", description: "Active dividend payers yielding at least 2% annually" },
  { id: "LOW_DEBT", label: "Low Debt", description: "Conservative balance sheets with Debt/Equity ≤ 0.60×" },
  { id: "HIGH_GROWTH", label: "Growth ≥ 15%", description: "Revenue expanding 15%+ year-over-year" },
  { id: "CLEAN_FILING", label: "0 Red Flags", description: "Latest quarterly filing has zero fundamental red flags" },
] as const;

export function calcAnnualDividendYieldPct(company: CompanyState): number {
  if (company.status !== "ACTIVE" || company.priceCents <= 0) return 0;
  const latest = company.quarterlyReports[company.quarterlyReports.length - 1];
  if (!latest || latest.dividendPerShareCents <= 0) return 0;
  return ((latest.dividendPerShareCents * 4) / company.priceCents) * 100;
}

export function matchesScreenerPreset(
  company: CompanyState,
  preset: ScreenerPresetId
): boolean {
  if (preset === "ALL") return true;
  if (company.status !== "ACTIVE") return false;
  const latest = company.quarterlyReports[company.quarterlyReports.length - 1];
  if (!latest) return false;

  switch (preset) {
    case "UNDERVALUED":
      return latest.peRatio !== null && latest.peRatio > 0 && latest.peRatio < 15;
    case "DIVIDEND":
      return calcAnnualDividendYieldPct(company) >= 2;
    case "LOW_DEBT":
      return latest.debtToEquity <= 0.6;
    case "HIGH_GROWTH":
      return latest.revenueGrowthYoYPct >= 15;
    case "CLEAN_FILING":
      return latest.redFlags.length === 0;
    default:
      return true;
  }
}

export function getScreenerMetricBadge(
  company: CompanyState,
  preset: ScreenerPresetId
): string | null {
  if (preset === "ALL" || company.status !== "ACTIVE") return null;
  const latest = company.quarterlyReports[company.quarterlyReports.length - 1];
  if (!latest) return null;

  switch (preset) {
    case "UNDERVALUED":
      return latest.peRatio !== null ? `P/E ${latest.peRatio.toFixed(1)}×` : null;
    case "DIVIDEND":
      return `Div ${calcAnnualDividendYieldPct(company).toFixed(1)}%`;
    case "LOW_DEBT":
      return `D/E ${latest.debtToEquity.toFixed(2)}×`;
    case "HIGH_GROWTH":
      return `Rev +${latest.revenueGrowthYoYPct.toFixed(0)}%`;
    case "CLEAN_FILING":
      return "Clean";
    default:
      return null;
  }
}

export interface EarningsCountdown {
  daysRemaining: number;
  nextEarningsDay: number;
  nextQuarterLabel: string;
}

export function getNextEarningsCountdown(currentDay: number): EarningsCountdown {
  const safeDay = Math.max(1, Math.floor(currentDay));
  const rem = TRADING_DAYS_PER_QUARTER - (safeDay % TRADING_DAYS_PER_QUARTER);
  const daysRemaining = rem === 0 ? TRADING_DAYS_PER_QUARTER : rem;
  const nextEarningsDay = safeDay + daysRemaining;
  const cal = getCalendarDate(nextEarningsDay);
  return {
    daysRemaining,
    nextEarningsDay,
    nextQuarterLabel: `Y${cal.year} Q${cal.quarter}`,
  };
}
