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
page.setDefaultTimeout(5000);
const projects = page.getByRole("button", { name: "Project actions" });
const action = (name) =>
  page.getByRole("menuitem", { name, exact: true }).click();
try {
  await page.goto(server.resolvedUrls.local[0]);
  const original = await projects.innerText();
  const url = page.getByPlaceholder("Enter request URL");
  const draft = "https://dummyjson.com/users?draft=yes";
  await url.fill(draft);
  for (const name of [
    "Storefront",
    "Identity",
    "Payments",
    "Inventory",
    "Analytics",
    "Shipping",
  ]) {
    await projects.click();
    await action("New project");
    await page.getByLabel("Project name").fill(name);
    await page.getByRole("button", { name: "Create project" }).click();
    await page.locator(".lab-trigger", { hasText: name }).waitFor();
  }
  await projects.click();
  assert.equal(await page.locator(".recent-row").count(), 5);
  await action("More…");
  const find = page.getByPlaceholder("Find by name or path");
  await find.fill(original);
  await find.press("Enter");
  await url.waitFor();
  assert.equal(await url.inputValue(), draft);
  await page.reload();
  assert.equal(await url.inputValue(), draft);
  await projects.click();
  await page.locator(".recent-row").first().waitFor();
  await page.waitForTimeout(200);
  await page.screenshot({ path: "out/projects.png" });
  const popup = page.context().waitForEvent("page");
  await action("Open Shipping in new window");
  const other = await popup;
  await other
    .locator(".lab-trigger", { hasText: "Shipping" })
    .waitFor({ timeout: 5000 });
  assert.equal(await projects.innerText(), original);
  await other.reload();
  await page.reload();
  assert.equal(await url.inputValue(), draft);
  await projects.click();
  await action("Identity");
  await page.locator(".lab-trigger", { hasText: "Identity" }).waitFor();
} finally {
  await browser.close();
  server.httpServer.close();
}
