import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.CAPTURE_URL || "http://127.0.0.1:3100";
const OUT_DIR = path.resolve("ci-screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch();
  try {
    // 1. Desktop (1440x900) — Enter Academy Terminal (verifies BrandMark + Auto-Save + Settings Export/Import)
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(BASE_URL, { waitUntil: "networkidle" });
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await desktop.getByRole("button", { name: /Skip Crash Course/i }).click();
    // Wait for debounced IndexedDB auto-save
    await desktop.waitForTimeout(550);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_academy_terminal.png") });

    // Open Settings modal to verify BrandMark + Local Save Data (Auto-saved + Export/Import)
    await desktop.getByRole("button", { name: /FolioPulse/i }).first().click();
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await desktop.waitForTimeout(200);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_settings_save.png") });
    await desktop.close();

    // 2. Mobile (390x844) — Live Academy Terminal + Settings/Save Modal
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto(BASE_URL, { waitUntil: "networkidle" });
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await mobile.getByRole("button", { name: /Skip Crash Course/i }).click();
    await mobile.waitForTimeout(550);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_academy_terminal.png") });

    await mobile.getByRole("button", { name: /FolioPulse/i }).first().click();
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await mobile.waitForTimeout(200);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_settings_save.png") });
    await mobile.close();

    console.log("Captured 4 Phase 5 Playwright screenshots in", OUT_DIR);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("Playwright capture failed:", err);
  process.exit(1);
});
