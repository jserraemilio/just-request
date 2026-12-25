import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";

const server = await preview({
  configFile: false,
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch(
  process.env.CHROME_BIN
    ? { executablePath: process.env.CHROME_BIN }
    : { channel: "chrome" },
);
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  await page.goto(server.resolvedUrls.local[0]);
  const url = page.getByPlaceholder("Enter request URL");
  const strip = page.getByRole("group", { name: "Recent requests" });
  const active = () =>
    strip.locator("button[aria-pressed=true] span").innerText();
  const press = (key) => page.keyboard.press("Control+" + key);
  async function checkAddButton() {
    const last = await strip.locator("[data-tab-id]").last().boundingBox();
    const plus = await strip
      .getByTitle("New request", { exact: true })
      .boundingBox();
    const gap = plus.x - last.x - last.width;
    const spacing = await strip
      .locator(".request-tabs")
      .last()
      .evaluate((el) => parseFloat(getComputedStyle(el).columnGap));
    // Scroll offsets snap to whole pixels even for fractional tab widths.
    assert.ok(Math.abs(gap - spacing) <= 0.5);
    assert.ok(gap > 0);
  }
  await checkAddButton();
  assert.equal(await page.locator(".request-toolbar > button").count(), 0);
  const original = await url.inputValue();
  await press("l");
  assert.equal(
    await url.evaluate(
      (el) =>
        el === document.activeElement &&
        el.selectionEnd - el.selectionStart === el.value.length,
    ),
    true,
  );
  await press("w");
  await page.getByText("No open tabs").waitFor();
  await press("Shift+t");
  assert.equal(await url.inputValue(), original);
  await press("t");
  await page.waitForSelector(".url-field input:focus");
  assert.equal(await active(), "Untitled");
  await checkAddButton();
  await url.fill("https://example.com/draft");
  await press("1");
  assert.equal(await url.inputValue(), original);
  await press("9");
  await page.getByRole("button", { name: "Body", exact: true }).first().click();
  await page.locator(".body-editor .view-line").first().click();
  assert.equal(await url.inputValue(), "https://example.com/draft");
  await press("w");
  const dialog = page.locator(".close-tabs-dialog");
  await dialog.waitFor();
  await press("t");
  await dialog.getByText("Cancel").click();
  assert.equal(await url.inputValue(), "https://example.com/draft");
  await press("w");
  await dialog.getByText("Discard", { exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  await press("Shift+t");
  assert.equal(await url.inputValue(), original);
  assert.equal(await strip.locator("button[aria-pressed]").count(), 1);
  await strip.locator("[data-tab-id]").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Pin tab", exact: true }).click();
  await checkAddButton();
  await press("t");
  await checkAddButton();
  await page.setViewportSize({ width: 800, height: 720 });
  for (let i = 0; i < 5; i++) await press("t");
  await strip.getByLabel("Scroll tabs left").waitFor();
  await strip.getByLabel("Scroll tabs right").waitFor({ state: "hidden" });
  await checkAddButton();
  const scroller = strip.locator(".tab-viewport").last();
  const start = await scroller.evaluate((el) => el.scrollLeft);
  assert.ok(start > 0);
  await strip.locator(".current").hover();
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(
    (before) =>
      document.querySelector(".tab-row:last-child .tab-viewport").scrollLeft <
      before,
    start,
  );
  await strip.locator("[data-pinned]").hover();
  await page.mouse.wheel(0, 120);
  await page.waitForFunction(
    (before) =>
      document.querySelector(".tab-row:last-child .tab-viewport").scrollLeft >=
      before,
    start,
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
