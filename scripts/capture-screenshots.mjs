import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.CAPTURE_URL || "http://127.0.0.1:3100";
const OUT_DIR = path.resolve("ci-screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch();
  try {
    // 1. Desktop (1440x900) — Switch to INR, advance ~12 trading days to trigger Developing Story Arcs & Sector Catalysts
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(BASE_URL, { waitUntil: "networkidle" });
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await desktop.getByRole("radio", { name: /INR/i }).click();
    await desktop.getByRole("button", { name: /Skip Crash Course/i }).click();
    await desktop.waitForTimeout(400);

    // Advance 14 trading days to populate multi-day story arcs and sector catalysts in The Wire
    const stepBtn = desktop.getByRole("button", { name: /\+1d/i });
    for (let i = 0; i < 14; i++) {
      await stepBtn.click();
    }
    await desktop.waitForTimeout(350);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_wire_arcs_inr.png") });

    // Filter Wire to News channel to highlight Sector Catalyst & Arc desk reporting
    await desktop.getByRole("button", { name: /^News$/i }).click();
    await desktop.waitForTimeout(250);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_wire_news_catalysts.png") });

    // Switch currency to USD in Settings and confirm Wire amounts dynamically re-format
    await desktop.getByRole("button", { name: /^Settings$/i }).click();
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await desktop.getByRole("radio", { name: /USD/i }).click();
    await desktop.getByRole("button", { name: /^Done$/i }).click();
    await desktop.waitForTimeout(250);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_wire_news_usd.png") });
    await desktop.close();

    // 2. Mobile (390x844) — Advance 14 days and inspect The Wire mobile tab with Developing Arcs & Sector Catalysts
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto(BASE_URL, { waitUntil: "networkidle" });
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await mobile.getByRole("radio", { name: /INR/i }).click();
    await mobile.getByRole("button", { name: /Skip Crash Course/i }).click();
    await mobile.waitForTimeout(400);

    const mobStep = mobile.getByRole("button", { name: /\+1d/i });
    for (let i = 0; i < 14; i++) {
      await mobStep.click();
    }
    await mobile.waitForTimeout(250);
    await mobile.getByRole("button", { name: /^Wire$/i }).click();
    await mobile.waitForTimeout(300);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_wire_arcs_inr.png") });
    await mobile.close();

    console.log("Captured 4 Phase 8 Playwright screenshots in", OUT_DIR);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("Playwright capture failed:", err);
  process.exit(1);
});
