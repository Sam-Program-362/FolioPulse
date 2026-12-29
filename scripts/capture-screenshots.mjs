import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.CAPTURE_URL || "http://127.0.0.1:3100";
const OUT_DIR = path.resolve("ci-screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch();
  try {
    // 1. Desktop (1440x900) — Terminal + Unified Settings Modal
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(BASE_URL, { waitUntil: "networkidle" });
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await desktop.getByRole("button", { name: /Skip Crash Course/i }).click();
    await desktop.waitForTimeout(550);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_academy_terminal.png") });

    await desktop.getByRole("button", { name: /^Settings$/i }).click();
    await desktop.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await desktop.waitForTimeout(200);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_settings_hub.png") });
    await desktop.close();

    // 2. Mobile (390x844) — Onboarding Modal, Desk w/ Back + Speed Controls, and Unified Settings Modal
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto(BASE_URL, { waitUntil: "networkidle" });
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 10_000 });
    await mobile.waitForTimeout(200);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_onboarding_modal.png") });

    await mobile.getByRole("button", { name: /Skip Crash Course/i }).click();
    await mobile.waitForTimeout(550);
    // Navigate to Market -> pick a ticker -> verify Desk back button + 1x/2x/4x speed controls + Settings button
    await mobile.getByRole("button", { name: /^Market$/i }).click();
    await mobile.waitForTimeout(200);
    await mobile.getByRole("button", { name: /VLTG/i }).first().click();
    await mobile.waitForTimeout(250);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_desk_and_header.png") });

    await mobile.getByRole("button", { name: /^Settings$/i }).click();
    await mobile.getByRole("dialog").waitFor({ state: "visible", timeout: 5_000 });
    await mobile.waitForTimeout(200);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_settings_hub.png") });
    await mobile.close();

    console.log("Captured 5 Phase 5.1 Playwright screenshots in", OUT_DIR);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("Playwright capture failed:", err);
  process.exit(1);
});
