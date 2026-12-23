/**
 * Backgrounds and small captions. They read the scroll position and nothing else,
 * so the timeline of the watch stays as it is.
 */
interface Tone {
  at: number;
  /** 0 = dark room, 1 = ivory and sand. */
  light: number;
  /** Warm light behind the watch. */
  halo: number;
  /** Bronze room. */
  warm: number;
}

const TONES: readonly Tone[] = [
  { at: 0, light: 0, halo: 1, warm: 0 },
  { at: 4.5, light: 0, halo: 1, warm: 0 },
  { at: 5.6, light: 0, halo: 0, warm: 0 },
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
  { selector: "[data-scene=opening] :is(.label, .support)", from: 1.2, to: 4.1 },
  { selector: "[data-scene=dial] .support", from: 5.3, to: 6.6 },
  { selector: "[data-scene=case] .label", from: 12.9, to: 18.7 },
  { selector: "[data-scene=case] .support", from: 13.6, to: 18.7 },
  { selector: "[data-scene=movement] .support", from: 20.6, to: 27.9 },
  { selector: "[data-scene=wrist] .label", from: 30.8, to: 32.8 },
  { selector: "[data-scene=wrist] .support", from: 31.4, to: 33.8 },
  { selector: "[data-scene=closing] :is(.label, .support)", from: 37.2, to: 99 },
] as const;
const FADE = 0.4;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => x * x * (3 - 2 * x);

export class Backdrop {
  private readonly root = document.documentElement;
  private readonly captions = CAPTIONS.map((c) => ({ ...c, els: [...document.querySelectorAll<HTMLElement>(c.selector)], shown: -1 }));
  private readonly written = new Map<string, string>();

  private set(name: string, value: number) {
    const text = value.toFixed(4);
    if (this.written.get(name) === text) return;
    this.written.set(name, text);
    this.root.style.setProperty(name, text);
  }

  update(t: number) {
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
