import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import type { Rig, View } from "../state";

gsap.registerPlugin(SplitText);

export interface Kit {
  tl: gsap.core.Timeline;
  rig: Rig;
  view: View;
  find: (selector: string) => HTMLElement;
}

export const calm = "power2.inOut";
const HIDDEN = { opacity: 0, filter: "blur(0.3em)", x: "0.22em" };
const SHOWN = { opacity: 1, filter: "blur(0em)", x: "0em" };

/** Letters come into focus one after the other, and leave the same way. */
export function letters({ tl }: Kit, el: HTMLElement, from: number, to: number | null, length = 0.8) {
  const { chars } = new SplitText(el, { type: "words,chars", aria: "none" });
  tl.fromTo(chars, HIDDEN, { ...SHOWN, duration: length * 0.55, ease: "power2.out", stagger: { amount: length * 0.45 } }, from);
  if (to !== null) tl.to(chars, { ...HIDDEN, x: "-0.12em", duration: length * 0.5, ease: "power1.in", stagger: { amount: length * 0.4 } }, to);
}

/** Small text rises from behind an edge. */
export function rise({ tl }: Kit, el: HTMLElement, from: number, to: number | null) {
  const { lines } = new SplitText(el, { type: "lines", mask: "lines", aria: "none" });
  tl.set(el, { visibility: "visible" }, from);
  tl.fromTo(lines, { yPercent: 110 }, { yPercent: 0, duration: 0.45, ease: "power3.out" }, from);
  if (to !== null) {
    tl.to(lines, { yPercent: -110, duration: 0.4, ease: "power2.in" }, to);
    tl.set(el, { visibility: "hidden" }, to + 0.4);
  }
}
