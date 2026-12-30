import { expect, test, type Page } from "@playwright/test";
import { specGroups } from "../src/content/watch";
import { Almanac, moonPhase } from "../src/scripts/almanac";
import { open, scrollTo, state } from "./helpers";
import { partCards } from "../src/content/sections";

test("the whole journey runs without console problems", async ({ page }) => {
  const problems = await open(page);
  for (const s of [0, 3, 6, 11, 12.7, 15, 19.4, 22.7, 24, 28, 31, 35.1, 36.5, 38, 39.9, 43.5, 46]) await scrollTo(page, s);
  expect(problems).toEqual([]);
});

test("scrolling back gives the same picture as scrolling forward", async ({ page }) => {
  await open(page);
  const stops = [2, 7, 10.4, 11.5, 14.3, 15.5, 19.5, 21.5, 24, 28, 30, 31, 36.5, 38, 39, 39.9];
  const forward = [];
  for (const s of stops) {
    await scrollTo(page, s);
    forward.push(await state(page));
  }
  await scrollTo(page, 46);
  for (const [i, s] of [...stops.entries()].reverse()) {
    await scrollTo(page, s);
    const back = await state(page);
    // Scroll positions are whole pixels, so allow the difference one pixel makes.
    for (const [k, v] of Object.entries(forward[i]!)) {
      const degreesOrPercent = ["yaw", "az", "el", "roll", "glowX", "glowY", "wristY", "days"].includes(k);
      expect(Math.abs(back[k]! - v), `${k} at ${s}`).toBeLessThan(degreesOrPercent ? 0.6 : 0.03);
    }
  }
});

test("reloading in the middle keeps the scene", async ({ page }) => {
  await open(page);
  await scrollTo(page, 21.7);
  const before = await state(page);
  await page.reload();
  await page.waitForSelector("html[data-ready]");
  await expect.poll(async () => (await state(page)).apart).toBeCloseTo(before.apart!, 2);
});

test("the hands show local time after the dial scene", async ({ page }) => {
  await open(page);
  await scrollTo(page, 8.5);
  const [minute, hour, expected] = await page.evaluate(() => {
    const now = new Date();
    const m = now.getMinutes() + now.getSeconds() / 60;
    const angle = (name: string) => window.__showcase.stage.watch.root.getObjectByName(name)!.rotation.z;
    return [angle("hand_minute"), angle("hand_hour"), [-(m / 60) * 2 * Math.PI, -(((now.getHours() % 12) + m / 60) / 12) * 2 * Math.PI]] as const;
  });
  expect(minute).toBeCloseTo(expected[0]!, 1);
  expect(hour).toBeCloseTo(expected[1]!, 2);
});

test("the calendar stops at today, after a month in passing", async ({ page }) => {
  await open(page);
  const read = () => page.evaluate(() => {
    const turn = (name: string) => -window.__showcase.stage.watch.root.getObjectByName(name)!.rotation.z / (2 * Math.PI);
    const now = new Date();
    return {
      day: turn("hand_day"), date: turn("hand_date"), month: turn("hand_month"), leap: turn("hand_leap"), hours: turn("hand_24h"), moon: turn("moon_disc"),
      now: [now.getDay(), now.getDate(), now.getMonth(), now.getFullYear(), now.getHours() + now.getMinutes() / 60] as const,
    };
  });
  const same = (a: number, b: number) => expect(Math.abs(a - b - Math.round(a - b))).toBeLessThan(0.002);
  const month = [];
  for (const s of [6.1, 6.7, 7.1, 7.6]) {
    await scrollTo(page, s);
    month.push(await read());
  }
  for (const [i, later] of month.slice(1).entries()) {
    expect(later.date).toBeGreaterThan(month[i]!.date);
    expect(later.day).toBeGreaterThan(month[i]!.day);
  }
  for (const s of [11.8, 0]) {
    await scrollTo(page, s);
    const { now: [day, date, m, year, hours], ...hands } = await read();
    same(hands.day, day / 7);
    same(hands.date, date / 31);
    same(hands.month, m / 12);
    same(hands.leap, (((year + 3) % 4) + (m + 0.5) / 12) / 4);
    if (s > 0) same(hands.hours, (hours - 12) / 24);
  }
});

test("the moon follows the sky", () => {
  // Published times of new, first quarter, full and last quarter (UTC).
  const known = [["2024-04-08T18:21Z", 0], ["2024-04-15T19:13Z", 0.25], ["2025-03-14T06:55Z", 0.5], ["2024-12-22T22:18Z", 0.75]] as const;
  for (const [when, turn] of known) {
    const off = moonPhase(Date.parse(when)) - turn;
    expect(Math.abs(off - Math.round(off)), when).toBeLessThan(0.003);
  }
});

test("a month end, a leap day and a new year are stepped forward", () => {
  const almanac = new Almanac();
  const at = (y: number, m: number, d: number, days: number) => {
    almanac.update(new Date(y, m - 1, d, 9), days);
    return { date: almanac.date, month: almanac.month, leap: almanac.leap, shown: almanac.shown.getDate() };
  };
  for (const [y, m, d] of [[2027, 3, 1], [2028, 3, 1], [2027, 1, 1], [2026, 5, 1]] as const) {
    const before = at(y, m, d, 1);
    const half = at(y, m, d, 0.5);
    const after = at(y, m, d, 0);
    expect(before.shown).toBe(new Date(y, m - 1, 0).getDate());
    expect(after.shown).toBe(1);
    expect(half.date).toBeGreaterThan(before.date);
    expect(after.date).toBeGreaterThan(half.date);
    expect(after.date - before.date).toBeLessThan(0.15);
    expect(after.month - before.month).toBeCloseTo(1 / 12, 6);
    expect(after.leap - before.leap).toBeCloseTo(1 / 48, 6);
  }
});

test("the light follows the cursor and rests without one", async ({ page }) => {
  await open(page);
  await scrollTo(page, 11.6);
  const lamp = () => page.evaluate(() => {
    const { lamp: { intensity, position } } = window.__showcase.stage.lighting;
    return { intensity, x: position.x, y: position.y };
  });
  const before = await state(page);
  expect((await lamp()).intensity).toBe(0);
  const still = async (x: number, y: number) => {
    await page.mouse.move(x, y);
    await page.waitForFunction(([px, py]) => {
      const p = window.__showcase.pointer;
      return p.strength > 0.98 && Math.abs(p.x - px!) < 0.005 && Math.abs(p.y - py!) < 0.005;
    }, [(x / 1440) * 2 - 1, 1 - (y / 810) * 2]);
    return lamp();
  };
  const left = await still(300, 600);
  const right = await still(1100, 200);
  expect(left.intensity).toBeGreaterThan(0.1);
  expect(right.x).toBeGreaterThan(left.x + 1);
  expect(right.y).toBeGreaterThan(left.y + 0.5);
  // The choreography itself is untouched, so scrolling stays reversible.
  const after = await state(page);
  for (const k of ["env", "sweep", "key", "az", "el"]) expect(after[k]).toBeCloseTo(before[k]!, 6);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect.poll(async () => (await lamp()).intensity).toBe(0);
});

test("everything that turns keeps its own axis", async ({ page }) => {
  await open(page);
  const parts = await page.evaluate(() => {
    const read = (name: string) => {
      const { position, scale } = window.__showcase.stage.watch.root.getObjectByName(name)!;
      return [position.x, position.y, scale.x];
    };
    return { minute: read("hand_minute"), hour: read("hand_hour"), rotor: read("rotor"), wheel: read("gear_rotor") };
  });
  // Compression once moved these pivots by half a centimetre while every angle stayed right.
  expect(parts.minute).toEqual([0, 0, 1]);
  expect(parts.hour).toEqual([0, 0, 1]);
  expect(parts.rotor[2]).toBe(1);
  expect(parts.rotor).toEqual(parts.wheel);
});

test("the winding weight drives its wheels through their teeth", async ({ page }) => {
  await open(page);
  const angles = () => page.evaluate(() => ["rotor", "gear_rotor", "gear_reverser", "gear_winding", "balance"]
    .map((name) => window.__showcase.stage.watch.root.getObjectByName(name)!.rotation.z));
  await scrollTo(page, 22.7);
  const before = await angles();
  await scrollTo(page, 24.95);
  const [rotor, wheel, reverser, winding, balance] = (await angles()).map((a, i) => a - before[i]!);
  expect(Math.abs(rotor!)).toBeGreaterThan(4);
  expect(wheel!).toBeCloseTo(rotor!, 6);
  expect(reverser! * 40).toBeCloseTo(-wheel! * 75, 4);
  expect(winding! * 49).toBeCloseTo(-reverser! * 40, 4);
  expect(balance).not.toBe(0);
});

test("the wheels under the dial move with the hands", async ({ page }) => {
  await open(page);
  const [minute, cannon, motion, hour, back, front] = await page.evaluate(() =>
    ["hand_minute", "gear_minute", "gear_motion", "gear_hour", "gear_centre", "gear_front_centre"]
      .map((name) => window.__showcase.stage.watch.root.getObjectByName(name)!.rotation.z));
  expect(cannon).toBeCloseTo(minute!, 6);
  expect(motion! * 48).toBeCloseTo(-cannon! * 16, 5); // 16 teeth drive 48
  expect(hour! * 56).toBeCloseTo(-motion! * 14, 5); // 14 teeth drive 56: one turn in twelve
  expect(front).toBeCloseTo(back!, 9);
});

test("the movement opens in order and closes again", async ({ page }) => {
  await open(page);
  const names = ["rotor", "bridge", "balance", "gear_barrel", "gear_front_barrel", "gear_minute"];
  const depths = () => page.evaluate((list) => list.map((name) => window.__showcase.stage.watch.root.getObjectByName(name)!.position.z), names);
  await scrollTo(page, 28.8);
  const closed = await depths();
  await scrollTo(page, 31);
  const [rotor, bridge, balance, train, ...dialSide] = (await depths()).map((z, i) => z - closed[i]!);
  // Seen from behind, the first layer off travels furthest; the dial side stays on the plate.
  expect(rotor!).toBeLessThan(bridge! - 0.5);
  expect(bridge!).toBeLessThan(balance! - 0.5);
  expect(balance!).toBeLessThan(train! - 0.5);
  expect(train!).toBeLessThan(-0.5);
  expect(dialSide).toEqual([0, 0]);
  await expect(page.locator('[data-part="train"]')).toHaveCSS("opacity", "1");
  await expect(page.locator('[data-part="dial"]')).toHaveCSS("opacity", "0");
  await scrollTo(page, 32.9);
  expect(await depths()).toEqual(closed);
});

test("the strap opens, goes round, and closes exactly as it was modelled", async ({ page }) => {
  await open(page);
  // Rows of the bend: the modelled line, the upper half, the lower half. Four numbers per point.
  const bend = () => page.evaluate(() => {
    const { rows, count } = (window.__showcase.stage.watch as unknown as { strap: { rows: Float32Array; count: number } }).strap;
    const point = (row: number, i: number) => [rows[(row * count + i) * 4]!, rows[(row * count + i) * 4 + 1]!] as const;
    const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
    let away = 0;
    let stretched = 0;
    for (let i = 0; i < count; i++) {
      for (const row of [1, 2]) {
        away = Math.max(away, apart(point(row, i), point(0, i)));
        if (i > 0) stretched = Math.max(stretched, Math.abs(apart(point(row, i), point(row, i - 1)) - apart(point(0, i), point(0, i - 1))));
      }
    }
    return { away, stretched, lugs: [apart(point(1, 0), point(0, 0)), apart(point(2, count - 1), point(0, count - 1))] };
  });
  expect((await bend()).away).toBeLessThan(1e-3);
  for (const s of [37.2, 38.1, 38.9, 39.4]) {
    await scrollTo(page, s);
    const { away, stretched, lugs } = await bend();
    expect(away, `open at ${s}`).toBeGreaterThan(0.5);
    expect(stretched, `length at ${s}`).toBeLessThan(1e-4);
    expect(Math.max(...lugs), `lugs at ${s}`).toBeLessThan(1e-4);
  }
  await scrollTo(page, 40.6);
  expect((await bend()).away).toBeLessThan(1e-3);
});

test("the highlights cover the film, and the first chapter starts from its own pose", async ({ page }) => {
  await open(page);
  const canvas = page.locator("canvas.stage");
  await expect(canvas).toBeVisible();
  await toSection(page, "#highlights", 0.5);
  await expect(canvas).toBeHidden(); // nothing is drawn while nobody can see it
  await scrollTo(page, 3);
  await expect(canvas).toBeVisible();
  expect((await state(page)).el).toBeLessThan(-45);
  await toSection(page, ".chapter-cover", 0.5);
  await expect(canvas).toBeHidden();
  await scrollTo(page, 0);
  await expect(canvas).toBeVisible();
  expect((await state(page)).el).toBe(0);
});

test("one screen of scroll is one screen of film wherever the film shows", async ({ page }) => {
  await open(page);
  const lengths = await page.evaluate((total) => {
    const at = (t: number) => window.__showcase.scroll.place(t / total) / innerHeight;
    return [[0, 1], [2, 8.6], [9.6, 17], [18, 25.2], [26.2, 46]].map(([a, b]) => at(b!) - at(a!) - (b! - a!));
  }, 46);
  for (const off of lengths) expect(Math.abs(off)).toBeLessThan(0.01);
});

test("the footer leads to the chapters, and the header returns on the way up", async ({ page }) => {
  await open(page);
  const at = () => page.evaluate(() => window.__showcase.scroll.target * 46);
  for (const [name, place] of [["The movement", 19.3], ["The dial", 3]] as const) {
    await page.locator(".foot-links").getByRole("link", { name, exact: true }).click();
    await expect.poll(at).toBeCloseTo(place, 1);
  }
  await expect(page).toHaveURL(/\/\?inspect$/); // the page moved along itself, it was not loaded again
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 900);
  await expect(page.locator(".bar")).not.toBeInViewport();
  await page.waitForTimeout(1500); // the page has come to rest, so the next turn of the wheel really goes up
  await page.mouse.wheel(0, -400);
  await expect(page.locator(".bar").getByRole("link", { name: "Home", exact: true })).toBeInViewport();
});

test("the title of the case can be read before, while and after the light rises", async ({ page }) => {
  await open(page);
  for (const at of [12.2, 12.7, 12.95, 13.3, 13.6]) {
    await scrollTo(page, at);
    const title = page.locator("#case .held h2 span").first();
    await expect(title).toBeInViewport();
    const picture = (await title.screenshot()).toString("base64");
    // The range of brightness inside the line: words and ground must lie far apart.
    const ratio = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const brush = canvas.getContext("2d")!;
      // One column of letters at a time, so the light across the line does not count as contrast.
      brush.drawImage(image, 0, 0);
      const middle = brush.getImageData(Math.round(image.width * 0.45), 0, Math.round(image.width * 0.1), image.height).data;
      const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      const light: number[] = [];
      for (let i = 0; i < middle.length; i += 4) light.push(0.2126 * linear(middle[i]!) + 0.7152 * linear(middle[i + 1]!) + 0.0722 * linear(middle[i + 2]!));
      return (Math.max(...light) + 0.05) / (Math.min(...light) + 0.05);
    }, picture);
    expect(ratio, `at ${at}`).toBeGreaterThan(4.5);
  }
});

test("the list of brands opens by mouse and keyboard, and its links lead on", async ({ page }) => {
  await open(page);
  const trigger = page.getByRole("button", { name: "Our Brands", exact: true });
  const panel = page.locator(".bar .panel");
  await expect(page.locator(".bar").getByRole("link", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  await trigger.hover();
  await expect(panel).toBeVisible();
  await page.mouse.move(700, 700);
  await expect(panel).toBeHidden();
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");
  await panel.getByRole("link", { name: "Aurelle" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/brands\/brand-1$/);
  await page.locator(".bar .trigger[data-panel]").click();
  await expect(page).toHaveURL(/\/brands$/);
});

test("resizing in the middle leaves no sideways scroll", async ({ page }) => {
  await open(page);
  await scrollTo(page, 15);
  for (const width of [820, 1920, 1100]) {
    await page.setViewportSize({ width, height: 760 });
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.querySelector<HTMLCanvasElement>("canvas.stage")!.clientWidth)).toBe(width);
  }
});

test("the closing scene works with the keyboard", async ({ page }) => {
  await open(page);
  await scrollTo(page, 46);
  const turn = page.getByRole("button", { name: "Case", exact: true });
  await expect(turn).toBeVisible({ timeout: 10_000 });
  await expect(turn).toHaveCSS("opacity", "1");
  await turn.focus();
  await page.keyboard.press("Enter");
  await expect(turn).toHaveAttribute("aria-pressed", "true");
});

test("tabs change by themselves until the visitor chooses", async ({ page }) => {
  await open(page);
  await toSection(page, "#case-tabs");
  const tab = (name: string) => page.locator("#case-tabs").getByRole("tab", { name });
  await expect(tab("Bezel")).toHaveAttribute("aria-selected", "true");
  await expect(tab("Side")).toHaveAttribute("aria-selected", "true", { timeout: 9_000 });
  await tab("Caseback").click();
  await expect(page.locator("#case-tabs .tab-panel.on")).toContainText("A frame with a window");
  await expect(page.locator("#case-tabs .tab-panel.on")).toHaveCSS("opacity", "1");
  await page.keyboard.press("ArrowLeft");
  await expect(tab("Lug")).toBeFocused();
  await page.waitForTimeout(6_500); // chosen by hand: it stays
  await expect(tab("Lug")).toHaveAttribute("aria-selected", "true");
});

const toSection = async (page: Page, selector: string, share = 0) => {
  await page.evaluate(([s, k]) => {
    const el = document.querySelector<HTMLElement>(s as string)!;
    window.scrollTo(0, el.getBoundingClientRect().top + scrollY + (k as number) * (el.offsetHeight - innerHeight));
  }, [selector, share]);
  await page.waitForTimeout(500);
};

test("a link on the brand page lands on its moment of the film, and Home leads back to the start", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(m.text()));
  await page.goto("/brands/brand-1");
  await page.locator(".cards-row").getByRole("link", { name: "Movement" }).click();
  await page.waitForSelector("html[data-ready]");
  await expect(page.locator("html")).not.toHaveClass(/cutting/);
  await expect(page).toHaveURL(/\/$/); // cleared, so a reload keeps its own place
  await expect(page.locator("#movement")).toBeInViewport();
  const film = () => page.evaluate(() => scrollY / (document.querySelector("main")!.offsetHeight - innerHeight));
  await toSection(page, ".invite");
  await expect(page.locator("canvas.stage")).toBeHidden(); // the watch rests while nobody can see it
  await page.locator(".foot-links").getByRole("link", { name: "Home" }).click();
  await expect.poll(film).toBeLessThan(0.001);
  await expect(page.locator("canvas.stage")).toBeVisible();
  expect(problems).toEqual([]);
});

test("clips are fetched near their card and drawn on it", async ({ page }) => {
  const fetched: string[] = [];
  page.on("request", (r) => r.url().endsWith(".webm") && fetched.push(r.url()));
  await open(page);
  await page.waitForTimeout(800);
  expect(fetched.filter((f) => !f.includes("intro") && !f.includes("hero-dial"))).toEqual([]);
  await toSection(page, ".wide-film:has([data-clip])");
  const canvas = page.locator(".wide-film [data-clip]").first();
  await expect(canvas).toHaveCSS("opacity", "1");
  const picture = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL("image/jpeg", 0.3));
  const before = await picture();
  await expect.poll(picture).not.toBe(before);
  await toSection(page, ".invite");
  const rest = await picture();
  await page.waitForTimeout(300);
  expect(await picture()).toBe(rest);
  // A video element in the page would hold every frame of it at 30 fps.
  await expect(page.locator("video")).toHaveCount(0);
});

test("the row of parts moves both ways and leads into the film", async ({ page }) => {
  test.skip(!partCards.show, "the row is hidden");
  await open(page);
  await toSection(page, "#all-parts");
  const [back, on] = [page.getByRole("button", { name: "Previous parts" }), page.getByRole("button", { name: "Next parts" })];
  const left = () => page.evaluate(() => document.querySelector(".slides")!.scrollLeft);
  await expect(back).toBeDisabled();
  await on.click();
  await expect.poll(left).toBeGreaterThan(400);
  await expect(back).toBeEnabled();
  for (let i = 0; i < 4 && (await on.isEnabled()); i++) {
    await on.click();
    await page.waitForTimeout(700);
  }
  await expect(on).toBeDisabled();
  await page.locator(".slides").getByRole("link", { name: "Buckle" }).click();
  await expect.poll(() => page.evaluate(() => window.__showcase.scroll.target * 46)).toBeGreaterThan(34);
});

test("the specifications say what is still missing, and their menu follows", async ({ page }) => {
  await open(page);
  await page.locator(".foot-links").getByRole("link", { name: "Specifications" }).click();
  await expect(page.locator("html")).not.toHaveClass(/cutting/);
  await expect(page.locator("#specs-title")).toBeInViewport();
  const missing = specGroups.flatMap((g) => g.rows).filter((r) => r.value === null).length;
  await expect(page.locator(".specs .todo")).toHaveCount(missing);
  const menu = page.locator(".spec-menu");
  await menu.getByRole("link", { name: "Movement" }).click();
  await expect(menu.locator("[aria-current]")).toHaveText("Movement");
  await expect.poll(() => page.evaluate(() => Math.round(document.querySelector("#spec-movement")!.getBoundingClientRect().top))).toBeLessThan(200);
  expect(await page.evaluate(() => document.querySelector("#spec-movement")!.getBoundingClientRect().top)).toBeGreaterThan(60); // clear of the bar
});

test("a link from another page lands on the specifications", async ({ page }) => {
  await page.goto("/brands/brand-1");
  await page.locator(".page-links").getByRole("link", { name: "Specifications" }).click();
  await page.waitForSelector("html[data-ready]");
  await expect(page.locator("#specs-title")).toBeInViewport();
});

test("the clocks of the world are right", async ({ page }) => {
  await page.goto("/brands/brand-1");
  const [shown, expected] = await page.evaluate(() => [
    document.querySelector('[data-zone="Asia/Tokyo"] time')!.textContent,
    new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }),
  ]);
  expect(shown).toBe(expected);
});

test("a lost graphics context falls back to pictures", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const gl = document.querySelector<HTMLCanvasElement>("canvas.stage")!.getContext("webgl2")!;
    gl.getExtension("WEBGL_lose_context")!.loseContext();
  });
  await expect(page.locator("html")).not.toHaveClass(/live/);
  await expect(page.locator("#dial .still")).toBeVisible();
  await expect(page.locator("#closing h2")).toBeVisible();
});
