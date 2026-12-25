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
  await page.goto(url);
  await page.locator(".project-bar").waitFor();
  await page.locator("header .palette").waitFor();
} finally {
  await browser.close();
  server.httpServer.close();
}
