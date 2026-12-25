import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
await mkdir("out", { recursive: true });
const server = await preview({
  configFile: false,
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch(
  process.env.CHROME_BIN
    ? { executablePath: process.env.CHROME_BIN }
    : { channel: "chrome" },
);
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(15000);
try {
  await page.goto(server.resolvedUrls.local[0]);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const menu = (name) => page.getByRole("menuitem", { name, exact: true });
  const input = page.getByLabel("Environment name");
  const dialog = page.locator(".variables-dialog");
  const gradient = () =>
    page
      .locator("header")
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundImage);
  async function add(name) {
    await button("New environment").click();
    await input.fill(name);
    await input.press("Enter");
  }
  await button("Environment: No environment").click();
  await add("Local");
  await button("Green").click();
  await add("Staging");
  await button("Orange").click();
  await add("Production");
  await button("Red").click();
  await button("Custom color").click();
  await page.locator(".react-colorful__hue").click();
  await page.locator(".react-colorful__saturation").click();
  await page.getByLabel("Hex color").fill("#ff4276");
  await page.getByLabel("Hex color").press("Enter");
  await dialog.screenshot({ path: "out/color-picker.png" });
  await button("Apply").click();
  await button("Environment: No environment").click();
  await menu("Production").click();
  await page.reload();
  await button("Environment: Production").waitFor();
  assert.match(await gradient(), /255, 66, 118/);
  await page.screenshot({
    path: "out/color-header.png",
    clip: { x: 0, y: 0, width: 1280, height: 175 },
  });
  await button("Environment: Production").click();
  await menu("Manage Environments").click();
  await button("Local").click({ button: "right" });
  await menu("Rename").click();
  await page.waitForFunction(() => document.activeElement?.selectionEnd === 5);
  await input.fill("Development");
  await input.press("Enter");
  await button("Development").waitFor();
  await button("Staging").click({ button: "right" });
  await menu("Delete").click();
  await button("Staging").waitFor({ state: "hidden" });
  await button("Production Active").click();
  await button("No color").click();
  await button("Apply").click();
  assert.equal(await gradient(), "none");
  await button("Environment: Production").click();
  await menu("Manage Environments").click();
  await button("Production Active").click({ button: "right" });
  await menu("Delete").click();
  await button("Apply").click();
  await button("Environment: No environment").waitFor();
} catch (error) {
  await page.screenshot({ path: "out/color-error.png" });
  throw error;
} finally {
  await browser.close();
  server.httpServer.close();
}
