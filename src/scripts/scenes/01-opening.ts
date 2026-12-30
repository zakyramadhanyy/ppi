import { whole } from "../state";
import { calm, type Kit } from "./kit";

/** The watch stands beside the line, and leaves with it while the highlights slide over both. */
export function opening({ tl, rig, view, find }: Kit) {
  tl.to(view, { light: 0, duration: 0.5, ease: "power1.inOut" }, 0.05)
    .to(find(".tilt"), { autoAlpha: 0, duration: 0.35 }, 0.05)
    .to(rig, { ...whole(17), oy: 0.3, yaw: -26, duration: 1, ease: "power1.in" }, 0)
    // On a phone the watch stands under the words, so it goes up with them.
    .to(rig, { low: 0.25, duration: 1 }, 0);
  // Under the highlights: the watch lies down, the hands go back twelve turns and the calendar a month.
  tl.to(rig, { ...LOW, yaw: 0, days: 30, duration: 0.3, ease: calm }, 1.2);
}

/** Seen from the lower edge of the dial, so the watch lies along the foot of the screen under the words. */
export const LOW = { dist: 11, fit: 0.9, az: 0, el: -52, tx: 0, ty: 0, tz: 0, ox: 0, oy: -1.1, low: 0.1, env: 0.62, key: 1, sweep: 0.05, shadow: 0 };
