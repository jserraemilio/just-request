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
const projects = page.getByRole("button", { name: "Project actions" });
const action = (name) =>
  page.getByRole("menuitem", { name, exact: true }).click();
try {
  await page.goto(server.resolvedUrls.local[0]);
  page.setDefaultTimeout(6000);
  const right = (el) => el.click({ button: "right" });
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  const rename = async (kind, text, cancel = false) => {
    await action("Rename " + kind);
    const field = page.locator(".inline-rename");
    await field.waitFor();
    await page.waitForFunction(() =>
      document.activeElement.matches(".inline-rename"),
    );
    assert.ok(
      await field.evaluate(
        (e) => e.selectionStart === 0 && e.selectionEnd === e.value.length,
      ),
    );
    assert.equal(await page.getByRole("dialog").count(), 0);
    if (kind === "request") {
      await page.waitForTimeout(220);
      await page.screenshot({ path: "out/inline.png" });
    }
    await page.keyboard.type(text);
    await page.keyboard.press(cancel ? "Escape" : "Enter");
    await field.waitFor({ state: "detached" });
  };
  await right(projects);
  await rename("project", "Studio");
  assert.equal(await projects.innerText(), "Studio");
  const aside = page.locator("aside");
  await right(aside.getByText("Get user", { exact: true }));
  await rename("request", "Detail");
  await aside.getByText("Detail", { exact: true }).waitFor();
  await right(aside.getByText("Users", { exact: true }));
  await rename("folder", "Canceled", true);
  await aside.getByText("Users", { exact: true }).waitFor();
  const url = page.getByPlaceholder("Enter request URL");
  await url.fill("host/users");
  await url.evaluate((input) => input.setSelectionRange(0, 4));
  await url.press("Control+Space");
  await page.getByRole("option", { name: /baseUrl/ }).click();
  assert.equal(await url.inputValue(), "{{baseUrl}}/users");
  await url.press("End");
  await url.press("Control+Space");
  await page.keyboard.type("page");
  await page.keyboard.press("Tab");
  assert.equal(await url.inputValue(), "{{baseUrl}}/users{{pageSize}}");
  await button("Body").click();
  await page.locator(".body-editor .view-line").first().click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText('{"host":"');
  await page.keyboard.press("Control+Space");
  await page
    .locator(".body-editor .suggest-widget.visible")
    .getByText("baseUrl")
    .first()
    .waitFor();
  await page.keyboard.type("base");
  await page.keyboard.press("Enter");
  await page
    .locator(".body-editor .view-line")
    .filter({ hasText: "{{baseUrl}}" })
    .waitFor();
  const tree = aside.locator(".tree");
  async function root(label) {
    const bounds = await tree.boundingBox();
    await tree.click({
      position: { x: 50, y: bounds.height - 15 },
      button: "right",
    });
    const menu = page.locator(".tree-menu");
    await menu.waitFor();
    await page.mouse.move(900, 400);
    const colors = await menu
      .getByRole("menuitem")
      .evaluateAll((rows) => rows.map((r) => getComputedStyle(r).color));
    assert.equal(colors.length, 2);
    assert.equal(colors[0], colors[1]);
    await action(label);
  }
  await root("New request");
  await url.fill("https://example.com/new");
  await root("New folder");
  const draft = aside.getByLabel("Folder name");
  await draft.waitFor();
  assert.equal(await draft.inputValue(), "");
  assert.equal(await page.getByRole("dialog").count(), 0);
  await draft.press("Escape");
  await draft.waitFor({ state: "detached" });
  await root("New folder");
  await draft.fill("Users");
  await draft.press("Enter");
  await page.getByText("A folder with that name already exists here").waitFor();
  await draft.fill("Last");
  await page.getByLabel("Folder name").press("Enter");
  await button("Last").waitFor();
  await right(aside.getByText("Carts", { exact: true }));
  await action("New subfolder");
  await draft.waitFor();
  await page.waitForFunction(() =>
    document.activeElement.matches(".inline-rename"),
  );
  assert.equal(await draft.inputValue(), "");
  await page.waitForTimeout(200);
  await aside.screenshot({ path: "out/folder-inline.png" });
  await page.keyboard.type("Nested");
  await url.click();
  await button("Nested").waitFor();
  const file = page.waitForEvent("download");
  await page.keyboard.press("Control+Shift+s");
  const content = await (await file).createReadStream();
  let json = "";
  for await (const part of content) json += part;
  const data = JSON.parse(json);
  const req = data.requests.find((r) => r.url === "https://example.com/new");
  const folder = data.folders.find((f) => f.name === "Last");
  assert.equal(req.folderId, null);
  assert.equal(folder.parentId, null);
  const parent = data.folders.find((f) => f.name === "Carts");
  assert.equal(
    data.folders.find((f) => f.name === "Nested").parentId,
    parent.id,
  );
  assert.ok(data.folders.every((f) => f.name.trim()));
  assert.ok(folder.position > req.position);
  assert.ok(data.requests.some((r) => r.name === "Detail"));
  assert.equal(await page.locator("[data-dirty=true]").count(), 0);
  await page.locator(".request-tabs .current button").first().dblclick();
  const tab = page.locator(".request-tabs .inline-rename");
  await tab.fill("Root");
  await tab.press("Enter");
  await aside.getByText("Root", { exact: true }).waitFor();
  await page.keyboard.press("Control+k");
  const palette = page.getByPlaceholder("Search commands and requests…");
  await palette.fill("Rename request");
  await palette.press("Enter");
  await page.waitForFunction(() =>
    document.activeElement.matches(".inline-rename"),
  );
  await page.keyboard.type("Edited");
  await url.click();
  await aside.getByText("Edited", { exact: true }).waitFor();
} catch (e) {
  await page.screenshot({ path: "out/edit-error.png" });
  throw e;
} finally {
  await browser.close();
  server.httpServer.close();
}
