import { expect, test, type Page } from "@playwright/test";
import { open, scrollTo } from "./helpers";
import { partCards } from "../src/content/sections";

test("the phone journey fits the screen and stays quiet", async ({ page }) => {
  const problems = await open(page);
  for (const s of [0, 3, 6, 14, 19.4, 22.7, 28, 31, 35.1, 38, 46]) {
    await scrollTo(page, s);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  for (const s of ["#case-tabs", ".pair", ...(partCards.show ? ["#all-parts"] : []), ".home-brands", ".specs", ".invite", ".foot"]) {
    await page.evaluate((q) => document.querySelector(q)!.scrollIntoView(), s);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), s).toBeLessThanOrEqual(0);
  }
  expect(problems).toEqual([]);
});

test("turning the watch does not hold the page", async ({ page }) => {
  await open(page);
  await scrollTo(page, 46);
  const area = page.locator(".turntable");
  await expect(area).toHaveCSS("touch-action", "pan-y");
  const cdp = await page.context().newCDPSession(page);
  const before = await page.evaluate(() => scrollY);
  await cdp.send("Input.synthesizeScrollGesture", { x: 195, y: 380, yDistance: 300, speed: 1200, gestureSourceType: "touch" });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(before - 100);
});

test("the watch keeps its proportions while the address bar is showing", async ({ page }) => {
  // On a phone 100vh is the tall viewport, while innerHeight is what the bar leaves over.
  await page.addInitScript(() => Object.defineProperty(window, "innerHeight", { get: () => 744, configurable: true }));
  await open(page);
  const { drawn, shown } = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("canvas.stage")!;
    const box = canvas.getBoundingClientRect();
    return { drawn: canvas.width / canvas.height, shown: box.width / box.height };
  });
  expect(Math.abs(shown / drawn - 1)).toBeLessThan(0.005);
});

test("the menu fills the phone and leads to a brand", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Menu" }).tap();
  await expect(page.locator(".bar").getByRole("link", { name: "Contact & Inquiries" })).toBeVisible();
  await page.getByRole("button", { name: "Our Brands", exact: true }).tap();
  await page.locator(".bar").getByRole("link", { name: "Norvane" }).tap();
  await expect(page).toHaveURL(/\/brands\/brand-2$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Norvane");
});

test("a finger does not carry the light", async ({ page }) => {
  await open(page);
  await page.touchscreen.tap(195, 400);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__showcase.pointer.strength)).toBe(0);
});

const lean = (page: Page, beta: number | null, gamma: number | null) =>
  page.evaluate((angles) => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", angles)), { beta, gamma });
const light = (page: Page) => page.evaluate(() => ({ ...window.__showcase.pointer }));

test("the light runs to the raised side of a leaning phone", async ({ page }) => {
  await open(page);
  await lean(page, null, null);
  await page.waitForTimeout(200);
  expect((await light(page)).strength).toBe(0);

  await lean(page, 45, 0);
  await expect.poll(async () => (await light(page)).strength).toBeGreaterThan(0.9);
  expect(Math.abs((await light(page)).x)).toBeLessThan(0.02);
  await expect(page.locator(".tilt")).toBeHidden(); // a phone that reports needs no question
  await lean(page, 45, 12); // right side down
  await expect.poll(async () => (await light(page)).x).toBeLessThan(-0.35);
  await lean(page, 45, -12);
  await expect.poll(async () => (await light(page)).x).toBeGreaterThan(0.35);
  await lean(page, 58, 0); // top up
  await expect.poll(async () => (await light(page)).y).toBeGreaterThan(0.4);
  await lean(page, 45, 80); // far over: the light stops at the edge
  await page.waitForTimeout(900);
  expect((await light(page)).x).toBeGreaterThan(-1.01);

  await page.touchscreen.tap(195, 300); // a tap does not put the light out
  await page.waitForTimeout(300);
  expect((await light(page)).strength).toBeGreaterThan(0.9);
});

for (const answer of ["granted", "denied"] as const) {
  test(`a phone that asks first: ${answer}`, async ({ page }) => {
    await page.addInitScript((a) => Object.assign(DeviceOrientationEvent, { requestPermission: async () => a }), answer);
    const problems = await open(page);
    const button = page.getByRole("button", { name: "Tilt for light" });
    await expect(button).toBeVisible();
    expect((await light(page)).strength).toBe(0);
    await button.tap();
    await expect(button).toBeHidden();
    if (answer === "granted") await lean(page, 45, 0);
    if (answer === "granted") await expect.poll(async () => (await light(page)).strength).toBeGreaterThan(0.5);
    else {
      await page.waitForTimeout(300);
      expect((await light(page)).strength).toBe(0);
    }
    expect(problems).toEqual([]);
  });
}

test("lying on its side, the phone still sends the light to the raised edge", async ({ page }) => {
  // Turned a quarter to the left: the bottom of the phone is now the right of the picture.
  await page.addInitScript(() => Object.defineProperty(window, "orientation", { get: () => 90, configurable: true }));
  await open(page);
  await lean(page, 0, -45);
  await expect.poll(async () => (await light(page)).strength).toBeGreaterThan(0.9);
  await lean(page, 12, -45); // top of the phone up: the left of the picture
  await expect.poll(async () => (await light(page)).x).toBeLessThan(-0.35);
  expect(Math.abs((await light(page)).y - 0.15)).toBeLessThan(0.2);
});
