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
  /** Blue room. */
  warm: number;
}

const TONES: readonly Tone[] = [
  { at: 0, light: 0, halo: 1, warm: 0 },
  { at: 0.2, light: 0, halo: 1, warm: 0 },
  // The window has a lit room of its own.
  { at: 1.1, light: 0, halo: 0, warm: 1 },
  { at: 3.4, light: 0, halo: 0, warm: 1 },
  { at: 4.7, light: 0, halo: 0, warm: 0 },
  // The camera is still close to the dial while the room turns bright.
  { at: 12.3, light: 0, halo: 0, warm: 0 },
  { at: 13.1, light: 1, halo: 0, warm: 0 },
  // The last close view grows over the page while the room turns dark again.
  { at: 19.25, light: 1, halo: 0, warm: 0 },
  { at: 19.75, light: 0, halo: 0, warm: 0 },
  // Changes behind the closed cloth.
  { at: 29.9, light: 0, halo: 0, warm: 0 },
  { at: 30.1, light: 0, halo: 0, warm: 1 },
  { at: 35.9, light: 0, halo: 0, warm: 1 },
  { at: 36.8, light: 1, halo: 0, warm: 1 },
  { at: 99, light: 1, halo: 0, warm: 1 },
];

const CAPTIONS = [
  { selector: "[data-scene=opening] .support, .shade, .hero-now, .readouts, .marquee", from: -1, to: 0.05 },
  { selector: "[data-scene=dial] .support", from: 5.3, to: 6.6 },
  { selector: "[data-scene=case] .label", from: 12.9, to: 18.7 },
  { selector: "[data-scene=case] .support", from: 13.6, to: 18.7 },
  { selector: "[data-scene=movement] .support", from: 20.6, to: 27.9 },
  { selector: "[data-scene=wrist] .label", from: 30.8, to: 32.8 },
  { selector: "[data-scene=wrist] .support", from: 31.4, to: 33.8 },
  { selector: "[data-scene=closing] :is(.label, .support)", from: 37.2, to: 99 },
] as const;
const FADE = 0.4;

/** The picture closes to a window on black, rests, and grows to the whole screen. Moments in screens. */
const WINDOW = { closing: 0.3, closed: 1.35, opening: 1.7, open: 3.2 };

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => x * x * (3 - 2 * x);

export class Backdrop {
  private readonly root = document.documentElement;
  private readonly captions = CAPTIONS.map((c) => ({ ...c, els: [...document.querySelectorAll<HTMLElement>(c.selector)], shown: -1 }));
  private readonly framed = document.querySelectorAll<HTMLElement>(".ground, canvas.stage");
  private shape = "none";
  private readonly written = new Map<string, string>();

  private set(name: string, value: number) {
    const text = value.toFixed(4);
    if (this.written.get(name) === text) return;
    this.written.set(name, text);
    this.root.style.setProperty(name, text);
  }

  /** 0 = whole screen, 1 = window. Ground and watch are cut by the same edge. */
  private cut(t: number) {
    const k = smooth(clamp((t - WINDOW.closing) / (WINDOW.closed - WINDOW.closing))) * (1 - smooth(clamp((t - WINDOW.opening) / (WINDOW.open - WINDOW.opening))));
    let shape = "none";
    if (k > 0.0005) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const [across, down] = w > h ? [0.6, 0.6] : [0.86, 0.46];
      shape = `inset(${((k * h * (1 - down)) / 2).toFixed(1)}px ${((k * w * (1 - across)) / 2).toFixed(1)}px round ${(Math.min(1, k * 5) * 20).toFixed(1)}px)`;
    }
    if (shape === this.shape) return;
    this.shape = shape;
    for (const el of this.framed) el.style.clipPath = shape;
  }

  update(t: number, pointer: Pointer) {
    this.cut(t);
    if (t < 1.2) {
      this.set("--gx", pointer.x * pointer.strength);
      this.set("--gy", -pointer.y * pointer.strength);
    }
    const i = Math.max(1, TONES.findIndex((tone) => tone.at > t));
    const a = TONES[i - 1]!;
    const b = TONES[i]!;
    const k = smooth(clamp((t - a.at) / (b.at - a.at)));
    const light = a.light + (b.light - a.light) * k;
    this.set("--light", light);
    // Words change colour where dark and light text read equally well, never grey on grey.
    this.set("--ink-share", smooth(clamp((light - 0.455) / 0.03)));
    this.set("--halo", a.halo + (b.halo - a.halo) * k);
    this.set("--warm", a.warm + (b.warm - a.warm) * k);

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
