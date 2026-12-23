/** Lowers the pixel ratio, then the shadows, when frames run late. The story never changes. */
export class Quality {
  pixelRatio: number;
  shadowSize: number;
  onChange: () => void = () => {};
  private readonly floor: number;
  private slow = 0;
  private samples = 0;

  constructor() {
    const phone = matchMedia("(pointer: coarse)").matches;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
    this.shadowSize = phone ? 1024 : 2048;
    this.floor = Math.min(1, this.pixelRatio);
  }

  sample(deltaMs: number) {
    if (deltaMs > 250) return; // the tab was asleep
    this.samples++;
    if (deltaMs > 24) this.slow++;
    if (this.samples < 90) return;
    if (this.slow > 45 && (this.pixelRatio > this.floor || this.shadowSize > 512)) {
      if (this.pixelRatio > this.floor) this.pixelRatio = Math.max(this.floor, this.pixelRatio - 0.25);
      else this.shadowSize /= 2;
      this.onChange();
    }
    this.samples = this.slow = 0;
  }
}
