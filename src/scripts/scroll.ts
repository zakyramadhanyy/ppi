import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { SCREENS } from "../content/watch";

/**
 * Smooth scroll that only produces a target; the frame loop eases towards it.
 *
 * The film is not one unbroken run: ordinary sections (`.cover`) lie on top of it in places. While a cover
 * fills the window, the film steps from its `data-from` to its `data-to` unseen, so the next chapter
 * starts from its own pose. Between covers one screen of scroll is one screen of film.
 */
export class Scroll {
  /** 0..1 along the film. */
  target = 0;
  value = 0;
  private readonly lenis: Lenis;
  private readonly covers: HTMLElement[];
  private readonly sizes = new ResizeObserver(() => this.measure());
  /** Pairs of scroll position in pixels and film position in screens, both rising. */
  private knots: [number, number][] = [];

  constructor(private readonly main: HTMLElement) {
    this.covers = [...main.querySelectorAll<HTMLElement>(".cover")];
    this.lenis = new Lenis({ autoRaf: false, lerp: 0.085 });
    this.lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.lagSmoothing(0);
    this.sizes.observe(main);
    this.measure();
    this.value = this.target = this.progress(window.scrollY);
  }

  private measure() {
    const h = window.innerHeight;
    this.knots = [[0, 0]];
    for (const c of this.covers) {
      const top = c.offsetTop;
      this.knots.push([top, Number(c.dataset.from)], [Math.max(top + 1, top + c.offsetHeight - h), Number(c.dataset.to)]);
    }
    this.knots.push([this.main.offsetHeight - h, SCREENS]);
  }

  private read(at: number, from: 0 | 1) {
    const to = from ? 0 : 1;
    const { knots } = this;
    if (at <= knots[0]![from]) return knots[0]![to];
    for (let i = 1; i < knots.length; i++) {
      const a = knots[i - 1]!;
      const b = knots[i]!;
      if (at <= b[from]) return a[to] + ((b[to] - a[to]) * (at - a[from])) / (b[from] - a[from]);
    }
    return knots.at(-1)![to];
  }

  private progress(y: number) {
    return this.read(y, 0) / SCREENS;
  }

  /** Position on the page, in pixels, of a place along the film. */
  place(progress: number) {
    return this.read(progress * SCREENS, 1);
  }

  /** A section fills the whole window: nothing of the film can be seen. */
  get covered() {
    const y = window.scrollY;
    for (let i = 1; i < this.knots.length - 1; i += 2) if (y >= this.knots[i]![0] && y <= this.knots[i + 1]![0]) return true;
    return false;
  }

  tick(time: number, delta: number) {
    this.lenis.raf(time * 1000);
    this.target = this.progress(window.scrollY);
    this.value += (this.target - this.value) * (1 - Math.exp(-delta * 8));
    if (Math.abs(this.target - this.value) < 1e-6) this.value = this.target;
  }

  /** Straight to a place, without passing everything in between. */
  jump(target: number | HTMLElement) {
    this.lenis.scrollTo(typeof target === "number" ? this.place(target) : target, { immediate: true, force: true });
    this.value = this.target = this.progress(window.scrollY);
  }

  /** To a section close by. */
  glide(target: HTMLElement) {
    this.lenis.scrollTo(target, { duration: 1, force: true });
  }

  /** The film is over and the page has moved on. */
  get past() {
    return window.scrollY > this.knots.at(-1)![0] + 2;
  }

  goTo(progress: number, immediate = false) {
    const y = this.place(progress);
    const seconds = Math.min(4, 1.2 + (Math.abs(y - window.scrollY) / window.innerHeight) * 0.15);
    this.lenis.scrollTo(y, { immediate, duration: seconds, easing: (t) => 1 - Math.pow(1 - t, 3), force: true });
  }

  /** The page scrolls by itself, evenly, until the visitor takes over. */
  play(progress: number, seconds: number) {
    this.lenis.scrollTo(this.place(progress), { duration: seconds, easing: (t) => 0.5 - Math.cos(Math.PI * t) / 2 });
  }

  dispose() {
    this.sizes.disconnect();
    this.lenis.destroy();
  }
}
