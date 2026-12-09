import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("npm onboarding leads into a readable Angular integration guide", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("link", { name: "Get started" }).first().click();
  await expect(page).toHaveURL(/\/docs\/tutorial\/$/);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText(
    "Install Searchivo in your Angular app",
  );
  await expect(page.locator("main")).not.toContainText(
    /git clone|Install the workspace|\.tgz/,
  );
  await expect(
    page.getByRole("navigation", { name: "Documentation library" }),
  ).not.toContainText("Publish the npm packages");
  await page
    .getByRole("button", { name: "Copy code", exact: true })
    .first()
    .click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "npm install @searchivo/core@0.1.1 @searchivo/angular@0.1.1",
  );
  await page
    .getByRole("navigation", { name: "On this page" })
    .getByRole("link", { name: "4. Connect your Angular interface" })
    .click();
  await page
    .getByRole("link", {
      name: "the complete standalone component",
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/\/docs\/angular\/$/);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator('.docs-nav a[aria-current="page"]')).toContainText(
    "Standalone Angular",
  );
  await expect(page.locator("article")).toContainText("binding.provide()");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: "artifacts/angular-docs-desktop.png" });
  expect(
    await page
      .locator("h1")
      .evaluate((element) => parseFloat(getComputedStyle(element).fontSize)),
  ).toBeLessThanOrEqual(48);
  await page.setViewportSize({ width: 390, height: 844 });
  const menu = page.getByRole("button", {
    name: "Browse documentation",
    exact: true,
  });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByRole("navigation", { name: "Documentation library" }),
  ).toBeHidden();
  await menu.click();
  await expect(
    page.getByRole("navigation", { name: "Documentation library" }),
  ).toBeVisible();
  await menu.click();
  const steps = page.getByRole("table", { name: "Scope, Signals and cleanup" });
  await steps.focus();
  await expect(steps).toBeFocused();
  await steps.press("ArrowRight");
  await expect(steps).toHaveAttribute("tabindex", "0");
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: "artifacts/angular-docs-mobile.png" });
});
test.use({
  baseURL: process.env["SEARCHIVO_DOCS_URL"] ?? "http://127.0.0.1:4184",
});
test("playground waits for lazy handlers and reports a failed module load", async ({
  page,
}) => {
  let release!: () => void;
  let fail = false;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/src-*.js", async (route) => {
    if (fail) {
      await route.abort();
      return;
    }
    await held;
    await route.continue();
  });
  await page.goto("/playground/", { waitUntil: "domcontentloaded" });
  const preset = page.getByRole("button", { name: /Recover a misspelling/ });
  await expect(preset).toBeDisabled();
  release();
  await expect(preset).toBeEnabled();
  await preset.click();
  await expect(page.locator("#query")).toHaveValue("iphnoe");
  fail = true;
  await page.reload();
  await expect(page.locator("#search-status")).toHaveText(
    "Playground could not load. Reload to try again.",
  );
  await expect(page.locator("#query")).toBeDisabled();
});
test("guided experiments reset controls and copy real configuration", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/playground/");
  await page.getByRole("button", { name: /Recover a misspelling/ }).click();
  await expect(page.locator("#query")).toHaveValue("iphnoe");
  await expect(page.locator("#results")).toContainText("iPhone");
  await expect(page.locator("#query-tokens")).toContainText("iphone");
  await page.getByRole("button", { name: /Look inside BM25/ }).click();
  await expect(page.locator("#ranking")).toHaveValue("bm25");
  await expect(page.locator("#explanation")).toContainText("contributions");
  await page.getByRole("button", { name: "Copy configuration" }).click();
  await expect(page.locator("#copy-status")).toHaveText(
    "Configuration copied.",
  );
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "ranking: bm25",
  );
  await page.getByRole("button", { name: /Run ranking in a worker/ }).click();
  await expect(page.locator("#execution-note")).toContainText("Worker ranking");
  await expect(page.locator("#results")).toContainText("Laptop");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.locator("#query")).toHaveValue("phone");
  await expect(page.locator("#execution")).toHaveValue("local");
  await expect(page.locator("#ranking")).toHaveValue("default");
  await expect(page.locator("#fuzzy")).not.toBeChecked();
  await expect(page.locator("#explain")).not.toBeChecked();
  await page.setViewportSize({ width: 1440, height: 1120 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "artifacts/playground-readme.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: "artifacts/playground-mobile.png",
    fullPage: true,
  });
});
test("documentation topic search, empty state, learning paths and copy", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/docs/");
  await page.setViewportSize({ width: 1440, height: 1120 });
  await page.screenshot({ path: "artifacts/documentation-readme.png" });
  const search = page.getByRole("searchbox", { name: "Find in the guide" });
  await search.fill("zzz-no-such-topic");
  await expect(page.locator("#docs-empty")).toBeVisible();
  await expect(page.locator("[data-doc-section]:visible")).toHaveCount(0);
  await search.fill("Abort abandons");
  await expect(page.locator("[data-doc-section]:visible h2")).toContainText([
    "Workers",
  ]);
  await page.getByRole("link", { name: /Your first search/ }).click();
  await expect(search).toHaveValue("");
  expect(
    await page.locator("[data-doc-section]:visible").count(),
  ).toBeGreaterThan(13);
  await page
    .getByRole("button", { name: "Copy code", exact: true })
    .first()
    .click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "npm install @searchivo/core@0.1.1 @searchivo/angular@0.1.1",
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
});
test("homepage real search, accessibility and responsive layout", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("framework");
  await expect(page.locator("#home-results")).toContainText("Framework");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: "artifacts/website-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
  await page.screenshot({
    path: "artifacts/website-mobile.png",
    fullPage: true,
  });
});
test("playground suggestions, fuzzy, explanations and worker parity", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/playground/");
  const query = page.getByRole("combobox", { name: "Search products" });
  await query.fill("iph");
  await query.press("ArrowDown");
  await query.press("Enter");
  await expect(query).toHaveValue("iphone");
  await expect(query).toBeFocused();
  await page.locator("#fuzzy").check();
  await query.fill("iphnoe");
  await expect(page.locator("#results")).toContainText("iPhone");
  await page.locator("#ranking").selectOption("bm25");
  await page.locator("#explain").check();
  await expect(page.locator("#explanation")).toContainText("contributions");
  const local = await page.locator("#results").innerText();
  await page.locator("#execution").selectOption("worker");
  await expect(page.locator("#execution-note")).toContainText("Worker ranking");
  await expect.poll(() => page.locator("#results").innerText()).toBe(local);
  await page.locator("#category").selectOption("Computers");
  await expect(page.locator("#results")).toContainText("No matches");
  await page.locator("#category").selectOption("");
  await query.fill("apple");
  await expect(page.locator("#results article")).toHaveCount(3);
  await page.locator("#stock").check();
  await expect(page.locator("#results article")).toHaveCount(2);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: "artifacts/playground-desktop.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test("pagination, minimum length and safe rendering", async ({ page }) => {
  await page.goto("/playground/");
  const query = page.getByRole("combobox", { name: "Search products" });
  await query.fill("apple phone laptop");
  await expect(page.locator("#results article")).toHaveCount(3);
  await page.locator("#next").click();
  await expect(page.locator("#page-status")).toHaveText("Page 2");
  await page.locator("#sort").selectOption("price");
  await expect(page.locator("#page-status")).toHaveText("Page 1");
  await page.locator("#boost").fill("0");
  await page.locator("#boost").blur();
  await expect(page.locator("#search-status")).toContainText("Invalid setting");
  await page.locator("#boost").fill("3");
  await page.locator("#boost").blur();
  await expect(page.locator("#search-status")).not.toContainText(
    "Invalid setting",
  );
  await page.locator("#minimum").fill("5");
  await page.locator("#minimum").blur();
  await query.fill("a");
  await expect(page.locator("#results")).toContainText("Enter a query");
  await query.fill("<img src=x onerror=alert(1)>");
  await expect(page.locator("#results img")).toHaveCount(0);
  await query.press("Escape");
  await expect(query).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
});
test("playground prefix and accent experiments match partial words and accents, in the worker too", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/playground/");
  await page.getByRole("button", { name: /Match partial words/ }).click();
  await expect(page.locator("#query")).toHaveValue("wire");
  await expect(page.locator("#results article")).toHaveCount(3);
  await expect(page.locator("#results mark").first()).toContainText(/wire/i);
  await expect(page.locator("#usage-code")).toContainText("prefix: 'last'");
  const local = await page.locator("#results").innerText();
  await page.locator("#execution").selectOption("worker");
  await expect.poll(() => page.locator("#results").innerText()).toBe(local);
  await page.locator("#execution").selectOption("local");
  await page.locator("#prefix").selectOption("off");
  await expect(page.locator("#results")).toContainText("No matches");
  await page.locator("#query").fill("wire ");
  await page.locator("#prefix").selectOption("last");
  await expect(page.locator("#results")).toContainText("No matches");
  await page.getByRole("button", { name: /Ignore accents/ }).click();
  await expect(page.locator("#query")).toHaveValue("cafe");
  await expect(page.locator("#results")).toContainText("Bose");
  await page.locator("#fold").uncheck();
  await expect(page.locator("#results")).toContainText("No matches");
  expect(errors).toEqual([]);
});
