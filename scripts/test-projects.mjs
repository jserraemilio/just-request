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
  await page.locator(".recent-row").first().waitFor();
  assert.equal(await page.locator(".recent-row").count(), 5);
  assert.equal(
    await page.getByText("Rename project", { exact: true }).count(),
    0,
  );
  await action("Search recent projects");
  const find = page.getByPlaceholder("Find by name or path");
  await find.pressSequentially(original);
  await page
    .locator(".project-list")
    .screenshot({ path: "out/project-filter.png" });
  assert.equal(await page.locator(".recent-row").count(), 1);
  await find.press("Enter");
  await url.waitFor();
  assert.equal(await url.inputValue(), draft);
  await page.reload();
  assert.equal(await url.inputValue(), draft);
  await projects.click();
  await page.locator(".recent-row").first().waitFor();
  await page.waitForTimeout(200);
  await page.screenshot({ path: "out/projects.png" });
  await action("More…");
  await find.waitFor();
  assert.equal(await page.locator(".recent-row").count(), 6);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await projects.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename project" }).waitFor();
  await page.getByRole("menuitem", { name: "Save project" }).waitFor();
  await page.keyboard.press("Escape");
  await projects.click();
  const popup = page.context().waitForEvent("page");
  await action("Open Shipping in new window");
  const other = await popup;
  await other
    .locator(".lab-trigger", { hasText: "Shipping" })
    .waitFor({ timeout: 5000 });
  assert.equal(await projects.innerText(), original);
  await other.reload();
  await page.bringToFront();
  await page.reload();
  assert.equal(await url.inputValue(), draft);
  await projects.click();
  await action("Identity");

  await page.locator(".lab-trigger", { hasText: "Identity" }).waitFor();
  await page.reload();
  await projects.click();
  await action(original);
  assert.equal(await url.inputValue(), draft);
  await page.getByTitle("Settings").click();
  await page.getByRole("button", { name: "Layout", exact: true }).click();
  const options = page.getByRole("group", { name: "Open projects" });
  assert.equal(
    await options.getByText("Same window").getAttribute("aria-pressed"),
    "true",
  );
  await options.getByText("New window").click();
  await page.keyboard.press("Escape");
  await projects.click();
  const next = page.context().waitForEvent("page", { timeout: 5000 });
  await action("Identity");
  await (
    await next
  )
    .locator(".lab-trigger", { hasText: "Identity" })
    .waitFor({ timeout: 5000 });
} finally {
  await browser.close();
  server.httpServer.close();
}
