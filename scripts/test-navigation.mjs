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
  const tree = (name) =>
    page.locator("aside").getByRole("button", { name, exact: true });
  const menu = (name) => page.getByRole("menuitem", { name, exact: true });
  const tabs = page.locator(".request-toolbar");
  await tree("Categories").click();
  await tree("GET List categories").click();
  await tree("GET List users").click();
  await tree("Products").click();
  await page.getByPlaceholder("Filter requests").fill("List users");
  await button("Toggle sidebar").click();
  await tabs.getByText("List categories").click({ button: "right" });
  await menu("Reveal in sidebar").click();
  await tree("GET List categories").waitFor();
  await page.waitForTimeout(300);
  assert.ok(
    await tree("GET List categories").evaluate(
      (el) => el === document.activeElement,
    ),
  );
  assert.equal(await tabs.locator(".current span").innerText(), "List users");
  assert.equal(await page.getByPlaceholder("Filter requests").inputValue(), "");
  await button("Environment: No environment").click();
  await page.getByRole("dialog", { name: "Manage Environments" }).waitFor();
  assert.equal(await page.locator(".env-menu").count(), 0);
  async function reorder(name) {
    const grip = button("Move variable " + name);
    const a = await grip.boundingBox();
    await page.mouse.move(a.x + 10, a.y + 12);
    await page.mouse.down();
    await page.mouse.move(a.x + 10, a.y + 20, { steps: 4 });
    await page.mouse.move(a.x + 10, a.y + 52, { steps: 8 });
    await page.waitForTimeout(250);
    await page.mouse.up();
    await page.waitForTimeout(300);
    assert.equal(await page.getByLabel("Variable name 2").inputValue(), name);
  }
  await reorder("baseUrl");
  await button("New environment").click();
  await page.getByLabel("Environment name").fill("Local");
  await page.getByLabel("Environment name").press("Enter");
  for (const [index, name] of ["first", "second"].entries()) {
    const input = page.getByLabel("Variable name " + (index + 1));
    await input.pressSequentially(name);
    await page.getByLabel("Variable value " + (index + 1)).fill("test" + index);
  }
  await reorder("first");

  await page
    .locator(".variables-dialog")
    .screenshot({ path: "out/reorder-variables.png" });
  await page
    .locator(".variables-dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await button("Environment: No environment").click();
  await page.getByRole("menuitem", { name: "Local", exact: true }).click();
  await page.reload();
  await button("Environment: Local").click();
  await menu("Manage Environments").click();
  assert.equal(await page.getByLabel("Variable name 1").inputValue(), "second");
  assert.equal(await page.getByLabel("Variable value 1").inputValue(), "test1");
  await button("Global Variables").click();
  assert.equal(
    await page.getByLabel("Variable name 1").inputValue(),
    "pageSize",
  );
  await page
    .locator(".variables-dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
} catch (error) {
  await page.screenshot({ path: "out/nav-error.png" });
  throw error;
} finally {
  await browser.close();
  server.httpServer.close();
}
