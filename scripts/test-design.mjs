import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
await mkdir("out/design", { recursive: true });
const server = await preview({
  configFile: false,
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch(
  process.env.CHROME_BIN
    ? { executablePath: process.env.CHROME_BIN }
    : { channel: "chrome" },
);
const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
page.setDefaultTimeout(4000);
const errors = [];
page.on("pageerror", (err) => errors.push(err));
const button = (name) =>
  page.getByRole("button", { name, exact: true }).first();
const capture = async (name) => {
  await page.waitForTimeout(260);
  await page.screenshot({ path: "out/design/" + name + ".png" });
};
try {
  await page.goto(server.resolvedUrls.local[0], { waitUntil: "networkidle" });
  await page.locator(".view-line").first().waitFor();
  assert.ok(
    await page
      .locator("footer")
      .evaluate(
        (el) => Math.abs(el.getBoundingClientRect().bottom - innerHeight) < 1,
      ),
  );
  await capture("studio");
  await button("Settings").click();
  await capture("drawer");
  await button("Layout").click();
  await capture("layout");
  await page.keyboard.press("Escape");
  await button("New collection").click();
  await capture("collection");
  await page.getByLabel("Collection name").fill("Payments");
  await button("Create collection").click();
  await page.getByText("Collection created").waitFor();
  await capture("toast");
  await button("Request actions").click();
  await capture("actions");
  await page.getByRole("menuitem", { name: "Rename request" }).click();
  await page.getByLabel("Request name").fill("List transactions");
  await button("Save changes").click();
  await page.getByText("Request renamed").waitFor();
  await page.keyboard.press("Control+k");
  await capture("palette");
  await page.keyboard.press("Escape");
  await button("GET List users").click();
  await button("Workbench").click();
  await page.locator(".split").waitFor();
  assert.ok(
    await page
      .locator(".split>section:first-child")
      .evaluate((el) => el.clientWidth >= el.parentElement.clientWidth * 0.45),
  );
  await capture("workbench");
  await button("Settings").click();
  await capture("settings");
  await button("Light").click();
  await capture("settings-light");
  await button("Close settings").click();
  await capture("workbench-light");
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Settings").click();
  await capture("mobile");
  await page.keyboard.press("Escape");
  await button("Toggle sidebar").click();
  await capture("navigation");
  assert.deepEqual(errors, []);
} catch (e) {
  await capture("error");
  throw e;
} finally {
  await browser.close();
  server.httpServer.close();
}
