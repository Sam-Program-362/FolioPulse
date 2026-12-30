import { SECTOR_LABELS } from "./companies";
import { formatBaseMoney, type BaseCents, type CurrencyCode } from "./currency";
import { nextInt, nextUniform } from "./rng";
import type {
  ActiveStoryArc,
  CompanyState,
  MacroPhase,
  SectorId,
  StoryArcKind,
  WireItem,
} from "./types";

export const TEMPLATE_COOLDOWN_WINDOW = 30;
export const MAX_CONCURRENT_ARCS = 2;

const SECTOR_DESKS: Record<SectorId, { name: string; handle: string }> = {
  TECH: { name: "Silicon Dispatch", handle: "silicondispatch.io" },
  ENERGY: { name: "Grid & Barrel", handle: "gridandbarrel.com" },
  CONSUMER: { name: "Retail Pulse", handle: "retailpulse.news" },
  HEALTHCARE: { name: "BioMed Wire", handle: "biomedwire.org" },
  FINANCE: { name: "Ledger & Rates", handle: "ledgerandrates.com" },
  STARTUPS: { name: "Venture Signal", handle: "venturesignal.io" },
};

const COMPACT_TOKEN_KEYS = new Set(["cash", "rev", "debt", "profit"]);

/**
 * Renders dynamic {{token}} monetary placeholders inside Wire headlines/bodies
 * in the player's currently selected display currency (USD, INR, EUR, GBP, JPY).
 */
export function formatWireText(
  text: string,
  moneyTokens: Record<string, BaseCents> | undefined,
  currency: CurrencyCode = "USD"
): string {
  if (!moneyTokens) return text;
  return text.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    if (!Object.hasOwn(moneyTokens, key)) return match;
    const cents = moneyTokens[key];
    return formatBaseMoney(cents, COMPACT_TOKEN_KEYS.has(key), currency);
  });
}

export function getRecentTemplateIds(
  recentWireItems: readonly WireItem[] | undefined,
  windowSize = TEMPLATE_COOLDOWN_WINDOW
): Set<string> {
  const ids = new Set<string>();
  if (!recentWireItems) return ids;
  for (const item of recentWireItems.slice(0, windowSize)) {
    if (item.templateId) ids.add(item.templateId);
  }
  return ids;
}

interface SectorCatalystTemplate {
  id: string;
  direction: "POSITIVE" | "NEGATIVE" | "MIXED";
  build: (co: CompanyState) => {
    headline: string;
    body: string;
    moneyTokens: Record<string, BaseCents>;
    sentimentDelta: number;
    hypeDelta: number;
  };
}

function getLatestMetrics(co: CompanyState) {
  const r = co.quarterlyReports[co.quarterlyReports.length - 1];
  return {
    revGrowth: r ? `${r.revenueGrowthYoYPct >= 0 ? "+" : ""}${r.revenueGrowthYoYPct.toFixed(1)}%` : "0.0%",
    dToE: r ? `${r.debtToEquity.toFixed(2)}x` : "0.50x",
    pe: r?.peRatio !== null && r?.peRatio !== undefined ? `${r.peRatio.toFixed(1)}x` : "N/A",
    cashCents: r?.cashOnHandCents ?? 0,
    revCents: r?.revenueCents ?? 0,
    debtCents: r?.totalDebtCents ?? 0,
    divCents: r?.dividendPerShareCents ?? 0,
    positiveOcf: (r?.operatingCashFlowCents ?? 0) > 0,
  };
}

export const SECTOR_CATALYST_POOLS: Record<SectorId, readonly SectorCatalystTemplate[]> = {
  TECH: [
    {
      id: "sec_tech_enterprise_backlog",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Cloud & AI Desk: ${co.name} (${co.ticker}) lands multi-year enterprise seat expansion`,
          body: `CIO procurement checks show ${co.name} converting pilot deployments into annual contracts at {{price}}/sh. With YoY revenue at ${m.revGrowth} and {{cash}} in balance-sheet cash, recurring software retention is supporting operating leverage.`,
          moneyTokens: { price: co.priceCents, cash: m.cashCents },
          sentimentDelta: 0.08,
          hypeDelta: 0.05,
        };
      },
    },
    {
      id: "sec_tech_compute_costs",
      direction: "NEGATIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Tech Margin Watch: Rising data-center compute bills squeeze ${co.name} (${co.ticker})`,
          body: `Infrastructure vendors raised cluster lease rates this week, putting near-term gross margins under scrutiny for ${co.ticker} (trading at {{price}}, P/E ${m.pe}). Analysts are watching whether pricing power offsets higher hosting spend.`,
          moneyTokens: { price: co.priceCents },
          sentimentDelta: -0.07,
          hypeDelta: 0.02,
        };
      },
    },
    {
      id: "sec_tech_platform_lockin",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Developer Survey: ${co.name} (${co.ticker}) ranked top mission-critical stack`,
          body: `An annual enterprise IT survey highlighted low churn and high switching costs for ${co.name}. Quarterly revenue stands at {{rev}} (${m.revGrowth} YoY) with ${m.dToE} Debt/Equity.`,
          moneyTokens: { rev: m.revCents },
          sentimentDelta: 0.07,
          hypeDelta: 0.03,
        };
      },
    },
    {
      id: "sec_tech_seat_consolidation",
      direction: "MIXED",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Enterprise Spend Note: IT buyers consolidating tools around ${co.ticker} peers`,
          body: `Corporate CFOs are trimming overlapping software licenses across the technology sector. At {{price}} (P/E ${m.pe}), ${co.name}'s cash cushion of {{cash}} gives it room to defend core accounts.`,
          moneyTokens: { price: co.priceCents, cash: m.cashCents },
          sentimentDelta: -0.04,
          hypeDelta: 0.01,
        };
      },
    },
  ],
  ENERGY: [
    {
      id: "sec_energy_grid_auction",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Grid Capacity Auction: ${co.name} (${co.ticker}) secures 10-year utility offtake`,
          body: `Regional grid operators awarded long-term storage and baseload capacity to ${co.name}. With shares at {{price}} and leverage at ${m.dToE} D/E, contracted cash flows strengthen visibility into next year's {{rev}} quarterly run-rate.`,
          moneyTokens: { price: co.priceCents, rev: m.revCents },
          sentimentDelta: 0.09,
          hypeDelta: 0.04,
        };
      },
    },
    {
      id: "sec_energy_input_tariff",
      direction: "NEGATIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Commodity Desk: Turbine & grid-transformer bottlenecks hit ${co.ticker} timelines`,
          body: `Equipment lead times across Clean Energy & Utilities stretched by six weeks, delaying project commissioning for ${co.name} (${co.ticker}, {{price}}). Balance-sheet debt sits at {{debt}} (${m.dToE} D/E).`,
          moneyTokens: { price: co.priceCents, debt: m.debtCents },
          sentimentDelta: -0.07,
          hypeDelta: 0.02,
        };
      },
    },
    {
      id: "sec_energy_peak_load",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Power Demand Surge: Data-center electricity load boosts ${co.name} (${co.ticker})`,
          body: `Regional power-grid forecasts revised 5-year industrial demand sharply higher, lifting utilization for ${co.name}. Revenue is tracking ${m.revGrowth} YoY with {{cash}} cash on hand.`,
          moneyTokens: { cash: m.cashCents },
          sentimentDelta: 0.08,
          hypeDelta: 0.04,
        };
      },
    },
    {
      id: "sec_energy_rate_cap",
      direction: "NEGATIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Utility Regulator Review: Tariff ceiling proposed across ${co.ticker}'s operating region`,
          body: `Energy regulators opened a public review on retail electricity pass-through rates, tempering near-term margin expansion for ${co.name} at {{price}} (P/E ${m.pe}).`,
          moneyTokens: { price: co.priceCents },
          sentimentDelta: -0.06,
          hypeDelta: 0.01,
        };
      },
    },
  ],
  CONSUMER: [
    {
      id: "sec_consumer_shelf_velocity",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Scanner Data: ${co.name} (${co.ticker}) gains grocery & retail shelf share`,
          body: `Point-of-sale tracking shows repeat household purchases climbing for ${co.name} despite cautious consumer budgets. Trading at {{price}} (P/E ${m.pe}), quarterly sales reached {{rev}} (${m.revGrowth} YoY).`,
          moneyTokens: { price: co.priceCents, rev: m.revCents },
          sentimentDelta: 0.07,
          hypeDelta: 0.03,
        };
      },
    },
    {
      id: "sec_consumer_freight_squeeze",
      direction: "NEGATIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Packaging & Freight Alert: Distribution costs edge up for ${co.name} (${co.ticker})`,
          body: `Higher regional trucking and raw-material expenses are pressuring packaged-goods margins across ${co.name}'s lines. Investors at {{price}} are watching ${m.dToE} D/E and inventory turnover closely.`,
          moneyTokens: { price: co.priceCents },
          sentimentDelta: -0.06,
          hypeDelta: 0.01,
        };
      },
    },
    {
      id: "sec_consumer_brand_pricing",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Pricing Power Check: ${co.name} (${co.ticker}) holds volumes after modest list-price hike`,
          body: `Retail buyers report minimal pushback on ${co.name}'s flagship categories—signaling durable brand loyalty. Cash reserves stand at {{cash}} alongside ${m.revGrowth} YoY revenue growth.`,
          moneyTokens: { cash: m.cashCents },
          sentimentDelta: 0.07,
          hypeDelta: 0.02,
        };
      },
    },
    {
      id: "sec_consumer_private_label",
      direction: "NEGATIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Store-Brand Pressure: Discount chains expand private-label rivals to ${co.ticker}`,
          body: `Budget-conscious shoppers are testing lower-priced store brands in ${co.name}'s core aisles, weighing on sentiment around {{price}} (quarterly sales {{rev}}).`,
          moneyTokens: { price: co.priceCents, rev: m.revCents },
          sentimentDelta: -0.06,
          hypeDelta: 0.02,
        };
      },
    },
  ],
  HEALTHCARE: [
    {
      id: "sec_health_formulary_win",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Payer Formulary Update: Major insurers add ${co.name} (${co.ticker}) therapies to preferred tier`,
          body: `Expanded hospital and insurer reimbursement widens patient access for ${co.name}. Shares trade at {{price}} (P/E ${m.pe}) backed by {{cash}} in liquid reserves.`,
          moneyTokens: { price: co.priceCents, cash: m.cashCents },
          sentimentDelta: 0.09,
          hypeDelta: 0.04,
        };
      },
    },
    {
      id: "sec_health_reimbursement_cut",
      direction: "NEGATIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Healthcare Policy Brief: Reimbursement schedule trims margins on ${co.ticker} diagnostics`,
          body: `Updated public-payer fee schedules lower per-procedure payouts across ${co.name}'s clinic network. At {{price}}, revenue growth (${m.revGrowth} YoY) faces near-term pricing friction.`,
          moneyTokens: { price: co.priceCents },
          sentimentDelta: -0.07,
          hypeDelta: 0.02,
        };
      },
    },
    {
      id: "sec_health_hospital_orders",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `MedTech Procurement: Hospital networks accelerate ${co.name} (${co.ticker}) equipment upgrades`,
          body: `Multi-hospital purchasing groups increased capital budgets for ${co.name}'s devices and consumables, reinforcing ${m.revGrowth} YoY revenue momentum ({{rev}} last quarter).`,
          moneyTokens: { rev: m.revCents },
          sentimentDelta: 0.08,
          hypeDelta: 0.03,
        };
      },
    },
    {
      id: "sec_health_patent_challenge",
      direction: "NEGATIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `IP Docket: Generic manufacturer files patent challenge against ${co.name} (${co.ticker})`,
          body: `Legal filings show a rival seeking early generic entry on one of ${co.name}'s legacy product lines. Investors at {{price}} are assessing R&D pipeline depth and {{cash}} cash buffer.`,
          moneyTokens: { price: co.priceCents, cash: m.cashCents },
          sentimentDelta: -0.07,
          hypeDelta: 0.03,
        };
      },
    },
  ],
  FINANCE: [
    {
      id: "sec_finance_nim_expansion",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Credit & Yield Desk: Stable deposit funding widens net interest spread at ${co.ticker}`,
          body: `Sticky low-cost deposits are allowing ${co.name} to capture healthier lending spreads without stretching credit standards. Trading at {{price}} (P/E ${m.pe}), quarterly revenue hit {{rev}}.`,
          moneyTokens: { price: co.priceCents, rev: m.revCents },
          sentimentDelta: 0.08,
          hypeDelta: 0.02,
        };
      },
    },
    {
      id: "sec_finance_credit_provisions",
      direction: "NEGATIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Banking Watch: Commercial loan delinquencies nudge loss provisions up for ${co.ticker}`,
          body: `Regional lenders are setting aside higher credit reserves against mid-market borrowers. ${co.name} ({{price}}, D/E ${m.dToE}) faces closer scrutiny on underwriting quality this quarter.`,
          moneyTokens: { price: co.priceCents },
          sentimentDelta: -0.07,
          hypeDelta: 0.02,
        };
      },
    },
    {
      id: "sec_finance_fee_volume",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Payments & Custody Brief: Cross-border settlement volumes climb at ${co.name} (${co.ticker})`,
          body: `Higher transaction-fee income is diversifying earnings beyond interest rates for ${co.name}, supporting {{cash}} in liquidity and ${m.revGrowth} YoY top-line growth.`,
          moneyTokens: { cash: m.cashCents },
          sentimentDelta: 0.07,
          hypeDelta: 0.03,
        };
      },
    },
    {
      id: "sec_finance_capital_rule",
      direction: "NEGATIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Prudential Note: Regulators propose tighter liquidity buffers for ${co.ticker} peers`,
          body: `Draft banking-capital guidelines could restrict near-term payout flexibility across financial institutions, cooling bids on ${co.name} near {{price}} (P/E ${m.pe}).`,
          moneyTokens: { price: co.priceCents },
          sentimentDelta: -0.06,
          hypeDelta: 0.01,
        };
      },
    },
  ],
  STARTUPS: [
    {
      id: "sec_startups_anchor_pilot",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Venture Tracker: ${co.name} (${co.ticker}) converts Fortune-500 pilot into paid rollout`,
          body: `Early commercial validation is rare among high-beta names—${co.name} ({{price}}) signed a paid multi-site rollout. Still, verify cash runway ({{cash}}) and ${m.dToE} D/E in filings before sizing up.`,
          moneyTokens: { price: co.priceCents, cash: m.cashCents },
          sentimentDelta: 0.11,
          hypeDelta: 0.09,
        };
      },
    },
    {
      id: "sec_startups_burn_rate",
      direction: "NEGATIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Runway Watch: Venture analysts flag elevated cash burn at ${co.name} (${co.ticker})`,
          body: `With shares at {{price}} and liquid cash at {{cash}}, analysts note ${co.name} may face tough financing terms if operating cash flow stays negative for two more quarters.`,
          moneyTokens: { price: co.priceCents, cash: m.cashCents },
          sentimentDelta: -0.09,
          hypeDelta: 0.04,
        };
      },
    },
    {
      id: "sec_startups_key_hire",
      direction: "POSITIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Executive Move: Veteran operations chief joins ${co.name} (${co.ticker}) to scale unit economics`,
          body: `Investors welcomed disciplined leadership at ${co.name} (${m.revGrowth} YoY revenue) as management pivots from pure user acquisition toward sustainable margins.`,
          moneyTokens: {},
          sentimentDelta: 0.08,
          hypeDelta: 0.05,
        };
      },
    },
    {
      id: "sec_startups_rival_funding",
      direction: "NEGATIVE",
      build: (co) => {
        const m = getLatestMetrics(co);
        return {
          headline: `Competitive Alert: Well-funded private rival enters ${co.name} (${co.ticker})'s core niche`,
          body: `A heavily backed challenger launched aggressive promotional pricing against ${co.name} ({{price}}, quarterly revenue {{rev}}), raising customer-acquisition cost concerns.`,
          moneyTokens: { price: co.priceCents, rev: m.revCents },
          sentimentDelta: -0.08,
          hypeDelta: 0.05,
        };
      },
    },
  ],
};

function pickFrom<T>(arr: readonly T[], rng: number): { item: T; nextState: number } {
  const res = nextInt(rng, 0, arr.length - 1);
  return { item: arr[res.value], nextState: res.nextState };
}

export function generateSectorCatalyst(params: {
  day: number;
  companies: CompanyState[];
  recentWireItems?: readonly WireItem[];
  nextWireSeq: number;
  rngState: number;
}): {
  item: WireItem | null;
  sentimentDelta: number;
  hypeDelta: number;
  nextWireSeq: number;
  rngState: number;
} {
  let rng = params.rngState;
  const recentTemplateIds = getRecentTemplateIds(params.recentWireItems);
  const recentTickers = new Set(
    (params.recentWireItems ?? [])
      .filter((w) => w.ticker && params.day - w.day <= 5)
      .map((w) => w.ticker!)
  );

  const freshCompanies = params.companies.filter((c) => !recentTickers.has(c.ticker));
  const pool = freshCompanies.length > 0 ? freshCompanies : params.companies;
  if (pool.length === 0) {
    return { item: null, sentimentDelta: 0, hypeDelta: 0, nextWireSeq: params.nextWireSeq, rngState: rng };
  }

  const coPick = pickFrom(pool, rng);
  rng = coPick.nextState;
  const co = coPick.item;

  const sectorPool = SECTOR_CATALYST_POOLS[co.sector];
  const freshTemplates = sectorPool.filter((t) => !recentTemplateIds.has(t.id));
  const tplPool = freshTemplates.length > 0 ? freshTemplates : sectorPool;
  const tplPick = pickFrom(tplPool, rng);
  rng = tplPick.nextState;
  const tpl = tplPick.item;

  const built = tpl.build(co);
  const desk = SECTOR_DESKS[co.sector];

  const item: WireItem = {
    id: `wire_${params.nextWireSeq}`,
    day: params.day,
    channel: "NEWS",
    sourceName: desk.name,
    sourceHandle: desk.handle,
    ticker: co.ticker,
    sector: co.sector,
    headline: built.headline,
    body: built.body,
    truth: "FACTUAL",
    sentimentImpulse: built.sentimentDelta,
    hypeImpulse: built.hypeDelta,
    templateId: tpl.id,
    category: "SECTOR_CATALYST",
    ...(Object.keys(built.moneyTokens).length > 0 ? { moneyTokens: built.moneyTokens } : {}),
  };

  return {
    item,
    sentimentDelta: built.sentimentDelta,
    hypeDelta: built.hypeDelta,
    nextWireSeq: params.nextWireSeq + 1,
    rngState: rng,
  };
}

function buildArcBeatContent(
  arc: ActiveStoryArc,
  co: CompanyState,
  beat: number
): {
  channel: WireItem["channel"];
  sourceName: string;
  sourceHandle: string;
  headline: string;
  body: string;
  truth: WireItem["truth"];
  sentimentDelta: number;
  hypeDelta: number;
  moneyTokens: Record<string, BaseCents>;
} {
  const m = getLatestMetrics(co);
  const desk = SECTOR_DESKS[co.sector];
  const pos = arc.outcome === "POSITIVE";

  switch (arc.kind) {
    case "PRODUCT_LAUNCH":
      if (beat === 1) {
        return {
          channel: "NEWS",
          sourceName: desk.name,
          sourceHandle: desk.handle,
          headline: `Product Watch: ${co.name} (${co.ticker}) schedules flagship next-gen unveiling`,
          body: `Industry partners confirm ${co.name} ({{price}}) is preparing its largest release in three years. Investors are watching whether R&D spend translates into durable revenue beyond current ${m.revGrowth} YoY growth.`,
          truth: "FACTUAL",
          sentimentDelta: 0.05,
          hypeDelta: 0.08,
          moneyTokens: { price: co.priceCents },
        };
      }
      if (beat === 2) {
        return {
          channel: "FORUM",
          sourceName: "SupplyChainWatch",
          sourceHandle: "forum.supplywatch",
          headline: `Field Check: Early pre-order feedback rolls in for ${co.name} (${co.ticker})'s new line`,
          body: pos
            ? `Distributors report strong initial pre-orders and crisp unit margins on ${co.name}'s release, with minimal discounting needed ahead of formal launch.`
            : `Channel partners report lukewarm early demos and steeper promotional rebates needed to move ${co.name}'s new release—raising questions over near-term payback.`,
          truth: "REAL_LEAK",
          sentimentDelta: pos ? 0.06 : -0.07,
          hypeDelta: 0.05,
          moneyTokens: {},
        };
      }
      return {
        channel: "FILING",
        sourceName: "PulseWire Filing",
        sourceHandle: "sec.pulsewire.gov",
        headline: pos
          ? `Launch Update: ${co.name} (${co.ticker}) raises backlog guidance after strong rollout`
          : `Launch Update: ${co.name} (${co.ticker}) trims rollout targets amid soft early adoption`,
        body: pos
          ? `In an official Form 8-K update, ${co.name} confirmed initial shipments exceeded internal targets while maintaining {{cash}} in liquid reserves and disciplined margins.`
          : `In a Form 8-K update, ${co.name} cited slower enterprise onboarding and higher launch marketing costs, tempering near-term revenue expectations at {{price}}.`,
        truth: "FACTUAL",
        sentimentDelta: pos ? 0.12 : -0.13,
        hypeDelta: pos ? 0.04 : -0.06,
        moneyTokens: pos ? { cash: m.cashCents } : { price: co.priceCents },
      };

    case "SUPPLY_SHOCK":
      if (beat === 1) {
        return {
          channel: "NEWS",
          sourceName: desk.name,
          sourceHandle: desk.handle,
          headline: `Supply Alert: Regional component shortage hits ${SECTOR_LABELS[co.sector]} supplier to ${co.ticker}`,
          body: `A key upstream facility experienced an unplanned outage, putting ${co.name} ({{price}}) on watch for shipment delays and temporary freight surcharges.`,
          truth: "FACTUAL",
          sentimentDelta: -0.07,
          hypeDelta: 0.03,
          moneyTokens: { price: co.priceCents },
        };
      }
      if (beat === 2) {
        return {
          channel: "FORUM",
          sourceName: "SupplyChainWatch",
          sourceHandle: "forum.supplywatch",
          headline: `Port & Plant Tracker: ${co.name} (${co.ticker}) scrambles to qualify backup vendors`,
          body: pos
            ? `Logistics checks show ${co.name}'s dual-sourcing playbook kicking in faster than rivals, keeping assembly lines moving with only minor cost drag.`
            : `Freight brokers report ${co.name} paying steep spot premiums for air-freighted parts while inventories tighten across regional hubs.`,
          truth: "REAL_LEAK",
          sentimentDelta: pos ? 0.04 : -0.06,
          hypeDelta: 0.02,
          moneyTokens: {},
        };
      }
      return {
        channel: "NEWS",
        sourceName: desk.name,
        sourceHandle: desk.handle,
        headline: pos
          ? `Supply Resolution: ${co.name} (${co.ticker}) restores full deliveries with minimal margin impact`
          : `Supply Impact: ${co.name} (${co.ticker}) flags quarterly margin hit from component outage`,
        body: pos
          ? `${co.name} confirmed normal fulfillment has resumed, crediting conservative inventory buffers and {{cash}} in cash liquidity.`
          : `Expedited freight and downtime will weigh on ${co.name}'s upcoming quarterly gross margin, keeping pressure on shares near {{price}}.`,
        truth: "FACTUAL",
        sentimentDelta: pos ? 0.1 : -0.1,
        hypeDelta: 0,
        moneyTokens: pos ? { cash: m.cashCents } : { price: co.priceCents },
      };

    case "DEBT_CRUNCH":
      if (beat === 1) {
        return {
          channel: "NEWS",
          sourceName: "Ledger & Rates",
          sourceHandle: "ledgerandrates.com",
          headline: `Credit Watch: Rating desk flags ${co.name} (${co.ticker})'s ${m.dToE} D/E ahead of refinancing`,
          body: `With {{debt}} in total debt and {{cash}} in cash, credit analysts placed ${co.name} on review ahead of upcoming revolving-facility negotiations.`,
          truth: "FACTUAL",
          sentimentDelta: -0.08,
          hypeDelta: 0.03,
          moneyTokens: { debt: m.debtCents, cash: m.cashCents },
        };
      }
      if (beat === 2) {
        return {
          channel: "FORUM",
          sourceName: "r/ValueDesk",
          sourceHandle: "r/ValueDesk",
          headline: `Debt Desk Chatter: Bank syndicate negotiating new terms with ${co.name} (${co.ticker})`,
          body: pos
            ? `Fixed-income desks hear lenders are open to extending ${co.name}'s maturity wall after management committed to cutting non-core capex.`
            : `Credit traders say syndicate banks are demanding steeper interest spreads and stricter cash-flow covenants from ${co.name} before extending maturities.`,
          truth: "REAL_LEAK",
          sentimentDelta: pos ? 0.05 : -0.08,
          hypeDelta: 0.02,
          moneyTokens: {},
        };
      }
      return {
        channel: "FILING",
        sourceName: "PulseWire Filing",
        sourceHandle: "sec.pulsewire.gov",
        headline: pos
          ? `Refinancing Closed: ${co.name} (${co.ticker}) extends credit facility by 4 years`
          : `Credit Downgrade: ${co.name} (${co.ticker}) accepts punitive refinancing & tighter covenants`,
        body: pos
          ? `Official 8-K filing confirms ${co.name} refinanced maturing notes on manageable terms, easing near-term solvency risk while shares trade at {{price}}.`
          : `Official 8-K filing shows ${co.name} incurred higher interest costs and strict liquidity covenants on its {{debt}} debt load—heightening dilution and distress risk.`,
        truth: pos ? "FACTUAL" : "DELAYED_DISCLOSURE",
        sentimentDelta: pos ? 0.1 : -0.14,
        hypeDelta: 0,
        moneyTokens: pos ? { price: co.priceCents } : { debt: m.debtCents },
      };

    case "CLINICAL_TRIAL":
      if (beat === 1) {
        return {
          channel: "NEWS",
          sourceName: "BioMed Wire",
          sourceHandle: "biomedwire.org",
          headline: `Clinical Milestone: ${co.name} (${co.ticker}) completes Phase III patient enrollment`,
          body: `Independent trial monitors locked the data cut for ${co.name}'s lead therapy program. Shares at {{price}} await interim safety and efficacy readouts.`,
          truth: "FACTUAL",
          sentimentDelta: 0.06,
          hypeDelta: 0.07,
          moneyTokens: { price: co.priceCents },
        };
      }
      if (beat === 2) {
        return {
          channel: "NEWS",
          sourceName: "BioMed Wire",
          sourceHandle: "biomedwire.org",
          headline: `Trial Check: Data Monitoring Board completes interim review for ${co.name} (${co.ticker})`,
          body: pos
            ? `The independent safety committee recommended continuing ${co.name}'s Phase III study unmodified, an encouraging sign ahead of final regulatory review.`
            : `Monitors requested additional subgroup safety follow-up on ${co.name}'s trial cohort, injecting timeline uncertainty into commercialization estimates.`,
          truth: "FACTUAL",
          sentimentDelta: pos ? 0.06 : -0.07,
          hypeDelta: 0.04,
          moneyTokens: {},
        };
      }
      return {
        channel: "FILING",
        sourceName: "PulseWire Filing",
        sourceHandle: "sec.pulsewire.gov",
        headline: pos
          ? `Regulatory Approval: ${co.name} (${co.ticker}) wins primary-endpoint clearance`
          : `Trial Miss: ${co.name} (${co.ticker})'s Phase III study misses primary efficacy endpoint`,
        body: pos
          ? `Regulators cleared ${co.name}'s flagship therapy for commercial rollout, unlocking a multi-year revenue catalyst alongside {{cash}} in balance-sheet cash.`
          : `${co.name} disclosed its late-stage study failed to beat standard-of-care benchmarks, prompting analysts to re-rate shares from {{price}}.`,
        truth: "FACTUAL",
        sentimentDelta: pos ? 0.14 : -0.15,
        hypeDelta: pos ? 0.06 : -0.05,
        moneyTokens: pos ? { cash: m.cashCents } : { price: co.priceCents },
      };

    case "REGULATORY_REVIEW":
      if (beat === 1) {
        return {
          channel: "NEWS",
          sourceName: desk.name,
          sourceHandle: desk.handle,
          headline: `Compliance Desk: Industry watchdog opens routine inquiry into ${co.name} (${co.ticker})`,
          body: `Regulators requested pricing and disclosure records from ${co.name} ({{price}}) as part of a sector-wide audit across ${SECTOR_LABELS[co.sector]}.`,
          truth: "FACTUAL",
          sentimentDelta: -0.06,
          hypeDelta: 0.03,
          moneyTokens: { price: co.priceCents },
        };
      }
      return {
        channel: "FILING",
        sourceName: "PulseWire Filing",
        sourceHandle: "sec.pulsewire.gov",
        headline: pos
          ? `Inquiry Closed: Regulators clear ${co.name} (${co.ticker}) with no enforcement action`
          : `Consent Order: ${co.name} (${co.ticker}) agrees to compliance fine & operational remedies`,
        body: pos
          ? `An official regulatory notice confirmed ${co.name} passed the sector compliance review without penalties, removing an overhang on shares at {{price}}.`
          : `${co.name} disclosed a settlement requiring compliance upgrades and a one-time charge against its {{cash}} cash balance.`,
        truth: "FACTUAL",
        sentimentDelta: pos ? 0.09 : -0.11,
        hypeDelta: 0,
        moneyTokens: pos ? { price: co.priceCents } : { cash: m.cashCents },
      };

    case "CONTRACT_WIN":
    default:
      if (beat === 1) {
        return {
          channel: "FORUM",
          sourceName: "r/MarketFloor",
          sourceHandle: "r/MarketFloor",
          headline: `Bid Tracker: ${co.name} (${co.ticker}) named finalist for major multi-year ${SECTOR_LABELS[co.sector]} tender`,
          body: `Procurement filings place ${co.name} ({{price}}) among the final two bidders for a large national contract. Final award decision is expected within days.`,
          truth: "REAL_LEAK",
          sentimentDelta: 0.05,
          hypeDelta: 0.06,
          moneyTokens: { price: co.priceCents },
        };
      }
      return {
        channel: "NEWS",
        sourceName: desk.name,
        sourceHandle: desk.handle,
        headline: pos
          ? `Contract Signed: ${co.name} (${co.ticker}) wins multi-year anchor award`
          : `Tender Lost: Rival underbids ${co.name} (${co.ticker}) for flagship contract`,
        body: pos
          ? `${co.name} officially signed the multi-year agreement, strengthening visibility on top-line growth (${m.revGrowth} YoY) and {{rev}} quarterly sales.`
          : `Competitors took the contract on thinner margins, though ${co.name} emphasized pricing discipline and {{cash}} in balance-sheet liquidity.`,
        truth: "FACTUAL",
        sentimentDelta: pos ? 0.1 : -0.08,
        hypeDelta: pos ? 0.04 : 0,
        moneyTokens: pos ? { rev: m.revCents } : { cash: m.cashCents },
      };
  }
}

export function advanceAndSpawnStoryArcs(params: {
  day: number;
  companies: Record<string, CompanyState>;
  activeCompanies: CompanyState[];
  activeStoryArcs: readonly ActiveStoryArc[];
  nextWireSeq: number;
  nextArcSeq: number;
  rngState: number;
}): {
  newItems: WireItem[];
  impacts: { ticker: string; sentimentDelta: number; hypeDelta: number }[];
  activeStoryArcs: ActiveStoryArc[];
  nextWireSeq: number;
  nextArcSeq: number;
  rngState: number;
} {
  let rng = params.rngState;
  let wireSeq = params.nextWireSeq;
  let arcSeq = params.nextArcSeq;
  const newItems: WireItem[] = [];
  const impacts: { ticker: string; sentimentDelta: number; hypeDelta: number }[] = [];
  const remainingArcs: ActiveStoryArc[] = [];

  // 1. Advance existing arcs whose nextBeatDay has arrived
  for (const arc of params.activeStoryArcs) {
    const co = params.companies[arc.ticker];
    if (!co || co.status !== "ACTIVE") continue;

    if (params.day >= arc.nextBeatDay) {
      const nextBeat = arc.currentBeat + 1;
      const content = buildArcBeatContent(arc, co, nextBeat);
      newItems.push({
        id: `wire_${wireSeq++}`,
        day: params.day,
        channel: content.channel,
        sourceName: content.sourceName,
        sourceHandle: content.sourceHandle,
        ticker: co.ticker,
        sector: co.sector,
        headline: content.headline,
        body: content.body,
        truth: content.truth,
        sentimentImpulse: content.sentimentDelta,
        hypeImpulse: content.hypeDelta,
        templateId: `arc_${arc.kind.toLowerCase()}_b${nextBeat}_${arc.outcome.toLowerCase()}`,
        arcId: arc.id,
        arcBeat: nextBeat,
        arcTotalBeats: arc.totalBeats,
        category: "STORY_ARC",
        ...(Object.keys(content.moneyTokens).length > 0 ? { moneyTokens: content.moneyTokens } : {}),
      });
      impacts.push({
        ticker: co.ticker,
        sentimentDelta: content.sentimentDelta,
        hypeDelta: content.hypeDelta,
      });

      if (nextBeat < arc.totalBeats) {
        const gap = nextInt(rng, 4, 6);
        rng = gap.nextState;
        remainingArcs.push({
          ...arc,
          currentBeat: nextBeat,
          nextBeatDay: params.day + gap.value,
        });
      }
    } else {
      remainingArcs.push(arc);
    }
  }

  // 2. Occasionally spawn a new 2-3 beat story arc if below MAX_CONCURRENT_ARCS
  if (remainingArcs.length < MAX_CONCURRENT_ARCS && params.activeCompanies.length > 0) {
    const spawnRoll = nextUniform(rng);
    rng = spawnRoll.nextState;
    if (spawnRoll.value < 0.14) {
      const busyTickers = new Set(remainingArcs.map((a) => a.ticker));
      const candidates = params.activeCompanies.filter((c) => !busyTickers.has(c.ticker));
      if (candidates.length > 0) {
        const coPick = pickFrom(candidates, rng);
        rng = coPick.nextState;
        const co = coPick.item;
        const latest = co.quarterlyReports[co.quarterlyReports.length - 1];
        const highDebt = (latest?.debtToEquity ?? 0) >= 1.6 || co.archetype === "DEBT_BOMB";

        // Pick sector-appropriate arc kind
        let kind: StoryArcKind;
        let totalBeats: 2 | 3 = 3;
        if (co.sector === "HEALTHCARE") {
          kind = "CLINICAL_TRIAL";
          totalBeats = 3;
        } else if (highDebt) {
          kind = "DEBT_CRUNCH";
          totalBeats = 3;
        } else {
          const kinds: readonly { k: StoryArcKind; b: 2 | 3 }[] = [
            { k: "PRODUCT_LAUNCH", b: 3 },
            { k: "SUPPLY_SHOCK", b: 3 },
            { k: "REGULATORY_REVIEW", b: 2 },
            { k: "CONTRACT_WIN", b: 2 },
          ];
          const kPick = pickFrom(kinds, rng);
          rng = kPick.nextState;
          kind = kPick.item.k;
          totalBeats = kPick.item.b;
        }

        // Ground outcome probability in real underlying fundamentals (moat + integrity)
        const outcomeRoll = nextUniform(rng);
        rng = outcomeRoll.nextState;
        const posProb = Math.min(
          0.82,
          Math.max(0.2, 0.25 + co.hidden.moatStrength * 0.35 + co.hidden.managementIntegrity * 0.3)
        );
        const outcome: "POSITIVE" | "NEGATIVE" = outcomeRoll.value < posProb ? "POSITIVE" : "NEGATIVE";

        const gap = nextInt(rng, 4, 6);
        rng = gap.nextState;
        const newArc: ActiveStoryArc = {
          id: `arc_${arcSeq++}`,
          kind,
          ticker: co.ticker,
          sector: co.sector,
          startDay: params.day,
          nextBeatDay: params.day + gap.value,
          currentBeat: 1,
          totalBeats,
          outcome,
        };

        const beat1 = buildArcBeatContent(newArc, co, 1);
        newItems.push({
          id: `wire_${wireSeq++}`,
          day: params.day,
          channel: beat1.channel,
          sourceName: beat1.sourceName,
          sourceHandle: beat1.sourceHandle,
          ticker: co.ticker,
          sector: co.sector,
          headline: beat1.headline,
          body: beat1.body,
          truth: beat1.truth,
          sentimentImpulse: beat1.sentimentDelta,
          hypeImpulse: beat1.hypeDelta,
          templateId: `arc_${kind.toLowerCase()}_b1`,
          arcId: newArc.id,
          arcBeat: 1,
          arcTotalBeats: totalBeats,
          category: "STORY_ARC",
          ...(Object.keys(beat1.moneyTokens).length > 0 ? { moneyTokens: beat1.moneyTokens } : {}),
        });
        impacts.push({
          ticker: co.ticker,
          sentimentDelta: beat1.sentimentDelta,
          hypeDelta: beat1.hypeDelta,
        });
        remainingArcs.push(newArc);
      }
    }
  }

  return {
    newItems,
    impacts,
    activeStoryArcs: remainingArcs,
    nextWireSeq: wireSeq,
    nextArcSeq: arcSeq,
    rngState: rng,
  };
}

export function generateCalendarWireItem(params: {
  day: number;
  macroPhase: MacroPhase;
  interestRateBps: number;
  activeCompanies: CompanyState[];
  nextWireSeq: number;
}): { item: WireItem | null; nextWireSeq: number } {
  const dayInQuarter = ((params.day - 1) % 60) + 1;
  const quarterNum = (Math.floor(((params.day - 1) % 240) / 60) + 1) as 1 | 2 | 3 | 4;
  const yearNum = Math.floor((params.day - 1) / 240) + 1;

  // 1. Pre-Earnings Calendar Alert 5 trading days before quarter-end (day 55 of 60)
  if (dayInQuarter === 55 && params.activeCompanies.length > 0) {
    const topWatch = [...params.activeCompanies]
      .sort((a, b) => b.hypeScore - a.hypeScore)
      .slice(0, 3)
      .map((c) => c.ticker)
      .join(", ");

    return {
      item: {
        id: `wire_${params.nextWireSeq}`,
        day: params.day,
        channel: "FILING",
        sourceName: "PulseWire Calendar",
        sourceHandle: "calendar.pulsewire.gov",
        headline: `Earnings Calendar: Y${yearNum} Q${quarterNum} 10-Q filings due in 5 trading days`,
        body: `All ${params.activeCompanies.length} active companies publish quarterly statements and dividend declarations on Day ${params.day + 5}. High-attention names heading into the print include ${topWatch}—review debt ratios and cash runway before earnings volatility hits.`,
        truth: "FACTUAL",
        sentimentImpulse: 0,
        hypeImpulse: 0,
        templateId: `cal_earnings_y${yearNum}_q${quarterNum}`,
        category: "EARNINGS_CALENDAR",
      },
      nextWireSeq: params.nextWireSeq + 1,
    };
  }

  // 2. Mid-Quarter Macro & Rate Desk Brief (day 30 of 60)
  if (dayInQuarter === 30) {
    const rateStr = (params.interestRateBps / 100).toFixed(2);
    return {
      item: {
        id: `wire_${params.nextWireSeq}`,
        day: params.day,
        channel: "NEWS",
        sourceName: "Meridian Markets",
        sourceHandle: "meridianmarkets.com",
        headline: `Mid-Quarter Macro Brief: ${params.macroPhase} regime holds with ${rateStr}% base rate`,
        body: `Halfway through Y${yearNum} Q${quarterNum}, central bank policy holds at ${rateStr}%. Companies with positive operating cash flow and conservative Debt/Equity continue to compound steadily while leveraged names face higher refinancing friction.`,
        truth: "FACTUAL",
        sentimentImpulse: 0,
        hypeImpulse: 0,
        templateId: `cal_macro_y${yearNum}_q${quarterNum}`,
        category: "MACRO",
      },
      nextWireSeq: params.nextWireSeq + 1,
    };
  }

  return { item: null, nextWireSeq: params.nextWireSeq };
}
