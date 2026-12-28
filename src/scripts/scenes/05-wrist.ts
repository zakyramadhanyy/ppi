import { scenes } from "../../content/watch";
import { whole } from "../state";
import { calm, rise, type Kit } from "./kit";

/** Cloth closes over the screen and parts on one glowing word. In a bright room the strap goes round and locks. */
export function wrist(kit: Kit) {
  const { tl, rig, view, find } = kit;
  const t = scenes[4]!.start;
  const word = find("[data-scene=wrist] .rest");
  tl.to(rig, { cover: 1, duration: 0.55, ease: "power2.in" }, t)
    .set(rig, { drawn: 0, watch: 0, wrap: 0, slide: 0, clasp: 0, ...OPEN, env: 0.95, key: 0, sweep: 0 }, t + 0.58)
    .set(view, { guides: 0, glowX: 0, glowY: 100 }, t + 0.58)
    .set(word, { visibility: "visible" }, t + 0.58)
    .to(rig, { part: 1, duration: 1.2, ease: "power1.inOut" }, t + 0.85)
    .fromTo(view, { wristGlow: 0 }, { wristGlow: 1, duration: 0.5 }, t + 1.35);
  rise(kit, find("[data-scene=wrist] .lead"), t + 1.5, t + 2.95);
  tl.to(view, { light: 1, duration: 0.5, ease: "power1.inOut" }, t + 2.05)
    .to(view, { wristGlow: 0, duration: 0.35 }, t + 2.05)
    .fromTo(rig, { oy: -1.15 }, { oy: 0, duration: 1, ease: "power3.out", immediateRender: false }, t + 2.1)
    .to(rig, { watch: 1, duration: 0.05 }, t + 2.1)
    .to(view, { wristY: -120, duration: 0.8, ease: "power2.in" }, t + 3.3)
    .set(word, { visibility: "hidden" }, t + 4.11)
    // Both halves go round a wrist that is not there, the tail slides home, and the bar comes down.
    .to(rig, { wrap: 1, duration: 1.6, ease: "sine.inOut" }, t + 3.3)
    .to(rig, { ...LOOP, duration: 1.5, ease: "sine.inOut" }, t + 3.35)
    // Comes closer late, so the long tail stays in the picture while it swings round.
    .to(rig, { dist: LOOP_AT.dist, duration: 1.5, ease: "power3.in" }, t + 3.35)
    .to(rig, { ty: -4.4, duration: 0.75, ease: "sine.inOut" }, t + 3.35)
    .to(rig, { ty: -0.6, duration: 0.75, ease: "sine.inOut" }, t + 4.1)
    .to(rig, { ...BUCKLE, duration: 0.95, ease: "sine.inOut" }, t + 4.85)
    .to(rig, { slide: 1, duration: 0.8, ease: calm }, t + 4.85)
    .to(rig, { clasp: 1, duration: 0.35, ease: "power2.in" }, t + 5.6)
    // Closed. The camera comes round to the back, ready for the last scene.
    .to(rig, { az: 196, el: 3, ...whole(17.5, 0.8), tz: -3, ty: -0.5, tx: 0, duration: 0.75, ease: "sine.inOut" }, t + 5.95);
}

/** The whole length of the open strap, from the side. */
const OPEN = { az: 62, el: 0, roll: 90, dist: 46, fov: 20, tx: 0, ty: 0, tz: -1, fit: 0.75 };
const LOOP_AT = whole(29, 0.7, 1.18);
/** The wide loop, whole, with the tail waiting below the buckle. */
const LOOP = { az: 116, el: 3, roll: 0, tz: -3.4, fit: LOOP_AT.fit };
/** The buckle, close enough to see the tail go in and the bar come down. */
const BUCKLE = { az: 134, el: 5, dist: 15.5, tz: -4, ty: -0.4, fit: 0.8 };
