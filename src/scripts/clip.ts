/**
 * A short film drawn on a canvas. The video element itself never enters the page: with a 25 fps video in it,
 * Chrome holds the whole page at 30 fps, scrolling included, even after the video has gone.
 */
export class Clip {
  readonly film = document.createElement("video");
  private readonly brush: CanvasRenderingContext2D;
  private shown = -1;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.brush = canvas.getContext("2d", { alpha: false })!;
    canvas.style.opacity = "0"; // the still picture below stays until the first frame is there
    this.film.muted = this.film.loop = this.film.playsInline = true;
    this.film.preload = "none";
  }

  run(on: boolean) {
    if (!on) return this.film.pause();
    if (!this.film.src) this.film.src = this.canvas.dataset.clip!;
    this.film.play().catch(() => {}); // a phone saving power keeps the still picture
  }

  draw() {
    const { film } = this;
    if (film.paused || film.readyState < 2 || film.currentTime === this.shown) return;
    if (this.shown < 0) this.canvas.style.opacity = "1";
    this.shown = film.currentTime;
    this.brush.drawImage(film, 0, 0, this.canvas.width, this.canvas.height);
  }

  dispose() {
    this.film.pause();
    this.film.removeAttribute("src");
    this.film.load();
    this.canvas.style.opacity = "0";
  }
}
