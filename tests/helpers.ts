import type { Page } from "@playwright/test";
import { SCREENS } from "../src/content/watch";

interface Part {
  rotation: { z: number };
  position: { x: number; y: number; z: number };
  scale: { x: number };
}

export interface Showcase {
  rig: Record<string, number>;
  view: Record<string, number>;
  scroll: { value: number; target: number; place(progress: number): number };
  pointer: { x: number; y: number; strength: number };
  stage: { lighting: { lamp: { intensity: number; position: { x: number; y: number; z: number } } }; watch: { root: { getObjectByName(name: string): Part | undefined } } };
}
declare global {
  interface Window {
    __showcase: Showcase;
  }
}

/** Opens the page, collects every console problem, and waits for the watch. */
export async function open(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto("/?inspect");
  await page.waitForSelector("html[data-ready]", { timeout: 30_000 });
  return problems;
}

export async function scrollTo(page: Page, screens: number) {
  await page.evaluate((k) => window.scrollTo(0, window.__showcase.scroll.place(k)), screens / SCREENS);
  // Both at once: at rest, and at the place we asked for. Checked apart, a busy machine can pass
  // the first before the scroll event arrives and the second while the page is still easing.
  await page.waitForFunction(([s, total]) => {
    const { value, target } = window.__showcase.scroll;
    return Math.abs(value - target) < 1e-5 && Math.abs(value * total! - s!) < 0.05;
  }, [screens, SCREENS]);
}

export const state = (page: Page) =>
  page.evaluate(() => {
    const all = Object.entries({ ...window.__showcase.rig, ...window.__showcase.view });
    return Object.fromEntries(all.filter(([, v]) => typeof v === "number")) as Record<string, number>;
  });
