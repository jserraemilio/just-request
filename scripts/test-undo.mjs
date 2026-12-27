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
    await field.press("End");
    await field.press("Backspace");
    assert.equal(await field.inputValue(), original);
    await field.press("Control+z");
    assert.equal(await field.inputValue(), inserted);
  }
  // Every existing chip must keep its size and position as each brace is typed.
  const prefix = "{{baseUrl}}/api/{{userId}}{{pageSize}}";
  await url.fill(prefix);
  await url.press("End");
  await page.evaluate(() => document.fonts.ready);
  const metrics = () =>
    page.locator(".url-mirror").evaluate((mirror) =>
      [...mirror.querySelectorAll("mark")].slice(0, 3).map((mark) => {
        const { x, width } = mark.getBoundingClientRect();
        return [x, width];
      }),
    );
  const initial = await metrics();
  assert.equal(initial.length, 3);
  const insets = await page
    .locator(".url-mirror .template-delimiter")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().width),
    );
  assert.equal(insets.length, 6);
  for (const width of insets) {
    assert.ok(
      Math.abs(width - 4.32) < 0.2,
      "Expected about 4.3px per side, got " + width,
    );
  }
  for (const char of "{{baseUrl}}") {
    await page.keyboard.type(char);
    assert.deepEqual(await metrics(), initial);
    if ((await url.inputValue()) === prefix + "{{") {
      const height = await url.evaluate((input) => {
        const ctx = document.createElement("canvas").getContext("2d");
        const style = getComputedStyle(input);
        ctx.font = style.fontSize + " " + style.fontFamily;
        const box = ctx.measureText("{");
        return box.actualBoundingBoxAscent + box.actualBoundingBoxDescent;
      });
      assert.ok(height >= 11, "Visible braces should be full height");
      await page
        .locator(".url-mirror")
        .screenshot({ path: "out/typing-variable.png" });
    }
  }
  assert.equal(await url.inputValue(), prefix + "{{baseUrl}}");
  await url.press("Backspace");
  assert.equal(await url.inputValue(), prefix);
  assert.deepEqual(await metrics(), initial);
  // The text layer and native input must agree even after several chips.
  const path = "{{baseUrl}}{{pageSize}}/tail";
  await url.fill(path);
  await page.evaluate(() => document.fonts.ready);
  const position = await page.locator(".url-mirror").evaluate((mirror) => {
    const [first, second] = Array.from(mirror.querySelectorAll("mark"), (el) =>
      el.getBoundingClientRect(),
    );
    const tail = document.createRange();
    tail.selectNodeContents(mirror.lastChild);
    return {
      gaps: [
        first.left - mirror.getBoundingClientRect().left,
        second.left - first.right,
        tail.getBoundingClientRect().left - second.right,
      ],
      x:
        tail.getBoundingClientRect().left -
        mirror.getBoundingClientRect().left +
        tail.getBoundingClientRect().width / 5,
    };
  });
  assert.deepEqual(position.gaps, [0, 0, 0]);
  await url.click({ position: { x: position.x, y: 14 } });
  await page.keyboard.type("X");
  assert.equal(await url.inputValue(), path.replace("/tail", "/Xtail"));
  await url.press("Control+z");
  assert.equal(await url.inputValue(), path);
  await url.fill("host/users");
  await url.evaluate((input) => input.setSelectionRange(0, 4));
  await url.press("Control+Space");
  await page.getByRole("option", { name: /baseUrl/ }).click();
  assert.equal(await url.inputValue(), "{{baseUrl}}/users");
  await url.press("Control+z");
  assert.equal(await url.inputValue(), "host/users");
  await url.press("Control+Shift+z");
  assert.equal(await url.inputValue(), "{{baseUrl}}/users");
  assert.equal(await page.locator(".url-mirror mark").innerText(), "baseUrl");
  await url.press("Home");
  await url.press("ArrowRight");
  await url.press("Backspace");
  assert.equal(await url.inputValue(), "/users");
  await url.press("Control+z");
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
  // Compare rendered dimensions and paint, including missing variables.
  const chipStyles = async (container) => {
    await container.locator(".variable-chip").first().waitFor();
    return container.locator(".variable-chip").evaluateAll((chips) =>
      chips.map((el) => {
        const style = getComputedStyle(el);
        const { width, height } = el.getBoundingClientRect();
        return [
          Math.round(width),
          height,
          style.fontFamily,
          style.fontSize,
          style.fontWeight,
          style.color,
          style.backgroundColor,
          style.borderRadius,
          style.boxShadow,
        ];
      }),
    );
  };
  const names = "{{baseUrl}}{{unknownKey}}";
  await url.fill("https://example.org/?" + names + "=" + names);
  await url.blur();
  const reference = (await chipStyles(page.locator(".address"))).slice(0, 2);
  assert.equal(reference.length, 2);
  assert.notEqual(reference[0][5], reference[1][5]);
  const cells = page.locator("#request-panel .tablebox");
  assert.deepEqual(await chipStyles(cells), [...reference, ...reference]);
  await url.fill("https://example.org/?test=1");
  const panel = page.locator("#request-panel");
  await check(panel.getByPlaceholder("Value").first(), "before", "click");
  assert.equal(
    await url.inputValue(),
    "https://example.org/?test=before{{baseUrl}}",
  );
  await panel.getByText("Headers", { exact: false }).first().click();
  await check(panel.getByPlaceholder("Value").first(), "hello", "enter");
  await panel.getByPlaceholder("Add key").first().fill(names);
  await panel.getByPlaceholder("Value").first().fill(names);
  assert.deepEqual(await chipStyles(cells), [...reference, ...reference]);
  await panel.getByText("Auth", { exact: true }).click();
  const auth = panel.getByPlaceholder("Enter token");
  const reveal = panel.getByRole("button", { name: "Show token" });
  const hide = panel.getByRole("button", { name: "Hide token" });
  assert.equal(await auth.getAttribute("type"), "password");
  await reveal.waitFor();
  for (const width of [1280, 700]) {
    await page.setViewportSize({ width, height: 800 });
    const masked = await auth.screenshot();
    await reveal.click();
    assert.ok(
      masked.equals(await auth.screenshot()),
      "Placeholder moved at " + width,
    );
    await hide.click();
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await auth.fill(names);
  const control = panel.locator(".token-control");
  assert.equal(await control.locator(".variable-chip").count(), 0);
  await reveal.click();
  assert.deepEqual(await chipStyles(control), reference);
  await hide.click();
  assert.equal(await control.locator(".variable-chip").count(), 0);
  await auth.fill("test-literal");
  await auth.blur();
  await reveal.click();
  assert.equal(await auth.getAttribute("type"), "text");
  assert.equal(
    await panel.locator(".token-control .url-mirror").innerText(),
    "test-literal",
  );
  await hide.click();
  await reveal.click();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await reveal.waitFor();
  await check(auth, "", "click");
  await reveal.click();
  await panel.locator(".token-control mark").waitFor();
  assert.equal(
    await panel.locator(".token-control mark").innerText(),
    "baseUrl",
  );
  assert.equal(await auth.inputValue(), "{{baseUrl}}");
  await auth.press("End");
  await auth.press("Backspace");
  assert.equal(await auth.inputValue(), "");
  await auth.press("Control+z");
  assert.equal(await auth.inputValue(), "{{baseUrl}}");
  await panel.getByText("Body", { exact: true }).click();
  await panel.getByText("Auth", { exact: true }).click();
  assert.equal(await auth.getAttribute("type"), "password");
  assert.equal(await panel.locator(".token-control .url-mirror").count(), 0);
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
  const chip = page.locator(".body-editor .view-line .body-variable").first();
  await chip.waitFor();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Backspace");
  await chip.waitFor({ state: "detached" });
  assert.equal(await line.textContent(), '{"host":""}');
  await page.keyboard.press("Control+z");
  await chip.waitFor();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.insertText("/api/{{userId}}");
  await page
    .locator(".body-editor .body-variable")
    .filter({ hasText: "userId" })
    .waitFor();
  await page.keyboard.press("Backspace");
  await page.waitForFunction(
    () =>
      document.querySelector(".body-editor .view-line")?.textContent ===
      '{"host":"{{baseUrl}}/api/"}',
  );
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText('{"host":"' + names + '","raw":{{baseUrl}}}');
  await line.filter({ hasText: "unknownKey" }).waitFor();
  await line.locator(".body-variable").nth(2).waitFor();
  assert.deepEqual(await chipStyles(line), [...reference, reference[0]]);
  assert.ok(
    await line
      .locator(".body-delimiter")
      .evaluateAll((nodes) =>
        nodes.every((el) => el.getBoundingClientRect().width === 0),
      ),
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
