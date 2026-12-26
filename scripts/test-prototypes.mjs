import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const server = await preview({
  configFile: false,
  base: "/just-request/",
  build: { outDir: "dist-pages" },
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch(
  process.env.CHROME_BIN
    ? { executablePath: process.env.CHROME_BIN }
    : { channel: "chrome" },
);
try {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 810 },
    ignoreHTTPSErrors: !!process.env.PUBLIC_URL,
  });
  const page = await context.newPage();
  page.on("pageerror", (err) => console.log(err.message));
  page.setDefaultTimeout(7500);
  const url = process.env.PUBLIC_URL || server.resolvedUrls.local[0];
  await page.goto(url + "?prototype=a");
  await page.locator(".view-line").first().waitFor();
  const selector = page.locator(".lab-trigger");
  const open = async (title) => {
    const next = context.waitForEvent("page");
    await page.getByRole("menuitem", { name: title }).click();
    return await next;
  };
  for (const id of ["a", "b", "c"]) {
    await page
      .locator(".lab-switch")
      .getByText(id.toUpperCase(), { exact: true })
      .click();
    await page.mouse.move(10, 10);
    await page.waitForTimeout(300);
    assert.equal(await page.locator(".project-bar,.palette").count(), 0);
    await page.screenshot({ path: "out/project-" + id + ".png" });
    await page.keyboard.press("Control+k");
    await page.locator(".command-input").waitFor();
    await page.keyboard.press("Escape");
    await selector.click();
    await page.getByRole("menuitem", { name: "Identity" }).waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: "out/menu-" + id + ".png" });
    if (id === "c") {
      await page.getByPlaceholder("Find a project").fill("ident");
      assert.equal(await page.getByText("Product catalog").count(), 0);
      const project = await open("Identity");
      await project.locator(".lab-trigger").getByText("Identity").waitFor();
      assert.equal(
        await project.locator(".tree").getByText("Products").count(),
        0,
      );
      await project.close();
    } else await page.keyboard.press("Escape");
  }
  await selector.click();
  const blank = await open("New project");
  await blank.getByLabel("Project name").waitFor();
  await blank.close();
  assert.equal(await selector.innerText(), "Storefront API");
  await page.getByTitle("Switch layout").click();
  await page.keyboard.press("Control+s");
  await page.waitForTimeout(550);
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const actions = async (name) => {
    await button("Sidebar actions").click();
    await page.getByRole("menuitem", { name, exact: true }).click();
  };
  for (const id of ["d", "e", "f"]) {
    await page.goto(url + "?prototype=" + id);
    await page.locator(".lab-brand").waitFor();
    await page.locator(".view-line").first().waitFor();
    for (const width of [
      320, 390, 640, 641, 720, 721, 850, 851, 1024, 1060, 1360,
    ]) {
      await page.setViewportSize({ width, height: 810 });
      const data = await page.locator("header").evaluate((h) => {
        const rect = (sel) => h.querySelector(sel).getBoundingClientRect();
        const env = rect(".env-picker"),
          brand = rect(".lab-brand");
        return [h.scrollWidth, env.right, brand.left, brand.width];
      });
      assert.ok(
        data[0] <= width && (width <= 640 || data[1] <= data[2]),
        JSON.stringify([id, width, data]),
      );
      if (width > 640)
        assert.ok(Math.abs(data[2] + data[3] / 2 - width / 2) < 1);
    }
    await page.mouse.move(50, 85);
    await page.waitForTimeout(300);
    await page.screenshot({ path: "out/header-" + id + ".png" });
    const input = page.getByPlaceholder("Filter requests");
    await input.fill("delete");
    assert.equal(await page.locator("aside .item").count(), 1);
    await actions("Collapse all folders");
    assert.equal(await page.locator(".tree .item").count(), 0);
    await actions("Expand all folders");
    await button("GET List categories").click();
    await actions("Collapse all folders");
    await actions("Reveal active request");
    await page.locator(".tree .item[aria-current]").waitFor();
    assert.equal(await button("Manage Environments").count(), 0);
    for (const [name, expected, next] of [
      ["Local", "rgb(65, 205, 160)", "Staging"],
      ["Staging", "rgb(238, 172, 72)", "Production"],
      ["Production", "rgb(250, 114, 140)", "Manage Environments"],
    ]) {
      const trigger = button("Environment: " + name);
      const color = () =>
        trigger
          .locator("i")
          .evaluate((el) => getComputedStyle(el).backgroundColor);
      await trigger.waitFor();
      assert.equal(await color(), expected);
      await trigger.click();
      const item = page.getByRole("menuitem", { name: next, exact: true });
      await item.waitFor();
      assert.equal(await color(), expected);
      await item.click();
    }
    await page.locator(".variables-main").waitFor();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    await page.locator(".command-input").waitFor();
    await page.keyboard.press("Escape");
    await button("Sidebar actions").click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: "out/actions-" + id + ".png" });
    await page.keyboard.press("Escape");
    await actions("New folder");
    await page.getByLabel("Folder name").fill("Orders");
    await page.getByLabel("Folder name").press("Enter");
    await button("Orders").waitFor();
    await actions("New request");
    await page.locator(".current").getByText("Untitled").waitFor();
  }
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  await page.goto(url);
  await page.locator("header .signature").waitFor();
  await button("Sidebar actions").waitFor();
  await button("Settings").click();
  const logo = page.locator("header [data-logo]");
  for (const id of ["01", "06", "01S", "06S"]) {
    await page
      .locator(".logo-picker button")
      .filter({ hasText: new RegExp("^" + id + "$") })
      .click();
    assert.equal(await logo.getAttribute("data-logo"), id);
    assert.equal((await logo.boundingBox()).width, 18);
  }
  await page.getByTitle("Mint", { exact: true }).click();
  await button("Light").click();
  assert.equal(
    await logo.locator("rect").evaluate((el) => getComputedStyle(el).fill),
    "rgb(171, 150, 255)",
  );
  await page.reload();
  await page.locator('header [data-logo="06S"]').waitFor();
} finally {
  await browser.close();
  server.httpServer.close();
}
