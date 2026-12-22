import { expect, test, type Page } from "@playwright/test";
import { scenes } from "../src/content/watch";

async function readable(page: Page) {
  await expect(page.locator("html")).not.toHaveClass(/live/);
  for (const s of scenes) {
    const heading = page.getByRole("heading", { name: `${s.lead} ${s.rest}` });
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeVisible();
    const picture = page.locator(`#${s.id} .still`);
    await expect.poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  }
}

test.describe("reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  test("shows one still picture per scene", async ({ page }) => {
    await page.goto("/");
    await readable(page);
  });
});

test("without WebGL every word is still there", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await readable(page);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  for (const width of [360, 1920]) {
    test(`reads at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      for (const s of scenes) await expect(page.getByRole("heading", { name: `${s.lead} ${s.rest}` })).toBeVisible();
    });
  }
});

test("no protected names appear on the page", async ({ page, request }) => {
  await page.goto("/");
  const html = await (await request.get("/")).text();
  expect(html).not.toMatch(/patek|cubitus|calatrava|lusion|oryzo/i);
});
