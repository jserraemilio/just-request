import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
await mkdir("out/design", { recursive: true });
const server = await preview({
  configFile: false,
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch(
  process.env.CHROME_BIN
    ? { executablePath: process.env.CHROME_BIN }
    : { channel: "chrome" },
);
const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
page.setDefaultTimeout(4000);
const errors = [];
page.on("pageerror", (err) => errors.push(err));
const button = (name) =>
  page.getByRole("button", { name, exact: true }).first();
const capture = async (name) => {
  await page.waitForTimeout(260);
  await page.screenshot({ path: "out/design/" + name + ".png" });
};
try {
  await page.addInitScript(() => {
    if (sessionStorage.resetFixture) {
      for (const key of Object.keys(localStorage))
        if (key.startsWith("just-request.")) localStorage.removeItem(key);
      delete sessionStorage.resetFixture;
    }
  });
  async function freshProject() {
    await page.evaluate(() => (sessionStorage.resetFixture = "1"));
    await page.reload({ waitUntil: "networkidle" });
  }
  // Hold the lazy chunk to check the cold start before Monaco mounts.
  const { promise: hold, resolve: release } = Promise.withResolvers();
  await page.route(
    "**/Editor-*.js",
    async (route) => {
      await hold;
      await route.continue();
    },
    { times: 1 },
  );
  await page.goto(server.resolvedUrls.local[0], {
    waitUntil: "domcontentloaded",
  });
  await page.locator(".response-bar").waitFor();
  assert.doesNotMatch(
    await page.locator(".response").innerText(),
    /loading editor/i,
  );
  release();
  await page.locator(".view-line").first().waitFor();
  assert.equal(await page.locator("footer").count(), 0);
  assert.ok(
    await page
      .locator(".shell")
      .evaluate(
        (el) => Math.abs(el.getBoundingClientRect().bottom - innerHeight) < 1,
      ),
  );
  await capture("studio");
  for (const [selector, height] of Object.entries({
    ".item": "24px",
    ".groupRow": "24px",
    ".request-toolbar": "42px",
  })) {
    assert.equal(
      await page
        .locator(selector)
        .first()
        .evaluate((el) => getComputedStyle(el).height),
      height,
      selector,
    );
  }
  const strip = page.getByRole("group", { name: "Recent requests" });
  const visit = (name) =>
    page.locator("aside").getByRole("button", { name, exact: true }).click();
  const address = page.getByPlaceholder("Enter request URL");
  const current = page.locator('aside .tree [aria-current="true"]');
  await page.locator(".env-picker [aria-haspopup]").click();
  await page.getByRole("dialog", { name: "Manage Environments" }).waitFor();
  await button("Hide values").waitFor();
  await button("New environment").click();
  await page.getByLabel("Environment name").fill("Development");
  await page.getByLabel("Environment name").press("Enter");

  await button("Override").click();
  await page.getByLabel("Variable value 1").fill("https://dev.example.org");
  await page.getByLabel("Variable name 2").fill("userId");
  await page.getByLabel("Variable value 2").fill("42");
  await capture("variables");
  await page
    .locator(".variables-dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await button("Environment: No environment").click();
  await page
    .getByRole("menuitem", { name: "Development", exact: true })
    .click();
  await address.fill("{{ba");
  await page.getByRole("option", { name: /baseUrl/ }).waitFor();
  await address.press("Enter");
  assert.equal(await address.inputValue(), "{{baseUrl}}");
  await address.fill("{{baseUrl}}/users/{{userId}}");
  await page.getByPlaceholder("Add key").first().fill("count");
  const countField = page.getByPlaceholder("Value", { exact: true }).first();
  await countField.fill("{{p");
  await countField.press("Tab");
  assert.equal(
    await address.inputValue(),
    "{{baseUrl}}/users/{{userId}}?count={{pageSize}}",
  );
  await page.reload({ waitUntil: "networkidle" });
  await button("Environment: Development").waitFor();
  async function hoverVariable(name) {
    const box = await page
      .locator('.url-mirror mark[data-variable="' + name + '"]')
      .first()
      .boundingBox();
    const input = await address.boundingBox();
    await address.hover({
      position: { x: box.x - input.x + box.width / 2, y: input.height / 2 },
    });
  }
  const inline = page.locator(".url-popover");
  const field = inline.getByLabel("Variable value");
  await hoverVariable("baseUrl");
  assert.equal(await field.inputValue(), "https://dev.example.org");
  await field.fill("https://edited.dev.example.org");
  await capture("edit-variable");
  assert.equal(await inline.locator('button[type="submit"],p').count(), 0);
  await page.locator("header").click({ position: { x: 490, y: 12 } });
  await hoverVariable("baseUrl");
  assert.equal(await field.inputValue(), "https://edited.dev.example.org");
  await button("Environment: Development").click();
  await page.getByRole("menuitem", { name: "No environment" }).click();
  await page.locator(".env-menu").waitFor({ state: "detached" });
  await hoverVariable("baseUrl");
  assert.equal(await field.inputValue(), "https://dummyjson.com");
  await page.locator(".url-mirror mark[data-missing]").waitFor();
  await button("Environment: No environment").click();
  await page.getByRole("menuitem", { name: "Development" }).click();
  await page.locator(".env-menu").waitFor({ state: "detached" });
  const template = await address.inputValue();
  await address.fill(template + "&org={{orgId}}");
  await page.locator(".url-popover input").fill("42");
  await capture("inline-variable");
  await field.press("Enter");
  await hoverVariable("orgId");
  assert.equal(await field.inputValue(), "42");
  await address.fill(template + "&region={{region}}");
  await inline.locator("input").fill("eu-west");
  await inline.getByRole("button", { name: "Project", exact: true }).click();
  await inline.locator("input").fill("eu-central");
  await page.locator("header").click({ position: { x: 490, y: 12 } });
  await hoverVariable("region");
  assert.equal(await field.inputValue(), "eu-central");
  assert.equal(
    await inline.getByText("Project").getAttribute("aria-pressed"),
    "true",
  );
  await inline.getByRole("button", { name: "Development" }).click();
  await field.fill("eu-east");
  await field.press("Enter");
  await hoverVariable("region");
  assert.equal(await field.inputValue(), "eu-east");
  await inline.getByText("Development").waitFor();
  await address.fill(template + "&empty={{empty}}");
  await inline.locator("input").fill("   ");
  await page.locator("header").click({ position: { x: 490, y: 12 } });
  await page
    .locator('.url-mirror mark[data-variable="empty"][data-missing]')
    .waitFor();
  await page.route("**/api/dummyjson", async (route) => {
    const { url } = route.request().postDataJSON();
    if (url.endsWith("/slow")) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      return route.abort();
    }
    await route.fulfill({
      json: {
        status: 404,
        reason: "Not Found",
        ms: 14,
        size: 23,
        headers: [],
        body: JSON.stringify({ message: "Missing product" }),
      },
    });
  });
  await address.fill("https://dummyjson.com/slow");
  await button("Send request").click();
  await button("Cancel request").click();
  await button("Send request").waitFor();
  await address.fill(template);
  await button("Send request").click();
  await page.getByText(/Web preview supports/).waitFor();
  await address.fill("https://dummyjson.com/products/999999");
  await button("Send request").click();
  await page
    .locator('.response [data-status-family="4"]')
    .filter({ hasText: "404 Not Found" })
    .waitFor();
  assert.deepEqual(
    await page
      .locator('.response [data-status-family="4"]')
      .evaluate((el) => [
        getComputedStyle(el).backgroundColor,
        getComputedStyle(el).padding,
      ]),
    ["rgba(0, 0, 0, 0)", "0px"],
  );
  await page
    .locator(".response-bar")
    .screenshot({ path: "out/design/status-text.png" });
  await page
    .locator(".response")
    .getByText(/Missing\s+product/)
    .first()
    .waitFor();
  await address.fill(template);
  await button("Body").click();
  await page.locator(".body-editor .view-line").first().click();
  await page.keyboard.insertText('{"id":"');
  await page.keyboard.type("{{", { delay: 100 });
  await page.locator(".body-editor .suggest-widget.visible").waitFor();
  await page.keyboard.type("user");
  await page.keyboard.press("Enter");
  await page
    .locator(".body-editor")
    .getByText(/userId/)
    .first()
    .waitFor();
  await button("Environment: Development").click();
  await page.getByRole("menuitem", { name: "No environment" }).click();
  await button("Send request").click();
  await page.getByText("Unknown variable: {{userId}}").waitFor();
  await freshProject();
  async function highlight(label, shot) {
    await page.mouse.move(600, 120);
    await capture(shot);
    assert.equal(await current.count(), 1);
    assert.equal(await current.locator("span").innerText(), label);
    return current.evaluate(
      (el) => getComputedStyle(el.closest(".folder-row") ?? el).backgroundColor,
    );
  }
  await visit("Categories");
  await visit("GET List categories");
  const strong = await highlight("List categories", "request-focused");
  assert.equal(
    await current.evaluate((el) => getComputedStyle(el, "::before").content),
    "none",
  );
  await button("Send request").click();
  const subtle = await highlight("List categories", "request-unfocused");
  assert.notEqual(strong, subtle);
  assert.notEqual(subtle, "rgba(0, 0, 0, 0)");
  await visit("Categories");
  assert.equal(await highlight("Categories", "folder-focused"), strong);
  await address.click();
  assert.equal(await highlight("Categories", "folder-unfocused"), subtle);
  await visit("Products");
  assert.equal(await highlight("Products", "parent-collapsed"), strong);
  await visit("Products");
  assert.equal(await highlight("Categories", "parent-expanded"), subtle);
  await visit("Categories");
  assert.equal(
    await highlight("List categories", "selection-restored"),
    subtle,
  );
  await freshProject();
  const sidebarRow = (name) =>
    page.locator("aside").getByRole("button", { name, exact: true });
  const contextAction = async (name, action, shot) => {
    await sidebarRow(name).click({ button: "right" });
    const item = page.getByRole("menuitem", { name: action, exact: true });
    await item.waitFor();
    assert.deepEqual(
      await item.evaluate((el) => [
        getComputedStyle(el).height,
        getComputedStyle(el).fontSize,
        getComputedStyle(el.querySelector("svg")).width,
      ]),
      ["26px", "12px", "14px"],
    );
    assert.equal(await current.locator("span").innerText(), "List users");
    assert.equal(await page.locator("aside [data-context-target]").count(), 1);
    if (shot) await capture(shot);
    await item.click();
  };
  const originalURL = await address.inputValue();
  await contextAction("GET Get user", "Rename request", "context-request");
  assert.equal(await page.getByLabel("Request name").inputValue(), "Get user");
  await page.getByLabel("Request name").fill("Single user");
  await page.keyboard.press("Enter");
  await contextAction("GET Single user", "Duplicate request");
  await contextAction("GET Single user copy", "Move request");
  await page.getByLabel("Destination folder").click();
  await page.getByRole("option", { name: "Products", exact: true }).click();
  await button("Move request").click();
  await sidebarRow("GET Single user copy").waitFor();
  await contextAction("GET Single user copy", "Delete request");
  await page.getByRole("dialog").getByText("Single user copy").waitFor();
  await button("Delete request").click();
  await sidebarRow("GET Single user copy").waitFor({ state: "detached" });
  await contextAction("Carts", "Rename folder", "context-folder");
  assert.equal(await page.getByLabel("Folder name").inputValue(), "Carts");
  await page.getByLabel("Folder name").fill("Shopping");
  await page.keyboard.press("Enter");
  assert.equal(
    await sidebarRow("Shopping").getAttribute("aria-expanded"),
    "false",
  );
  assert.equal(await address.inputValue(), originalURL);
  assert.equal(await strip.locator("button[aria-pressed]").count(), 1);
  await freshProject();
  const top = (await address.boundingBox()).y;
  assert.equal(await strip.locator("button[aria-pressed]").count(), 1);
  await visit("GET Get user");
  await address.fill("https://example.com/users/42?test=hola");
  await page
    .locator("section:first-child nav")
    .getByText("Headers")
    .first()
    .click();
  await visit("POST Create user");
  await visit("GET List users");
  assert.equal((await address.boundingBox()).y, top);
  await capture("studio-tabs");
  const names = () =>
    strip.locator("button[aria-pressed] span").allTextContents();
  const dragFrom = await strip
    .getByText("List users", { exact: true })
    .boundingBox();
  const dragTo = await strip
    .getByText("Create user", { exact: true })
    .boundingBox();
  await page.mouse.move(dragFrom.x + 10, dragFrom.y + 5);
  await page.mouse.down();
  await page.mouse.move(dragTo.x + 20, dragTo.y + 5, { steps: 20 });
  await page.mouse.up();
  assert.deepEqual(await names(), ["Get user", "Create user", "List users"]);
  await capture("sorted-tabs");
  await visit("PUT Update user");
  await visit("DELETE Delete user");
  await visit("GET List products");
  assert.equal(await strip.locator("div.current").count(), 1);
  assert.equal(await strip.locator("button[aria-pressed]").count(), 6);
  assert.equal(await strip.getByText("Get user", { exact: true }).count(), 1);
  const left = strip.getByLabel("Scroll tabs left");
  const right = strip.getByLabel("Scroll tabs right");
  await page.setViewportSize({ width: 820, height: 860 });
  await left.waitFor();
  assert.equal(await right.isVisible(), false);
  async function scrollToEdge(arrow) {
    await arrow.waitFor();
    for (let i = 0; i < 4 && (await arrow.isVisible()); i++) {
      await arrow.click();
      await page.waitForTimeout(500);
    }
    await arrow.waitFor({ state: "hidden" });
  }
  await scrollToEdge(left);
  await scrollToEdge(right);
  // Drag beyond the visible tabs without releasing the pointer.
  const viewport = await strip.locator(".tab-viewport").boundingBox();
  const last = await strip.locator(".current span").boundingBox();
  await page.mouse.move(last.x + 10, last.y + 5);
  await page.mouse.down();
  await page.mouse.move(viewport.x + 4, viewport.y + 15, { steps: 24 });
  await left.waitFor({ state: "hidden" });
  await page.mouse.up();
  assert.equal((await names())[0], "List products");
  await strip.locator("button[aria-pressed]").first().focus();
  for (const key of ["Space", "ArrowRight", "Space"]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(220);
  }
  assert.equal((await names())[1], "List products");
  await visit("GET Get product");
  await visit("POST Add product");
  await left.click();
  await right.waitFor();
  await capture("tab-scroll");
  assert.ok((await left.isVisible()) && (await right.isVisible()));
  assert.equal(await strip.locator(".current span").innerText(), "Add product");
  await page.setViewportSize({ width: 1700, height: 860 });
  await strip.locator(".tab-arrow").first().waitFor({ state: "detached" });
  await button("Close Add product").click();
  await button("Close Get product").click();
  await page.setViewportSize({ width: 1360, height: 860 });
  await button("Close List products").click();
  assert.equal(await strip.locator(".current span").innerText(), "Delete user");
  await visit("GET Get user");
  assert.equal(
    await address.inputValue(),
    "https://example.com/users/42?test=hola",
  );
  assert.match(
    await page.locator(".panes>section:first-child nav .active").innerText(),
    /Headers/,
  );
  const closeDialog = page.locator(".close-tabs-dialog");
  await strip.locator(".current").click({ button: "middle" });
  await closeDialog.getByText("Modified").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(
    await address.inputValue(),
    "https://example.com/users/42?test=hola",
  );
  await button("Close Get user").click();
  await closeDialog.getByText("Discard", { exact: true }).click();
  await closeDialog.waitFor({ state: "detached" });
  assert.equal(await strip.locator(".current span").innerText(), "Delete user");
  await page.keyboard.press("Control+k");
  await page
    .getByPlaceholder("Search commands and requests…")
    .fill("Close other tabs");
  await page.keyboard.press("Enter");
  assert.equal(await strip.locator("button[aria-pressed]").count(), 1);
  await visit("GET List users");
  await freshProject();
  assert.equal(await strip.locator("button[aria-pressed]").count(), 1);
  const tabMenu = async (name, action, shot) => {
    const current = await strip.locator(".current span").innerText();
    await strip.getByText(name, { exact: true }).click({ button: "right" });
    const menu = page.locator(".tab-menu");
    await menu.waitFor();
    assert.equal(await strip.locator(".current span").innerText(), current);
    if (shot) await capture(shot);
    await menu.getByRole("menuitem", { name: action, exact: true }).click();
    await menu.waitFor({ state: "detached" });
  };
  await address.fill("https://example.com/pinned");
  await tabMenu("List users", "Pin tab");
  await visit("GET Get user");
  await address.fill("https://example.com/edited");
  await visit("POST Create user");
  await strip.getByTitle("New request").click();
  await address.fill("https://example.com/new");
  await tabMenu("Untitled", "Close all tabs");
  assert.deepEqual(await closeDialog.locator("li b").allTextContents(), [
    "Get user",
    "Untitled",
  ]);
  await capture("confirm-close");
  await closeDialog.getByText("Cancel").click();
  assert.deepEqual(await names(), [
    "List users",
    "Get user",
    "Create user",
    "Untitled",
  ]);
  await tabMenu("Untitled", "Close all tabs");
  const batch = page.waitForEvent("download");
  await closeDialog.getByText("Save all").click();
  const fileData = JSON.parse(
    await readFile(await (await batch).path(), "utf8"),
  );
  assert.ok(fileData.requests.some((r) => r.url.endsWith("/edited")));
  assert.ok(fileData.requests.some((r) => r.url.endsWith("/new")));
  assert.ok(!fileData.requests.some((r) => r.url.endsWith("/pinned")));
  assert.deepEqual(await names(), ["List users"]);
  assert.equal(await strip.locator(".unsaved-dot").count(), 1);
  await visit("GET Get user");
  await address.fill("https://example.com/discard");
  await strip.getByTitle("New request").click();
  await tabMenu("Get user", "Close all tabs");
  await closeDialog.getByText("Discard all").click();
  await page.reload({ waitUntil: "networkidle" });
  assert.deepEqual(await names(), ["List users"]);
  assert.equal(await address.inputValue(), "https://example.com/pinned");
  assert.equal(
    await page
      .locator("aside")
      .getByText("Untitled 2", { exact: true })
      .count(),
    0,
  );
  await tabMenu("List users", "Reopen closed tab");
  assert.equal(await address.inputValue(), "https://example.com/edited");
  await freshProject();
  const dots = strip.locator(".unsaved-dot");
  const original = await address.inputValue();
  await address.fill("https://example.com/draft");
  assert.equal(await dots.count(), 1);
  await address.fill(original);
  assert.equal(await dots.count(), 0);
  await address.fill("https://example.com/draft");
  await tabMenu("List users", "Pin tab");
  await strip.getByTitle("New request").click();
  assert.equal(await dots.count(), 2);
  await address.fill("https://example.com/saved");
  await page.keyboard.press("Control+s");
  assert.equal(await dots.count(), 1);
  await address.fill("https://example.com/edited");
  await strip.getByTitle("New request").click();
  await address.fill("https://example.com/new");
  await button("Body").click();
  await page.locator(".body-editor .view-line").first().click();
  await page.keyboard.insertText('{"draft":true}');
  await page.reload({ waitUntil: "networkidle" });
  assert.equal(await address.inputValue(), "https://example.com/new");
  await page.locator(".body-editor").getByText(/draft/).first().waitFor();
  assert.equal(await dots.count(), 3);
  assert.equal(await strip.locator(".pin-icon").count(), 1);
  await capture("recovered");
  await page.keyboard.press("Control+s");
  assert.equal(await dots.count(), 2);
  await strip.getByText("Untitled", { exact: true }).click();
  assert.equal(await address.inputValue(), "https://example.com/edited");
  await address.fill("https://example.com/saved");
  assert.equal(await dots.count(), 1);
  await strip.getByText("List users", { exact: true }).click();
  assert.equal(await address.inputValue(), "https://example.com/draft");
  await address.fill(original);
  assert.equal(await dots.count(), 0);
  await freshProject();
  await visit("GET Get user");
  await address.fill("https://example.com/unsaved");
  await visit("POST Create user");
  await visit("PUT Update user");
  await tabMenu("Get user", "Close tabs to the left", "tab-context");
  assert.deepEqual(await names(), ["Get user", "Create user", "Update user"]);
  await tabMenu("Create user", "Close tabs to the right");
  assert.deepEqual(await names(), ["Get user", "Create user"]);
  await tabMenu("Get user", "Close other tabs");
  assert.deepEqual(await names(), ["Get user"]);
  assert.equal(await address.inputValue(), "https://example.com/unsaved");
  await tabMenu("Get user", "Reopen closed tab");
  assert.deepEqual(await names(), ["Get user", "Create user"]);
  await tabMenu("Create user", "Close tab");
  await tabMenu("Get user", "Close all tabs");
  await closeDialog.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("No open tabs").waitFor();
  await capture("closed-tabs");
  await button("Reopen closed tab").click();
  assert.equal(await address.inputValue(), "https://example.com/unsaved");
  await button("Close Get user").click();
  await visit("GET Get user");
  assert.equal(await address.inputValue(), "https://example.com/unsaved");
  await freshProject();
  await visit("GET Get user");
  await visit("POST Create user");
  await visit("PUT Update user");
  await tabMenu("Get user", "Pin tab");
  assert.deepEqual(await names(), [
    "Get user",
    "List users",
    "Create user",
    "Update user",
  ]);
  assert.equal(await strip.locator(".current span").innerText(), "Update user");
  const blankMenu = async (action) => {
    const rect = await strip.boundingBox();
    await page.mouse.click(rect.x + rect.width - 55, rect.y + rect.height / 2, {
      button: "right",
    });
    const menu = page.locator(".tab-menu");
    await menu.getByRole("menuitem", { name: action, exact: true }).click();
    await menu.waitFor({ state: "detached" });
  };
  await blankMenu("Pin tab");
  assert.deepEqual(await names(), [
    "Get user",
    "Update user",
    "List users",
    "Create user",
  ]);
  await tabMenu("Create user", "Close other tabs", "pinned-tabs");
  assert.deepEqual(await names(), ["Get user", "Update user", "Create user"]);
  await blankMenu("Close all tabs");
  assert.deepEqual(await names(), ["Get user", "Update user"]);
  await tabMenu("Get user", "Unpin tab", "unpin-tab");
  assert.deepEqual(await names(), ["Update user", "Get user"]);
  await tabMenu("Get user", "Close all tabs");
  assert.deepEqual(await names(), ["Update user"]);
  await freshProject();
  const branch = (name) => button(name).locator("../..");
  const dragTree = async (from, to, placement, screenshot, cancel = false) => {
    const start = await button(from).boundingBox();
    const end = await button(to).boundingBox();
    await page.mouse.move(start.x + 44, start.y + 12);
    await page.mouse.down();
    await page.mouse.move(
      end.x + 44,
      end.y +
        (placement === "before"
          ? 4
          : placement === "inside"
            ? end.height / 2
            : end.height - 4),
      { steps: 20 },
    );
    await page.locator(".tree-ghost").waitFor();
    await page.locator('.tree [data-placement="' + placement + '"]').waitFor();
    assert.deepEqual(await button(to).boundingBox(), end);
    assert.deepEqual(await button(from).boundingBox(), start);
    if (screenshot) await capture(screenshot);
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();
    await page.waitForTimeout(250);
  };
  const hoverFolder = async (from, to) => {
    const start = await button(from).boundingBox();
    const end = await button(to).boundingBox();
    await page.mouse.move(start.x + 40, start.y + 12);
    await page.mouse.down();
    await page.mouse.move(end.x + 40, end.y + end.height / 2, { steps: 10 });
    await page.locator('.tree [data-placement="inside"]').waitFor();
  };
  await dragTree("GET Get user", "Products", "before");
  await page
    .locator(".tree > .request-node")
    .getByText("Get user", { exact: true })
    .waitFor();
  await dragTree("Products", "GET Get user", "before");
  await dragTree("GET Get user", "Categories", "before");
  await button("Categories").click();
  await dragTree("Categories", "GET List products", "after");
  const mixed = () =>
    branch("Products")
      .locator(":scope > .tree-children > div")
      .evaluateAll((rows) =>
        rows.map((row) => row.querySelector("span.truncate").textContent),
      );
  assert.deepEqual(await mixed(), [
    "Get user",
    "List products",
    "Categories",
    "Get product",
    "Add product",
  ]);
  const rails = await branch("Products")
    .locator(".tree-children")
    .evaluateAll((elements) =>
      elements.map((el) => {
        const style = getComputedStyle(el, "::before");
        const arrow = el.previousElementSibling
          .querySelector("svg")
          .getBoundingClientRect();
        const rect = el.getBoundingClientRect();
        return {
          height: parseFloat(style.height),
          branchHeight: rect.height,
          offset:
            rect.x + parseFloat(style.left) + 0.5 - (arrow.x + arrow.width / 2),
        };
      }),
    );
  assert.equal(rails.length, 2);
  assert.ok(rails[0].height > rails[1].height);
  for (const rail of rails) {
    assert.equal(rail.height, rail.branchHeight);
    assert.ok(Math.abs(rail.offset) <= 1);
  }
  await capture("mixed-tree");
  await freshProject();
  await hoverFolder("Products", "Carts");
  await button("GET List carts").waitFor();
  await capture("opened-on-hover");
  await page.mouse.up();
  await branch("Carts").getByText("Products", { exact: true }).waitFor();
  await branch("Carts").getByText("Categories", { exact: true }).waitFor();
  await dragTree("Products", "Carts", "before");
  assert.equal(
    await branch("Carts").getByText("Products", { exact: true }).count(),
    0,
  );
  await hoverFolder("GET Get user", "Posts");
  await button("GET List posts").waitFor();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await hoverFolder("Users", "Authentication");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await page.waitForTimeout(650);
  assert.equal(
    await button("Authentication").getAttribute("aria-expanded"),
    "false",
  );
  await freshProject();
  await dragTree("Users", "Products", "after", "folder-drop");
  assert.deepEqual(
    (await page.locator(".groupRow").allTextContents()).slice(0, 3),
    ["Products", "Categories", "Users"],
  );
  const order = () => page.locator("aside .item span").allTextContents();
  await dragTree("GET Get user", "DELETE Delete user", "after", "request-drop");
  assert.deepEqual((await order()).slice(-2), ["Delete user", "Get user"]);
  await dragTree("GET Get user", "POST Create user", "before");
  assert.deepEqual((await order()).slice(-4), [
    "Get user",
    "Create user",
    "Update user",
    "Delete user",
  ]);
  await dragTree("GET Get user", "GET Get product", "before", undefined, true);
  assert.deepEqual((await order()).slice(-4), [
    "Get user",
    "Create user",
    "Update user",
    "Delete user",
  ]);
  await dragTree("GET Get user", "GET Get product", "before");
  assert.deepEqual((await order()).slice(0, 3), [
    "List products",
    "Get user",
    "Get product",
  ]);
  await dragTree("GET Get user", "Categories", "inside", "folder-target");
  assert.deepEqual((await order()).slice(0, 2), [
    "List categories",
    "Get user",
  ]);
  await dragTree("GET Get user", "POST Create user", "before");
  assert.equal(await strip.locator(".current span").innerText(), "List users");
  await button("GET Get user").focus();
  for (const key of ["Space", "ArrowDown", "Space"]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(120);
  }
  assert.deepEqual((await order()).slice(-4), [
    "Create user",
    "Get user",
    "Update user",
    "Delete user",
  ]);
  const keys = page.getByPlaceholder("Add key");
  await address.fill("https://example.com?a=1&");
  assert.equal(await keys.count(), 2);
  await address.press("b");
  assert.equal(await keys.count(), 3);
  assert.equal(await keys.nth(1).inputValue(), "b");
  await address.press("Backspace");
  assert.equal(await keys.count(), 2);
  await button("Body").click();
  const body = page.locator(".body-editor");
  await body.locator(".view-lines").click({ position: { x: 10, y: 15 } });
  await page.waitForTimeout(400);
  for (const key of [
    "{",
    "Enter",
    '"',
    "a",
    "ArrowRight",
    ":",
    " ",
    "[",
    '"',
    "b",
  ])
    await page.keyboard.press(key);
  await capture("json-body");
  const lines = await body.locator(".view-line").allTextContents();
  assert.deepEqual(
    lines.map((line) => line.replaceAll("\u00a0", " ")),
    ["{", '  "a": ["b"]', "}"],
  );
  await page.keyboard.press("Control+f");
  await body.locator(".find-widget.visible").waitFor();
  await page.keyboard.press("Escape");
  await button("Settings").click();
  await capture("drawer");
  assert.doesNotMatch(
    await page.locator(".preferences").innerText(),
    /Density|Comfortable|Compact/,
  );
  const originalBody = await body.locator(".view-line").allTextContents();
  await button("Editor").click();
  await page.locator(".editor-preview .view-line").first().waitFor();
  await capture("editor-settings");
  const size = page.getByRole("slider", { name: "Font size" });
  await size.press("ArrowRight");
  await button("4").click();
  await page
    .getByRole("slider", { name: "Indent guide opacity" })
    .press("Home");
  await page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".body-editor .view-lines"))
        .fontSize === "14px",
  );
  assert.equal(
    await page
      .locator(".editor-preview .core-guide-indent")
      .first()
      .evaluate((e) => getComputedStyle(e).opacity),
    "0",
  );
  assert.deepEqual(
    await body.locator(".view-line").allTextContents(),
    originalBody,
  );
  await button("Reset editor").click();
  assert.equal(await size.inputValue(), "13");
  await button("Layout").click();
  await capture("layout");
  await button("Right").click();
  const main = await page.locator("main").boundingBox();
  assert.equal(
    (await page.locator("aside").boundingBox()).x,
    main.x + main.width,
  );
  await button("Left").click();
  assert.equal((await page.locator("aside").boundingBox()).x, 10);
  await page.keyboard.press("Escape");
  await button("Sidebar actions").click();
  await page.getByRole("menuitem", { name: "New folder" }).click();
  await capture("folder");
  await page.getByLabel("Folder name").fill("Payments");
  await page.getByLabel("Folder name").press("Enter");
  await page.getByText("Folder created").waitFor();
  await capture("toast");
  await button("Payments").hover();
  assert.equal(
    await button("Payments").locator("..").locator("button").count(),
    1,
  );
  await button("Payments").click({ button: "right" });
  await page.getByRole("menuitem", { name: "New subfolder" }).click();
  await page.getByLabel("Folder name").fill("Refunds");
  await page.getByLabel("Folder name").press("Enter");
  await button("Refunds").click({ button: "right" });
  await page
    .getByRole("menuitem", { name: "New request", exact: true })
    .click();
  await current.click({ button: "right" });
  await capture("actions");
  await page.getByRole("menuitem", { name: "Rename request" }).click();
  await page.getByLabel("Request name").fill("List transactions");
  await page.keyboard.press("Enter");
  await page.getByText("Request renamed").waitFor();
  await capture("nested");
  const exported = page.waitForEvent("download");
  await button("Project actions").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Save all" }).click();
  const file = await exported;
  await file.saveAs("out/design/fixture.json");
  await button("Project actions").click();
  await page.getByRole("menuitem", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Empty API");
  await button("Create project").click();
  await button("Create first folder").waitFor();
  assert.equal(await page.locator("aside .item").count(), 0);
  await button("Project actions").click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Open project" }).click();
  page.once("dialog", (d) => d.accept());
  await (await chooser).setFiles("out/design/fixture.json");
  assert.equal(await page.locator(".groupRow").first().innerText(), "Products");
  await button("Payments").click();
  await button("Refunds").click();
  await visit("GET List transactions");
  await page.keyboard.press("Control+k");
  await capture("palette");
  await page.keyboard.press("Escape");
  await button("GET List users").click();
  await page.keyboard.press("Control+k");
  const search = page.getByPlaceholder("Search commands and requests…");
  await search.fill("Switch to Workbench");
  await search.press("Enter");
  await page.locator(".split").waitFor();
  assert.ok(
    await page
      .locator(".split>section:first-child")
      .evaluate((el) => el.clientWidth >= el.parentElement.clientWidth * 0.45),
  );
  await capture("workbench");
  await button("Settings").click();
  await capture("settings");
  await button("Light").click();
  await capture("settings-light");
  await button("Close settings").click();
  await capture("workbench-light");
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Settings").click();
  await capture("mobile");
  await page.keyboard.press("Escape");
  await button("Toggle sidebar").click();
  await capture("navigation");
  assert.deepEqual(errors, []);
} catch (e) {
  await capture("error");
  throw e;
} finally {
  await browser.close();
  server.httpServer.close();
}
