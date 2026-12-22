import { calm, letters, type Kit } from "./kit";

/** Bright paper turns dark, the name becomes the header, the watch tumbles once between two words. */
export function opening(kit: Kit) {
  const { tl, rig, view, find } = kit;
  tl.to(view, { light: 0, duration: 0.9, ease: "power1.inOut" }, 0.15)
    .to(view, { mark: 1, duration: 0.9, ease: calm }, 0.05)
    .to([find(".hero-model"), find(".hint")], { opacity: 0, duration: 0.35 }, 0.05)
    .to(find(".tilt"), { autoAlpha: 0, duration: 0.35 }, 0.05)
    .to(rig, { shadow: 0, duration: 0.5 }, 0.1)
    .to(rig, { dist: 17.5, env: 0.62, key: 1, pivot: 2.4, duration: 1.2, ease: calm }, 0.1);

  letters(kit, find("[data-scene=opening] .lead"), 1, 4.1, 0.6);
  letters(kit, find("[data-scene=opening] .rest"), 1.15, 4.2, 0.7);

  tl.to(rig, { tumble: 1, duration: 3.3, ease: "sine.inOut" }, 1.25)
    .to(rig, { sweep: 0.3, duration: 3.3 }, 1.25)
    // While the dial faces away the calendar goes back a month, to run up to today in the next scene.
    .to(rig, { days: 30, duration: 0.3 }, 2.75);
}
