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
  async function add(name) {
    await button("New environment").click();
    await input.fill(name);
    await input.press("Enter");
  }
  await button("Environment: No environment").click();
  const undo = (label) =>
    page
      .locator("[data-sonner-toast]")
      .filter({ hasText: label })
      .getByRole("button", { name: "Undo" });
  const close = () =>
    dialog.getByRole("button", { name: "Close", exact: true }).click();
  async function erase(name) {
    await button(name).click({ button: "right" });
    await menu("Delete").click();
    await button("Delete").click();
  }
  await add("Local");
  await add("Staging");
  await button("Orange").click();
  await page.getByLabel("Variable name 1").fill("token");
  await page.getByLabel("Variable value 1").fill("sample1");
  await page.getByLabel("Variable name 2").fill("host");
  await page.getByLabel("Variable value 2").fill("sample2");
  await add("Production");
  await erase("Staging");
  await page.waitForTimeout(360);
  await page.screenshot({ path: "out/undo-deletion.png" });
  await undo("Staging").click();
  await button("Staging").click();
  const names = () => dialog.locator(".scope-name span").allTextContents();
  assert.deepEqual(await names(), ["Local", "Staging", "Production"]);
  assert.equal(
    await page.getByLabel("Variable value 2").inputValue(),
    "sample2",
  );
  await page.getByLabel("Variable value 1").click({ button: "right" });
  await menu("Delete").click();
  await page.getByLabel("Variable value 1").fill("edited");
  await undo("token").click();
  assert.equal(
    await page.getByLabel("Variable value 1").inputValue(),
    "sample1",
  );
  assert.equal(
    await page.getByLabel("Variable value 2").inputValue(),
    "edited",
  );
  await close();
  await button("Environment: No environment").click();
  await menu("Staging").click();
  await button("Environment: Staging").click();
  await menu("Manage Environments").click();
  await erase("Staging Active");
  await close();
  await button("Environment: No environment").waitFor();
  await undo("Staging").click();
  await button("Environment: Staging").waitFor();
  await page.reload();
  await button("Environment: Staging").click();
  await menu("Manage Environments").click();
  assert.deepEqual(await names(), ["Local", "Staging", "Production"]);
  assert.equal(
    await page.getByLabel("Variable value 2").inputValue(),
    "edited",
  );
  await button("Change color for Staging").click();
  assert.equal(await button("Orange").getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Escape");
  await close();
  const url = page.getByPlaceholder("Enter request URL");
  await url.fill("https://pending.test/edited");
  const row = page
    .locator("aside")
    .getByRole("button", { name: "GET List users", exact: true });
  await row.click({ button: "right" });
  await menu("Delete request").click();
  await button("Delete request").click();
  await row.waitFor({ state: "hidden" });
  await undo("List users").click();
  await row.waitFor();
  assert.equal(await url.inputValue(), "https://pending.test/edited");
} catch (error) {
  await page.screenshot({ path: "out/deletion-error.png" });
  throw error;
} finally {
  await browser.close();
  server.httpServer.close();
}
