import { whole } from "../state";
import { calm, type Kit } from "./kit";

/** The two halves of the line make way, the picture closes to a window on the dial, then opens to the whole screen. */
export function opening(kit: Kit) {
  const { tl, rig, view, find } = kit;
  tl.to(view, { light: 0, duration: 0.5, ease: "power1.inOut" }, 0.05)
    .to(find("[data-scene=opening] .lead"), { x: "-12vw", autoAlpha: 0, duration: 0.7, ease: "power2.in" }, 0.05)
    .to(find("[data-scene=opening] .rest"), { x: "12vw", autoAlpha: 0, duration: 0.7, ease: "power2.in" }, 0.05)
    .to(find(".tilt"), { autoAlpha: 0, duration: 0.35 }, 0.05)
    // Close to the dial while the window is small, and back again as it grows (the window itself: backdrop.ts).
    .to(rig, { dist: 11, fit: 1, oy: 0, env: 0.8, duration: 1.3, ease: calm }, 0.05)
    .to(rig, { ...whole(17.5), env: 0.62, key: 1, pivot: 2.4, duration: 1.6, ease: calm }, 1.55);

  tl.to(rig, { shadow: 0, duration: 0.6 }, 3.6)
    .to(rig, { tumble: 1, duration: 3, ease: "sine.inOut" }, 1.7)
    .to(rig, { sweep: 0.3, duration: 3 }, 1.7)
    // While the dial faces away the calendar goes back a month, to run up to today in the next scene.
    .to(rig, { days: 30, duration: 0.3 }, 3.05);
}
