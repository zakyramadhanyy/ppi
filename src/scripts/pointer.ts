/**
 * Where the visitor holds the light. A cursor carries it, or the lean of a phone. Touch is left out:
 * a finger is there to scroll, and lifts off again. Without either `strength` stays 0 and the light is exactly as choreographed.
 */
export class Pointer {
  /** Position on the screen, -1 to 1, right and up. */
  x = 0;
  y = 0;
  strength = 0;
  private toX = 0;
  private toY = 0;
  private present = false;
  private cursorAt = -Infinity;
  private readonly events = new AbortController();

  constructor() {
    const { signal } = this.events;
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      this.cursorAt = e.timeStamp;
      this.move((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
    }, { signal, passive: true });
    document.documentElement.addEventListener("pointerleave", (e) => {
      if (e.pointerType !== "touch") this.present = false;
    }, { signal });
    window.addEventListener("blur", () => (this.present = false), { signal });
  }

  /** Lean of a phone, on the same scale. While a cursor moves, it has the last word. */
  lean(x: number, y: number) {
    if (performance.now() - this.cursorAt > 3000) this.move(x, y);
  }

  private move(x: number, y: number) {
    this.toX = x;
    this.toY = y;
    // The light comes on where it is held, instead of flying in from the middle.
    if (this.strength < 0.01) [this.x, this.y] = [x, y];
    this.present = true;
  }

  tick(delta: number) {
    const follow = 1 - Math.exp(-delta * 7);
    this.x += (this.toX - this.x) * follow;
    this.y += (this.toY - this.y) * follow;
    this.strength += ((this.present ? 1 : 0) - this.strength) * (1 - Math.exp(-delta * 3));
    if (!this.present && this.strength < 0.001) this.strength = 0;
  }

  dispose() {
    this.events.abort();
  }
}
