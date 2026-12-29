import { SECTOR_LABELS } from "./companies";
import { formatBaseMoney } from "./currency";
import { nextInt, nextUniform } from "./rng";
import type {
  CompanyState,
  MacroPhase,
  WireItem,
} from "./types";

export const MAX_WIRE_ITEMS = 120;

const SOCIAL_HYPE_ACCOUNTS = [
  { name: "AlphaRocket", handle: "@AlphaRocket99" },
  { name: "MomentumPulse", handle: "@MomentumPulseHQ" },
  { name: "TenXSignals", handle: "@TenXSignals" },
  { name: "ChartWizard", handle: "@ChartWizard_Pro" },
  { name: "RetailSyndicate", handle: "@RetailSyndicate" },
];

const NEWS_DESKS = [
  { name: "StreetLedger Desk", handle: "streetledger.news" },
  { name: "Capital Brief", handle: "capitalbrief.io" },
  { name: "Meridian Markets", handle: "meridianmarkets.com" },
];

const FORUM_COMMUNITIES = [
  { name: "r/MarketFloor", handle: "r/MarketFloor" },
  { name: "r/ValueDesk", handle: "r/ValueDesk" },
  { name: "SupplyChainWatch", handle: "forum.supplywatch" },
];

export interface WireImpulse {
  sentimentDelta: number;
  hypeDelta: number;
}

function pickFrom<T>(arr: readonly T[], rng: number): { item: T; nextState: number } {
  const res = nextInt(rng, 0, arr.length - 1);
  return { item: arr[res.value], nextState: res.nextState };
}

/**
 * Generates grounded Day-1 items across all 4 channels (Filings, News, Social, Forum)
 * so the In-Game Browser is immediately rich and playable on launch.
 */
export function seedInitialWire(
  companies: Record<string, CompanyState>,
  companyOrder: string[],
  rngState: number
): { items: WireItem[]; nextWireSeq: number; rngState: number } {
  const items: WireItem[] = [];
  let seq = 1;
  const rng = rngState;

  const vltg = companies["VLTG"];
  const hypr = companies["HYPR"];
  const debtFirm =
    companyOrder
      .map((t) => companies[t])
      .find((c) => c && c.archetype === "DEBT_BOMB") ?? companies[companyOrder[0]];
  const turnaroundFirm =
    companyOrder
      .map((t) => companies[t])
      .find((c) => c && c.archetype === "TURNAROUND") ?? companies[companyOrder[1]];

  if (hypr) {
    items.push({
      id: `wire_${seq++}`,
      day: 1,
      channel: "SOCIAL",
      sourceName: "AlphaRocket",
      sourceHandle: "@AlphaRocket99",
      ticker: hypr.ticker,
      sector: hypr.sector,
      headline: `$${hypr.ticker} keynote demo just leaked—easily a 5x monopoly play before next quarter!`,
      body: `Everyone sleeping on ${hypr.name} (${hypr.ticker}) is going to regret it. Their product showcase has massive buzz and big institutions are allegedly accumulating. Don't overthink the old accounting numbers—growth stories always trade on vision first.`,
      truth: "PAID_PR",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  if (vltg) {
    const r = vltg.quarterlyReports[vltg.quarterlyReports.length - 1];
    items.push({
      id: `wire_${seq++}`,
      day: 1,
      channel: "FILING",
      sourceName: "PulseWire Filing",
      sourceHandle: "sec.pulsewire.gov",
      ticker: vltg.ticker,
      sector: vltg.sector,
      headline: `${vltg.name} (${vltg.ticker}) Y0 Q4 10-Q: +${r?.revenueGrowthYoYPct.toFixed(1) ?? "20.0"}% YoY revenue, ${r?.debtToEquity.toFixed(2) ?? "0.25"}x Debt/Equity`,
      body: `Official quarterly statement for ${vltg.name} confirms positive operating cash flow, conservative balance-sheet leverage (${r?.debtToEquity.toFixed(2) ?? "0.25"}x D/E), and an active quarterly dividend of ${formatBaseMoney(r?.dividendPerShareCents ?? 0)} per share.`,
      truth: "FACTUAL",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  if (debtFirm) {
    const r = debtFirm.quarterlyReports[debtFirm.quarterlyReports.length - 1];
    items.push({
      id: `wire_${seq++}`,
      day: 1,
      channel: "FORUM",
      sourceName: "r/ValueDesk",
      sourceHandle: "r/ValueDesk",
      ticker: debtFirm.ticker,
      sector: debtFirm.sector,
      headline: `Thread: Did anyone actually read ${debtFirm.ticker}'s debt footnotes? D/E is sitting at ${r?.debtToEquity.toFixed(2) ?? "2.80"}x`,
      body: `Saw promotional clips for ${debtFirm.name} (${debtFirm.ticker}) all week, so I opened their quarterly filings. Debt-to-Equity is already ${r?.debtToEquity.toFixed(2) ?? "2.80"}x while cash reserves are shrinking. If interest rates stay high or a slowdown hits, refinancing could get ugly.`,
      truth: "REAL_LEAK",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  items.push({
    id: `wire_${seq++}`,
    day: 1,
    channel: "NEWS",
    sourceName: "StreetLedger Desk",
    sourceHandle: "streetledger.news",
    headline: "Year 1 Market Outlook: Expansion regime holds at 4.00% base rate across 6 sectors",
    body: "Credit conditions remain constructive as Year 1 opens, though analysts warn that heavily leveraged businesses and unprofitable hype names remain vulnerable whenever quarterly earnings reality arrives.",
    truth: "FACTUAL",
    sentimentImpulse: 0,
    hypeImpulse: 0,
  });

  if (turnaroundFirm) {
    items.push({
      id: `wire_${seq++}`,
      day: 1,
      channel: "FORUM",
      sourceName: "SupplyChainWatch",
      sourceHandle: "forum.supplywatch",
      ticker: turnaroundFirm.ticker,
      sector: turnaroundFirm.sector,
      headline: `Channel check: ${turnaroundFirm.name} (${turnaroundFirm.ticker}) quietly cutting overhead and winning repeat orders`,
      body: `Sentiment on ${turnaroundFirm.ticker} is still ice-cold after last year's slump, but vendor checks suggest their new operations team is stabilizing margins faster than Wall Street expects. Worth tracking over the next two quarterly filings.`,
      truth: "REAL_LEAK",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  return { items, nextWireSeq: seq, rngState: rng };
}

export interface DailyWireGenerationInput {
  day: number;
  macroPhase: MacroPhase;
  macroChangedTo: MacroPhase | null;
  interestRateBps: number;
  companies: Record<string, CompanyState>;
  companyOrder: string[];
  earningsPublishedTickers: string[];
  bankruptTickers: string[];
  dividendsPaidCents: number;
  nextWireSeq: number;
  rngState: number;
}

export interface DailyWireGenerationResult {
  newItems: WireItem[];
  impactsByTicker: Record<string, WireImpulse>;
  nextWireSeq: number;
  rngState: number;
}

/**
 * Generates deterministic daily in-game internet items across Filings, News, Social, and Forum.
 * Also returns sentiment & hype impulses so Paid PR, Fake Rumors, and Real Leaks genuinely
 * move short-term stock prices before quarterly fundamentals exert gravity.
 */
export function generateDailyWire(input: DailyWireGenerationInput): DailyWireGenerationResult {
  let rng = input.rngState;
  let seq = input.nextWireSeq;
  const newItems: WireItem[] = [];
  const impactsByTicker: Record<string, WireImpulse> = {};

  const addImpact = (ticker: string, sentimentDelta: number, hypeDelta: number) => {
    const curr = impactsByTicker[ticker] ?? { sentimentDelta: 0, hypeDelta: 0 };
    impactsByTicker[ticker] = {
      sentimentDelta: curr.sentimentDelta + sentimentDelta,
      hypeDelta: curr.hypeDelta + hypeDelta,
    };
  };

  // 1. Official Bankruptcy Filings
  for (const ticker of input.bankruptTickers) {
    const co = input.companies[ticker];
    if (!co) continue;
    newItems.push({
      id: `wire_${seq++}`,
      day: input.day,
      channel: "FILING",
      sourceName: "PulseWire Filing",
      sourceHandle: "sec.pulsewire.gov",
      ticker,
      sector: co.sector,
      headline: `EMERGENCY FILING: ${co.name} (${ticker}) enters Chapter 7 liquidation; common equity wiped out`,
      body: `Following sustained cash burn and inability to refinance maturing obligations, ${co.name} has permanently halted trading. Common shareholders recover $0.00 per share.`,
      truth: "FACTUAL",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  // 2. Macro Regime Shift News
  if (input.macroChangedTo) {
    const deskPick = pickFrom(NEWS_DESKS, rng);
    rng = deskPick.nextState;
    const rateStr = (input.interestRateBps / 100).toFixed(2);
    newItems.push({
      id: `wire_${seq++}`,
      day: input.day,
      channel: "NEWS",
      sourceName: deskPick.item.name,
      sourceHandle: deskPick.item.handle,
      headline: `Macro Shift: Economy enters ${input.macroChangedTo} regime (base lending rate ${rateStr}%)`,
      body: `Central bank guidance and sector output data confirm a transition into ${input.macroChangedTo}. Defensive cash-generative companies typically weather tighter conditions far better than debt-heavy firms.`,
      truth: "FACTUAL",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });
  }

  // 3. Quarterly Earnings Summary + Highlighted Dilution / Beat Filings
  if (input.earningsPublishedTickers.length > 0) {
    newItems.push({
      id: `wire_${seq++}`,
      day: input.day,
      channel: "FILING",
      sourceName: "PulseWire Filing",
      sourceHandle: "sec.pulsewire.gov",
      headline: `Quarterly 10-Q batch published across ${input.earningsPublishedTickers.length} active companies`,
      body: `Fresh quarterly income statements, cash flows, and balance sheets are now live on every company's Quarterly Filings tab.${
        input.dividendsPaidCents > 0
          ? ` Your portfolio received ${formatBaseMoney(input.dividendsPaidCents)} in quarterly cash dividends.`
          : ""
      }`,
      truth: "FACTUAL",
      sentimentImpulse: 0,
      hypeImpulse: 0,
    });

    // Spotlight up to 1 diluted company & 1 strong compounder beat
    const activePublished = input.earningsPublishedTickers
      .map((t) => input.companies[t])
      .filter((c): c is CompanyState => Boolean(c && c.status === "ACTIVE"));

    const dilutedCo = activePublished.find((c) => {
      const r = c.quarterlyReports[c.quarterlyReports.length - 1];
      return r?.redFlags.includes("SHARE_DILUTION");
    });

    if (dilutedCo) {
      const r = dilutedCo.quarterlyReports[dilutedCo.quarterlyReports.length - 1];
      newItems.push({
        id: `wire_${seq++}`,
        day: input.day,
        channel: "FILING",
        sourceName: "PulseWire Filing",
        sourceHandle: "sec.pulsewire.gov",
        ticker: dilutedCo.ticker,
        sector: dilutedCo.sector,
        headline: `Form S-3 Notice: ${dilutedCo.name} (${dilutedCo.ticker}) issues new shares to shore up cash`,
        body: `Buried in this quarter's filing, ${dilutedCo.name} expanded its share count to ${(
          (r?.sharesOutstanding ?? 0) / 1_000_000
        ).toFixed(1)}M shares to cover cash burn, diluting existing shareholders.`,
        truth: "DELAYED_DISCLOSURE",
        sentimentImpulse: -0.1,
        hypeImpulse: 0,
      });
      addImpact(dilutedCo.ticker, -0.1, 0);
    }
  }

  // 4. Ongoing Daily Information Warfare (Paid PR, Fake Rumors, Real Leaks, Delayed Disclosures)
  const activeCompanies = input.companyOrder
    .map((t) => input.companies[t])
    .filter((c): c is CompanyState => Boolean(c && c.status === "ACTIVE"));

  if (activeCompanies.length > 0) {
    const roll = nextUniform(rng);
    rng = roll.nextState;

    // ~42% chance per trading day of a targeted Info Warfare story (keeps feed lively without spam)
    if (roll.value < 0.42) {
      const typeRoll = nextUniform(rng);
      rng = typeRoll.nextState;

      if (typeRoll.value < 0.34) {
        // PAID PR CAMPAIGN: targets HYPE_TRAP, DEBT_BOMB, or low-integrity firms
        const candidates = activeCompanies.filter(
          (c) =>
            c.archetype === "HYPE_TRAP" ||
            c.archetype === "DEBT_BOMB" ||
            c.hidden.managementIntegrity < 0.45
        );
        const pool = candidates.length > 0 ? candidates : activeCompanies;
        const coPick = pickFrom(pool, rng);
        rng = coPick.nextState;
        const acctPick = pickFrom(SOCIAL_HYPE_ACCOUNTS, rng);
        rng = acctPick.nextState;
        const co = coPick.item;

        const sentBump = 0.14;
        const hypeBump = 0.22;
        addImpact(co.ticker, sentBump, hypeBump);

        newItems.push({
          id: `wire_${seq++}`,
          day: input.day,
          channel: "SOCIAL",
          sourceName: acctPick.item.name,
          sourceHandle: acctPick.item.handle,
          ticker: co.ticker,
          sector: co.sector,
          headline: `VIRAL: Why $${co.ticker} is about to leave the entire ${SECTOR_LABELS[co.sector]} sector in the dust`,
          body: `Just saw ${co.name}'s latest brand campaign and executive podcast tour. Retail volume is surging and momentum looks unstoppable. Skeptics pointing at old balance sheets always miss the breakout move!`,
          truth: "PAID_PR",
          sentimentImpulse: sentBump,
          hypeImpulse: hypeBump,
        });
      } else if (typeRoll.value < 0.62) {
        // FAKE RUMOR (either fake panic dip on a healthy firm OR fake buyout pump)
        const coPick = pickFrom(activeCompanies, rng);
        rng = coPick.nextState;
        const forumPick = pickFrom(FORUM_COMMUNITIES, rng);
        rng = forumPick.nextState;
        const co = coPick.item;
        const isFakePanic = co.archetype === "COMPOUNDER" || co.archetype === "DIVIDEND_ANCHOR";

        if (isFakePanic) {
          const sentDrop = -0.14;
          addImpact(co.ticker, sentDrop, 0.08);
          newItems.push({
            id: `wire_${seq++}`,
            day: input.day,
            channel: "FORUM",
            sourceName: forumPick.item.name,
            sourceHandle: forumPick.item.handle,
            ticker: co.ticker,
            sector: co.sector,
            headline: `Unconfirmed rumor: ${co.name} (${co.ticker}) lost a major regional distributor?`,
            body: `Anonymous post claims ${co.ticker} shipments stalled this week and margins are about to collapse. No official filing or confirmation from the company yet, but traders are already dumping shares.`,
            truth: "FAKE_RUMOR",
            sentimentImpulse: sentDrop,
            hypeImpulse: 0.08,
          });
        } else {
          const sentPump = 0.16;
          addImpact(co.ticker, sentPump, 0.18);
          newItems.push({
            id: `wire_${seq++}`,
            day: input.day,
            channel: "SOCIAL",
            sourceName: "RetailSyndicate",
            sourceHandle: "@RetailSyndicate",
            ticker: co.ticker,
            sector: co.sector,
            headline: `Hearing whispers of a massive strategic buyout offer for $${co.ticker} at a 40% premium`,
            body: `Multiple chat rooms claiming a sovereign fund is circling ${co.name} (${co.ticker}). Zero regulatory filings exist so far—price is already reacting to the chatter.`,
            truth: "FAKE_RUMOR",
            sentimentImpulse: sentPump,
            hypeImpulse: 0.18,
          });
        }
      } else if (typeRoll.value < 0.84) {
        // REAL LEAK: early signal on a TURNAROUND improving OR a DEBT_BOMB / HYPE_TRAP cracking
        const distressed = activeCompanies.filter(
          (c) => c.archetype === "DEBT_BOMB" || c.consecutiveLossQuarters >= 2
        );
        const turnarounds = activeCompanies.filter(
          (c) => c.archetype === "TURNAROUND" || c.archetype === "COMPOUNDER"
        );
        const dirRoll = nextUniform(rng);
        rng = dirRoll.nextState;

        if (dirRoll.value < 0.5 && distressed.length > 0) {
          const coPick = pickFrom(distressed, rng);
          rng = coPick.nextState;
          const forumPick = pickFrom(FORUM_COMMUNITIES, rng);
          rng = forumPick.nextState;
          const co = coPick.item;

          addImpact(co.ticker, -0.1, 0.05);
          newItems.push({
            id: `wire_${seq++}`,
            day: input.day,
            channel: "FORUM",
            sourceName: forumPick.item.name,
            sourceHandle: forumPick.item.handle,
            ticker: co.ticker,
            sector: co.sector,
            headline: `Supplier check: ${co.name} (${co.ticker}) stretching invoice payments past 90 days`,
            body: `Multiple independent vendors report ${co.ticker} is quietly asking for extended payment terms while management keeps talking up growth on social media. Check their cash-to-debt ratio before holding.`,
            truth: "REAL_LEAK",
            sentimentImpulse: -0.1,
            hypeImpulse: 0.05,
          });
        } else if (turnarounds.length > 0) {
          const coPick = pickFrom(turnarounds, rng);
          rng = coPick.nextState;
          const deskPick = pickFrom(NEWS_DESKS, rng);
          rng = deskPick.nextState;
          const co = coPick.item;

          addImpact(co.ticker, 0.09, 0.04);
          newItems.push({
            id: `wire_${seq++}`,
            day: input.day,
            channel: "NEWS",
            sourceName: deskPick.item.name,
            sourceHandle: deskPick.item.handle,
            ticker: co.ticker,
            sector: co.sector,
            headline: `Industry check: ${co.name} (${co.ticker}) order backlog quietly expanding ahead of filings`,
            body: `Trade-association data shows ${co.name} gaining repeat contract share in ${SECTOR_LABELS[co.sector]} without resorting to heavy promotional spending.`,
            truth: "REAL_LEAK",
            sentimentImpulse: 0.09,
            hypeImpulse: 0.04,
          });
        }
      } else {
        // DELAYED DISCLOSURE: buried negative footnote on weak-integrity / leveraged firms
        const weak = activeCompanies.filter(
          (c) => c.hidden.managementIntegrity < 0.55 || c.consecutiveLossQuarters >= 1
        );
        const pool = weak.length > 0 ? weak : activeCompanies;
        const coPick = pickFrom(pool, rng);
        rng = coPick.nextState;
        const deskPick = pickFrom(NEWS_DESKS, rng);
        rng = deskPick.nextState;
        const co = coPick.item;

        addImpact(co.ticker, -0.08, 0);
        newItems.push({
          id: `wire_${seq++}`,
          day: input.day,
          channel: "NEWS",
          sourceName: deskPick.item.name,
          sourceHandle: deskPick.item.handle,
          ticker: co.ticker,
          sector: co.sector,
          headline: `Late-Friday filing: ${co.name} (${co.ticker}) discloses CFO departure and credit-line amendment`,
          body: `In a brief regulatory addendum released after market hours, ${co.name} noted its finance chief stepped down effective immediately and lenders modified existing debt covenants.`,
          truth: "DELAYED_DISCLOSURE",
          sentimentImpulse: -0.08,
          hypeImpulse: 0,
        });
      }
    }
  }

  return { newItems, impactsByTicker, nextWireSeq: seq, rngState: rng };
}
