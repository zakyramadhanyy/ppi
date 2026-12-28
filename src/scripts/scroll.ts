import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

gsap.registerPlugin(ScrollTrigger);

/** Smooth scroll that only produces a target; the frame loop eases towards it. */
export class Scroll {
  /** 0..1 along the page. */
  target = 0;
  value = 0;
  private readonly lenis: Lenis;
  private readonly trigger: ScrollTrigger;

  constructor(main: HTMLElement) {
    this.lenis = new Lenis({ autoRaf: false, lerp: 0.11 });
    this.lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.lagSmoothing(0);
    this.trigger = ScrollTrigger.create({
      trigger: main, start: "top top", end: "bottom bottom", onUpdate: (self) => (this.target = self.progress),
    });
    this.target = this.value = this.trigger.progress;
  }

  tick(time: number, delta: number) {
    this.lenis.raf(time * 1000);
    this.value += (this.target - this.value) * (1 - Math.exp(-delta * 9));
    if (Math.abs(this.target - this.value) < 1e-6) this.value = this.target;
  }

  /** Position along the film, in pixels. */
  private place(progress: number) {
    return this.trigger.start + progress * (this.trigger.end - this.trigger.start);
  }

  /** Straight to a place, without passing everything in between. */
  jump(target: number | HTMLElement) {
    this.lenis.scrollTo(typeof target === "number" ? this.place(target) : target, { immediate: true, force: true });
    ScrollTrigger.update();
    this.value = this.target = this.trigger.progress;
  }

  /** The film is over and the page has moved on. */
  get past() {
    return window.scrollY > this.trigger.end + 2;
  }

  goTo(progress: number, immediate = false) {
    const y = this.place(progress);
    const seconds = Math.min(4, 1.2 + Math.abs(progress - this.target) * 6);
    this.lenis.scrollTo(y, { immediate, duration: seconds, easing: (t) => 1 - Math.pow(1 - t, 3), force: true });
  }

  dispose() {
    this.trigger.kill();
    this.lenis.destroy();
  }
}
