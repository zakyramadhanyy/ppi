/**
 * Everything outside the film, on every page; a page may hold any of these pieces. Positions are measured when the layout changes; each frame only turns
 * the scroll position into transforms, so scrolling back always gives the same picture.
 */
import { Clip } from "./clip";

const all = <T extends HTMLElement>(s: string, from: ParentNode = document) => [...from.querySelectorAll<T>(s)];

const DOT = 26;

interface Band {
  top: number;
  tone: string;
}

export class Sections {
  /** Scroll position from which the film is fully covered. */
  covered = Infinity;
  private readonly bar = document.querySelector<HTMLElement>(".bar")!;
  private readonly clips = all<HTMLCanvasElement>("[data-clip]").map((c) => new Clip(c));
  private readonly invite = document.querySelector<HTMLElement>(".invite:has(.dots)");
  private readonly dots = document.querySelector<HTMLCanvasElement>(".dots");
  private readonly brush = this.dots?.getContext("2d");
  private readonly events = new AbortController();
  private readonly watchers: IntersectionObserver[] = [];
  private readonly sizes = new ResizeObserver(() => this.measure());
  /** What the page itself says about its first screen. */
  private readonly tone = this.bar.dataset.over;
  private bands: Band[] = [];
  private lastY = -1;
  private inviteTop = Infinity;
  private pointerX = -1e4;
  private pointerY = -1e4;
  private glowX = -1e4;
  private glowY = -1e4;

  constructor() {
    const { signal } = this.events;
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
    }, { signal, passive: true });

    const rise = new IntersectionObserver((seen) => {
      for (const { isIntersecting, target } of seen) {
        if (!isIntersecting) continue;
        target.classList.add("in");
        rise.unobserve(target);
      }
    }, { rootMargin: "0px 0px -12% 0px" });
    for (const el of all("[data-rise]")) rise.observe(el);

    // A clip is fetched when its card comes near, and runs only while it can be seen.
    const near = new IntersectionObserver((seen) => {
      for (const { isIntersecting, target } of seen) this.clips.find((c) => c.canvas === target)!.run(isIntersecting);
    }, { rootMargin: "25% 0px" });
    for (const clip of this.clips) near.observe(clip.canvas);
    this.watchers.push(rise, near);
    this.sizes.observe(document.body);
    this.measure();
  }

  private measure() {
    const y = window.scrollY;
    const top = (el: HTMLElement) => el.getBoundingClientRect().top + y;
    this.covered = document.querySelector<HTMLElement>("main[data-film]")?.offsetHeight ?? 0;
    if (this.invite) this.inviteTop = top(this.invite);
    this.bands = all("[data-tone]").map((el) => ({ top: top(el), tone: el.dataset.tone! }));
    this.bands.sort((a, b) => a.top - b.top);

    if (this.dots) {
      const box = this.dots.parentElement!;
      const ratio = Math.min(window.devicePixelRatio, 2);
      this.dots.width = box.clientWidth * ratio;
      this.dots.height = box.clientHeight * ratio;
      this.brush!.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    this.lastY = -1;
  }

  tick(time: number, delta: number) {
    const y = window.scrollY;
    if (y !== this.lastY) this.move(y);
    this.lastY = y;
    for (const clip of this.clips) clip.draw();
    if (this.covered && y + window.innerHeight < this.covered) return;

    if (this.invite && y + window.innerHeight > this.inviteTop && y < this.inviteTop + this.invite.offsetHeight) this.light(time, delta, y);
  }

  private move(y: number) {
    const h = window.innerHeight;
    // The header leaves on the way down, over the sections and over the film, and returns on the way up.
    if (this.lastY >= 0) {
      if (y < h * 0.3) this.bar.classList.remove("away");
      else if (Math.abs(y - this.lastY) > 1.5) this.bar.classList.toggle("away", y > this.lastY);
    }
    const line = y + 38;
    const band = this.bands.findLast((b) => b.top <= line);
    if (band && band.tone !== "film") this.bar.dataset.over = band.tone;
    else delete this.bar.dataset.over;
    this.bar.classList.toggle("afloat", y > h * 0.3);
  }

  /** A field of dots that lights up around the cursor, with a slow wave of its own. */
  private light(time: number, delta: number, y: number) {
    const g = this.brush!;
    const dots = this.dots!;
    const w = dots.clientWidth;
    const h = dots.clientHeight;
    const left = dots.offsetLeft + this.invite!.offsetLeft;
    const toX = this.pointerX - left;
    const toY = this.pointerY + y - this.inviteTop;
    if (this.glowX < -9e3) [this.glowX, this.glowY] = [toX, toY];
    const k = 1 - Math.exp(-delta * 5);
    this.glowX += (toX - this.glowX) * k;
    this.glowY += (toY - this.glowY) * k;
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#fff";
    for (let i = DOT / 2; i < w; i += DOT) {
      for (let j = DOT / 2; j < h; j += DOT) {
        const near = Math.max(0, 1 - Math.hypot(i - this.glowX, j - this.glowY) / 190);
        const wave = 0.5 + 0.5 * Math.sin(i * 0.006 + j * 0.009 - time * 0.7);
        g.globalAlpha = 0.05 + 0.13 * wave ** 4 + 0.7 * near * near;
        const r = 1.6 + near * 1.8;
        g.fillRect(i - r / 2, j - r / 2, r, r);
      }
    }
  }

  dispose() {
    this.events.abort();
    this.sizes.disconnect();
    for (const w of this.watchers) w.disconnect();
    for (const c of this.clips) c.dispose();
    this.bar.classList.remove("away", "afloat");
    if (this.tone) this.bar.dataset.over = this.tone;
    else delete this.bar.dataset.over;
  }
}
