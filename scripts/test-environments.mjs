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
await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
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
  assert.equal(
    await button("Environment: No environment").locator("i").count(),
    0,
  );
  await button("Environment: No environment").click();
  assert.equal(await dialog.locator(".scopes button").count(), 2);
  assert.equal(await button("New environment").innerText(), "New environment");
  await add("Local");
  assert.equal(await button("New environment").count(), 1);
  const center = await button("No color").evaluate((el) => {
    const a = el.getBoundingClientRect(),
      b = el.querySelector("svg").getBoundingClientRect();
    return Math.hypot(
      a.x + a.width / 2 - b.x - b.width / 2,
      a.y + a.height / 2 - b.y - b.height / 2,
    );
  });
  assert.ok(center < 1);
  await page.getByLabel("Variable name 1").fill("token");
  await page.getByLabel("Variable value 1").fill("original");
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
  await page
    .locator(".variables-dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  assert.equal(
    await button("Environment: No environment").locator("i").count(),
    0,
  );
  await button("Environment: No environment").click();
  await menu("Local").waitFor();
  assert.equal(await menu("No environment").locator("i").isVisible(), false);
  assert.equal(await menu("Local").locator("i").isVisible(), true);
  // Measure both labels in one frame during the popup animation.
  const [noneX, localX] = await page.getByRole("menuitem").evaluateAll((items) =>
    ["No environment", "Local"].map((name) =>
      items.find((item) => item.textContent.trim() === name)
        .querySelector("span").getBoundingClientRect().x,
    ),
  );
  assert.equal(noneX, localX);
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
  await menu("Duplicate").click();
  await input.waitFor();
  assert.equal(await input.inputValue(), "Local copy");
  await input.fill("Sandbox");
  await input.press("Enter");
  assert.equal(
    await page.getByLabel("Variable value 1").inputValue(),
    "original",
  );
  assert.equal(await dialog.locator(".environment-color").count(), 0);
  await button("Change color for Sandbox").click();
  assert.equal(await button("Green").getAttribute("aria-pressed"), "true");
  await button("Blue").click();
  await page.keyboard.press("Escape");
  await page.locator(".color-popup").waitFor({ state: "hidden" });
  await page.getByLabel("Variable value 1").fill("independent");
  const handle = button("Move environment Sandbox");
  const a = await handle.boundingBox();
  await page.mouse.move(a.x + 10, a.y + 12);
  await page.mouse.down();
  await page.mouse.move(a.x + 10, a.y + 5, { steps: 4 });
  await page.mouse.move(a.x + 10, a.y - 22, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  assert.equal(
    await dialog.locator(".scope-row span.truncate").first().innerText(),
    "Sandbox",
  );
  await dialog.screenshot({ path: "out/environment-list.png" });
  await page.reload();
  await button("Environment: Production").click();
  assert.deepEqual(
    await page.locator(".env-menu [role=menuitem]").allTextContents(),
    [
      "No environment",
      "Sandbox",
      "Local",
      "Staging",
      "Production",
      "Manage Environments",
    ],
  );
  await menu("Manage Environments").click();
  await button("Sandbox").click();
  assert.equal(
    await page.getByLabel("Variable value 1").inputValue(),
    "independent",
  );
  await button("Local").click();
  assert.equal(
    await page.getByLabel("Variable value 1").inputValue(),
    "original",
  );
  await button("Local").click({ button: "right" });
  await menu("Rename").click();
  await page.waitForFunction(() => document.activeElement?.selectionEnd === 5);
  await input.fill("Development");
  await input.press("Enter");
  await button("Development").waitFor();
  await button("Staging").click({ button: "right" });
  await menu("Delete").click();
  const confirm = page.getByRole("alertdialog");
  await confirm.getByText("Staging").waitFor();
  await confirm.screenshot({ path: "out/delete-environment.png" });
  await button("Cancel").click();
  const deleted = page
    .locator("[data-sonner-toast]")
    .filter({ hasText: "Environment “Staging” deleted" });
  assert.equal(await deleted.count(), 0);
  await button("Staging").click({ button: "right" });
  await menu("Delete").click();
  await button("Delete").click();
  await button("Staging").waitFor({ state: "hidden" });
  await deleted.waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "out/environment-toast.png" });
  await button("Production Active").click({ button: "right" });
  await menu("Change color").click();
  await button("Custom color").click();
  await page.locator(".color-popup").waitFor();
  await page.waitForTimeout(300);
  await dialog.screenshot({ path: "out/sidebar-color.png" });
  await button("No color").click();
  await page.keyboard.press("Escape");
  assert.equal(
    await button("Development").getAttribute("aria-pressed"),
    "true",
  );
  await page
    .locator(".variables-dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  assert.equal(await gradient(), "none");
  await button("Environment: Production").click();
  await menu("Manage Environments").click();
  await page.waitForFunction(() =>
    document.activeElement?.matches(".scope-name[aria-pressed=true]"),
  );
  assert.equal(
    await button("Production Active").getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    await button("Global Variables").getAttribute("aria-pressed"),
    "false",
  );
  await button("Production Active").click({ button: "right" });
  await menu("Delete").click();
  await confirm.waitFor();
  await page.keyboard.press("Escape");
  await button("Production Active").click({ button: "right" });
  await menu("Delete").click();
  await button("Delete").click();
  await page
    .locator(".variables-dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await button("Environment: No environment").waitFor();
  assert.equal(
    await button("Environment: No environment").locator("i").count(),
    0,
  );
  await button("Environment: No environment").click();
  await menu("Manage Environments").click();
  assert.equal(
    await button("Global Variables").getAttribute("aria-pressed"),
    "true",
  );
  const blankMenu = async () => {
    await dialog
      .locator(".scopes")
      .click({ button: "right", position: { x: 50, y: 350 } });
    await menu("New environment").waitFor();
    assert.equal(await page.getByRole("menuitem").count(), 1);
    await menu("New environment").click();
    await input.waitFor();
  };
  await blankMenu();
  await input.press("Escape");
  await page.setViewportSize({ width: 390, height: 700 });
  await button("Change color for Sandbox").click();
  await button("Custom color").click();
  const popup = await page.locator(".color-popup").boundingBox();
  assert.ok(popup.x >= 0 && popup.x + popup.width <= 390);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const name of ["Sandbox", "Development"]) {
    await button(name).click({ button: "right" });
    await menu("Delete").click();
    await button("Delete").click();
  }
  await button("New environment").waitFor();
  assert.equal(await dialog.locator(".scopes button").count(), 2);
  await dialog.screenshot({ path: "out/empty-environments.png" });
  await blankMenu();
  await input.fill("QA");
  await input.press("Enter");
  await button("QA").waitFor();
  await button("Red").click();
  const secretValue = page.getByLabel("Variable value 1", { exact: true });
  const normalValue = page.getByLabel("Variable value 2", { exact: true });
  assert.equal(await secretValue.getAttribute("type"), "text");
  await button("Secret variable 1").click();
  await page.getByLabel("Variable name 1").fill("secretTest");
  await page.getByLabel("Variable value 1").fill("private-browser-value");
  assert.equal(
    await button("Secret variable secretTest").getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await secretValue.getAttribute("type"), "password");
  const normalName = page.getByLabel("Variable name 2", { exact: true });
  for (const [field, short] of [
    [normalName, "publicTest"],
    [normalValue, "public"],
  ]) {
    await field.fill("longVariable".repeat(12));
    await field.press("Home");
    await field
      .and(page.locator("[data-clip-right]:not([data-clip-left])"))
      .waitFor();
    assert.notEqual(
      await field.evaluate((el) => getComputedStyle(el).maskImage),
      "none",
    );
    await field.press("End");
    await field
      .and(page.locator("[data-clip-left]:not([data-clip-right])"))
      .waitFor();
    await field.fill(short);
    await field
      .and(page.locator(":not([data-clip-left], [data-clip-right])"))
      .waitFor();
  }
  await secretValue.hover();
  const rows = dialog.locator(".variable-row");
  const centers = (selector) =>
    rows.locator(selector).evaluateAll((buttons) =>
      buttons.map((button) => {
        const { x, width } = button.getBoundingClientRect();
        return x + width / 2;
      }),
    );
  const [eyeX] = await centers(".value-eye");
  const [copyX, normalCopyX] = await centers(".value-copy");
  const [lockX, normalLockX, blankLockX] = await centers(".secret-toggle");
  assert.ok(eyeX < copyX && copyX < lockX);
  assert.equal(copyX, normalCopyX);
  assert.equal(lockX, normalLockX);
  assert.equal(lockX, blankLockX);
  await secretValue.click({ button: "right" });
  await menu("Show").click();
  assert.equal(await secretValue.getAttribute("type"), "text");
  await button("Hide secret").click();
  await secretValue.hover();
  const copy = rows.first().locator(".value-copy");
  assert.equal(await copy.evaluate((el) => getComputedStyle(el).opacity), "1");
  await copy.click();
  await dialog.getByRole("button", { name: "Copied" }).waitFor();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    "private-browser-value",
  );
  assert.equal(await secretValue.getAttribute("type"), "password");
  await button("Show secret").click();
  assert.equal(await secretValue.getAttribute("type"), "text");
  await button("Hide values").click();
  assert.equal(await secretValue.getAttribute("type"), "password");
  assert.equal(await normalValue.getAttribute("type"), "password");
  assert.equal(await button("Show secret").count(), 0);
  await normalValue.hover();
  await dialog.locator(".variable-row").nth(1).locator(".value-copy").click();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    "public",
  );
  assert.equal(await normalValue.getAttribute("type"), "password");
  await button("Show values").click();
  assert.equal(await normalValue.getAttribute("type"), "text");
  assert.equal(await secretValue.getAttribute("type"), "password");
  await secretValue.hover();
  await button("Show secret").click();
  await button("Global Variables").click();
  await button("QA").click();
  assert.equal(await secretValue.getAttribute("type"), "password");
  assert.equal(await secretValue.inputValue(), "private-browser-value");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  const storage = await page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.stringify(localStorage);
  });
  assert.ok(storage.includes("secretTest"));
  assert.ok(!storage.includes("private-browser-value"));
} catch (error) {
  await page.screenshot({ path: "out/color-error.png" });
  throw error;
} finally {
  await browser.close();
  server.httpServer.close();
}
