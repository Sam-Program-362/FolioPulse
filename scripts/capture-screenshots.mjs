import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.CAPTURE_URL || "http://127.0.0.1:3100";
const OUT_DIR = path.resolve("ci-screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch();
  try {
    // 1. Desktop (1440x900) — Onboarding Modal with Market Challenge Scenarios selector
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(BASE_URL, { waitUntil: "networkidle" });
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await desktop.getByRole("radio", { name: /Recession Stress Test/i }).click();
    await desktop.waitForTimeout(200);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_onboarding_scenarios.png") });

    // Launch Recession Stress Test in Academy Mode (skipping crash course)
    await desktop.getByRole("button", { name: /Skip Crash Course/i }).click();
    await desktop.waitForTimeout(300);

    // Buy VLTG & STRX, advance 12 trading days using keyboard shortcut ".", then switch to Portfolio tab via "3"
    await desktop.getByRole("button", { name: /Confirm Buy/i }).click();
    await desktop.getByRole("button", { name: /STRX/i }).first().click();
    await desktop.waitForTimeout(150);
    await desktop.getByRole("button", { name: /Confirm Buy/i }).click();
    await desktop.waitForTimeout(150);

    // Click header logo area to ensure no input has focus, then use desktop keyboard shortcuts
    await desktop.locator("header").click();
    for (let i = 0; i < 12; i++) {
      await desktop.keyboard.press(".");
    }
    await desktop.keyboard.press("3");
    await desktop.waitForTimeout(250);

    // Buy FPX24 ETF so Investor Style Scorecard shows multi-sleeve diversification + Recession badge in header
    await desktop.getByRole("button", { name: /Buy FPX24/i }).click();
    await desktop.waitForTimeout(200);

    // Scroll center desk to frame Investor Style Scorecard + FPX24 ETF + Dual Equity Curve
    await desktop.locator("section").evaluate((el) => {
      el.scrollTop = 430;
    });
    await desktop.waitForTimeout(150);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_investor_scorecard.png") });

    // Open Settings via keyboard shortcut "s" and scroll to show Desktop Keyboard Shortcuts reference
    await desktop.locator("header").click();
    await desktop.keyboard.press("s");
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await desktop.locator('[role="dialog"] > div').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await desktop.waitForTimeout(150);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_settings_shortcuts.png") });
    await desktop.close();

    // 2. Mobile (390x844) — Portfolio tab showing Investor Style Scorecard
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto(BASE_URL, { waitUntil: "networkidle" });
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await mobile.getByRole("radio", { name: /Dividend Income Builder/i }).click();
    await mobile.getByRole("button", { name: /Skip Crash Course/i }).click();
    await mobile.waitForTimeout(300);

    await mobile.getByRole("button", { name: /Buy FPX24/i }).click();
    await mobile.waitForTimeout(200);
    await mobile.evaluate(() => window.scrollTo(0, 420));
    await mobile.waitForTimeout(200);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_investor_scorecard.png") });
    await mobile.close();

    console.log("Captured 4 Phase 11 Playwright screenshots in", OUT_DIR);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("Playwright capture failed:", err);
  process.exit(1);
});
