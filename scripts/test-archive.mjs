import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = await mkdtemp(join(tmpdir(), "jr-"));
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
page.setDefaultTimeout(20000);
page.on("pageerror", (err) => console.error(err.message));
const button = (name) => page.getByRole("button", { name, exact: true });
const dialog = page.locator(".archive-dialog");
const choose = async (name) => {
  await button("Project actions").click();
  await page.getByRole("menuitem", { name: name + "…", exact: true }).click();
  await dialog.waitFor();
};
const download = async (name) => {
  const path = join(dir, name + ".jrexport");
  const pending = page.waitForEvent("download");
  await button("Export").click();
  await (await pending).saveAs(path);
  await dialog.waitFor({ state: "detached" });
  return path;
};
try {
  await page.goto(server.resolvedUrls.local[0]);
  const variables = page.locator(".variables-dialog");
  const closeVariables = () =>
    variables.getByRole("button", { name: "Close", exact: true }).click();
  await button("Environment: No environment").click();
  await button("Secret variable 3").click();
  await page.getByLabel("Variable name 3").fill("apiKey");
  await page.getByLabel("Variable value 3").fill("private-for-sharing");
  await closeVariables();
  await page
    .getByPlaceholder("Enter request URL")
    .fill("https://dummyjson.com/products?key={{apiKey}}");
  await choose("Export Project");
  assert.equal(
    await page
      .getByRole("switch", { name: "Include application settings" })
      .getAttribute("aria-checked"),
    "false",
  );
  await dialog.screenshot({ path: "out/archive.png" });
  await page.getByRole("switch", { name: "Include secrets" }).click();
  const plain = await download("share");
  assert.equal(JSON.parse(await readFile(plain, "utf8")).projects.length, 1);
  assert.ok(!(await readFile(plain, "utf8")).includes("private-for-sharing"));
  await choose("Import");
  await page.getByLabel("Export file").setInputFiles(plain);
  await button("Continue").click();
  await button("Import").click();
  await dialog.waitFor({ state: "detached" });
  await page
    .locator('.url-mirror [data-variable="apiKey"][data-missing]')
    .waitFor();
  await button("Environment: No environment").click();
  await variables.locator(".variable-row[data-required]").waitFor();
  assert.equal(await page.getByLabel("Variable value 3").inputValue(), "");
  await page.getByLabel("Variable value 3").fill("private-roundtrip");
  await closeVariables();
  await choose("Export All Projects");
  assert.equal(
    await page
      .getByRole("switch", { name: "Include application settings" })
      .getAttribute("aria-checked"),
    "true",
  );
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("example");
  await page.getByLabel("Confirm password").fill("example");
  const encrypted = await download("full");
  await choose("Import");
  await page.getByLabel("Export file").setInputFiles(encrypted);
  await password.fill("wrong");
  await button("Continue").click();
  await dialog.getByText(/Incorrect password/).waitFor();
  await password.fill("example");
  await button("Continue").click();
  await button("Import").waitFor();
  assert.equal(await dialog.locator("li").count(), 2);
  await button("Import").click();
  await dialog.waitFor({ state: "detached" });
  await button("Environment: No environment").click();
  assert.equal(
    await page.getByLabel("Variable value 3").inputValue(),
    "private-roundtrip",
  );
  assert.equal(
    await page.evaluate(
      () =>
        Object.keys(localStorage).filter((k) =>
          k.startsWith("just-request.recent."),
        ).length,
    ),
    4,
  );
} catch (e) {
  console.error(await dialog.allTextContents());
  throw e;
} finally {
  await browser.close();
  server.httpServer.close();
}
