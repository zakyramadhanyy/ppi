import { details, scenes } from "../../content/watch";
import { whole } from "../state";
import { calm, rise, type Kit } from "./kit";

/** Lines build a frame, one giant line passes behind the turning watch, the frame becomes a window. */
export function theCase(kit: Kit) {
  const { tl, rig, view, find } = kit;
  const t = scenes[2]!.start;
  tl.to(rig, { ...whole(19.5), az: 0, el: 0, tx: 0, ty: 0, tz: 0, pivot: 2.2, env: 0.62, duration: 1.1, ease: calm }, t)
    .fromTo(view, { circle: 0 }, { circle: 1, duration: 0.8, ease: calm }, t + 0.7)
    .to(view, { frameDraw: 1, duration: 0.8, ease: calm }, t + 0.9)
    .to(rig, { yaw: 360, duration: 3.1, ease: "sine.inOut" }, t + 1)
    // The wall behind the watch is bright now, so the watch throws a shadow on it.
    .to(rig, { shadow: 1, duration: 0.7 }, t + 0.7)
    .to(rig, { wind: 1, duration: 3.4, ease: "sine.inOut" }, t + 1)
    .to(view, { wordX: 0, duration: 1.5, ease: "power3.out" }, t + 1.2);
  rise(kit, find("[data-scene=case] .lead"), t + 0.9, t + 6.7);

  // One sweep of light while the word lights up behind the glass
  tl.to(rig, { sweep: 1.42, duration: 1.7, ease: "sine.inOut" }, t + 2.5)
    .to(view, { wordGlow: 1, duration: 0.6 }, t + 2.7)
    .to(view, { circle: 0, duration: 0.5 }, t + 2.8)
    .to(view, { glass: 1, duration: 0.5 }, t + 2.8)
    .to(view, { frameW: 0.624, frameH: 0.8, duration: 0.9, ease: calm }, t + 2.8)
    .to(view, { measure: 1, duration: 0.6, ease: calm }, t + 3.4)
    .to(view, { measure: 0, duration: 0.3 }, t + 4.2)
    .to(view, { wordGlow: 0, duration: 0.4 }, t + 4.1)
    .to(view, { wordS: 0, duration: 0.8, ease: calm }, t + 4.2);

  // The window: each close view arrives, rests, and moves on
  tl.to(view, { slides: 1, duration: 0.5, ease: "power1.inOut" }, t + 4.35).to(rig, { watch: 0, shadow: 0, duration: 0.4 }, t + 4.45);
  const step = 0.42;
  for (let i = 1; i < details.length; i++) {
    tl.to(view, { index: i, duration: step * 0.72, ease: calm }, t + 5 + (i - 1) * step);
  }
  tl.to(view, { wordFade: 0, duration: 0.3 }, t + 6.8);
}
