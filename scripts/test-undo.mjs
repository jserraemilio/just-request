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
  const url = page.getByPlaceholder("Enter request URL");
  async function check(field, original, how) {
    await field.fill(original);
    await field.press("End");
    if (how === "braces") await page.keyboard.type("{{ba");
    else await field.press("Control+Space");
    const option = page.getByRole("option", { name: /baseUrl/ });
    if (how === "click") await option.click();
    else {
      await option.waitFor();
      await field.press("Enter");
    }
    const inserted = original + "{{baseUrl}}";
    assert.equal(await field.inputValue(), inserted);
    await field.press("Control+z");
    assert.equal(
      await field.inputValue(),
      original + (how === "braces" ? "{{ba" : ""),
    );
    await field.press("Control+y");
    assert.equal(await field.inputValue(), inserted);
    await page.keyboard.type("x");
    await field.press("Control+z");
    assert.equal(await field.inputValue(), inserted);
  }
  await url.fill("host/users");
  await url.evaluate((input) => input.setSelectionRange(0, 4));
  await url.press("Control+Space");
  await page.getByRole("option", { name: /baseUrl/ }).click();
  assert.equal(await url.inputValue(), "{{baseUrl}}/users");
  await url.press("Control+z");
  assert.equal(await url.inputValue(), "host/users");
  await url.press("Control+Shift+z");
  assert.equal(await url.inputValue(), "{{baseUrl}}/users");
  await check(url, "https://example.com/", "click");
  await check(url, "https://example.org/", "braces");
  await url.fill("https://example.org/");
  await url.press("End");
  await page.keyboard.type("{{baseUrl}}");
  await url.press("Control+z");
  assert.notEqual(await url.inputValue(), "https://example.org/{{baseUrl}}");
  await url.press("Control+y");
  assert.equal(await url.inputValue(), "https://example.org/{{baseUrl}}");
  await url.fill("https://example.org/?test=1");
  const panel = page.locator("#request-panel");
  await check(panel.getByPlaceholder("Value").first(), "before", "click");
  assert.equal(
    await url.inputValue(),
    "https://example.org/?test=before{{baseUrl}}",
  );
  await panel.getByText("Headers", { exact: false }).first().click();
  await check(panel.getByPlaceholder("Value").first(), "hello", "enter");
  await panel.getByText("Auth", { exact: true }).click();
  await check(panel.getByPlaceholder("Enter token"), "", "click");
  await panel.getByText("Body", { exact: true }).click();
  const line = page.locator(".body-editor .view-line").first();
  await line.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText('{"host":"');
  await page.keyboard.press("Control+Space");
  await page
    .locator(".body-editor .suggest-widget.visible")
    .getByText("baseUrl")
    .first()
    .waitFor();
  await page.keyboard.press("Enter");
  await page
    .locator(".body-editor .view-line")
    .filter({ hasText: "{{baseUrl}}" })
    .waitFor();
  await page.keyboard.press("Control+z");
  await page
    .locator(".body-editor .view-line")
    .filter({ hasText: "{{baseUrl}}" })
    .waitFor({ state: "detached" });
  await page.keyboard.press("Control+y");
  await page
    .locator(".body-editor .view-line")
    .filter({ hasText: "{{baseUrl}}" })
    .waitFor();
} finally {
  await browser.close();
  server.httpServer.close();
}
