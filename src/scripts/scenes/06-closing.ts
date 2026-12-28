import { scenes } from "../../content/watch";
import { whole } from "../state";
import { calm, letters, type Kit } from "./kit";

/** Dark again. The watch faces the visitor, who may turn it. */
export function closing(kit: Kit) {
  const { tl, rig, view, find } = kit;
  const t = scenes[5]!.start;
  tl.to(view, { light: 0, duration: 0.7, ease: "power1.inOut" }, t)
    .to(rig, { az: 360, el: 3, ...whole(22.5, 1, 1.22), fov: 24, ty: 0, tz: 0, oy: -0.075, pivot: 2.2, env: 0.66, key: 1, duration: 1.7, ease: calm }, t + 0.1)
    .to(rig, { shadow: 1, duration: 0.8 }, t + 0.7)
    .to(rig, { sweep: 0.12, duration: 1.7 }, t + 0.4);
  letters(kit, find("[data-scene=closing] .lead"), t + 1.1, null, 0.6);
  letters(kit, find("[data-scene=closing] .rest"), t + 1.35, null, 0.7);
  for (const s of [".views", ".turntable"]) {
    tl.fromTo(find(s), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, t + 1.9);
  }
}
