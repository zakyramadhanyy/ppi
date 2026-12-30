import { expect, test } from "@playwright/test";
import { brands, contact, pages } from "../src/content/company";

const paths = [...pages.map((p) => p.href), ...brands.map((b) => `/brands/${b.slug}`)];

for (const path of paths) {
  test(`${path} is whole`, async ({ page, request }) => {
    const problems: string[] = [];
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(m.text()));
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("response", (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator(".bar .trigger[aria-current]")).toHaveCount(1);
    const links = await page.locator("a[href^='/']").evaluateAll((all) => [...new Set(all.map((a) => (a as HTMLAnchorElement).href.split("#")[0]!))]);
    for (const link of links) expect((await request.get(link)).status(), link).toBe(200);
    // The maker named on a brand card is wanted by the owner; every other borrowed name is still refused.
    let html = await (await request.get(path)).text();
    for (const b of brands) if (b.shown) html = html.replaceAll(b.shown.maker, "");
    expect(html).not.toMatch(/patek|cubitus|calatrava|lusion|oryzo/i);
    for (const width of [360, 820, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(120);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}`).toBeLessThanOrEqual(0);
    }
    if (path !== "/") expect(await page.locator("canvas.stage").count()).toBe(0); // only Home carries the film
    expect(problems).toEqual([]);
  });
}

test("the inquiry form knows its topic, checks its fields and sends nothing", async ({ page }) => {
  await page.goto("/services");
  await page.locator("#service-2").getByRole("link").click();
  await expect(page.getByLabel(contact.form.topic)).toHaveValue("service-2");
  const sent: string[] = [];
  page.on("request", (r) => sent.push(r.url()));
  const send = page.getByRole("button", { name: contact.form.send });
  await send.click();
  await expect(page.locator(".inquiry [role=status]")).toBeEmpty(); // the fields are still empty
  await page.getByLabel(contact.form.name).fill("Test");
  await page.getByLabel(contact.form.email, { exact: true }).fill("test@example.test");
  await page.getByLabel(contact.form.message).fill("Hello");
  await send.click();
  await expect(page.locator(".inquiry [role=status]")).toHaveText(contact.form.result);
  expect(sent).toEqual([]);
  expect(page.url()).not.toContain("Hello");
});

test("sitemap.xml lists every page", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect([...xml.matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]).sort()).toEqual([...paths].sort());
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("every page can be reached and the form cannot leak", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/about");
    for (const p of pages) await expect(page.locator(".bar").getByRole("link", { name: p.label })).toBeVisible();
    await page.goto("/brands/brand-1");
    await expect(page.getByRole("heading", { name: "What there is to see" })).toBeVisible();
    await page.goto("/contact");
    await expect(page.getByRole("button", { name: contact.form.send })).toBeDisabled();
  });
});
