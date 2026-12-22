/**
 * Backgrounds and small captions. They read the scroll position and nothing else,
 * so the timeline of the watch stays as it is.
 */
interface Tone {
  at: number;
  /** 0 = dark room, 1 = sand and ivory. */
  light: number;
  /** Warm light behind the watch. */
  halo: number;
}

const TONES: readonly Tone[] = [
  { at: 0, light: 0, halo: 1 },
  { at: 4.5, light: 0, halo: 1 },
  { at: 5.6, light: 0, halo: 0 },
  // The camera is still close to the dial while the room turns bright.
  { at: 12.3, light: 0, halo: 0 },
  { at: 13.1, light: 1, halo: 0 },
  // The last close view grows over the page while the room turns dark again.
  { at: 19.25, light: 1, halo: 0 },
  { at: 19.75, light: 0, halo: 0 },
];
const LAST = TONES[TONES.length - 1]!.at;

const CAPTIONS = [
  { selector: "[data-scene=opening] :is(.label, .support)", from: 1.2, to: 4.1 },
  { selector: "[data-scene=case] .label", from: 12.9, to: 18.7 },
  { selector: "[data-scene=case] .support", from: 13.6, to: 18.7 },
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

  /** `rest` is the light the later scenes ask for themselves. */
  update(t: number, rest: number) {
    let light = rest;
    let halo = 0;
    if (t < LAST) {
      const i = Math.max(1, TONES.findIndex((tone) => tone.at > t));
      const a = TONES[i - 1]!;
      const b = TONES[i]!;
      const k = smooth(clamp((t - a.at) / (b.at - a.at)));
      light = a.light + (b.light - a.light) * k;
      halo = a.halo + (b.halo - a.halo) * k;
    }
    this.set("--light", light);
    // Words change colour where dark and light text read equally well, never grey on grey.
    this.set("--ink-share", smooth(clamp((light - 0.455) / 0.03)));
    this.set("--halo", halo);
    this.set("--corner", t < LAST ? 0 : smooth(clamp((t - LAST) / 0.6)));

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
