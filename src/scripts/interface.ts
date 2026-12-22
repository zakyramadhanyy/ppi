import type { View } from "./state";

/** Writes the HTML side of the scene: layers, giant words, frame, gallery. */
export class Interface {
  private readonly root = document.documentElement;
  private readonly window = need(".window");
  private readonly cards = need(".cards");
  private readonly slides = [...document.querySelectorAll<HTMLElement>(".window .slide")];
  private readonly card = [...document.querySelectorAll<HTMLElement>(".card")];
  private readonly mark = need(".wordmark");
  private readonly caseWord = need("[data-scene=case] .rest");
  private readonly caseLead = need("[data-scene=case] .lead");
  private markSmall = 0.1;
  private wordInset = 0;
  private wordSmall = 0.13;
  private readonly wristWord = need("[data-scene=wrist] .rest");
  private readonly glass = need(".glass");
  private readonly bar = need(".bar");
  private readonly glow = need(".ground .glow");
  private readonly edge = need(".edge");
  private readonly progress = need(".progress");
  private readonly written = new Map<HTMLElement, Map<string, string>>();
  frameWidth = 0;
  frameHeight = 0;

  /** Touches the DOM only when a value really changed. */
  private set(el: HTMLElement, name: string, value: string) {
    let known = this.written.get(el);
    if (!known) this.written.set(el, (known = new Map()));
    if (known.get(name) === value) return;
    known.set(name, value);
    el.style.setProperty(name, value);
  }

  resize() {
    this.markSmall = (1.25 * parseFloat(getComputedStyle(this.root).fontSize)) / parseFloat(getComputedStyle(this.mark).fontSize);
    this.wordSmall = Math.max(0.13, 21 / parseFloat(getComputedStyle(this.caseWord).fontSize));
    // Distance the giant line travels so that, once small, it aligns with the page edge
    this.wordInset = this.caseLead.getBoundingClientRect().left - (window.innerWidth - this.caseWord.offsetWidth) / 2;
  }

  update(view: View, progress: number) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const unit = Math.min(h, w * 1.25);
    const mix = (a: number, b: number, k: number) => a + (b - a) * k;
    this.frameWidth = mix(Math.min(view.frameW * unit, w * 0.84), w, view.full);
    this.frameHeight = mix(view.frameH * unit, h, view.full);
    const shrink = 1 - view.wordS;
    const scale = mix(this.wordSmall, 1, view.wordS);

    // Page-wide values: only the few that many elements share.
    this.set(this.root, "--light", view.light.toFixed(4));
    this.set(this.bar, "--mark", mix(1, this.markSmall, view.mark).toFixed(5));
    this.set(this.glow, "--gx", `${view.glowX.toFixed(1)}%`);
    this.set(this.glow, "--gy", `${view.glowY.toFixed(1)}%`);
    this.set(this.bar, "--veil", view.veil.toFixed(3));
    this.set(this.edge, "opacity", view.edge.toFixed(3));
    this.set(this.progress, "--p", progress.toFixed(5));

    // Once small, both pieces of the case line rest at the left, or above the frame on a phone.
    const above = w < h ? this.frameHeight / 2 : 0.106 * w - 24;
    const x = view.wordX * 1.08 * w + shrink * this.wordInset;
    const y = -shrink * (above + 24);
    this.set(this.caseWord, "transform", `translate(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px)) scale(${scale.toFixed(4)})`);
    this.set(this.caseWord, "opacity", view.wordFade.toFixed(3));
    this.set(this.caseWord, "visibility", view.wordX < 1 && view.wordFade > 0 ? "visible" : "hidden");
    this.set(this.caseWord, "--glow", view.wordGlow.toFixed(3));
    this.set(this.caseLead, "transform", `translateY(${(-shrink * (w < h ? above + 70 - Math.max(0.096 * w, 58) : 0.054 * w)).toFixed(1)}px)`);
    this.set(this.wristWord, "transform", `translate(-50%, calc(-54% + ${view.wristY.toFixed(2)}vh))`);
    this.set(this.wristWord, "--glow", view.wristGlow.toFixed(3));

    // The frame is a clip, so growing it never moves the layout.
    const baseW = Math.min(0.624 * unit, 0.84 * w);
    const baseH = 0.8 * unit;
    const open = view.slides > 0.001;
    const glass = view.glass > 0.001;
    this.set(this.window, "visibility", open ? "visible" : "hidden");
    this.set(this.cards, "visibility", open && view.full < 0.6 ? "visible" : "hidden");
    const showGlass = glass && view.slides < 1;
    this.set(this.glass, "visibility", showGlass ? "visible" : "hidden");
    if (showGlass) {
      this.set(this.glass, "clip-path", `inset(${Math.max(0, (baseH - this.frameHeight) / 2).toFixed(1)}px ${Math.max(0, (baseW - this.frameWidth) / 2).toFixed(1)}px)`);
      this.set(this.glass, "opacity", view.glass.toFixed(3));
    }
    if (!open) return;
    this.set(this.window, "clip-path", `inset(${Math.max(0, (h - this.frameHeight) / 2).toFixed(1)}px ${Math.max(0, (w - this.frameWidth) / 2).toFixed(1)}px)`);
    const cover = Math.max(1, this.frameWidth / baseW, this.frameHeight / baseH);
    const small = unit * 0.22;
    const gap = unit * 0.02;
    const near = this.frameWidth / 2 + gap + small / 2;
    this.cards.style.opacity = String(view.slides * (1 - Math.min(1, view.full * 2)));
    for (let i = 0; i < this.slides.length; i++) {
      const d = i - view.index;
      const slide = this.slides[i]!;
      slide.style.transform = `translate3d(${d * this.frameWidth}px, 0, 0) scale(${cover})`;
      slide.style.opacity = String(view.slides);
      slide.style.visibility = Math.abs(d) < 1 ? "inherit" : "hidden";
      const offset = Math.abs(d) < 1 ? d * near : Math.sign(d) * (near + (Math.abs(d) - 1) * (small + gap));
      this.card[i]!.style.transform = `translate3d(${offset}px, 0, 0)`;
      this.card[i]!.style.opacity = String(0.75 * Math.min(1, Math.abs(d)));
    }
  }
}

function need(selector: string) {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}
