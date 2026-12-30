/** The visitor's own time and date, wherever Home shows them. Works without the 3D watch. */
import { moonPhases } from "../content/watch";
import { moonPhase } from "./almanac";

export function startToday() {
  const clocks = [...document.querySelectorAll<HTMLElement>(".clock, [data-now]")];
  const readouts = Object.fromEntries([...document.querySelectorAll<HTMLElement>("[data-read]")].map((el) => [el.dataset.read, el]));
  const shape = document.querySelector<SVGPathElement>(".readouts path")!;
  const tell = () => {
    const now = new Date();
    const text = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    for (const el of clocks) {
      el.textContent = text;
      el.setAttribute("datetime", text);
    }
    readToday(now, readouts, shape);
    setTimeout(tell, 60_000 - (Date.now() % 60_000) + 20);
  };
  tell();
}

/** Today, in its tile: words, numbers and the lit part of the moon. */
function readToday(now: Date, out: Record<string, HTMLElement>, shape: SVGPathElement) {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", options).format(now);
  const turn = moonPhase(now.getTime());
  out.day!.textContent = part({ weekday: "long" });
  out.date!.textContent = part({ day: "numeric" });
  out.month!.textContent = part({ month: "long" });
  out.moon!.textContent = moonPhases[phaseIndex(turn)]!;
  // Half a disc on the lit side, closed by the terminator: an ellipse seen from the edge.
  const waxing = turn < 0.5;
  const bulge = Math.cos(turn * 2 * Math.PI) * 10;
  const side = waxing ? 1 : 0;
  shape.setAttribute("d", `M0-10A10 10 0 0 ${side} 0 10A${Math.abs(bulge).toFixed(2)} 10 0 0 ${bulge > 0 ? 1 - side : side} 0-10`);
}

/** The four named moments last about a day each; the shapes between them fill the rest. */
export function phaseIndex(turn: number) {
  const quarter = Math.round(turn * 4);
  if (Math.abs(turn * 4 - quarter) < 0.07) return (quarter % 4) * 2;
  return Math.floor(turn * 4) * 2 + 1;
}
