import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.CAPTURE_URL || "http://127.0.0.1:3100";
const OUT_DIR = path.resolve("ci-screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch();
  try {
    // 1. Desktop (1440x900) — Screener preset + Earnings/Ex-Div countdown on Company Desk
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(BASE_URL, { waitUntil: "networkidle" });
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await desktop.getByRole("button", { name: /Skip Crash Course/i }).click();
    await desktop.waitForTimeout(350);

    // Activate "Low Debt" Fundamental Screener preset
    await desktop
      .getByRole("group", { name: /Fundamental screener filter/i })
      .getByRole("button", { name: /Low Debt/i })
      .click();
    await desktop.waitForTimeout(200);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_screener_countdown.png") });

    // Buy VLTG (Energy) and STRX (Tech) + FPX24 ETF, then advance 15 trading days to populate dual equity curve
    await desktop
      .getByRole("group", { name: /Fundamental screener filter/i })
      .getByRole("button", { name: /^All$/i })
      .click();
    await desktop.getByRole("button", { name: /Confirm Buy/i }).click();
    await desktop.getByRole("button", { name: /STRX/i }).first().click();
    await desktop.waitForTimeout(150);
    await desktop.getByRole("button", { name: /Confirm Buy/i }).click();

    // Open Portfolio & Ledger tab, buy FPX24 ETF, and advance 15 trading days for a rich dual-line equity curve
    await desktop.getByRole("tab", { name: /Portfolio & Ledger/i }).click();
    await desktop.waitForTimeout(150);
    await desktop.getByRole("button", { name: /Buy FPX24/i }).click();

    const stepBtn = desktop.getByRole("button", { name: /\+1d/i });
    for (let i = 0; i < 15; i++) {
      await stepBtn.click();
    }
    await desktop.waitForTimeout(250);

    // Scroll center desk to frame Dual-Line Equity Curve + FPX24 ETF + Stacked Sector Allocation Bar
    await desktop.locator("section").evaluate((el) => {
      el.scrollTop = 260;
    });
    await desktop.waitForTimeout(150);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_equity_curve_allocation.png") });

    // Scroll slightly further to show stacked Sector Allocation Bar + Open Positions
    await desktop.locator("section").evaluate((el) => {
      el.scrollTop = 540;
    });
    await desktop.waitForTimeout(150);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_sector_bar_positions.png") });
    await desktop.close();

    // 2. Mobile (390x844) — Portfolio tab showing Dual-Line Equity Curve + FPX 24 ETF
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto(BASE_URL, { waitUntil: "networkidle" });
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await mobile.getByRole("button", { name: /Skip Crash Course/i }).click();
    await mobile.waitForTimeout(350);

    await mobile.getByRole("button", { name: /Buy FPX24/i }).click();
    const mobStep = mobile.getByRole("button", { name: /\+1d/i });
    for (let i = 0; i < 12; i++) {
      await mobStep.click();
    }
    await mobile.waitForTimeout(250);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_equity_curve.png") });
    await mobile.close();

    console.log("Captured 4 Phase 10 Playwright screenshots in", OUT_DIR);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("Playwright capture failed:", err);
  process.exit(1);
});
