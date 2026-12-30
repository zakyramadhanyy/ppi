import { scenes } from "../../content/watch";
import { whole } from "../state";
import { calm, speak, type Kit } from "./kit";

/** Chapter 5. Cloth fills the screen and parts; in a bright room the strap goes round and locks. */
export function wrist(kit: Kit) {
  const { tl, rig, find } = kit;
  const t = scenes[4]!.start;
  // The two cloth halves close over the movement as the visitor scrolls; the rest changes behind them.
  tl.fromTo(rig, { cover: 0 }, { cover: 1, duration: 0.6, ease: "sine.inOut", immediateRender: false }, t - 0.95)
    .set(rig, { part: 0, apart: 0, behind: 0, strap: 0, layers: 0, alone: 0, wrap: 0, slide: 0, clasp: 0, ...OPEN, env: 0.95, key: 0, sweep: 0 }, t - 0.35)
    .to(rig, { part: 1, duration: 1.3, ease: "power1.inOut" }, t + 1.85);
  // The white title leaves before the bright room is behind it.
  tl.to(find("#wrist .held h2"), { autoAlpha: 0, duration: 0.3 }, t + 1.85);
  speak(kit, ".beat-close", t + 2.85);
  // Both halves go round a wrist that is not there, the tail slides home, and the bar comes down.
  const w = t + 3.4;
  tl.to(rig, { wrap: 1, duration: 1.6, ease: "sine.inOut" }, w)
    .to(rig, { ...LOOP, duration: 1.5, ease: "sine.inOut" }, w + 0.05)
    // Comes closer late, so the long tail stays in the picture while it swings round.
    .to(rig, { dist: LOOP_AT.dist, duration: 1.5, ease: "power3.in" }, w + 0.05)
    .to(rig, { ty: -3.4, duration: 0.75, ease: "sine.inOut" }, w + 0.05)
    .to(rig, { ty: -0.6, duration: 0.75, ease: "sine.inOut" }, w + 0.8)
    .to(rig, { ...BUCKLE, duration: 0.95, ease: "sine.inOut" }, w + 1.55)
    .to(rig, { slide: 1, duration: 0.8, ease: calm }, w + 1.55)
    .to(rig, { clasp: 1, duration: 0.35, ease: "power2.in" }, w + 2.3);
}

/** The whole length of the open strap, from the side. */
const OPEN = { az: 62, el: 0, roll: 90, dist: 50, fov: 20, tx: 0, ty: 0, tz: -1, fit: 0.75, oy: -0.16, low: 0 };
const LOOP_AT = whole(40, 0.7, 1.1);
/** The wide loop, whole, with the tail waiting below the buckle. */
const LOOP = { az: 116, el: 3, roll: 0, tz: -3.4, fit: LOOP_AT.fit, oy: -0.2 };
/** The buckle, close enough to see the tail go in and the bar come down. */
const BUCKLE = { az: 134, el: 5, dist: 31, tz: -3.6, ty: -0.4, fit: 0.75, oy: -0.21 };
