import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.CAPTURE_URL || "http://127.0.0.1:3100";
const OUT_DIR = path.resolve("ci-screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch();
  try {
    // 1. Desktop (1440x900) — Pin tickers, Buy VLTG, write Investment Thesis Note, place GTC Limit Order
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(BASE_URL, { waitUntil: "networkidle" });
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await desktop.getByRole("button", { name: /Skip Crash Course/i }).click();
    await desktop.waitForTimeout(350);

    // Pin VLTG and STRX in watchlist
    await desktop.getByRole("button", { name: /Pin VLTG/i }).click();
    await desktop.getByRole("button", { name: /Pin STRX/i }).click();

    // Advance 5 trading days so FPX 24 benchmark & Alpha move off 0.00%
    const stepBtn = desktop.getByRole("button", { name: /\+1d/i });
    for (let i = 0; i < 5; i++) {
      await stepBtn.click();
    }
    await desktop.waitForTimeout(250);

    // Buy 5 VLTG shares at market
    await desktop.getByRole("button", { name: /Confirm Buy/i }).click();
    await desktop.waitForTimeout(200);

    // Add Investment Thesis Note
    await desktop
      .locator("#investment-thesis-input")
      .fill("Grid-scale backlog + clean 0.6x debt/equity; holding 2+ years for LTCG.");
    await desktop.getByRole("button", { name: /Save Thesis/i }).click();

    // Switch to Limit (GTC) and place a GTC Buy Limit order
    await desktop.getByRole("button", { name: /Limit \(GTC\)/i }).click();
    await desktop.getByRole("button", { name: /Place GTC Buy Limit/i }).click();
    await desktop.waitForTimeout(250);

    // Scroll center desk slightly so GTC Order + Open GTC Orders + Thesis Note are framed cleanly
    await desktop.locator("section").evaluate((el) => {
      el.scrollTop = 320;
    });
    await desktop.waitForTimeout(150);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_trade_limit_thesis.png") });

    // 2. Desktop Settings Modal — Enable Auto-DRIP and capture
    await desktop.getByRole("button", { name: /^Settings$/i }).click();
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await desktop
      .getByRole("group", { name: /Auto-DRIP toggle/i })
      .getByRole("button", { name: /^On$/i })
      .click();
    await desktop.waitForTimeout(200);
    await desktop
      .getByRole("dialog")
      .locator("div.overflow-y-auto")
      .first()
      .evaluate((el) => {
        el.scrollTop = 360;
      });
    await desktop.waitForTimeout(150);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_settings_autodrip.png") });

    await desktop.getByRole("button", { name: /^Done$/i }).click();
    await desktop.waitForTimeout(200);

    // 3. Desktop Portfolio & Ledger tab — Filter Watchlist to Pinned, Buy FPX24 ETF
    await desktop.getByRole("button", { name: /Pinned \(2\)/i }).click();
    await desktop.getByRole("tab", { name: /Portfolio & Ledger/i }).click();
    await desktop.waitForTimeout(200);
    await desktop.getByRole("button", { name: /Buy FPX24/i }).click();
    await desktop.waitForTimeout(250);
    await desktop.locator("section").evaluate((el) => {
      el.scrollTop = 260;
    });
    await desktop.waitForTimeout(150);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_portfolio_etf_orders.png") });
    await desktop.close();

    // 4. Mobile (390x844) — Portfolio tab showing FPX 24 Alpha strip, FPX24 ETF card & DRIP On badge
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto(BASE_URL, { waitUntil: "networkidle" });
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await mobile.getByRole("button", { name: /Skip Crash Course/i }).click();
    await mobile.waitForTimeout(350);

    // Enable Auto-DRIP in Settings
    await mobile.getByRole("button", { name: /^Settings$/i }).click();
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await mobile
      .getByRole("group", { name: /Auto-DRIP toggle/i })
      .getByRole("button", { name: /^On$/i })
      .click();
    await mobile.getByRole("button", { name: /^Done$/i }).click();
    await mobile.waitForTimeout(200);

    // Step 5 days and buy 5 FPX24 ETF shares directly from Mobile Portfolio tab
    const mobStep = mobile.getByRole("button", { name: /\+1d/i });
    for (let i = 0; i < 5; i++) {
      await mobStep.click();
    }
    await mobile.waitForTimeout(200);
    await mobile.getByRole("button", { name: /Buy FPX24/i }).click();
    await mobile.waitForTimeout(250);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_portfolio_etf_drip.png") });
    await mobile.close();

    console.log("Captured 4 Phase 9 Playwright screenshots in", OUT_DIR);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("Playwright capture failed:", err);
  process.exit(1);
});
