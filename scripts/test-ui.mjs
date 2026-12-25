import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const before = !!process.env.BASELINE;
const video = !!process.env.RECORD;
const dir = "out/" + (before ? "before" : "after");
await mkdir(dir, { recursive: true });
const server = await preview({
  configFile: false,
  build: { outDir: process.env.BASELINE || "dist" },
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch(
  process.env.CHROME_BIN
    ? { executablePath: process.env.CHROME_BIN }
    : { channel: "chrome" },
);
async function checkPanes(page) {
  const grip = page.getByRole("separator", {
    name: "Resize request and response",
  });
  const toggle = () => page.getByTitle("Switch layout").click();
  const measure = async (dimension) =>
    (await page.locator("#request-panel").boundingBox())[dimension];
  const saved = [];
  for (const dimension of ["height", "width"]) {
    const vertical = dimension === "width";
    const request = await page.locator("#request-panel").boundingBox();
    const response = await page.locator(".panes > .response").boundingBox();
    const address = await page.locator("#request-panel .address").boundingBox();
    assert.ok(
      address.x > request.x &&
        address.x + address.width < request.x + request.width,
    );
    assert.ok(
      vertical
        ? response.x > request.x + request.width
        : response.y > request.y + request.height,
    );
    const original = await measure(dimension);
    const box = await grip.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + (vertical ? 64 : 0), y + (vertical ? 0 : 64), {
      steps: 6,
    });
    assert.equal(await measure(dimension), original + 64);
    await page.mouse.up();
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await measure(dimension), original + 64);
    await grip.press("Home");
    assert.equal(
      await measure(dimension),
      Number(await grip.getAttribute("aria-valuemin")),
    );
    if (vertical) {
      const row = page.locator("#request-panel .line").nth(1);
      assert.ok(await row.getByPlaceholder("Value").isVisible());
      assert.ok(await row.getByPlaceholder("Description").isHidden());
    }
    await grip.press("End");
    assert.equal(
      await measure(dimension),
      Number(await grip.getAttribute("aria-valuemax")),
    );
    await grip.dblclick();
    assert.equal(await measure(dimension), original);
    await grip.press(vertical ? "ArrowRight" : "ArrowDown");
    saved.push(original + 8);
    await toggle();
  }
  assert.equal(await measure("height"), saved[0]);
  await toggle();
  assert.equal(await measure("width"), saved[1]);
  await page.setViewportSize({ width: 800, height: 900 });
  await page.locator(".panes:not(.split)").waitFor();
  assert.equal(await measure("height"), saved[0]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator(".panes.split").waitFor();
  assert.equal(await measure("width"), saved[1]);
}

async function checkSidebar(page) {
  const grip = page.getByRole("separator", { name: "Resize sidebar" });
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const width = async () => (await page.locator("aside").boundingBox()).width;
  async function drag(delta, expected) {
    const { x, y, height, width: w } = await grip.boundingBox();
    await page.mouse.move(x + w / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + w / 2 + delta, y + height / 2, { steps: 6 });
    assert.equal(await width(), expected);
    await page.mouse.up();
    assert.equal(await width(), expected);
  }
  const card = (selector) =>
    page.locator(selector).evaluate((el) => {
      const { borderRadius, border, backgroundColor } = getComputedStyle(el);
      return { borderRadius, border, backgroundColor };
    });
  assert.deepEqual(await card("aside"), await card("#request-panel"));
  await drag(-180, 200);
  await drag(430, 480);
  await drag(-150, 330);
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await width(), 330);
  await button("Settings").click();
  await button("Layout").click();
  await button("Right").click();
  await button("Close settings").click();
  assert.deepEqual(await card("aside"), await card(".response"));
  await drag(-75, 405);
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await width(), 405);
  await page.setViewportSize({ width: 800, height: 800 });
  await page.waitForFunction(
    () => document.querySelector("aside").offsetWidth === 320,
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForFunction(
    () => document.querySelector("aside").offsetWidth === 405,
  );
  await drag(280, 200);
  await drag(-420, 480);
  await grip.press("ArrowRight");
  assert.equal(await width(), 472);
  await grip.dblclick();
  assert.equal(await width(), 252);
}

async function check(width) {
  const mobile = width === 390;
  const viewport = { width, height: mobile ? 844 : 900 };
  const context = await browser.newContext({
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
    recordVideo: video ? { dir, size: viewport } : undefined,
  });
  const page = await context.newPage();
  const clip = page.video();
  page.on("pageerror", (err) => console.error(err));
  page.setDefaultTimeout(4500);
  await page.addInitScript(() => {
    window.shifts = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        window.shifts.push([
          entry.value,
          entry.sources.map((x) => x.node?.className),
        ]);
    }).observe({ type: "layout-shift", buffered: true });
  });
  if (video) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 562.5,
      downloadThroughput: 180000,
      uploadThroughput: 84375,
    });
    if (mobile) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  }
  try {
    await page.goto(server.resolvedUrls.local[0], {
      waitUntil: "networkidle",
      timeout: 90000,
    });
    await page.locator(".monaco-editor").first().waitFor();
    if (video) await page.waitForTimeout(3000);
    const send = page.locator(
      before ? ".address button.primary" : ".address button.send",
    );
    const measure = () =>
      send.evaluate((b) => [b.offsetLeft, b.offsetWidth, b.offsetHeight]);
    const initial = await measure();
    if (!before)
      await page.route("**/api/dummyjson", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 750));
        await route.abort();
      });
    await send.click();
    const pending = await measure();
    if (!before) {
      assert.ok(await send.isEnabled());
      assert.equal(await send.getAttribute("aria-label"), "Cancel request");
      assert.equal(await send.locator(".lucide-x").count(), 1);
      await send.click();
      await page
        .getByRole("button", { name: "Send request", exact: true })
        .waitFor();
    }
    await page.waitForTimeout(550);
    console.log(
      width,
      initial,
      pending,
      await measure(),
      await page.evaluate(() => window.shifts),
    );
    if (before) return;
    assert.deepEqual(initial, pending);
    assert.deepEqual(initial, await measure());
    await page.screenshot({ path: dir + "/" + width + ".png" });
    const fold = page
      .locator(".monaco-editor .codicon-folding-expanded")
      .first();
    await fold.click();
    await page.locator(".codicon-folding-collapsed").first().waitFor();
    await page.locator(".codicon-folding-collapsed").first().click();
    await page
      .locator(".view-line")
      .filter({ hasText: '"firstName": "Emily"' })
      .first()
      .locator("span")
      .filter({ hasText: "Emily" })
      .last()
      .dblclick();
    await page.keyboard.press("Control+f");
    await page.locator(".find-widget.visible").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const widget = page.locator(".find-widget.visible");
    await widget.getByRole("textbox").first().waitFor();
    assert.equal(
      await widget.getByRole("textbox").first().inputValue(),
      "Emily",
    );
    const box = await widget.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width);
    assert.ok(
      await widget.evaluate(
        (el) =>
          document.fonts.check("16px codicon") &&
          getComputedStyle(
            el.querySelector(".codicon-widget-close"),
            "::before",
          ).content !== "none",
      ),
    );
    await page.screenshot({ path: dir + "/find" + width + ".png" });
    await page.keyboard.press("Escape");
    const method = page.getByLabel("HTTP method", { exact: true }).first();
    assert.equal(await method.locator("svg").count(), 0);
    await method.click();
    await page.screenshot({ path: dir + "/methods" + width + ".png" });
    await page.getByRole("option", { name: "OPTIONS" }).click();
    await page
      .getByPlaceholder("Enter request URL")
      .fill(
        "https://example.com/organizations/architecture/inventory?owner=bartholomew.fitzgerald%40northwind-industries-holdings.example.com&sortBy=lastUpdated",
      );
    assert.equal(
      await method.locator("[data-slot=select-value]").textContent(),
      "OPTIONS",
    );
    await page.keyboard.press("Control+k");
    const input = page.getByPlaceholder("Search commands and requests…");
    await input.fill("Appearance");
    await input.press("Enter");
    await page.getByRole("button", { name: "Light", exact: true }).click();
    await page.keyboard.press("Escape");
    assert.equal(await method.locator("svg").count(), 0);
    await method.click();
    await page.screenshot({ path: dir + "/light" + width + ".png" });
    if (!video && !mobile) {
      await page.keyboard.press("Escape");
      await checkSidebar(page);
      await checkPanes(page);
      for (const width of [951, 900, 721, 720, 390]) {
        await page.setViewportSize({ width, height: 800 });
        const search = await page.locator("header .lab-trigger").boundingBox();
        const env = await page.locator(".env-picker").boundingBox();
        assert.ok(
          search.x + search.width <= env.x,
          "Header overlap at " + width,
        );
      }
    }
  } catch (e) {
    await page.screenshot({ path: dir + "/error" + width + ".png" });
    throw e;
  } finally {
    await context.close();
    if (clip) {
      await clip.saveAs(dir + "/" + width + ".webm");
      await clip.delete();
    }
  }
}
try {
  const results = await Promise.allSettled([check(390), check(1440)]);
  for (const result of results)
    if (result.status === "rejected") {
      console.error(result.reason);
      process.exitCode = 1;
    }
} finally {
  await browser.close();
  server.httpServer.close();
}
