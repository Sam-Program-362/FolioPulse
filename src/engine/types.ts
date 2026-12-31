import type { BaseCents } from "./currency";

export type SectorId =
  | "TECH"
  | "ENERGY"
  | "CONSUMER"
  | "HEALTHCARE"
  | "FINANCE"
  | "STARTUPS";

export type CompanyArchetype =
  | "COMPOUNDER"
  | "DIVIDEND_ANCHOR"
  | "HYPE_TRAP"
  | "TURNAROUND"
  | "DEBT_BOMB"
  | "HIGH_BETA_STARTUP";

export type MacroPhase =
  | "EXPANSION"
  | "BOOM"
  | "SLOWDOWN"
  | "RECESSION"
  | "RECOVERY";

export type ClockMode = "ACTIVE_ONLY" | "AFK_LIVING";

export type ScenarioId =
  | "STANDARD"
  | "RECESSION_CRUNCH"
  | "HYPE_BUBBLE"
  | "DIVIDEND_RETIREMENT";
export type ScreenerPresetId =
  | "ALL"
  | "UNDERVALUED"
  | "DIVIDEND"
  | "LOW_DEBT"
  | "HIGH_GROWTH"
  | "CLEAN_FILING";

export type CorporateActionType =
  | "BUYBACK"
  | "DIVIDEND_HIKE"
  | "DIVIDEND_CUT"
  | "STOCK_SPLIT";

export interface CorporateActionEvent {
  id: string;
  day: number;
  ticker: string;
  type: CorporateActionType;
  summary: string;
  detailValue?: number;
}
export type ClockSpeed = 0 | 1 | 2 | 4;

export type FundamentalRedFlag =
  | "RISING_DEBT"
  | "DECLINING_REVENUE"
  | "NEGATIVE_CASH_FLOW"
  | "SHARE_DILUTION"
  | "EXTREME_VALUATION"
  | "LOW_CASH_RUNWAY"
  | "HYPE_DISCONNECT";

export type WireChannel = "FILING" | "NEWS" | "SOCIAL" | "FORUM";

/**
 * Hidden ground-truth veracity of an in-game wire item.
 * NEVER shown on the live feed; revealed retroactively inside Loss Autopsies
 * so players learn to cross-check hype against official quarterly filings.
 */
export type WireTruth =
  | "FACTUAL"
  | "PAID_PR"
  | "FAKE_RUMOR"
  | "REAL_LEAK"
  | "DELAYED_DISCLOSURE";

export type WireCategory =
  | "SECTOR_CATALYST"
  | "STORY_ARC"
  | "EARNINGS_CALENDAR"
  | "MACRO"
  | "INFO_WARFARE";

export type StoryArcKind =
  | "PRODUCT_LAUNCH"
  | "SUPPLY_SHOCK"
  | "DEBT_CRUNCH"
  | "CLINICAL_TRIAL"
  | "REGULATORY_REVIEW"
  | "CONTRACT_WIN";

export interface ActiveStoryArc {
  id: string;
  kind: StoryArcKind;
  ticker: string;
  sector: SectorId;
  startDay: number;
  nextBeatDay: number;
  currentBeat: number;
  totalBeats: 2 | 3;
  outcome: "POSITIVE" | "NEGATIVE";
}

export interface WireItem {
  id: string;
  day: number;
  channel: WireChannel;
  sourceName: string;
  sourceHandle: string;
  ticker?: string;
  sector?: SectorId;
  headline: string;
  body: string;
  /** Hidden truth class used by Loss Autopsies and sentiment physics */
  truth: WireTruth;
  /** Immediate sentiment impulse applied to target company (-0.4..+0.4) */
  sentimentImpulse: number;
  /** Immediate hype impulse applied to target company (0..+0.4) */
  hypeImpulse: number;
  /** Template identifier used for 30-item anti-repeat cooldown */
  templateId?: string;
  /** Optional story-arc metadata for multi-day developing storylines */
  arcId?: string;
  arcBeat?: number;
  arcTotalBeats?: number;
  category?: WireCategory;
  /** Optional BaseCents tokens (e.g. {{price}}, {{cash}}) rendered in active display currency */
  moneyTokens?: Record<string, BaseCents>;
}

export interface AutopsyWireClue {
  day: number;
  sourceName: string;
  channel: WireChannel;
  truth: WireTruth;
  headline: string;
  takeaway: string;
}

export interface QuarterlyReport {
  quarter: 1 | 2 | 3 | 4;
  year: number;
  dayPublished: number;
  revenueCents: BaseCents;
  netProfitCents: BaseCents;
  operatingCashFlowCents: BaseCents;
  cashOnHandCents: BaseCents;
  totalDebtCents: BaseCents;
  equityCents: BaseCents;
  sharesOutstanding: number;
  epsCents: BaseCents;
  peRatio: number | null;
  debtToEquity: number;
  revenueGrowthYoYPct: number;
  dividendPerShareCents: BaseCents;
  redFlags: FundamentalRedFlag[];
}

export interface HiddenFundamentals {
  /** Expected annual revenue growth rate in normal macro conditions (e.g. 0.14 = +14%/yr) */
  baseRevenueGrowthAnnual: number;
  /** Target net profit margin (e.g. 0.18 = 18%, or negative for cash-burning firms) */
  targetNetMargin: number;
  /** 0..1: Higher integrity resists accounting spin and reckless debt */
  managementIntegrity: number;
  /** 0..1: Stronger moat cushions revenue during recessions */
  moatStrength: number;
  /** 0..1: Likelihood of issuing dilutive equity when cash runs low */
  dilutionPropensity: number;
  /** Target dividend payout ratio of positive quarterly net profit (0..0.6) */
  dividendPayoutRatio: number;
  /** Sensitivity to macro swings (0.5 = defensive, 1.6 = cyclical) */
  sectorBeta: number;
}

export interface CompanyState {
  id: string;
  ticker: string;
  name: string;
  sector: SectorId;
  archetype: CompanyArchetype;
  tagline: string;
  foundedYear: number;
  status: "ACTIVE" | "BANKRUPT";
  bankruptDay: number | null;
  hidden: HiddenFundamentals;
  priceCents: BaseCents;
  prevDayPriceCents: BaseCents;
  intrinsicValueCents: BaseCents;
  /** -1 (extreme panic) to +1 (extreme euphoria) */
  sentimentScore: number;
  /** 0 (quiet) to 1 (viral media frenzy) */
  hypeScore: number;
  /** Rolling history of closing prices (capped at 260 trading days) */
  priceHistory: BaseCents[];
  /** Historical & newly published quarterly financial reports (newest last) */
  quarterlyReports: QuarterlyReport[];
  /** Consecutive quarters of negative operating cash flow */
  consecutiveLossQuarters: number;
}

export interface Position {
  ticker: string;
  shares: number;
  avgCostBasisCents: BaseCents;
  totalInvestedCents: BaseCents;
  realizedPnlCents: BaseCents;
  dividendsReceivedCents: BaseCents;
  /** Red flags present on the company when the player opened/added to this position */
  entryRedFlags: FundamentalRedFlag[];
  entryDay: number;
  /** Archived non-factual wire clues encountered during this hold so 200+ day holds preserve early clues */
  encounteredWireClues?: AutopsyWireClue[];
  /** Optional player-written investment thesis note (surfaced in Loss Autopsies) */
  thesisNote?: string;
}

export type TransactionType = "BUY" | "SELL" | "DIVIDEND" | "BANKRUPTCY_WIPEOUT";

export interface TaxConfig {
  enabled: boolean;
  /** Transaction levy (STT / stamp duty / regulatory fee) in basis points (10 = 0.10%) */
  transactionLevyBps: number;
  /** Short-Term Capital Gains rate in basis points (< longTermHoldDays) */
  stcgRateBps: number;
  /** Long-Term Capital Gains rate in basis points (>= longTermHoldDays) */
  ltcgRateBps: number;
  /** Dividend withholding tax in basis points */
  dividendTaxBps: number;
  /** Minimum holding period in trading days for LTCG (240 = 1 market year) */
  longTermHoldDays: number;
}

export interface Transaction {
  id: string;
  day: number;
  type: TransactionType;
  ticker: string;
  shares: number;
  priceCents: BaseCents;
  totalCents: BaseCents;
  realizedPnlCents?: BaseCents;
  feeCents?: BaseCents;
  taxCents?: BaseCents;
  taxTerm?: "STCG" | "LTCG";
  lossOffsetUsedCents?: BaseCents;
  /** Whole shares automatically purchased via Auto-DRIP on a DIVIDEND transaction */
  dripShares?: number;
}

export interface LimitOrder {
  id: string;
  ticker: string;
  side: "BUY" | "SELL";
  shares: number;
  limitPriceCents: BaseCents;
  createdDay: number;
}

export interface EtfPosition {
  shares: number;
  avgCostBasisCents: BaseCents;
  totalInvestedCents: BaseCents;
  realizedPnlCents: BaseCents;
  entryDay: number;
}

export interface IndexBenchmarkState {
  ticker: "FPX24";
  name: string;
  /** Initial equal-weighted average price of all 24 companies on Day 1 (in BaseCents) */
  baseAveragePriceCents: number;
  /** Current index/ETF share price in BaseCents (starts at 10_000 = $100.00) */
  priceCents: BaseCents;
  prevDayPriceCents: BaseCents;
  /** Rolling daily index price history (capped at 260 entries) */
  priceHistory: BaseCents[];
}

export interface LossAutopsyHint {
  id: string;
  day: number;
  ticker: string;
  companyName: string;
  cause: "REALIZED_LOSS" | "BANKRUPTCY";
  lossCents: BaseCents;
  lossPct: number;
  entryDay: number;
  holdDays: number;
  entryRedFlags: FundamentalRedFlag[];
  exitRedFlags: FundamentalRedFlag[];
  priceToIntrinsicAtExit: number | null;
  summary: string;
  /** Information warfare items (Paid PR, Fake Rumors, Delayed Disclosures, Real Leaks) linked to this loss */
  infoWarfareClues: AutopsyWireClue[];
  /** Player's original investment thesis note at time of exit/bankruptcy, if recorded */
  thesisNote?: string;
}

export interface PortfolioState {
  startingCashCents: BaseCents;
  cashCents: BaseCents;
  positions: Record<string, Position>;
  transactions: Transaction[];
  lossAutopsies: LossAutopsyHint[];
  /** Rolling daily net worth snapshots (capped at 260 entries) */
  netWorthHistory: BaseCents[];
  /** Cumulative transaction levies, capital gains taxes, and dividend withholding paid */
  totalTaxesPaidCents?: BaseCents;
  /** Carryforward credit from realized losses & bankruptcies that offsets future capital gains */
  taxLossCarryforwardCents?: BaseCents;
  /** Good-Til-Cancelled pending limit buy/sell orders */
  limitOrders?: LimitOrder[];
  /** Passive holding in the FPX 24 equal-weighted market index ETF */
  etfPosition?: EtfPosition | null;
  /** Automatically reinvest quarterly dividends into whole shares of the paying company */
  autoDrip?: boolean;
}

export interface ClockConfig {
  mode: ClockMode;
  speed: ClockSpeed;
  /** Real seconds per in-game trading day at 1x speed (default 60s) */
  secondsPerDay: number;
  /** Trading days simulated per real AFK hour when mode === AFK_LIVING (default 2.5 -> 60 days/24h) */
  afkDaysPerRealHour: number;
  /** Max trading days simulated while AFK (null = hardcore uncapped) */
  maxOfflineDaysCap: number | null;
  autoPauseOnMajorEvent: boolean;
  lastActiveTimestampMs: number;
}

export interface SimulationState {
  seed: number;
  rngState: number;
  /** 1-based trading day counter (5 days/week, 60 days/quarter, 240 days/year) */
  currentDay: number;
  macroPhase: MacroPhase;
  macroDaysRemaining: number;
  /** Annualized base interest rate in basis points (e.g. 425 = 4.25%) */
  interestRateBps: number;
  companies: Record<string, CompanyState>;
  companyOrder: string[];
  portfolio: PortfolioState;
  clock: ClockConfig;
  /** Realistic equity tax & transaction levy configuration (defaults to enabled US regime) */
  taxConfig?: TaxConfig;
  /** Rolling in-game internet wire feed (newest first, capped at 120 items) */
  wireItems: WireItem[];
  /** Developing 2-3 beat multi-day story arcs */
  activeStoryArcs?: ActiveStoryArc[];
  /** FPX 24 equal-weighted market index benchmark & tradable ETF state */
  benchmark?: IndexBenchmarkState;
  /** Player-pinned watchlist tickers */
  watchlist?: string[];
  /** Recent corporate actions (buybacks, dividend hikes/cuts, 2-for-1 stock splits) */
  corporateActions?: CorporateActionEvent[];
  /** Optional curated market challenge scenario identifier */
  scenarioId?: ScenarioId;
  nextTxSeq: number;
  nextWireSeq: number;
  nextArcSeq?: number;
  nextOrderSeq?: number;
  nextCorporateActionSeq?: number;
}

export interface AfkMover {
  ticker: string;
  name: string;
  changePct: number;
}

export interface AfkBriefing {
  daysSimulated: number;
  wasCapped: boolean;
  capDaysApplied: number | null;
  startDay: number;
  endDay: number;
  startNetWorthCents: BaseCents;
  endNetWorthCents: BaseCents;
  netWorthDeltaCents: BaseCents;
  dividendsEarnedCents: BaseCents;
  earningsReleasedCount: number;
  bankruptcies: string[];
  topGainer: AfkMover | null;
  topLoser: AfkMover | null;
}

export interface PortfolioSummary {
  cashCents: BaseCents;
  investedValueCents: BaseCents;
  totalNetWorthCents: BaseCents;
  totalUnrealizedPnlCents: BaseCents;
  totalRealizedPnlCents: BaseCents;
  totalDividendsCents: BaseCents;
  totalTaxesPaidCents: BaseCents;
  taxLossCarryforwardCents: BaseCents;
  totalReturnPct: number;
  etfValueCents: BaseCents;
  benchmarkReturnPct: number;
  alphaPct: number;
  sectorAllocationPct: Partial<Record<SectorId, number>>;
}

export interface TradeResult {
  ok: boolean;
  error?: string;
  state: SimulationState;
  transaction?: Transaction;
  autopsy?: LossAutopsyHint;
}

export interface DayStepResult {
  state: SimulationState;
  earningsPublishedTickers: string[];
  bankruptTickers: string[];
  dividendsPaidCents: BaseCents;
  macroChangedTo: MacroPhase | null;
  newWireItems: WireItem[];
  limitOrdersFilledCount?: number;
  corporateActionsTriggered?: CorporateActionEvent[];
}
