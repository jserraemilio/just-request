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
page.setDefaultTimeout(6000);
page.on("pageerror", (err) => console.error(err.message));
const panel = page.locator("#request-panel");
const button = (name) => page.getByRole("button", { name, exact: true });
const url = page.getByPlaceholder("Enter request URL");
const dialog = page.locator(".variables-dialog");
const address = page.locator(".address mark");
async function jump(
  chip,
  name,
  scope = "Global Variables",
  modifier = "Control",
) {
  await chip.waitFor();
  const box = await chip.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.keyboard.down(modifier);
  await chip.evaluate((el) => {
    if (!el.hasAttribute("data-definition")) throw Error("Missing link hint");
  });
  assert.equal(await page.locator(".url-popover").count(), 0);
  await page.mouse.click(x, y);
  await page.keyboard.up(modifier);
  const target = dialog.locator(".variable-value input:focus");
  await target.waitFor();
  assert.equal(
    await dialog.locator(".scopes button[aria-pressed=true]").innerText(),
    scope,
  );
  const row = target.locator("../..");
  assert.equal(await row.locator("> input").inputValue(), name);
  assert.ok(await row.evaluate((el) => el.getAnimations().length > 0));
  return target;
}
async function close() {
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
}
try {
  await page.goto(process.env.JR_TEST_URL || server.resolvedUrls.local[0]);
  await url.fill("{{baseUrl}}/{{noValue}}?{{pageSize}}={{baseUrl}}");
  await url.blur();
  await address.first().waitFor();
  const first = await address.first().boundingBox();
  await page.mouse.move(first.x + 5, first.y + 5);
  const popupInput = page.locator(".url-popover input");
  await popupInput.focus();
  await popupInput.press("Control+a");
  assert.ok(await popupInput.isVisible());
  await popupInput.press("Escape");
  // A fast Ctrl+click can end with keyup before mouseup.
  await page.keyboard.down("Control");
  await page.mouse.move(first.x + 5, first.y + 5);
  await page.mouse.down();
  await page.keyboard.up("Control");
  await page.mouse.up();
  await dialog.locator(".variable-value input:focus").waitFor();
  assert.equal(
    await dialog.locator(".variable-row:focus-within > input").inputValue(),
    "baseUrl",
  );
  await close();
  await jump(address.nth(1), "noValue");
  await close();
  await jump(address.first(), "baseUrl");
  assert.equal(
    await dialog
      .locator(".variable-row > input")
      .evaluateAll((fields) => fields.some((f) => f.value === "noValue")),
    false,
  );
  await button("New environment").click();
  await page.getByLabel("Environment name").fill("Dev");
  await page.getByLabel("Environment name").press("Enter");
  await button("Red").click();
  await close();
  await button("Environment: No environment").click();
  await page.getByRole("menuitem", { name: "Dev", exact: true }).click();
  await jump(address.first(), "baseUrl");
  await close();
  const local = await jump(address.nth(1), "noValue", "Dev");
  await local.fill("local");
  await close();
  const cells = panel.locator(".field-mirror mark");
  await jump(cells.first(), "pageSize");
  await close();
  await jump(cells.last(), "baseUrl");
  await button("Dev Active").click();
  await button("Override").first().click();
  await page.getByLabel("Variable value 2").fill("override");
  await close();
  assert.equal(
    await (await jump(address.first(), "baseUrl", "Dev")).inputValue(),
    "override",
  );
  await close();
  const popup = page.locator(".url-popover");
  const openVariable = async () => {
    const rect = await address.first().boundingBox();
    await page.mouse.move(rect.x + 7, rect.y + 6);
    await popup.waitFor();
  };
  const dismiss = async () => {
    await page.keyboard.press("Escape");
    await popup.waitFor({ state: "detached" });
    await page.mouse.move(10, 10);
  };
  await openVariable();
  assert.equal(
    await popup
      .locator(".url-scopes i")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(250, 114, 140)",
  );
  assert.equal(await popup.locator(".url-popover-title svg").count(), 0);
  const controls = () =>
    popup.locator(".variable-value button").evaluateAll((buttons) =>
      buttons.map((button) => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return [button.className, x + width / 2, y + height / 2];
      }),
    );
  const [copy, lock] = await controls();
  assert.equal(copy[0], "value-copy");
  assert.equal(lock[0], "popover-lock");
  assert.ok(copy[1] < lock[1]);
  await button("Make secret").click();
  const [eye, secretCopy, secretLock] = await controls();
  assert.equal(eye[0], "value-eye");
  assert.ok(eye[1] < copy[1]);
  assert.deepEqual(secretCopy, copy);
  assert.deepEqual(secretLock, lock);
  const box = await popupInput.boundingBox();
  assert.ok(eye[1] > box.x && lock[1] < box.x + box.width);
  assert.equal(lock[2], box.y + box.height / 2);
  assert.equal(await popupInput.getAttribute("type"), "password");
  await dismiss();
  await openVariable();
  assert.equal(await popupInput.getAttribute("type"), "password");
  assert.equal(await popupInput.inputValue(), "override");
  await button("Global").click();
  assert.equal(await popupInput.inputValue(), "https://dummyjson.com");
  assert.equal(await popupInput.getAttribute("type"), "text");
  await popup.getByRole("button", { name: "Dev", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await button("Make public").click();
  await dismiss();
  await openVariable();
  assert.equal(await popupInput.getAttribute("type"), "text");
  await dismiss();
  await panel.getByText("Headers", { exact: false }).first().click();
  await panel.getByPlaceholder("Add key").first().fill("{{pageSize}}");
  await panel.getByPlaceholder("Value").first().fill("{{noValue}}");
  await jump(cells.first(), "pageSize");
  await close();
  await jump(cells.last(), "noValue", "Dev", "Meta");
  await close();
  await panel.getByText("Auth", { exact: true }).click();
  await panel.getByPlaceholder("Enter token").fill("{{privateToken}}");
  await button("Show token").click();
  const token = await jump(
    panel.locator(".token-control mark"),
    "privateToken",
    "Dev",
  );
  assert.equal(await token.getAttribute("type"), "password");
  await token.fill("test");
  await close();
  await panel.getByText("Body", { exact: true }).click();
  const line = panel.locator(".view-line").first();
  await line.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText('{"token":"{{privateToken}}"}');
  const secret = await jump(
    line.locator(".body-variable").first(),
    "privateToken",
    "Dev",
  );
  assert.equal(await secret.getAttribute("type"), "password");
  assert.equal(await secret.inputValue(), "test");
  await close();
  assert.equal(
    await line.innerText().then((s) => s.includes("privateToken")),
    true,
  );
  await jump(address.first(), "baseUrl", "Dev");
  for (let n = 4; n <= 18; n++) {
    await page
      .getByLabel("Variable name " + n, { exact: true })
      .fill("extra" + n);
  }
  await button("Secret variable extra18").click();
  await close();
  await url.fill("{{extra18}}");
  await url.blur();
  const pending = await jump(address.first(), "extra18", "Dev");
  assert.equal(await pending.getAttribute("type"), "password");
  assert.equal(await dialog.locator(".variable-row").count(), 19);
  assert.ok(
    await pending.evaluate((el) => {
      const rect = el.getBoundingClientRect(),
        box = el.closest(".variables-content").getBoundingClientRect();
      return rect.top >= box.top && rect.bottom <= box.bottom;
    }),
  );
  await close();
} catch (error) {
  await page.screenshot({ path: "/tmp/definition-error.png" });
  throw error;
} finally {
  await browser.close();
  server.httpServer.close();
}
