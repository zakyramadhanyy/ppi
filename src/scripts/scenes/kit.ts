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

/** The words of a beat come up into their place at the top of the screen; then its figures light up one by one. */
export function speak({ tl, find }: Kit, beat: string, at: number) {
  const words = find(`${beat} .beat-copy`);
  tl.fromTo(words, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25, ease: "power1.out" }, at);
  // Label, title and sentence arrive one under the other.
  const lines = words.querySelectorAll(":scope > :is(.kicker, h3, .say, dl)");
  tl.fromTo(lines, { opacity: 0, y: 44 }, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out", stagger: 0.09 }, at);
  const figures = [...words.querySelectorAll("dl > div")];
  if (figures.length) tl.fromTo(figures, { opacity: 0.28 }, { opacity: 1, duration: 0.3, stagger: 0.18 }, at + 0.5);
}
