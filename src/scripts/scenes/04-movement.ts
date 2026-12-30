import { scenes } from "../../content/watch";
import { calm, speak, type Kit } from "./kit";

/** Chapter 3: the back between the words, then the watch comes apart. Chapter 4: the movement itself opens. */
export function movement(kit: Kit) {
  const { tl, rig, view } = kit;
  const t = scenes[3]!.start;

  tl.set(rig, { yaw: 0, dist: 17.5, fit: 0.8, az: -198, el: 5, tz: -0.2, oy: -0.02, low: -0.12, env: 0.72, key: 0.9, sweep: 0.08 }, t - 0.6)
    .to(rig, { az: -178, duration: 2, ease: "sine.inOut" }, t + 0.2)
    // The title goes up, and the watch turns its face to the visitor beneath the next words.
    .to(rig, { dist: 23.5, fit: 0.95, az: -38, el: 12, tz: 0.2, ty: -0.2, oy: -0.21, low: -0.02, duration: 1.4, ease: calm }, t + 2.1)
    .to(rig, { apart: 1, duration: 1.3, ease: calm }, t + 3);
  speak(kit, ".beat-parts", t + 2.75);
  tl.to(view, { labels: 1, duration: 0.5 }, t + 4.1)
    // Everything rests here before the camera leaves.
    .to(view, { labels: 0, duration: 0.3 }, t + 5.05)
    .to(rig, { az: -207.5, el: 7, dist: 16.5, fit: 1, tx: 0.3, tz: -3.1, duration: 1.4, ease: calm }, t + 5.05)
    .to(rig, { behind: 1, duration: 1.2, ease: calm }, t + 5.2)
    // The weight swings once around and drives its wheels while the back faces the visitor.
    .to(rig, { wind: 2, duration: 1.8, ease: "sine.inOut" }, t + 5.2);

  // Chapter 4. The movement alone in the middle.
  const u = t + 8.2;
  tl.set(rig, { az: -222, el: 8, dist: 16.5, fit: 1, tx: 0, ty: 0, tz: -4.4, oy: -0.17, low: 0, alone: 1, sweep: 0.05 }, u - 0.6)
    .to(rig, { az: -204, dist: 14.8, duration: 2.5, ease: "sine.inOut" }, u)
    .to(rig, { wind: 3, duration: 2.8, ease: "sine.inOut" }, u);

  // It opens along the same axis: what came last at the bench comes off first.
  const o = u + 3;
  speak(kit, ".beat-open", o - 0.05);
  tl.to(rig, { layers: 1, duration: 1.5, ease: "sine.inOut" }, o + 0.05)
    .to(rig, { az: -231, el: 12, dist: 20.5, fit: 0.95, ty: 0.1, tz: -7.1, oy: -0.2, low: -0.02, sweep: 0.16, duration: 1.6, ease: calm }, o - 0.35)
    .to(rig, { wind: 4, duration: 2.5, ease: "sine.inOut" }, o + 0.3)
    .to(view, { layerLabels: 1, duration: 0.4 }, o + 1.35)
    .to(view, { layerLabels: 0, duration: 0.25 }, o + 2.45)
    .to(rig, { layers: 0, duration: 0.95, ease: "sine.inOut" }, o + 2.65);
}
