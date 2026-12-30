import type { Pointer } from "./pointer";

/**
 * Backgrounds and small captions. They read the scroll position and nothing else,
 * so the timeline of the watch stays as it is.
 */
interface Tone {
  at: number;
  /** 0 = dark room, 1 = ivory and sand. */
  light: number;
  /** Light behind the watch, which follows the cursor. */
  halo: number;
}

const TONES: readonly Tone[] = [
  { at: 0, light: 0, halo: 1 },
  { at: 1, light: 0, halo: 1 },
  // Changes under the highlights.
  { at: 1.5, light: 0, halo: 0 },
  // Chapter 2: the sun has filled the screen by now.
  { at: 13.1, light: 0, halo: 0 },
  { at: 13.35, light: 1, halo: 0 },
  // Under the close views of the case, and of the layers.
  { at: 17.2, light: 1, halo: 0 },
  { at: 17.5, light: 0, halo: 0 },
  // Behind the closed cloth.
  { at: 35.6, light: 0, halo: 0 },
  { at: 35.9, light: 1, halo: 0 },
  { at: 99, light: 1, halo: 0 },
];
/** The light that rises behind the title of chapter 2, in screens. */
const SUN = { from: 12.15, to: 13.3 };
/** The disc of `.sun` in live.css, in parts of the longer side of the screen: its radius, and how far its centre lies below the screen. */
const DISC = { radius: 1.25, below: 0.3, scale: (sun: number) => 0.35 + sun * 1.05 };
/** Where on that radius black and white words read equally well. */
const TURN = 0.78;

const CAPTIONS = [{ selector: "[data-scene=closing] :is(.label, .support)", from: 44.2, to: 99 }] as const;
const FADE = 0.4;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => x * x * (3 - 2 * x);

export class Backdrop {
  private readonly root = document.documentElement;
  private readonly captions = CAPTIONS.map((c) => ({ ...c, els: [...document.querySelectorAll<HTMLElement>(c.selector)], shown: -1 }));
  /** The title the light rises through. */
  private readonly title = document.querySelector<HTMLElement>("#case .held h2")!;
  private readonly written = new Map<string, string>();

  private set(name: string, value: number) {
    const text = value.toFixed(4);
    if (this.written.get(name) === text) return;
    this.written.set(name, text);
    this.root.style.setProperty(name, text);
  }

  /** Letters turn black where the light has passed them, along the edge of the disc. */
  private ink(sun: number) {
    const box = this.title.getBoundingClientRect();
    const side = Math.max(window.innerWidth, window.innerHeight);
    const { style } = this.title;
    style.setProperty("--x", `${(window.innerWidth / 2 - box.left).toFixed(1)}px`);
    style.setProperty("--y", `${(window.innerHeight + DISC.below * side - box.top).toFixed(1)}px`);
    style.setProperty("--r", `${sun === 0 ? 0 : (DISC.radius * DISC.scale(sun) * TURN * side).toFixed(1)}px`);
  }

  update(t: number, pointer: Pointer, side: number) {
    this.set("--bar", clamp(t / 0.12));
    if (t < 1.2) {
      this.set("--hx", window.innerWidth > window.innerHeight ? side : 0);
      this.set("--gx", pointer.x * pointer.strength);
      this.set("--gy", -pointer.y * pointer.strength);
    }
    const sun = clamp((t - SUN.from) / (SUN.to - SUN.from)) ** 1.6;
    this.set("--sun", t > 13.4 ? 0 : sun);
    if (t > 11 && t < 15) this.ink(sun);
    const i = Math.max(1, TONES.findIndex((tone) => tone.at > t));
    const a = TONES[i - 1]!;
    const b = TONES[i]!;
    const k = smooth(clamp((t - a.at) / (b.at - a.at)));
    const light = a.light + (b.light - a.light) * k;
    this.set("--light", light);
    // Words change colour where dark and light text read equally well, never grey on grey.
    this.set("--ink-share", smooth(clamp((light - 0.455) / 0.03)));
    this.set("--halo", a.halo + (b.halo - a.halo) * k);

    for (const c of this.captions) {
      const shown = Math.round(1000 * Math.min(clamp((t - c.from) / FADE), clamp((c.to + FADE - t) / FADE))) / 1000;
      if (shown === c.shown) continue;
      c.shown = shown;
      for (const el of c.els) {
        el.style.opacity = String(smooth(shown));
        el.style.visibility = shown > 0 ? "visible" : "hidden";
      }
    }
  }
}
