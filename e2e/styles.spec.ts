import { expect, test } from "@playwright/test";

// Guards against an unstyled production build: every behaviour test can pass
// on a page with no CSS, so check that the stylesheet actually applied.
test("the production build is styled", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toBeVisible();
  const styles = await page.evaluate(() => {
    const h = getComputedStyle(document.querySelector("h1")!);
    const kpis = getComputedStyle(document.querySelector(".kpis")!);
    return { size: parseFloat(h.fontSize), font: h.fontFamily, kpis: kpis.display, columns: kpis.gridTemplateColumns.split(" ").length, page: getComputedStyle(document.body).backgroundColor };
  });
  expect(styles.size).toBeGreaterThan(36);
  expect(styles.font).toContain("Onest");
  expect(styles.kpis).toBe("grid");
  expect(styles.columns).toBe(5);
  expect(styles.page).toBe("rgb(244, 245, 242)");
});
