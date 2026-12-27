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
const page = await browser.newPage();
await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
page.setDefaultTimeout(12000);
page.on("pageerror", (err) => console.error(err.message));
const panel = page.locator("#request-panel");
const button = (name) => page.getByRole("button", { name, exact: true });
const field = page.locator(".url-popover input");
const url = page.getByPlaceholder("Enter request URL");
async function hover(chip, expected) {
  await chip.waitFor();
  const box = await chip.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  assert.equal(await field.inputValue(), expected);
}
async function edit(value) {
  await field.fill(value);
  await field.press("Enter");
  await field.waitFor({ state: "detached" });
}
try {
  await page.goto(process.env.JR_TEST_URL || server.resolvedUrls.local[0]);
  await url.fill("{{baseUrl}}/users?{{pageSize}}={{baseUrl}}");
  await url.blur();
  const cells = panel.locator(".field-mirror mark");
  await hover(cells.first(), "10");
  assert.equal(await field.getAttribute("type"), "text");
  assert.equal(await button("Show secret").count(), 0);
  const longUrl = "https://example.test/" + "section/".repeat(12);
  await field.fill(longUrl);
  const clipped = (side) => field.evaluate(
    (input, edge) => input.hasAttribute("data-clip-" + edge), side,
  );
  await field.press("Home");
  await page.locator(".url-popover input[data-clip-right]").waitFor();
  assert.equal(await clipped("left"), false);
  await field.press("End");
  await page.locator(".url-popover input[data-clip-left]").waitFor();
  assert.equal(await clipped("right"), false);
  assert.equal(await field.inputValue(), longUrl);
  await field.fill("23");
  assert.equal(await clipped("right"), false);
  assert.equal(await clipped("left"), false);
  await button("Copy value").click();
  await button("Copied").waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), "23");
  assert.ok(await field.evaluate((el) => el === document.activeElement));
  await button("Copy value").waitFor();
  await edit("25");
  await hover(cells.last(), "https://dummyjson.com");
  await field.fill("https://test.example");
  await panel.getByText("Headers", { exact: false }).first().click();
  await panel.getByPlaceholder("Add key").first().fill("{{pageSize}}");
  await panel.getByPlaceholder("Value").first().fill("{{baseUrl}}");
  await hover(cells.first(), "25");
  await edit("30");
  await hover(cells.last(), "https://test.example");
  await edit("header");
  await panel.getByText("Auth", { exact: true }).click();
  const auth = panel.getByPlaceholder("Enter token");
  await auth.fill("{{baseUrl}}");
  await auth.hover({ position: { x: 12, y: 14 } });
  assert.equal(await field.count(), 0);
  await button("Show token").click();
  const token = panel.locator(".token-control mark");
  await hover(token, "header");
  assert.equal(await field.getAttribute("type"), "password");
  await field.fill("auth");
  await button("Hide token").click();
  await field.waitFor({ state: "detached" });
  await auth.hover({ position: { x: 12, y: 14 } });
  assert.equal(await field.count(), 0);
  await auth.fill("{{accessToken}}");
  await button("Show token").click();
  await hover(token, "");
  const copy = page.locator(".url-popover .value-copy");
  assert.ok(await copy.isDisabled());
  const emptyBox = await copy.boundingBox();
  await field.fill("test");
  assert.ok(await copy.isEnabled());
  assert.deepEqual(await copy.boundingBox(), emptyBox);
  await field.fill("");
  assert.ok(await copy.isDisabled());
  assert.equal(await field.getAttribute("type"), "password");
  await button("Show secret").click();
  assert.equal(await field.getAttribute("type"), "text");
  await edit("temporary-token");
  await hover(token, "temporary-token");
  await button("Copy value").click();
  await button("Copied").waitFor();
  const checked = await copy.boundingBox();
  await page.mouse.down();
  assert.deepEqual(await copy.boundingBox(), checked);
  await page.mouse.up();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    "temporary-token",
  );
  assert.equal(await field.getAttribute("type"), "password");
  await button("Show secret").click();
  assert.equal(await field.getAttribute("type"), "text");
  await button("Hide token").click();
  await panel.getByText("Body", { exact: true }).click();
  const line = panel.locator(".view-line").first();
  await line.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(
    '{"host":"{{baseUrl}}","limit":{{pageSize}},"extra":"{{newVar}}"}',
  );
  const body = line.locator(".body-variable");
  await hover(body.first(), "auth");
  await edit("body");
  await hover(body.nth(1), "30");
  await edit("45");
  await hover(body.last(), "");
  await edit("new");
  await hover(body.last(), "new");
  await field.press("Escape");
  await hover(page.locator(".address mark").first(), "body");
  await field.press("Escape");
  await panel.getByText("Params", { exact: false }).first().click();
  await hover(cells.first(), "45");
  await field.press("Escape");
  await url.fill("{{accessToken}}/path");
  await url.blur();
  await hover(page.locator(".address mark").first(), "temporary-token");
  assert.equal(await field.getAttribute("type"), "password");
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw new Error("Denied");
    };
  });
  await button("Copy value").click();
  await page.getByText("Could not copy variable value").waitFor();
  assert.equal(await button("Copied").count(), 0);
  assert.equal(await field.getAttribute("type"), "password");
} catch (e) {
  console.log(await page.locator(".url-popover").allTextContents());
  await page.screenshot({ path: "/tmp/hovererror.png" });
  throw e;
} finally {
  await browser.close();
  server.httpServer.close();
}
