import { scenes } from "../../content/watch";
import { whole } from "../state";
import { calm, letters, rise, type Kit } from "./kit";

/** The window opens to the full screen: the watch comes apart, turns its back, opens its movement, and becomes a drawing. */
export function movement(kit: Kit) {
  const { tl, rig, view, find } = kit;
  const t = scenes[3]!.start;
  /** The drawing starts here, after the movement has closed again. */
  const u = t + 8.25;
  const panel = find("[data-scene=movement] .copy");

  tl.set(rig, { yaw: 0, pivot: 0, ...whole(21, 1.25, 1.18), az: -20, el: 6, ox: 0.13, env: 0.72, sweep: 0, drawn: 0 }, t - 0.45)
    .to(view, { full: 1, duration: 0.8, ease: calm }, t - 0.4)
    .to(view, { slides: 0, duration: 0.5 }, t - 0.05)
    .to(rig, { watch: 1, duration: 0.4 }, t - 0.05)
    .to(view, { frameFade: 0, glass: 0, duration: 0.3 }, t + 0.2)
    .to(view, { glowX: 100, glowY: 20, duration: 1.2 }, t);

  tl.fromTo(panel, { xPercent: -100, visibility: "visible" }, { xPercent: 0, duration: 0.6, ease: "power3.out" }, t + 0.2);
  rise(kit, find("[data-scene=movement] .label"), t + 0.6, u + 0.35);
  letters(kit, find("[data-scene=movement] .lead"), t + 0.6, u + 0.25, 0.5);
  letters(kit, find("[data-scene=movement] .rest"), t + 0.8, u + 0.3, 0.6);

  tl.to(rig, { strap: 1, duration: 1, ease: "power2.in" }, t + 0.3)
    .to(rig, { ...whole(19.5, 1.25, 1.18), az: -38, el: 11.4, tz: 0.2, ty: -0.2, duration: 1.7, ease: calm }, t + 0.4)
    .to(rig, { apart: 1, duration: 1.4, ease: calm }, t + 0.7)
    .to(view, { labels: 1, duration: 0.6 }, t + 1.7)
    // Everything rests here before the camera leaves.
    .to(view, { labels: 0, duration: 0.35 }, t + 2.75)
    .to(rig, { az: -207.5, el: 6.5, dist: 14.4, fit: 1.25, tx: 0.3, tz: -3.1, duration: 1.7, ease: calm }, t + 2.75)
    .to(rig, { behind: 1, duration: 1.4, ease: calm }, t + 2.95)
    // The weight swings once around and drives its wheels while the back faces the visitor.
    .to(rig, { wind: 2, duration: 1.9, ease: "sine.inOut" }, t + 2.95)
    .to(rig, { sweep: 0.16, duration: 1.5, ease: "sine.inOut" }, t + 3.3);

  // Then the movement itself opens along the same axis: what came last at the bench comes off first.
  const o = t + 4.6;
  tl.to(rig, { layers: 1, duration: 1.5, ease: "sine.inOut" }, o)
    .to(rig, { az: -231, el: 12, dist: 15.6, fit: 1.05, tx: 0, ty: 0.1, tz: -7.1, duration: 1.6, ease: calm }, o - 0.1)
    .to(rig, { wind: 3, duration: 2.5, ease: "sine.inOut" }, o + 0.3)
    .to(view, { layerLabels: 1, duration: 0.5 }, o + 1.25)
    .to(view, { layerLabels: 0, duration: 0.3 }, o + 2.35)
    .to(rig, { layers: 0, duration: 1.1, ease: "sine.inOut" }, o + 2.45)
    .to(rig, { az: -207.5, el: 6.5, dist: 14.4, tx: 0.3, ty: -0.2, tz: -3.1, fit: 1.25, duration: 0.8, ease: calm }, o + 2.8);

  // Metal gives way to its own drawing, and the parts come home as lines.
  tl.to(view, { guides: 1, duration: 0.6 }, u)
    .to(rig, { drawn: 1, duration: 0.8, ease: "sine.inOut" }, u)
    .to(panel, { xPercent: -100, duration: 0.5, ease: "power2.in" }, u + 0.55)
    .to(rig, { apart: 0, duration: 0.9, ease: calm }, u + 0.45)
    .to(rig, { strap: 0, duration: 0.7, ease: "power2.out" }, u + 0.7)
    .to(rig, { az: -360, el: 0, ...whole(19), tx: 0, ty: 0, tz: 0, ox: 0, duration: 1.15, ease: calm }, u + 0.35);
}
