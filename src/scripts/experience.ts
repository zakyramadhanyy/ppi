import gsap from "gsap";
import { moonPhases, SCREENS, scenes } from "../content/watch";
import { Almanac, moonPhase } from "./almanac";
import { Backdrop } from "./backdrop";
import { Lines } from "./gl/lines";
import { Stage } from "./gl/stage";
import { Interface } from "./interface";
import { Pointer } from "./pointer";
import { Quality } from "./quality";
import { opening } from "./scenes/01-opening";
import { dial } from "./scenes/02-dial";
import { theCase } from "./scenes/03-case";
import { movement } from "./scenes/04-movement";
import { wrist } from "./scenes/05-wrist";
import { closing } from "./scenes/06-closing";
import type { Kit } from "./scenes/kit";
import { Scroll } from "./scroll";
import { Sections } from "./sections";
import { rig, view } from "./state";
import { Tilt } from "./tilt";
import { Turntable } from "./turntable";

const find = (selector: string) => {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
};

export async function start(rest: () => void) {
  await document.fonts.ready;
  const canvas = find("canvas.stage") as HTMLCanvasElement & HTMLElement;
  const svg = document.querySelector<SVGSVGElement>("svg.drawing")!;
  const main = find("main");

  // One master timeline. Its clock is the scroll position, never the wall clock.
  const tl = gsap.timeline({ paused: true, defaults: { ease: "none" } });
  const kit: Kit = { tl, rig, view, find };
  for (const scene of [opening, dial, theCase, movement, wrist, closing]) scene(kit);
  tl.set({}, {}, SCREENS);

  const scroll = new Scroll(main);
  const ui = new Interface();
  const backdrop = new Backdrop();
  const sections = new Sections();
  const quality = new Quality();
  const turntable = new Turntable(find(".turntable"));
  const pointer = new Pointer();
  const tilt = new Tilt(pointer, find(".tilt") as HTMLButtonElement);
  const now = new Date();
  const almanac = new Almanac();
  const clock = find(".clock");
  const day = find(".almanac time");
  const phase = find(".almanac span");
  const heroClock = find(".hero-now time");
  const readouts = Object.fromEntries([...document.querySelectorAll<HTMLElement>("[data-read]")].map((el) => [el.dataset.read, el]));
  const moonShape = document.querySelector<SVGPathElement>(".readouts path")!;
  const wording = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const handover = scenes[5]!.start + 1.2;
  const intro = { loaded: 0, draw: 0, watch: 0 };
  let stage: Stage | null = null;
  let lines = new Lines(null);
  let shownMinute = -1;
  let shownDay = 0;
  let shownPhase = -1;

  const goTo = (id: string, immediate = false) => {
    const scene = scenes.find((s) => s.id === id);
    if (scene) scroll.goTo(scene.rest_at / SCREENS, immediate);
  };
  const cut = (to: number) => {
    root().classList.add("cutting");
    setTimeout(() => {
      scroll.jump(to);
      setTimeout(() => root().classList.remove("cutting"), 120);
    }, 360);
  };
  const onLink = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    // This page itself: back to its beginning instead of loading it again.
    if (!(e.target as Element).closest('a[href="/"], a[href="#top"]')) return;
    e.preventDefault();
    if (scroll.past) cut(0);
    else scroll.goTo(0);
  };
  document.addEventListener("click", onLink);

  const frame = (time: number, deltaMs: number) => {
    if (document.hidden) return;
    const delta = Math.min(deltaMs / 1000, 0.1);
    scroll.tick(time, delta);
    sections.tick(time, delta);
    // Nothing of the film can be seen any more: the watch rests.
    const covered = window.scrollY >= sections.covered;
    canvas.style.visibility = covered ? "hidden" : "visible";
    if (covered) return;
    const t = scroll.value * SCREENS;
    tl.time(t);
    ui.update(view);
    backdrop.update(t, pointer);
    lines.drawFrame(view, ui.frameWidth, ui.frameHeight);

    // The loading progress draws the construction lines the watch will grow out of.
    intro.draw += (intro.loaded - intro.draw) * (1 - Math.exp(-delta * 3));
    const early = t < 3 ? view.light : 0;
    if (early > 0) {
      const h = window.innerHeight;
      const narrow = Math.min(Math.max((1.12 * h) / window.innerWidth, 1), 2.4);
      // The drawing makes room for the watch it has grown.
      const cm = h / (2 * rig.dist * (1 + (narrow - 1) * rig.fit) * Math.tan((rig.fov * Math.PI) / 360));
      lines.drawHero(window.innerWidth / 2, h / 2 - rig.oy * h, cm, intro.draw, early * (1 - 0.8 * intro.watch));
    } else {
      lines.drawHero(0, 0, 0, 0, 0);
    }

    now.setTime(Date.now());
    if (now.getMinutes() !== shownMinute) {
      shownMinute = now.getMinutes();
      clock.textContent = `${String(now.getHours()).padStart(2, "0")}:${String(shownMinute).padStart(2, "0")}`;
      clock.setAttribute("datetime", clock.textContent);
      heroClock.textContent = clock.textContent;
      heroClock.setAttribute("datetime", clock.textContent);
      readToday(now, readouts, moonShape);
    }
    almanac.update(now, rig.days);
    if (almanac.shown.getTime() !== shownDay) {
      shownDay = almanac.shown.getTime();
      day.textContent = wording.format(almanac.shown);
    }
    const nextPhase = phaseIndex(almanac.moon);
    if (nextPhase !== shownPhase) {
      shownPhase = nextPhase;
      phase.textContent = moonPhases[nextPhase]!;
    }
    if (!stage) return;
    if (intro.draw > 0.97 || t > 0.3) intro.watch = Math.min(1, intro.watch + delta / 1.1);
    const curtain = rig.cover > 0 && rig.part < 1 ? 1 : 0;
    const opacity = Math.max(rig.watch, curtain) * intro.watch;
    canvas.style.opacity = opacity.toFixed(3);
    if (opacity > 0.002) {
      const presence = gsap.utils.clamp(0, 1, (t - handover) / 0.8);
      pointer.tick(delta);
      // On the first screen the watch is alive: it sways slowly and turns a little towards the cursor.
      const awake = gsap.utils.clamp(0, 1, 1 - t / 0.8) * intro.watch;
      const sway = awake * (Math.sin(time * 0.5) * 0.09 + pointer.x * pointer.strength * 0.2);
      stage.render(rig, turntable.tick(delta, presence) + sway, now, almanac, pointer);
      quality.sample(deltaMs);
    }
    lines.drawWatch(view, rig.apart, rig.behind);
  };

  const resize = () => {
    stage?.resize();
  };
  resize();
  // Arriving from another page at a moment of the film. The address is cleared, so a reload keeps its own place.
  const wanted = new URLSearchParams(location.search).get("at");
  const scene = scenes.find((s) => `#${s.id}` === location.hash);
  if (wanted !== null || scene) {
    const at = Number(wanted ?? scene!.rest_at);
    if (Number.isFinite(at)) scroll.jump(Math.min(Math.max(at, 0), SCREENS) / SCREENS);
    const rest = new URLSearchParams(location.search);
    rest.delete("at");
    history.replaceState(null, "", location.pathname + (rest.size ? `?${rest}` : ""));
    setTimeout(() => root().classList.remove("cutting"), 120);
  }
  gsap.ticker.add(frame);
  window.addEventListener("resize", resize);

  const stop = () => {
    gsap.ticker.remove(frame);
    window.removeEventListener("resize", resize);
    document.removeEventListener("click", onLink);
    tl.progress(0).kill();
    scroll.dispose();
    sections.dispose();
    root().classList.remove("cutting");
    pointer.dispose();
    tilt.dispose();
    stage?.dispose();
    stage = null;
    svg.replaceChildren();
    for (const el of document.querySelectorAll<HTMLElement>("main [style], .shade, .hero-now, .readouts, .marquee, .ground, canvas.stage")) el.removeAttribute("style");
    rest();
  };
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (e) => e.matches && stop(), { once: true });
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    stop();
  }, { once: true });

  try {
    const loaded = await Stage.create(canvas, quality, (r) => (intro.loaded = Math.max(intro.loaded, r * 0.9)));
    stage = loaded;
  } catch (error) {
    stop();
    throw error;
  }
  intro.loaded = 1;
  svg.replaceChildren();
  lines = new Lines(stage);
  resize();
  const outline = () => {
    if (stage?.watch.buildNextOutline()) setTimeout(outline, 12);
    else root().dataset.ready = "true";
  };
  setTimeout(outline, 400);

  if (import.meta.env.DEV || location.search === "?inspect") Object.assign(window, { __showcase: { rig, view, tl, stage, scroll, goTo, intro, now, pointer } });
}

/** Today, on the first screen: words, numbers and the lit part of the moon. */
function readToday(now: Date, out: Record<string, HTMLElement>, shape: SVGPathElement) {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", options).format(now);
  const turn = moonPhase(now.getTime());
  out.day!.textContent = part({ weekday: "long" });
  out.date!.textContent = part({ day: "numeric" });
  out.month!.textContent = part({ month: "long" });
  out.moon!.textContent = moonPhases[phaseIndex(turn)]!;
  // Half a disc on the lit side, closed by the terminator: an ellipse seen from the edge.
  const waxing = turn < 0.5;
  const bulge = Math.cos(turn * 2 * Math.PI) * 10;
  const side = waxing ? 1 : 0;
  shape.setAttribute("d", `M0-10A10 10 0 0 ${side} 0 10A${Math.abs(bulge).toFixed(2)} 10 0 0 ${bulge > 0 ? 1 - side : side} 0-10`);
}

/** The four named moments last about a day each; the shapes between them fill the rest. */
function phaseIndex(turn: number) {
  const quarter = Math.round(turn * 4);
  if (Math.abs(turn * 4 - quarter) < 0.07) return (quarter % 4) * 2;
  return Math.floor(turn * 4) * 2 + 1;
}

const root = () => document.documentElement;
