/** Smooth scroll and moving sections for the pages without the film. */
import gsap from "gsap";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { Sections } from "./sections";

export async function move() {
  await document.fonts.ready;
  const lenis = new Lenis({ autoRaf: false, lerp: 0.11 });
  const sections = new Sections();
  gsap.ticker.lagSmoothing(0);
  const frame = (time: number, deltaMs: number) => {
    if (document.hidden) return;
    lenis.raf(time * 1000);
    sections.tick(time, Math.min(deltaMs / 1000, 0.1));
  };
  gsap.ticker.add(frame);
  const up = (e: MouseEvent) => {
    if (!(e.target as Element).closest('a[href="#top"]')) return;
    e.preventDefault();
    lenis.scrollTo(0, { duration: 1.4 });
  };
  document.addEventListener("click", up);
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (e) => {
    if (!e.matches) return;
    gsap.ticker.remove(frame);
    document.removeEventListener("click", up);
    lenis.destroy();
    sections.dispose();
    document.documentElement.classList.remove("live");
  }, { once: true });
}
