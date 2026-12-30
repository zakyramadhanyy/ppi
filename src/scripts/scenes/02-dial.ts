import { scenes } from "../../content/watch";
import { calm, speak, type Kit } from "./kit";

/**
 * Chapter 1. The words stand in the page itself (DialChapter.astro) and scroll with it;
 * this only moves the watch beneath them. Moments: title 3, local time 4 to 5.3, calendar 6.1 to 7.6.
 */
export function dial(kit: Kit) {
  const { tl, rig } = kit;
  const t = scenes[1]!.start;
  // The title goes up, the dial comes up after it.
  tl.to(rig, { oy: -0.25, dist: 12.5, el: -56, duration: 1.6, ease: "power2.out" }, t + 0.6)
    // Twelve turns of the minute hand are one turn of the hour hand, so both end on time.
    .to(rig, { turns: 0, duration: 2.4, ease: "power2.inOut" }, t + 1.2)
    .to(rig, { sweep: 0.2, duration: 2.4, ease: "sine.inOut" }, t + 1.2);
  speak(kit, ".beat-time", t + 1.7);

  // One month in passing: the date goes round once, the moon through all its phases, and both stop at today.
  tl.to(rig, { dist: 9.4, az: -7, el: -52, ty: -0.3, oy: -0.33, duration: 1, ease: calm }, t + 3.3)
    .to(rig, { days: 0, duration: 1.9, ease: "sine.inOut" }, t + 3.9);
  speak(kit, ".beat-calendar", t + 3.8);

  // Under the close views: the camera stands over the dial, for the picture that fills the screen.
  tl.to(rig, { dist: 4.7, az: 12, el: -22, tx: 0.05, ty: 0.1, tz: 0.3, oy: 0, low: 0, fit: 0.75, env: 0.7, duration: 0.3 }, t + 6.8)
    .to(rig, { dist: 5.2, az: -9, el: -13, tx: 0, ty: -0.2, sweep: 0.42, duration: 1.8, ease: "sine.inOut" }, t + 7.7);
  // The picture gives way to the dark before the next title arrives.
  tl.to(rig, { watch: 0, duration: 0.45 }, t + 9.2);
}
