import { expect, test, type Page } from "@playwright/test";

const rupees = (s: string) => Number(s.replace(/[^\d]/g, ""));

async function tile(page: Page, id: string) {
  return (await page.locator(`[data-kpi="${id}"] .kpi-value`).innerText()).trim();
}

test.describe("the morning check", () => {
  test("opens with the briefing sentence, rendered on the server", async ({ page }) => {
    // No JavaScript: the sentence and the numbers are in the HTML itself.
    const html = await (await page.request.get("/")).text();
    expect(html).toContain("in net revenue");
    expect(html).toMatch(/over the last 30 days/);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("in net revenue over the last 30 days");
    await expect(page.locator(".kpi")).toHaveCount(5);
    await expect(page.getByRole("heading", { name: "Needs attention" })).toBeVisible();
  });

  test("the chart's table adds up to the Net revenue tile", async ({ page }) => {
    await page.goto("/?range=7d");
    const total = rupees(await tile(page, "revenue"));
    await page.getByRole("button", { name: "View as table" }).click();
    const cells = await page.locator(".chart-table tbody tr td:nth-child(2)").allInnerTexts();
    expect(cells).toHaveLength(7);
    // Each row is rounded to the rupee, so allow a rupee of rounding per row.
    expect(Math.abs(cells.reduce((a, c) => a + rupees(c), 0) - total)).toBeLessThanOrEqual(7);
  });

  test("filters change the URL and the numbers, and survive a reload", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Date range/ }).click();
    await page.getByRole("button", { name: "Last 90 days" }).click();
    await expect(page).toHaveURL(/range=90d/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("over the last 90 days");

    await page.getByLabel("Channel").selectOption("instagram");
    await expect(page).toHaveURL(/channel=instagram/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("on Instagram over the last 90 days");

    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("on Instagram over the last 90 days");
    await expect(page.getByLabel("Channel")).toHaveValue("instagram");
  });

  test("orders can be searched, filtered and paged", async ({ page }) => {
    await page.goto("/");
    const first = (await page.locator(".orders tbody tr .o-num").first().innerText()).trim();
    await page.getByLabel("Search orders").fill(first);
    await expect(page).toHaveURL(new RegExp(`q=${encodeURIComponent(first)}`));
    await expect(page.locator(".orders tbody tr")).toHaveCount(1);
    await page.getByLabel("Search orders").fill("");
    await expect(page).not.toHaveURL(/q=/);

    await page.getByLabel("Status").selectOption("returned");
    await expect(page).toHaveURL(/status=returned/);
    await expect(page.locator(".orders tbody .pill").first()).toHaveText("Returned");
    expect(new Set(await page.locator(".orders tbody .pill").allInnerTexts())).toEqual(new Set(["Returned"]));

    await page.getByLabel("Status").selectOption("");
    await page.getByRole("button", { name: "Older" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText(/^Page 2 of/)).toBeVisible();
  });

  test("a brand-new store is not compared with a period it wasn't open for", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Store").selectOption("neel");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("since opening");
    await expect(page.getByText(/is new, so there's no earlier period/)).toBeVisible();
    await expect(page.locator('[data-kpi="returns"] .kpi-value')).toHaveText("Too few yet");
  });

  test("metric definitions open on tap, not only on hover", async ({ page }) => {
    await page.goto("/");
    const button = page.getByRole("button", { name: "How return rate is counted" });
    await expect(page.locator("#hint-returns")).toBeHidden();
    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#hint-returns")).toContainText("delivered and returned");
  });

  test("an unknown store gets a way back", async ({ page }) => {
    await page.goto("/?store=nope");
    await expect(page.getByRole("heading", { name: "That store doesn't exist" })).toBeVisible();
    await page.getByRole("link", { name: /Open Kesar/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("in net revenue");
  });
});

test.describe("phone and theme", () => {
  test("fits a 360px screen and puts what needs attention before the charts", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const att = await page.getByRole("heading", { name: "Needs attention" }).boundingBox();
    const rev = await page.getByRole("heading", { name: /Net revenue by/ }).boundingBox();
    expect(att!.y).toBeLessThan(rev!.y);
    // Chart labels stay readable: the SVG is drawn at its real width, not scaled down.
    const tick = await page.locator(".chart .tick").first().evaluate((el) => el.getBoundingClientRect().height);
    expect(tick).toBeGreaterThan(9);
  });

  test("the dark theme choice is remembered", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Dark theme" });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(15, 16, 17)");
  });
});

test("the JSON API can be cached until IST midnight", async ({ request }) => {
  const r = await request.get("/api/overview?range=7d");
  expect(r.ok()).toBe(true);
  // Locally the s-maxage header is visible; on Vercel the CDN consumes it and
  // reports its own cache state instead.
  const h = r.headers();
  expect(h["x-vercel-cache"] ?? h["cache-control"]).toMatch(/s-maxage=\d+|HIT|MISS|STALE|PRERENDER/);
  const body = await r.json();
  expect(body.series.current.reduce((a: number, p: { revenuePaise: number }) => a + p.revenuePaise, 0)).toBe(body.kpis.current.netRevenuePaise);
});
