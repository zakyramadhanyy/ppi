import { scenes } from "../../content/watch";
import { calm, speak, type Kit } from "./kit";

/** Chapter 2. The light comes up (backdrop.ts), and the case alone turns once in the bright room. */
export function theCase(kit: Kit) {
  const { tl, rig, view } = kit;
  const t = scenes[2]!.start;
  tl.set(rig, { strap: 1, dist: 24, fit: 0.75, az: -8, el: 13, tx: 0, ty: 0, tz: -0.1, oy: -0.95, low: 0.04, env: 0.72, key: 0.8, sweep: 0.05 }, t + 0.1)
    .to(rig, { watch: 1, duration: 0.05 }, t + 1.15)
    .to(rig, { oy: -0.235, duration: 1, ease: "power3.out" }, t + 1.2);
  speak(kit, ".beat-turn", t + 1.55);
  tl.to(view, { measure: 1, duration: 0.45, ease: calm }, t + 1.95)
    .to(view, { measure: 0, duration: 0.25 }, t + 2.65)
    .to(rig, { yaw: 360, duration: 2.1, ease: "sine.inOut" }, t + 2.55)
    .to(rig, { wind: 1, duration: 2.1, ease: "sine.inOut" }, t + 2.55)
    // One sweep of light while it turns
    .to(rig, { sweep: 1.05, duration: 2.6, ease: "sine.inOut" }, t + 2);
}
