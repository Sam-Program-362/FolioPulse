import { toBaseCents } from "./currency";
import { nextNormal, nextRange } from "./rng";
import type {
  CompanyArchetype,
  CompanyState,
  FundamentalRedFlag,
  HiddenFundamentals,
  QuarterlyReport,
  SectorId,
} from "./types";

interface CompanyBlueprint {
  ticker: string;
  name: string;
  sector: SectorId;
  archetype: CompanyArchetype;
  tagline: string;
  foundedYear: number;
  /** Starting annual revenue in USD millions */
  annualRevenueM: number;
  /** Starting net margin (e.g. 0.16 = 16%) */
  initialNetMargin: number;
  /** Starting cash in USD millions */
  cashM: number;
  /** Starting total debt in USD millions */
  debtM: number;
  /** Starting book equity in USD millions */
  equityM: number;
  /** Shares outstanding in millions */
  sharesM: number;
  initialSentiment: number;
  initialHype: number;
  hidden: HiddenFundamentals;
}

export const SECTOR_LABELS: Record<SectorId, string> = {
  TECH: "Technology",
  ENERGY: "Clean Energy",
  CONSUMER: "Consumer Staples",
  HEALTHCARE: "Healthcare",
  FINANCE: "Finance",
  STARTUPS: "Startups & Growth",
};

const COMPANY_BLUEPRINTS: CompanyBlueprint[] = [
  // === TECHNOLOGY (4) ===
  {
    ticker: "STRX",
    name: "StrataCore Systems",
    sector: "TECH",
    archetype: "COMPOUNDER",
    tagline: "Enterprise database infrastructure with 94% renewal retention and disciplined R&D.",
    foundedYear: 2011,
    annualRevenueM: 1480,
    initialNetMargin: 0.21,
    cashM: 420,
    debtM: 180,
    equityM: 920,
    sharesM: 60,
    initialSentiment: 0.1,
    initialHype: 0.18,
    hidden: {
      baseRevenueGrowthAnnual: 0.16,
      targetNetMargin: 0.23,
      managementIntegrity: 0.9,
      moatStrength: 0.86,
      dilutionPropensity: 0.08,
      dividendPayoutRatio: 0.1,
      sectorBeta: 1.05,
    },
  },
  {
    ticker: "HYPR",
    name: "HyperNova AI Cloud",
    sector: "TECH",
    archetype: "HYPE_TRAP",
    tagline: "Viral keynote darling promising autonomous cloud miracles while burning cash on marketing.",
    foundedYear: 2020,
    annualRevenueM: 310,
    initialNetMargin: -0.14,
    cashM: 95,
    debtM: 340,
    equityM: 145,
    sharesM: 45,
    initialSentiment: 0.68,
    initialHype: 0.84,
    hidden: {
      baseRevenueGrowthAnnual: 0.03,
      targetNetMargin: -0.12,
      managementIntegrity: 0.25,
      moatStrength: 0.22,
      dilutionPropensity: 0.78,
      dividendPayoutRatio: 0,
      sectorBeta: 1.55,
    },
  },
  {
    ticker: "PIXN",
    name: "PixelNex Media",
    sector: "TECH",
    archetype: "TURNAROUND",
    tagline: "Legacy digital studio cutting bloated ad-tech units to refocus on subscription tools.",
    foundedYear: 2008,
    annualRevenueM: 860,
    initialNetMargin: 0.04,
    cashM: 165,
    debtM: 310,
    equityM: 410,
    sharesM: 52,
    initialSentiment: -0.22,
    initialHype: 0.12,
    hidden: {
      baseRevenueGrowthAnnual: 0.09,
      targetNetMargin: 0.13,
      managementIntegrity: 0.72,
      moatStrength: 0.56,
      dilutionPropensity: 0.25,
      dividendPayoutRatio: 0.05,
      sectorBeta: 1.15,
    },
  },
  {
    ticker: "QBIT",
    name: "QubitForge Labs",
    sector: "TECH",
    archetype: "HIGH_BETA_STARTUP",
    tagline: "Photonic silicon developer with breakthrough lab benchmarks and volatile contract cycles.",
    foundedYear: 2022,
    annualRevenueM: 190,
    initialNetMargin: -0.05,
    cashM: 140,
    debtM: 55,
    equityM: 210,
    sharesM: 38,
    initialSentiment: 0.28,
    initialHype: 0.52,
    hidden: {
      baseRevenueGrowthAnnual: 0.26,
      targetNetMargin: 0.14,
      managementIntegrity: 0.74,
      moatStrength: 0.65,
      dilutionPropensity: 0.45,
      dividendPayoutRatio: 0,
      sectorBeta: 1.6,
    },
  },

  // === CLEAN ENERGY (4) ===
  {
    ticker: "VLTG",
    name: "VoltGrid Storage",
    sector: "ENERGY",
    archetype: "COMPOUNDER",
    tagline: "Utility-scale iron-air battery builder with multi-year grid backlogs and low leverage.",
    foundedYear: 2014,
    annualRevenueM: 1120,
    initialNetMargin: 0.17,
    cashM: 310,
    debtM: 190,
    equityM: 640,
    sharesM: 50,
    initialSentiment: 0.08,
    initialHype: 0.2,
    hidden: {
      baseRevenueGrowthAnnual: 0.18,
      targetNetMargin: 0.19,
      managementIntegrity: 0.88,
      moatStrength: 0.8,
      dilutionPropensity: 0.12,
      dividendPayoutRatio: 0.08,
      sectorBeta: 1.0,
    },
  },
  {
    ticker: "HYDR",
    name: "HydroBase Utilities",
    sector: "ENERGY",
    archetype: "DIVIDEND_ANCHOR",
    tagline: "Regulated hydro and transmission network delivering predictable quarterly cash payouts.",
    foundedYear: 1989,
    annualRevenueM: 2450,
    initialNetMargin: 0.16,
    cashM: 520,
    debtM: 980,
    equityM: 1620,
    sharesM: 95,
    initialSentiment: 0.02,
    initialHype: 0.06,
    hidden: {
      baseRevenueGrowthAnnual: 0.05,
      targetNetMargin: 0.16,
      managementIntegrity: 0.92,
      moatStrength: 0.88,
      dilutionPropensity: 0.05,
      dividendPayoutRatio: 0.48,
      sectorBeta: 0.6,
    },
  },
  {
    ticker: "SOLR",
    name: "Solarix Arrays",
    sector: "ENERGY",
    archetype: "HIGH_BETA_STARTUP",
    tagline: "Next-gen perovskite solar panel fabricator scaling rapidly into commercial rooftops.",
    foundedYear: 2021,
    annualRevenueM: 280,
    initialNetMargin: 0.02,
    cashM: 135,
    debtM: 95,
    equityM: 230,
    sharesM: 42,
    initialSentiment: 0.24,
    initialHype: 0.48,
    hidden: {
      baseRevenueGrowthAnnual: 0.24,
      targetNetMargin: 0.12,
      managementIntegrity: 0.7,
      moatStrength: 0.58,
      dilutionPropensity: 0.42,
      dividendPayoutRatio: 0,
      sectorBeta: 1.45,
    },
  },
  {
    ticker: "CLRN",
    name: "ClearFlame Fuels",
    sector: "ENERGY",
    archetype: "DEBT_BOMB",
    tagline: "Heavily leveraged biofuel refiner squeezed by feedstock costs and maturing bond covenants.",
    foundedYear: 2012,
    annualRevenueM: 640,
    initialNetMargin: -0.09,
    cashM: 52,
    debtM: 690,
    equityM: 210,
    sharesM: 65,
    initialSentiment: -0.15,
    initialHype: 0.22,
    hidden: {
      baseRevenueGrowthAnnual: -0.07,
      targetNetMargin: -0.11,
      managementIntegrity: 0.3,
      moatStrength: 0.2,
      dilutionPropensity: 0.8,
      dividendPayoutRatio: 0,
      sectorBeta: 1.4,
    },
  },

  // === CONSUMER STAPLES (4) ===
  {
    ticker: "KRNL",
    name: "Kernel Foods Group",
    sector: "CONSUMER",
    archetype: "DIVIDEND_ANCHOR",
    tagline: "Household pantry and grain supplier with steady pricing power across economic cycles.",
    foundedYear: 1978,
    annualRevenueM: 3100,
    initialNetMargin: 0.13,
    cashM: 610,
    debtM: 740,
    equityM: 1580,
    sharesM: 110,
    initialSentiment: -0.05,
    initialHype: 0.08,
    hidden: {
      baseRevenueGrowthAnnual: 0.06,
      targetNetMargin: 0.14,
      managementIntegrity: 0.9,
      moatStrength: 0.85,
      dilutionPropensity: 0.04,
      dividendPayoutRatio: 0.45,
      sectorBeta: 0.55,
    },
  },
  {
    ticker: "VITA",
    name: "VitaPure Essentials",
    sector: "CONSUMER",
    archetype: "COMPOUNDER",
    tagline: "Direct-to-pharmacy hydration and personal-care brand expanding steadily into 14 regions.",
    foundedYear: 2015,
    annualRevenueM: 940,
    initialNetMargin: 0.18,
    cashM: 260,
    debtM: 130,
    equityM: 540,
    sharesM: 48,
    initialSentiment: 0.09,
    initialHype: 0.22,
    hidden: {
      baseRevenueGrowthAnnual: 0.15,
      targetNetMargin: 0.19,
      managementIntegrity: 0.86,
      moatStrength: 0.78,
      dilutionPropensity: 0.08,
      dividendPayoutRatio: 0.15,
      sectorBeta: 0.75,
    },
  },
  {
    ticker: "FZUP",
    name: "FizzUp Beverages",
    sector: "CONSUMER",
    archetype: "HYPE_TRAP",
    tagline: "Influencer-backed energy soda flooding social feeds while supermarket reorder rates slip.",
    foundedYear: 2021,
    annualRevenueM: 260,
    initialNetMargin: -0.08,
    cashM: 68,
    debtM: 250,
    equityM: 120,
    sharesM: 40,
    initialSentiment: 0.58,
    initialHype: 0.78,
    hidden: {
      baseRevenueGrowthAnnual: -0.02,
      targetNetMargin: -0.09,
      managementIntegrity: 0.28,
      moatStrength: 0.18,
      dilutionPropensity: 0.72,
      dividendPayoutRatio: 0,
      sectorBeta: 1.25,
    },
  },
  {
    ticker: "BRWN",
    name: "Bramble & Loom Retail",
    sector: "CONSUMER",
    archetype: "TURNAROUND",
    tagline: "Home-goods chain closing underperforming mall leases and rebuilding private-label margins.",
    foundedYear: 1996,
    annualRevenueM: 1420,
    initialNetMargin: 0.03,
    cashM: 190,
    debtM: 420,
    equityM: 530,
    sharesM: 70,
    initialSentiment: -0.26,
    initialHype: 0.1,
    hidden: {
      baseRevenueGrowthAnnual: 0.07,
      targetNetMargin: 0.1,
      managementIntegrity: 0.74,
      moatStrength: 0.54,
      dilutionPropensity: 0.2,
      dividendPayoutRatio: 0.12,
      sectorBeta: 0.95,
    },
  },

  // === HEALTHCARE (4) ===
  {
    ticker: "NEUR",
    name: "NeuroPulse MedTech",
    sector: "HEALTHCARE",
    archetype: "COMPOUNDER",
    tagline: "Non-invasive surgical monitoring hardware with recurring sensor cartridge revenue.",
    foundedYear: 2013,
    annualRevenueM: 1260,
    initialNetMargin: 0.22,
    cashM: 380,
    debtM: 160,
    equityM: 780,
    sharesM: 54,
    initialSentiment: 0.12,
    initialHype: 0.19,
    hidden: {
      baseRevenueGrowthAnnual: 0.15,
      targetNetMargin: 0.23,
      managementIntegrity: 0.91,
      moatStrength: 0.87,
      dilutionPropensity: 0.06,
      dividendPayoutRatio: 0.12,
      sectorBeta: 0.72,
    },
  },
  {
    ticker: "HLTH",
    name: "Helios Clinics",
    sector: "HEALTHCARE",
    archetype: "DIVIDEND_ANCHOR",
    tagline: "Regional outpatient diagnostics and clinic operator with stable insurance contracts.",
    foundedYear: 1994,
    annualRevenueM: 2150,
    initialNetMargin: 0.14,
    cashM: 440,
    debtM: 620,
    equityM: 1210,
    sharesM: 82,
    initialSentiment: 0.03,
    initialHype: 0.07,
    hidden: {
      baseRevenueGrowthAnnual: 0.06,
      targetNetMargin: 0.15,
      managementIntegrity: 0.88,
      moatStrength: 0.82,
      dilutionPropensity: 0.05,
      dividendPayoutRatio: 0.42,
      sectorBeta: 0.62,
    },
  },
  {
    ticker: "BIOC",
    name: "BioCrest Therapeutics",
    sector: "HEALTHCARE",
    archetype: "HIGH_BETA_STARTUP",
    tagline: "Targeted biologics developer with two late-stage candidates and high R&D variance.",
    foundedYear: 2019,
    annualRevenueM: 160,
    initialNetMargin: -0.1,
    cashM: 155,
    debtM: 48,
    equityM: 225,
    sharesM: 36,
    initialSentiment: 0.18,
    initialHype: 0.44,
    hidden: {
      baseRevenueGrowthAnnual: 0.25,
      targetNetMargin: 0.16,
      managementIntegrity: 0.76,
      moatStrength: 0.68,
      dilutionPropensity: 0.48,
      dividendPayoutRatio: 0,
      sectorBeta: 1.35,
    },
  },
  {
    ticker: "MDVX",
    name: "MedVex Diagnostics",
    sector: "HEALTHCARE",
    archetype: "DEBT_BOMB",
    tagline: "Rapid-testing lab roll-up drowning in acquisition debt after post-boom demand collapsed.",
    foundedYear: 2016,
    annualRevenueM: 520,
    initialNetMargin: -0.12,
    cashM: 44,
    debtM: 580,
    equityM: 185,
    sharesM: 58,
    initialSentiment: -0.18,
    initialHype: 0.24,
    hidden: {
      baseRevenueGrowthAnnual: -0.09,
      targetNetMargin: -0.13,
      managementIntegrity: 0.24,
      moatStrength: 0.18,
      dilutionPropensity: 0.85,
      dividendPayoutRatio: 0,
      sectorBeta: 1.2,
    },
  },

  // === FINANCE (4) ===
  {
    ticker: "PAYV",
    name: "PayVault Networks",
    sector: "FINANCE",
    archetype: "COMPOUNDER",
    tagline: "B2B merchant settlement rail earning tiny fee slices on rising transaction volume.",
    foundedYear: 2012,
    annualRevenueM: 1680,
    initialNetMargin: 0.24,
    cashM: 510,
    debtM: 220,
    equityM: 1050,
    sharesM: 68,
    initialSentiment: 0.14,
    initialHype: 0.21,
    hidden: {
      baseRevenueGrowthAnnual: 0.14,
      targetNetMargin: 0.25,
      managementIntegrity: 0.89,
      moatStrength: 0.88,
      dilutionPropensity: 0.05,
      dividendPayoutRatio: 0.18,
      sectorBeta: 1.0,
    },
  },
  {
    ticker: "TRST",
    name: "TrustHaven Bancorp",
    sector: "FINANCE",
    archetype: "DIVIDEND_ANCHOR",
    tagline: "Conservative commercial lender with fortress capital reserves and a 40-year payout streak.",
    foundedYear: 1982,
    annualRevenueM: 2850,
    initialNetMargin: 0.19,
    cashM: 780,
    debtM: 1120,
    equityM: 1980,
    sharesM: 105,
    initialSentiment: 0.04,
    initialHype: 0.06,
    hidden: {
      baseRevenueGrowthAnnual: 0.05,
      targetNetMargin: 0.19,
      managementIntegrity: 0.93,
      moatStrength: 0.84,
      dilutionPropensity: 0.04,
      dividendPayoutRatio: 0.5,
      sectorBeta: 0.82,
    },
  },
  {
    ticker: "APEX",
    name: "ApexVault Capital",
    sector: "FINANCE",
    archetype: "TURNAROUND",
    tagline: "Mid-market insurer repricing legacy policies under a new risk-disciplined CEO.",
    foundedYear: 2004,
    annualRevenueM: 1180,
    initialNetMargin: 0.05,
    cashM: 240,
    debtM: 390,
    equityM: 590,
    sharesM: 62,
    initialSentiment: -0.2,
    initialHype: 0.11,
    hidden: {
      baseRevenueGrowthAnnual: 0.08,
      targetNetMargin: 0.13,
      managementIntegrity: 0.78,
      moatStrength: 0.6,
      dilutionPropensity: 0.18,
      dividendPayoutRatio: 0.15,
      sectorBeta: 1.05,
    },
  },
  {
    ticker: "CRED",
    name: "CrediFlux Lending",
    sector: "FINANCE",
    archetype: "DEBT_BOMB",
    tagline: "Subprime buy-now-pay-later lender masking rising default rates behind aggressive originations.",
    foundedYear: 2018,
    annualRevenueM: 490,
    initialNetMargin: -0.07,
    cashM: 48,
    debtM: 640,
    equityM: 195,
    sharesM: 55,
    initialSentiment: 0.06,
    initialHype: 0.42,
    hidden: {
      baseRevenueGrowthAnnual: -0.06,
      targetNetMargin: -0.11,
      managementIntegrity: 0.22,
      moatStrength: 0.16,
      dilutionPropensity: 0.82,
      dividendPayoutRatio: 0,
      sectorBeta: 1.55,
    },
  },

  // === STARTUPS & GROWTH (4) ===
  {
    ticker: "SYNT",
    name: "SynthWave Materials",
    sector: "STARTUPS",
    archetype: "COMPOUNDER",
    tagline: "Lightweight carbon-ceramic composites supplier winning aerospace and EV chassis orders.",
    foundedYear: 2017,
    annualRevenueM: 620,
    initialNetMargin: 0.16,
    cashM: 195,
    debtM: 90,
    equityM: 380,
    sharesM: 34,
    initialSentiment: 0.11,
    initialHype: 0.25,
    hidden: {
      baseRevenueGrowthAnnual: 0.19,
      targetNetMargin: 0.19,
      managementIntegrity: 0.85,
      moatStrength: 0.77,
      dilutionPropensity: 0.12,
      dividendPayoutRatio: 0,
      sectorBeta: 1.15,
    },
  },
  {
    ticker: "ORBT",
    name: "OrbitMesh Logistics",
    sector: "STARTUPS",
    archetype: "HIGH_BETA_STARTUP",
    tagline: "Autonomous warehouse routing robotics startup expanding rapidly across port hubs.",
    foundedYear: 2021,
    annualRevenueM: 240,
    initialNetMargin: -0.04,
    cashM: 160,
    debtM: 60,
    equityM: 245,
    sharesM: 40,
    initialSentiment: 0.25,
    initialHype: 0.5,
    hidden: {
      baseRevenueGrowthAnnual: 0.27,
      targetNetMargin: 0.15,
      managementIntegrity: 0.75,
      moatStrength: 0.64,
      dilutionPropensity: 0.4,
      dividendPayoutRatio: 0,
      sectorBeta: 1.5,
    },
  },
  {
    ticker: "DRFT",
    name: "DriftCart Mobility",
    sector: "STARTUPS",
    archetype: "HYPE_TRAP",
    tagline: "Flashy urban micro-pod rideshare startup burning investor cash on billboard blitzes.",
    foundedYear: 2022,
    annualRevenueM: 210,
    initialNetMargin: -0.18,
    cashM: 62,
    debtM: 270,
    equityM: 115,
    sharesM: 46,
    initialSentiment: 0.62,
    initialHype: 0.82,
    hidden: {
      baseRevenueGrowthAnnual: 0.01,
      targetNetMargin: -0.16,
      managementIntegrity: 0.2,
      moatStrength: 0.15,
      dilutionPropensity: 0.85,
      dividendPayoutRatio: 0,
      sectorBeta: 1.6,
    },
  },
  {
    ticker: "FARM",
    name: "AeroHarvest AgTech",
    sector: "STARTUPS",
    archetype: "TURNAROUND",
    tagline: "Precision irrigation sensor maker pivoting from hardware leases to profitable SaaS analytics.",
    foundedYear: 2018,
    annualRevenueM: 390,
    initialNetMargin: 0.03,
    cashM: 115,
    debtM: 165,
    equityM: 240,
    sharesM: 32,
    initialSentiment: -0.18,
    initialHype: 0.14,
    hidden: {
      baseRevenueGrowthAnnual: 0.12,
      targetNetMargin: 0.14,
      managementIntegrity: 0.77,
      moatStrength: 0.61,
      dilutionPropensity: 0.22,
      dividendPayoutRatio: 0,
      sectorBeta: 1.1,
    },
  },
];

export function detectReportRedFlags(
  report: Pick<
    QuarterlyReport,
    | "revenueGrowthYoYPct"
    | "operatingCashFlowCents"
    | "cashOnHandCents"
    | "debtToEquity"
    | "peRatio"
  >,
  dilutedThisQuarter: boolean,
  hypeScore: number
): FundamentalRedFlag[] {
  const flags: FundamentalRedFlag[] = [];
  if (report.debtToEquity >= 1.8) flags.push("RISING_DEBT");
  if (report.revenueGrowthYoYPct <= -3) flags.push("DECLINING_REVENUE");
  if (report.operatingCashFlowCents < 0) flags.push("NEGATIVE_CASH_FLOW");
  if (dilutedThisQuarter) flags.push("SHARE_DILUTION");
  if (report.peRatio !== null && report.peRatio >= 55) flags.push("EXTREME_VALUATION");
  if (
    report.operatingCashFlowCents < 0 &&
    report.cashOnHandCents < Math.abs(report.operatingCashFlowCents) * 2.5
  ) {
    flags.push("LOW_CASH_RUNWAY");
  }
  if (hypeScore >= 0.65 && (report.revenueGrowthYoYPct < 5 || report.operatingCashFlowCents < 0)) {
    flags.push("HYPE_DISCONNECT");
  }
  return flags;
}

export function computeIntrinsicValueCents(
  reports: QuarterlyReport[],
  hidden: HiddenFundamentals
): number {
  if (reports.length === 0) return toBaseCents(10);
  const trailing = reports.slice(-4);
  const scale = 4 / trailing.length;
  const ttmRevenue = trailing.reduce((sum, r) => sum + r.revenueCents, 0) * scale;
  const ttmProfit = trailing.reduce((sum, r) => sum + r.netProfitCents, 0) * scale;
  const latest = trailing[trailing.length - 1];
  const shares = Math.max(1, latest.sharesOutstanding);

  // Earnings-based valuation (fair multiple scales with growth + moat)
  const fairPe = Math.max(
    8,
    Math.min(28, 12 + hidden.baseRevenueGrowthAnnual * 45 + hidden.moatStrength * 5)
  );
  const earningsVal = ttmProfit > 0 ? ttmProfit * fairPe : 0;

  // Revenue + Book floor for unprofitable growth/turnaround firms
  const revMultiple = Math.max(0.4, Math.min(3.2, 0.8 + hidden.baseRevenueGrowthAnnual * 5));
  const revFloorVal = ttmRevenue * revMultiple;
  const bookVal = Math.max(0, latest.equityCents);

  let enterpriseIntrinsic =
    ttmProfit > 0 ? Math.max(earningsVal, bookVal * 0.8) : Math.max(revFloorVal * 0.65, bookVal * 0.7);

  // Heavy leverage / low-runway discount
  if (latest.debtToEquity > 2.0) {
    const leveragePenalty = Math.max(0.25, 1 - (latest.debtToEquity - 2.0) * 0.22);
    enterpriseIntrinsic *= leveragePenalty;
  }
  if (
    latest.operatingCashFlowCents < 0 &&
    latest.cashOnHandCents < Math.abs(latest.operatingCashFlowCents) * 2
  ) {
    enterpriseIntrinsic *= 0.55;
  }

  const perShareCents = Math.round(enterpriseIntrinsic / shares);
  return Math.max(50, Math.min(toBaseCents(25_000), perShareCents));
}

export function createInitialCompanies(rngState: number): {
  companies: Record<string, CompanyState>;
  companyOrder: string[];
  rngState: number;
} {
  let rng = rngState;
  const companies: Record<string, CompanyState> = {};
  const companyOrder: string[] = [];

  for (const bp of COMPANY_BLUEPRINTS) {
    const shares = Math.round(bp.sharesM * 1_000_000);
    const baseQuarterlyRevCents = toBaseCents((bp.annualRevenueM * 1_000_000) / 4);
    const qGrowth = Math.pow(1 + bp.hidden.baseRevenueGrowthAnnual, 0.25) - 1;

    // Seed 4 historical quarters (Year 0 Q1..Q4) so Day 1 already has readable multi-quarter trends
    const reports: QuarterlyReport[] = [];
    let cashCents = toBaseCents(bp.cashM * 1_000_000);
    let debtCents = toBaseCents(bp.debtM * 1_000_000);
    let equityCents = toBaseCents(bp.equityM * 1_000_000);
    let prevRev = Math.round(baseQuarterlyRevCents / Math.pow(1 + qGrowth, 4));
    let lossStreak = 0;

    for (let q = 1; q <= 4; q++) {
      const noiseStep = nextNormal(rng);
      rng = noiseStep.nextState;
      const rev = Math.max(
        toBaseCents(1_000_000),
        Math.round(prevRev * (1 + qGrowth + noiseStep.value * 0.015))
      );
      const marginNoise = nextNormal(rng);
      rng = marginNoise.nextState;
      const margin = bp.initialNetMargin + marginNoise.value * 0.012;
      const netProfit = Math.round(rev * margin);
      const ocf = Math.round(netProfit * 1.05 + rev * 0.01);
      cashCents = Math.max(toBaseCents(1_000_000), cashCents + Math.round(ocf * 0.5));
      if (ocf < 0) {
        debtCents += Math.round(Math.abs(ocf) * 0.35);
        lossStreak += 1;
      } else {
        lossStreak = 0;
      }
      equityCents = Math.max(toBaseCents(5_000_000), equityCents + Math.round(netProfit * 0.6));
      const dToE = Number((debtCents / Math.max(1, equityCents)).toFixed(2));
      const yoyPct = Number((bp.hidden.baseRevenueGrowthAnnual * 100 + noiseStep.value * 2).toFixed(1));
      const epsCents = Math.round(netProfit / shares);
      const divPerShare =
        netProfit > 0 && bp.hidden.dividendPayoutRatio > 0
          ? Math.floor((netProfit * bp.hidden.dividendPayoutRatio) / shares)
          : 0;

      const partial = {
        quarter: q as 1 | 2 | 3 | 4,
        year: 0,
        dayPublished: (q - 4) * 60,
        revenueCents: rev,
        netProfitCents: netProfit,
        operatingCashFlowCents: ocf,
        cashOnHandCents: cashCents,
        totalDebtCents: debtCents,
        equityCents,
        sharesOutstanding: shares,
        epsCents,
        peRatio: null as number | null,
        debtToEquity: dToE,
        revenueGrowthYoYPct: yoyPct,
        dividendPerShareCents: divPerShare,
        redFlags: [] as FundamentalRedFlag[],
      };
      reports.push(partial);
      prevRev = rev;
    }

    const intrinsicCents = computeIntrinsicValueCents(reports, bp.hidden);

    // Opening market price reflects intrinsic value distorted by initial sentiment + hype
    const startJitter = nextRange(rng, -0.05, 0.05);
    rng = startJitter.nextState;
    const sentimentMultiplier = 1 + bp.initialSentiment * 0.42 + bp.initialHype * 0.25 + startJitter.value;
    const startPrice = Math.max(100, Math.round(intrinsicCents * Math.max(0.45, sentimentMultiplier)));

    // Backfill P/E and red flags on latest historical report
    const ttmEps = reports.reduce((s, r) => s + r.epsCents, 0);
    const latestReport = reports[reports.length - 1];
    latestReport.peRatio = ttmEps > 0 ? Number((startPrice / ttmEps).toFixed(1)) : null;
    latestReport.redFlags = detectReportRedFlags(latestReport, false, bp.initialHype);

    // Generate 30 days of realistic pre-launch closing prices ending at startPrice
    const priceHistory: number[] = [];
    let walkPrice = startPrice;
    const reverseWalk: number[] = [startPrice];
    for (let i = 0; i < 29; i++) {
      const z = nextNormal(rng);
      rng = z.nextState;
      const dailyMove = z.value * 0.014 * bp.hidden.sectorBeta;
      walkPrice = Math.max(100, Math.round(walkPrice / (1 + dailyMove)));
      reverseWalk.push(walkPrice);
    }
    reverseWalk.reverse();
    priceHistory.push(...reverseWalk);

    const prevDayPrice = priceHistory[priceHistory.length - 2] ?? startPrice;

    companies[bp.ticker] = {
      id: bp.ticker.toLowerCase(),
      ticker: bp.ticker,
      name: bp.name,
      sector: bp.sector,
      archetype: bp.archetype,
      tagline: bp.tagline,
      foundedYear: bp.foundedYear,
      status: "ACTIVE",
      bankruptDay: null,
      hidden: { ...bp.hidden },
      priceCents: startPrice,
      prevDayPriceCents: prevDayPrice,
      intrinsicValueCents: intrinsicCents,
      sentimentScore: bp.initialSentiment,
      hypeScore: bp.initialHype,
      priceHistory,
      quarterlyReports: reports,
      consecutiveLossQuarters: lossStreak,
    };
    companyOrder.push(bp.ticker);
  }

  return { companies, companyOrder, rngState: rng };
}
