import type { Pointer } from "./pointer";

const RAD = Math.PI / 180;
/** Lean that carries the light from the middle to the edge, as the sine of the angle (about 17 degrees). */
const RANGE = 0.3;
/** Seconds in which a new way of holding the phone becomes the neutral one. */
const SETTLE = 9;
/** Resting place of the light, a little above the middle. */
const REST = 0.15;
/** Milliseconds to wait for a first reading before offering to ask for it. */
const PATIENCE = 1200;

type Asking = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<PermissionState> };

/**
 * On a phone the light behaves like the bubble in a level: it runs to the raised side, as the glint of
 * a lamp overhead would. Measured from how the visitor happens to hold the phone, not from the table.
 */
export class Tilt {
  private readonly events = new AbortController();
  private neutralX = 0;
  private neutralY = 0;
  private known = false;
  private heard = false;
  private last = 0;

  constructor(private readonly pointer: Pointer, private readonly button: HTMLButtonElement) {
    // Browsers hand out the sensor on secure pages only.
    if (!window.isSecureContext || !("DeviceOrientationEvent" in window) || !matchMedia("(pointer: coarse)").matches) return;
    this.listen();
    const ask = (DeviceOrientationEvent as Asking).requestPermission;
    if (!ask) return;
    // Some phones report at once although they could ask; an iPhone stays silent until it is asked,
    // and the question may only follow a tap. So the button appears where nothing has been heard.
    const { signal } = this.events;
    const waiting = window.setTimeout(() => (button.hidden = this.heard), PATIENCE);
    signal.addEventListener("abort", () => clearTimeout(waiting));
    button.addEventListener("click", async () => {
      const answer = await ask.call(DeviceOrientationEvent).catch(() => "denied");
      button.hidden = true;
      if (answer !== "granted" || signal.aborted) return;
      // Listeners from before the answer may stay deaf.
      window.removeEventListener("deviceorientation", this.read);
      window.addEventListener("deviceorientation", this.read, { signal });
    }, { signal });
  }

  private listen() {
    const { signal } = this.events;
    window.addEventListener("deviceorientation", this.read, { signal });
    const restart = () => (this.known = false);
    screen.orientation?.addEventListener("change", restart, { signal });
    document.addEventListener("visibilitychange", restart, { signal });
  }

  private readonly read = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta === null || gamma === null) return; // a device without the sensor reports once, empty
    if (!this.heard) this.button.hidden = this.heard = true;
    // Direction of gravity across the glass. Unlike the angles it never jumps when the phone stands upright.
    const right = Math.cos(beta * RAD) * Math.sin(gamma * RAD);
    const up = -Math.sin(beta * RAD);
    // The older value first: WebKit can count the newer one from a landscape screen, 90 when held upright.
    const turn = ((window.orientation as number | undefined) ?? screen.orientation?.angle ?? 0) * RAD;
    const x = right * Math.cos(turn) - up * Math.sin(turn);
    const y = right * Math.sin(turn) + up * Math.cos(turn);

    const now = performance.now();
    if (!this.known) [this.neutralX, this.neutralY, this.known] = [x, y, true];
    else {
      const settle = 1 - Math.exp(-Math.min(now - this.last, 200) / 1000 / SETTLE);
      this.neutralX = settled(this.neutralX, x, settle);
      this.neutralY = settled(this.neutralY, y, settle);
    }
    this.last = now;
    this.pointer.lean((this.neutralX - x) / RANGE, REST + (this.neutralY - y) / RANGE);
  };

  dispose() {
    this.events.abort();
    this.button.hidden = true;
  }
}

/** Drifts slowly towards the present lean, and is dragged along once the light has reached the edge. */
function settled(neutral: number, value: number, k: number) {
  const next = neutral + (value - neutral) * k;
  return Math.min(Math.max(next, value - RANGE), value + RANGE);
}
