/**
 * Everything outside the film, on every page; a page may hold any of these pieces. Positions are measured when the layout changes; each frame only turns
 * the scroll position into transforms, so scrolling back always gives the same picture.
 */
import { Clip } from "./clip";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const part = (x: number, from: number, to: number) => clamp((x - from) / (to - from));
const all = <T extends HTMLElement>(s: string, from: ParentNode = document) => [...from.querySelectorAll<T>(s)];

/** Shares of the scroll through the white section. */
const DRAWN = 0.1;
const FILLED = 0.17;
const WHITE = 0.32;
const DOT = 26;

interface Band {
  top: number;
  tone: string;
}

export class Sections {
  /** Scroll position from which the film is fully covered. */
  covered = Infinity;
  private readonly bar = document.querySelector<HTMLElement>(".bar")!;
  private readonly words = document.querySelector<HTMLElement>(".words");
  private readonly mark = this.words?.querySelector<SVGElement>(".words-mark");
  private readonly lines = [...(this.words?.querySelectorAll<SVGPathElement>(".trace") ?? [])];
  private readonly fill = this.words?.querySelector<SVGPathElement>(".fill");
  private readonly white = this.words?.querySelector<HTMLElement>(".words-white");
  private readonly track = this.words?.querySelector<HTMLElement>(".words-track");
  private readonly pictures = all(".words-track img");
  private readonly stories = all(".story");
  private readonly films = all(".story-film").map((box) => all(":is(img, canvas)", box));
  private readonly clips = all<HTMLCanvasElement>("[data-clip]").map((c) => new Clip(c));
  private readonly follow = document.querySelector<HTMLElement>(".follow");
  private readonly storyBox = document.querySelector<HTMLElement>(".stories");
  private readonly invite = document.querySelector<HTMLElement>(".invite:has(.dots)");
  private readonly dots = document.querySelector<HTMLCanvasElement>(".dots");
  private readonly brush = this.dots?.getContext("2d");
  private readonly name = document.querySelector<HTMLElement>(".foot-mark span")!;
  private readonly events = new AbortController();
  private readonly watchers: IntersectionObserver[] = [];
  private readonly sizes = new ResizeObserver(() => this.measure());
  /** What the page itself says about its first screen. */
  private readonly tone = this.bar.dataset.over;
  private bands: Band[] = [];
  private storyTop: number[] = [];
  private storyEnd = 0;
  private wordsTop = 0;
  private wordsRun = 1;
  private trackWidth = 0;
  private lastY = -1;
  private inviteTop = Infinity;
  private pointerX = -1e4;
  private pointerY = -1e4;
  private followX = 0;
  private followY = 0;
  private followed = 0;
  private overStory = false;
  private glowX = -1e4;
  private glowY = -1e4;

  constructor() {
    const { signal } = this.events;
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
      this.overStory = (e.target as Element).closest?.(".story-film") !== null;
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
    // A pinned card reports where it is stuck, so its place comes from the layout: offsets of its siblings.
    let at = this.storyBox ? top(this.storyBox) + parseFloat(getComputedStyle(this.storyBox).paddingTop) : 0;
    this.storyTop = this.stories.map((s) => {
      const place = at;
      at += s.offsetHeight + parseFloat(getComputedStyle(s).marginBottom);
      return place;
    });
    this.storyEnd = this.storyBox ? top(this.storyBox) + this.storyBox.offsetHeight : 0;
    if (this.invite) this.inviteTop = top(this.invite);
    this.bands = all("[data-tone]").map((el) => ({ top: top(el), tone: el.dataset.tone! }));
    if (this.words) {
      this.wordsTop = top(this.words);
      this.wordsRun = Math.max(1, this.words.offsetHeight - window.innerHeight);
      this.trackWidth = this.track!.scrollWidth;
      this.bands.push({ top: this.wordsTop + this.wordsRun * WHITE - 40, tone: "light" });
    }
    this.bands.sort((a, b) => a.top - b.top);

    this.name.style.fontSize = "100px";
    this.name.style.fontSize = `${(100 * this.name.parentElement!.clientWidth) / (this.name.offsetWidth + 5)}px`;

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
    if (this.covered && y + window.innerHeight < this.covered) return;

    for (const clip of this.clips) clip.draw();
    const show = this.overStory && y + this.pointerY > this.storyTop[0]! && y + this.pointerY < this.storyEnd ? 1 : 0;
    if (this.follow && (show || this.followed > 0.001)) {
      if (this.followed < 0.01) [this.followX, this.followY] = [this.pointerX, this.pointerY];
      this.followed += (show - this.followed) * (1 - Math.exp(-delta * 12));
      const k = 1 - Math.exp(-delta * 10);
      this.followX += (this.pointerX - this.followX) * k;
      this.followY += (this.pointerY - this.followY) * k;
      this.follow.style.transform = `translate3d(${(this.followX + 16).toFixed(1)}px, ${(this.followY + 16).toFixed(1)}px, 0) scale(${(0.7 + 0.3 * this.followed).toFixed(3)})`;
      this.follow.style.opacity = this.followed.toFixed(3);
    }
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
    if (band && line >= this.covered) this.bar.dataset.over = band.tone;
    else delete this.bar.dataset.over;
    if (y + h < this.covered) return;

    for (let i = 0; i < this.stories.length; i++) {
      const next = this.storyTop[i + 1];
      // A card steps back while the next one slides over it.
      const k = next === undefined ? 0 : part(y, next - h, next);
      const card = this.stories[i]!;
      card.style.transform = k > 0 ? `scale(${(1 - 0.06 * k).toFixed(4)})` : "";
      card.style.opacity = k > 0 ? (1 - 0.55 * k).toFixed(3) : "";
      const shift = `translateY(${(6 - 12 * part(y, this.storyTop[i]! - h, this.storyTop[i]! + h)).toFixed(2)}%)`;
      for (const picture of this.films[i]!) picture.style.transform = shift;
    }

    if (this.words) this.spell(y, h);
  }

  /** The white section: an outline grows into the page, then the giant line passes. */
  private spell(y: number, h: number) {
    const p = part(y, this.wordsTop, this.wordsTop + this.wordsRun);
    const early = part(y, this.wordsTop - h * 0.6, this.wordsTop) * 0.5;
    const draw = Math.max(early, 0.5 + 0.5 * part(p, 0, DRAWN)) * (y > this.wordsTop - h * 0.6 ? 1 : 0);
    for (const l of this.lines) l.style.strokeDashoffset = String(1 - draw);
    this.fill!.style.opacity = part(p, DRAWN, FILLED).toFixed(3);
    const grow = part(p, DRAWN, WHITE) ** 3;
    this.mark!.style.transform = `scale(${(1 + 34 * grow).toFixed(3)})`;
    this.white!.style.opacity = p >= WHITE - 0.005 ? "1" : "0";
    const w = window.innerWidth;
    const k = part(p, WHITE, 1);
    const x = w * 0.86 - k * (this.trackWidth - w * 0.08);
    this.track!.style.opacity = p >= WHITE - 0.005 ? "1" : "0";
    this.track!.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
    for (let i = 0; i < this.pictures.length; i++) this.pictures[i]!.style.transform = `translate3d(${((0.5 - k) * w * (i % 2 ? 0.34 : 0.16)).toFixed(1)}px, 0, 0)`;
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
    this.bar.classList.remove("away");
    if (this.tone) this.bar.dataset.over = this.tone;
    else delete this.bar.dataset.over;
    for (const el of document.querySelectorAll<HTMLElement>(".words [style], .story, .story-film img, .follow")) {
      if (el.parentElement !== this.track) el.removeAttribute("style");
      else el.style.transform = "";
    }
  }
}
