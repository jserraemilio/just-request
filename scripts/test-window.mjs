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
  await page.locator("header").waitFor();
  assert.equal(await page.locator(".window-controls").count(), 0);

  // Simulate the Tauri bridge without requiring a Windows runner.
  await page.addInitScript(() => {
    window.isTauri = true;
    window.calls = [];
    let maximized = false;
    window.__TAURI_INTERNALS__ = {
      metadata: {
        currentWindow: { label: sessionStorage.windowLabel ?? "main" },
      },
      transformCallback: () => 1,
      async invoke(cmd, args) {
        if (cmd === "choose") return { path: "C:/Projects/API", exists: false };
        if (cmd === "save") window.latestSave = args;
        if (cmd === "save_session") window.latestSession = args.data;

        if (cmd === "plugin:window|show")
          window.shownWithLight = !!document.querySelector(".app.light");
        if (cmd === "plugin:window|show")
          window.shownWithHeader = !!document.querySelector("header");
        window.calls.push(cmd);
        if (cmd === "plugin:window|is_decorated") return false;
        if (cmd === "plugin:window|is_maximized") return maximized;
        if (cmd === "plugin:window|toggle_maximize") {
          maximized = !maximized;
          window.dispatchEvent(new Event("resize"));
        }
      },
    };
  });
  await page.reload();
  await page.locator('header[data-tauri-drag-region="deep"]').waitFor();
  await page.waitForFunction(() => window.shownWithHeader);
  assert.equal(await page.locator("header .lab-trigger i").count(), 0);
  assert.equal(await page.locator(".window-controls [title]").count(), 0);
  assert.equal((await page.locator("header").boundingBox()).height, 32);
  for (const width of [800, 950, 1100, 1330]) {
    await page.setViewportSize({ width, height: 640 });
    const bounds = async (selector) => page.locator(selector).boundingBox();
    const palette = await bounds("header .lab-trigger");
    const env = await bounds(".env-picker");
    const close = await bounds('[aria-label="Close window"]');
    assert.ok(palette.x + palette.width <= env.x);
    assert.equal(close.x + close.width, width);
  }
  await page.locator("header").screenshot({ path: "out/titlebar.png" });
  for (const name of ["Minimize", "Maximize", "Restore down", "Close window"]) {
    await page.getByRole("button", { name, exact: true }).click();
  }
  assert.deepEqual(
    await page.evaluate(() =>
      window.calls.filter(
        (cmd) => cmd.startsWith("plugin:window|") && !cmd.includes("is_"),
      ),
    ),
    ["show", "minimize", "toggle_maximize", "toggle_maximize", "close"].map(
      (x) => "plugin:window|" + x,
    ),
  );
  await page.keyboard.press("Control+Shift+s");
  await page.waitForFunction(() => window.latestSave?.project);
  const original = await page.evaluate(
    () => window.latestSave.project.requests,
  );
  await page
    .getByPlaceholder("Enter request URL")
    .fill("https://pending.test/");
  await page.locator(".env-picker [aria-haspopup]").click();
  await page.getByLabel("Variable value 1").fill("automatic");
  await page.waitForFunction(
    () =>
      window.latestSave.project.bindings.variables[0].value === "automatic" &&
      window.latestSession.saved.bindings.variables[0].value === "automatic",
  );
  assert.deepEqual(
    await page.evaluate(() => window.latestSave.project.requests),
    original,
  );
  assert.ok(
    await page.evaluate(() =>
      window.latestSession.project.requests.some(
        (r) => r.url === "https://pending.test/",
      ),
    ),
  );
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    sessionStorage.windowLabel = "project-blank-startup";
    localStorage.clear();
    localStorage.prefs = JSON.stringify({ theme: "Light" });
  });
  await page.reload();
  await page.getByText("Get started").waitFor();
  await page.waitForFunction(
    () => window.shownWithLight && window.shownWithHeader,
  );
  await page.screenshot({ path: "out/start.png" });
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Fresh project");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.locator(".lab-trigger", { hasText: "Fresh project" }).waitFor();
} finally {
  await browser.close();
  server.httpServer.close();
}
