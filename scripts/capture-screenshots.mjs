import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.CAPTURE_URL || "http://127.0.0.1:3100";
const OUT_DIR = path.resolve("ci-screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch();
  try {
    // 1. Desktop (1440x900) — Buy with Transaction Levy preview, then inspect Settings Realistic Taxes & Portfolio Ledger
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(BASE_URL, { waitUntil: "networkidle" });
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await desktop.getByRole("radio", { name: /INR/i }).click();
    await desktop.getByRole("button", { name: /Skip Crash Course/i }).click();
    await desktop.waitForTimeout(450);

    // Desktop TradePanel with live Transaction Levy & Total Cash Out preview (INR)
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_trade_tax_preview.png") });

    // Execute a Buy, advance 1 day, switch to Sell to verify sell tax/levy preview
    await desktop.getByRole("button", { name: /Confirm Buy/i }).click();
    await desktop.waitForTimeout(200);
    await desktop.getByRole("button", { name: /\+1d/i }).click();
    await desktop.waitForTimeout(200);
    await desktop.getByRole("button", { name: /^Sell \(/i }).click();
    await desktop.waitForTimeout(200);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_sell_tax_preview.png") });

    // Open Portfolio & Ledger tab to show Taxes Paid & Fee badge
    await desktop.getByRole("tab", { name: /Portfolio & Ledger/i }).click();
    await desktop.waitForTimeout(250);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_portfolio_taxes.png") });

    // Open Settings Modal to show Realistic Taxes & Levies section (Indian Equity Regime)
    await desktop.getByRole("button", { name: /^Settings$/i }).click();
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await desktop.waitForTimeout(200);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_settings_taxes.png") });
    await desktop.close();

    // 2. Mobile (390x844) — Verify Desk TradePanel tax preview + Settings Realistic Taxes
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto(BASE_URL, { waitUntil: "networkidle" });
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await mobile.getByRole("radio", { name: /INR/i }).click();
    await mobile.getByRole("button", { name: /Skip Crash Course/i }).click();
    await mobile.waitForTimeout(450);

    await mobile.getByRole("button", { name: /^Market$/i }).click();
    await mobile.waitForTimeout(200);
    await mobile.getByRole("button", { name: /VLTG/i }).first().click();
    await mobile.waitForTimeout(250);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_desk_tax_preview.png") });

    await mobile.getByRole("button", { name: /^Settings$/i }).click();
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await mobile.waitForTimeout(200);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_settings_taxes.png") });
    await mobile.close();

    console.log("Captured 6 Phase 7 Playwright screenshots in", OUT_DIR);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("Playwright capture failed:", err);
  process.exit(1);
});
