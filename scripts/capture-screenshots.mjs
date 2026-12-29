import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.CAPTURE_URL || "http://127.0.0.1:3100";
const OUT_DIR = path.resolve("ci-screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch();
  try {
    // 1. Desktop (1440x900) — Switch to INR (₹) inside Settings Hub and verify full terminal scaling
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(BASE_URL, { waitUntil: "networkidle" });
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await desktop.getByRole("button", { name: /Skip Crash Course/i }).click();
    await desktop.waitForTimeout(450);

    await desktop.getByRole("button", { name: /^Settings$/i }).click();
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await desktop.getByRole("radio", { name: /INR/i }).click();
    await desktop.waitForTimeout(200);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_settings_currency_inr.png") });

    await desktop.getByRole("button", { name: /^Done$/i }).click();
    await desktop.waitForTimeout(300);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_terminal_inr.png") });
    await desktop.close();

    // 2. Mobile (390x844) — Switch to INR (₹) in Settings and verify Portfolio & Desk scaling
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto(BASE_URL, { waitUntil: "networkidle" });
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await mobile.getByRole("radio", { name: /INR/i }).click();
    await mobile.getByRole("button", { name: /Skip Crash Course/i }).click();
    await mobile.waitForTimeout(450);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_portfolio_inr.png") });

    await mobile.getByRole("button", { name: /^Market$/i }).click();
    await mobile.waitForTimeout(200);
    await mobile.getByRole("button", { name: /VLTG/i }).first().click();
    await mobile.waitForTimeout(250);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_desk_inr.png") });

    await mobile.getByRole("button", { name: /^Settings$/i }).click();
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await mobile.waitForTimeout(200);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_settings_currency.png") });
    await mobile.close();

    console.log("Captured 5 Phase 6 Playwright screenshots in", OUT_DIR);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("Playwright capture failed:", err);
  process.exit(1);
});
