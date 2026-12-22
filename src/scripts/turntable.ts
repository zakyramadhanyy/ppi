import gsap from "gsap";

/** Turning by hand in the closing scene. Vertical gestures stay with the page. */
export class Turntable {
  /** Radians added to the choreographed turn. */
  yaw = 0;
  private target = 0;
  private lastX: number | null = null;
  private readonly buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-turn]")];

  constructor(area: HTMLElement) {
    area.addEventListener("pointerdown", (e) => {
      area.setPointerCapture(e.pointerId);
      this.lastX = e.clientX;
    });
    area.addEventListener("pointermove", (e) => {
      if (this.lastX === null) return;
      this.target += ((e.clientX - this.lastX) / Math.min(window.innerWidth, 900)) * Math.PI * 1.6;
      this.lastX = e.clientX;
      this.press(null);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      area.addEventListener(type, () => (this.lastX = null));
    }
    for (const b of this.buttons) {
      b.addEventListener("click", () => {
        const goal = (Number(b.dataset.turn) * Math.PI) / 180;
        // Shortest way round from wherever the visitor left it
        this.target += gsap.utils.wrap(-Math.PI, Math.PI, goal - this.target);
        this.press(b);
      });
    }
  }

  private press(active: HTMLButtonElement | null) {
    for (const b of this.buttons) b.setAttribute("aria-pressed", String(b === active));
  }

  /** `presence` is 0 outside the closing scene, where the watch must face as choreographed. */
  tick(delta: number, presence: number) {
    if (presence === 0) {
      if (this.target !== 0) this.press(this.buttons[0]!);
      this.target = this.yaw = 0;
      return 0;
    }
    this.yaw += (this.target - this.yaw) * (1 - Math.exp(-delta * 5));
    return this.yaw * presence;
  }
}
