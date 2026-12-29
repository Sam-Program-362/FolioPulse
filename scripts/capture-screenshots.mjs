import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.CAPTURE_URL || "http://127.0.0.1:3100";
const OUT_DIR = path.resolve("ci-screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch();
  try {
    // 1. Desktop (1440x900) — Main Terminal with expanded In-Game Internet WireBrowser
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(BASE_URL, { waitUntil: "networkidle" });
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_terminal.png") });

    // Cross-check HYPR filings directly from The Wire + verify red-flag signals & table layout
    const crossCheckBtn = desktop.getByRole("button", { name: /Cross-check filings/i }).first();
    await crossCheckBtn.waitFor({ state: "visible", timeout: 10_000 });
    await crossCheckBtn.click();
    await desktop.waitForTimeout(250);
    await desktop.screenshot({ path: path.join(OUT_DIR, "desktop_filings.png") });
    await desktop.close();

    // 2. Mobile (390x844) — Wire (In-Game Internet) tab + Desk tab
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto(BASE_URL, { waitUntil: "networkidle" });
    const mobileNav = mobile.getByRole("navigation", { name: "Primary mobile navigation" });
    await mobileNav.getByRole("button", { name: "Wire", exact: true }).click();
    await mobile.waitForTimeout(250);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_wire.png") });

    await mobileNav.getByRole("button", { name: "Desk", exact: true }).click();
    await mobile.waitForTimeout(250);
    await mobile.screenshot({ path: path.join(OUT_DIR, "mobile_desk.png") });
    await mobile.close();

    console.log("Captured 4 Playwright screenshots in", OUT_DIR);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("Playwright capture failed:", err);
  process.exit(1);
});
