import { scenes } from "../../content/watch";
import { whole } from "../state";
import { calm, letters, rise, type Kit } from "./kit";

/** The title comes into focus above the watch, then the camera goes down to the dial, and on to the calendar. */
export function dial(kit: Kit) {
  const { tl, rig, view, find } = kit;
  const t = scenes[1]!.start;
  tl.to(rig, { ...whole(19), oy: -0.02, low: -0.11, pivot: 0, duration: 0.9, ease: calm }, t);
  rise(kit, find("[data-scene=dial] .label"), t + 0.25, t + 1.95);
  letters(kit, find("[data-scene=dial] .lead"), t + 0.3, t + 1.8, 0.5);
  letters(kit, find("[data-scene=dial] .rest"), t + 0.5, t + 1.9, 0.7);
  tl.to(view, { edge: 1, duration: 0.7 }, t + 0.9)
    .to(view, { edge: 0, duration: 0.7 }, t + 2.3)
    // Twelve turns of the minute hand are one turn of the hour hand, so both end on time.
    .to(rig, { turns: 0, duration: 2.6, ease: "power2.inOut" }, t + 0.7)
    .to(rig, { dist: 5.9, az: 14, el: -24, tx: 0.05, ty: -0.05, tz: 0.3, oy: 0, low: 0, fit: 0.45, env: 0.7, duration: 1.7, ease: calm }, t + 1.7)
    .to(rig, { az: 4, el: -15, sweep: 0.42, duration: 0.7, ease: "none" }, t + 3.4);
  const clock = find(".clock");
  tl.fromTo(clock, { opacity: 0 }, { opacity: 1, duration: 0.3 }, t + 3).to(clock, { opacity: 0, duration: 0.25 }, t + 4);

  // One month in passing: the date goes round once, the moon through all its phases, and both stop at today.
  const almanac = find(".almanac");
  tl.to(rig, { dist: 4.5, az: -9, el: -13, tx: 0, ty: -0.42, tz: 0.3, fit: 1.05, duration: 1.2, ease: calm }, t + 4.1)
    .to(view, { veil: 1, duration: 0.6 }, t + 2.4)
    .to(view, { veil: 0, duration: 0.6 }, t + 7.3)
    .to(rig, { days: 0, duration: 2.1, ease: "sine.inOut" }, t + 4.6)
    .fromTo(almanac, { opacity: 0 }, { opacity: 1, duration: 0.3 }, t + 4.6)
    .to(almanac, { opacity: 0, duration: 0.25 }, t + 7.1);
}
