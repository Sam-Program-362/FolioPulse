import { formatBaseMoney, type CurrencyCode } from "./currency";
import { getPortfolioSummary } from "./portfolio";
import type { SimulationState } from "./types";

export type GameMode = "ACADEMY" | "SANDBOX";

export type AcademyMissionId =
  | "INSPECT_FILING"
  | "FIRST_INVESTMENT"
  | "DIVERSIFY_TWO_SECTORS"
  | "FIRST_CLOSED_TRADE"
  | "SURVIVE_QUARTER"
  | "GRADUATE_3X";

export interface AcademySignals {
  hasInspectedFilings: boolean;
  currency?: CurrencyCode;
}

export interface AcademyMissionStatus {
  id: AcademyMissionId;
  step: number;
  title: string;
  description: string;
  completed: boolean;
  progressLabel: string;
}

export interface AcademyProgress {
  missions: AcademyMissionStatus[];
  completedCount: number;
  totalCount: number;
  activeMission: AcademyMissionStatus | null;
  isGraduated: boolean;
  graduationTargetCents: number;
}

export interface CrashCourseLesson {
  id: string;
  step: number;
  title: string;
  summary: string;
  takeaways: string[];
}

export const CRASH_COURSE_LESSONS: readonly CrashCourseLesson[] = [
  {
    id: "ownership",
    step: 1,
    title: "Shares Are Business Ownership, Not Lottery Tickets",
    summary:
      "FolioPulse simulates fundamental investing, not split-second day trading. Every ticker represents a fictional business with real revenue, profits, cash, and debt.",
    takeaways: [
      "Over weeks and quarters, stock prices gravitate toward a company's underlying earning power.",
      "Short-term price noise is normal—patience beats reacting to every daily dip.",
      "You earn returns two ways: rising share value as profits grow, and quarterly cash dividends.",
    ],
  },
  {
    id: "filings",
    step: 2,
    title: "How to Read Quarterly Filings in 30 Seconds",
    summary:
      "Every 60 in-game trading days, active companies publish official quarterly statements. Four numbers tell most of the story:",
    takeaways: [
      "Revenue YoY: Is the business actually growing sales year over year, or shrinking?",
      "Net Profit & Cash Flow: Positive cash flow funds growth; persistent cash burn drains runway.",
      "Debt-to-Equity (D/E): Above 1.8x is a warning zone—heavy debt can trigger bankruptcy in downturns.",
      "Share Dilution: Struggling firms often print new shares to survive, shrinking your slice of the pie.",
    ],
  },
  {
    id: "wire",
    step: 3,
    title: "The Wire: Separating Signal from Paid PR & Rumors",
    summary:
      "Just like real markets, FolioPulse has an in-game internet (Filings, News, Social, Forum). Not every headline is honest.",
    takeaways: [
      "Weak or cash-burning companies sometimes run undisclosed Paid PR hype campaigns on social feeds.",
      "Unverified forum rumors can spark fake panic dips on strong companies—or fake buyout pumps.",
      "Always hit 'Cross-check filings' on a hyped stock before committing your cash.",
    ],
  },
  {
    id: "autopsy",
    step: 4,
    title: "Diversification & Loss Autopsies",
    summary:
      "Spreading capital across multiple sectors cushions recessions. And when a trade goes wrong, FolioPulse helps you learn why.",
    takeaways: [
      "Whenever you sell at a realized loss or hold through a bankruptcy, you get a Loss Autopsy.",
      "The autopsy breaks down balance-sheet red flags and reveals any Paid PR or rumors that occurred.",
      "Profitable exits are yours to keep—autopsies only run on losses so you sharpen your edge.",
    ],
  },
];

export interface DeskTourStep {
  id: string;
  step: number;
  title: string;
  targetArea: string;
  body: string;
}

export const DESK_TOUR_STEPS: readonly DeskTourStep[] = [
  {
    id: "watchlist",
    step: 1,
    title: "Portfolio Strip & 24-Company Market",
    targetArea: "Left Rail (Desktop) · Portfolio & Market Tabs (Mobile)",
    body: "Track your Total Net Worth, Cash Reserve, and Invested Equity at the top. Search or filter all 24 fictional companies across 6 sectors to hunt for steady compounders or spot overhyped traps.",
  },
  {
    id: "desk",
    step: 2,
    title: "Active Company Desk & Quarterly Filings",
    targetArea: "Center Pane (Desktop) · Desk Tab (Mobile)",
    body: "Inspect interactive price charts (30D / 90D / ALL), check P/E, Debt/Equity, and Revenue YoY, then switch to 'Quarterly Filings' before opening a Buy or Sell order.",
  },
  {
    id: "wire",
    step: 3,
    title: "The Wire — Your In-Game Internet",
    targetArea: "Right Rail (Desktop) · Wire Tab (Mobile)",
    body: "Filter across Official Filings, News, Social, and Forum threads—or toggle the active $TICKER button to research one company. Click 'Cross-check filings' on any post to verify hype against hard numbers.",
  },
  {
    id: "clock",
    step: 4,
    title: "Compressed Market Clock",
    targetArea: "Top Bar",
    body: "Control time with Pause, 1x, 2x, 4x, or step forward 1 day at a time (+1d). Every 60 trading days brings fresh quarterly earnings, dividends, and potential bankruptcies.",
  },
];

export function evaluateAcademyProgress(
  sim: SimulationState,
  signals: AcademySignals
): AcademyProgress {
  const summary = getPortfolioSummary(sim);
  const graduationTargetCents = sim.portfolio.startingCashCents * 3;

  const hasBought = sim.portfolio.transactions.some((tx) => tx.type === "BUY");
  const hasClosedTrade = sim.portfolio.transactions.some(
    (tx) => tx.type === "SELL" || tx.type === "BANKRUPTCY_WIPEOUT"
  );

  const activeSectors = new Set<string>();
  for (const pos of Object.values(sim.portfolio.positions)) {
    const co = sim.companies[pos.ticker];
    if (co && co.status === "ACTIVE" && pos.shares > 0) {
      activeSectors.add(co.sector);
    }
  }
  const hasTwoSectors = activeSectors.size >= 2;
  const survivedQuarter = sim.currentDay >= 60 && summary.totalNetWorthCents > 0;
  const reached3x = summary.totalNetWorthCents >= graduationTargetCents;
  const cur: CurrencyCode = signals.currency ?? "USD";

  const missions: AcademyMissionStatus[] = [
    {
      id: "INSPECT_FILING",
      step: 1,
      title: "Do Your Homework",
      description: "Open the Quarterly Filings tab on any company (or click Cross-check filings in The Wire).",
      completed: signals.hasInspectedFilings,
      progressLabel: signals.hasInspectedFilings ? "Done" : "0 / 1 filing",
    },
    {
      id: "FIRST_INVESTMENT",
      step: 2,
      title: "Open Your First Stake",
      description: "Buy shares in a company after reviewing its balance sheet and valuation.",
      completed: hasBought,
      progressLabel: hasBought ? "Done" : "0 / 1 buy",
    },
    {
      id: "DIVERSIFY_TWO_SECTORS",
      step: 3,
      title: "Diversify Across 2 Sectors",
      description: "Hold active positions in at least 2 different sectors at the same time.",
      completed: hasTwoSectors,
      progressLabel: `${Math.min(2, activeSectors.size)} / 2 sectors`,
    },
    {
      id: "FIRST_CLOSED_TRADE",
      step: 4,
      title: "Complete Your First Exit",
      description: "Sell a position for your first realized profit or loss (losses generate a Loss Autopsy).",
      completed: hasClosedTrade,
      progressLabel: hasClosedTrade ? "Done" : "0 / 1 exit",
    },
    {
      id: "SURVIVE_QUARTER",
      step: 5,
      title: "Weather a Full Earnings Quarter",
      description: "Advance the market clock through Day 60 (Q1 earnings & dividends) with positive net worth.",
      completed: survivedQuarter,
      progressLabel: `Day ${Math.min(60, sim.currentDay)} / 60`,
    },
    {
      id: "GRADUATE_3X",
      step: 6,
      title: "Academy Graduation (3× Net Worth)",
      description: `Grow your Total Net Worth to ${formatBaseMoney(graduationTargetCents, false, cur)} (3× starting capital).`,
      completed: reached3x,
      progressLabel: `${formatBaseMoney(summary.totalNetWorthCents, false, cur)} / ${formatBaseMoney(graduationTargetCents, false, cur)}`,
    },
  ];

  const completedCount = missions.filter((m) => m.completed).length;
  const activeMission = missions.find((m) => !m.completed) ?? null;

  return {
    missions,
    completedCount,
    totalCount: missions.length,
    activeMission,
    isGraduated: reached3x,
    graduationTargetCents,
  };
}
