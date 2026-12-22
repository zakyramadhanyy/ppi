import { Vector3 } from "three";
import { layers as layerList, parts as partList } from "../../content/watch";
import type { View } from "../state";
import type { Stage } from "./stage";

const NS = "http://www.w3.org/2000/svg";
const OCTAGON = [[1.197, 1.878], [1.889, 1.187], [1.889, -1.187], [1.197, -1.878], [-1.197, -1.878], [-1.889, -1.187], [-1.889, 1.187], [-1.197, 1.878]] as const;
type Part = Parameters<Stage["locate"]>[1];
type Layer = Parameters<Stage["locate"]>[2];
interface Anchor { part: Part; layer?: Layer; x: number; y: number; z: number }
type Label = Anchor & { el: HTMLElement };

/** Where each leader line touches its part, on the watch, in cm. */
const ANCHOR: Record<(typeof partList)[number]["node"] | (typeof layerList)[number]["node"], Anchor> = {
  crystal: { part: "crystal", x: 0, y: 1.37, z: 0.49 },
  bezel: { part: "bezel", x: 0, y: 1.87, z: 0.4 },
  hands: { part: "hand_minute", x: 0, y: 0, z: 0.46 },
  dial: { part: "dial", x: 0, y: 1.24, z: 0.33 },
  movement: { part: "movement", x: 0, y: 1.32, z: -0.25 },
  case: { part: "case", x: 0, y: 2.2, z: 0 },
  caseback: { part: "caseback", x: 0, y: 1.68, z: -0.45 },
  rotor: { part: "movement", layer: "rotor", x: -0.63, y: 0.3, z: -0.45 },
  bridge: { part: "movement", layer: "bridge", x: 0, y: 1.24, z: -0.4 },
  balance: { part: "movement", layer: "balance", x: -0.03, y: -0.59, z: -0.37 },
  train: { part: "movement", layer: "train", x: 0.57, y: 1.04, z: -0.35 },
  plate: { part: "movement", x: 0.6, y: 1.3, z: -0.27 },
};

/** Technical lines. Each one marks an axis, a measure or a part, and follows the watch on screen. */
export class Lines {
  private readonly svg = document.querySelector<SVGSVGElement>("svg.drawing")!;
  private readonly p = new Vector3();
  private readonly q = new Vector3();
  private readonly hero = this.group();
  private readonly outer = this.add("path", this.hero, { pathLength: "1", "stroke-dasharray": "1" });
  private readonly octagon = this.add("path", this.hero, { pathLength: "1", "stroke-dasharray": "1" });
  private readonly hours = this.add("path", this.hero);
  private readonly inner = this.add("path", this.hero, { "stroke-dasharray": "3 3" });
  private readonly axes = this.add("path", this.hero, { "stroke-dasharray": "3 3" });
  private readonly frame = this.add("path", this.svg, { "stroke-dasharray": "3 3" });
  private readonly circle = this.add("path", this.svg, { "stroke-dasharray": "3 3" });
  private readonly marks = this.add("path", this.svg);
  private readonly dot = this.add("circle", this.svg, { r: "3.5", fill: "currentColor", stroke: "none" });
  private readonly measure = this.add("path", this.svg);
  private readonly axis = this.add("path", this.svg, { "stroke-dasharray": "3 3" });
  private readonly leaders = this.add("path", this.svg);
  private readonly guides = this.add("path", this.svg, { "stroke-dasharray": "3 3" });
  private readonly labels = partList.map(label);
  private readonly layerLabels = layerList.map(label);

  constructor(private readonly stage: Stage | null) {
    this.hero.style.stroke = "var(--bordeaux)";
  }

  private group() {
    return this.svg.appendChild(document.createElementNS(NS, "g"));
  }

  private add<K extends "path" | "circle">(tag: K, parent: SVGElement, attrs: Record<string, string> = {}) {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]!);
    return parent.appendChild(el);
  }

  /** The drawing the watch grows out of. `draw` follows the loading progress. */
  drawHero(cx: number, cy: number, cm: number, draw: number, fade: number) {
    this.hero.style.opacity = String(fade);
    if (fade <= 0.001) return;
    const r = 3.05 * cm;
    this.outer.setAttribute("d", arc(cx, cy, r, 1));
    this.outer.setAttribute("stroke-dashoffset", String(1 - draw));
    this.inner.setAttribute("d", arc(cx, cy, 2.72 * cm, 1));
    this.inner.style.opacity = String(0.5 * draw);
    this.octagon.setAttribute("d", `M${OCTAGON.map(([x, y]) => `${cx + x * cm} ${cy - y * cm}`).join("L")}Z`);
    this.octagon.setAttribute("stroke-dashoffset", String(1 - draw));
    let d = "";
    for (let i = 0; i < Math.round(12 * draw); i++) {
      const a = (i * Math.PI) / 6;
      const s = Math.sin(a);
      const c = Math.cos(a);
      const inner = i % 3 === 0 ? 2.72 : 2.86;
      d += `M${cx + s * inner * cm} ${cy - c * inner * cm}L${cx + s * r} ${cy - c * r}`;
    }
    this.hours.setAttribute("d", d);
    const reach = draw * Math.max(this.width, this.height);
    this.axes.setAttribute("d", `M${cx - reach} ${cy}H${cx + reach}M${cx} ${cy - reach}V${cy + reach}`);
    this.axes.style.opacity = "0.4";
  }

  private get width() {
    return window.innerWidth;
  }

  private get height() {
    return window.innerHeight;
  }

  /** The frame starts from its four corners, as short strokes that meet. */
  drawFrame(view: View, w: number, h: number) {
    const cx = this.width / 2;
    const cy = this.height / 2;
    const k = view.frameDraw;
    const fade = view.frameFade * Math.min(1, k * 4);
    show(this.frame, fade * 0.75);
    show(this.circle, view.circle * view.frameFade * 0.6);
    show(this.marks, view.circle * view.frameFade);
    show(this.dot, view.frameFade * Math.min(1, view.circle * 3 + (k > 0 ? 1 : 0)));
    if (k > 0) {
      const x = w / 2;
      const y = h / 2;
      this.frame.setAttribute("d",
        `M${cx - x} ${cy - y}h${w * k}M${cx + x} ${cy - y}v${h * k}M${cx + x} ${cy + y}h${-w * k}M${cx - x} ${cy + y}v${-h * k}`);
    }
    const r = Math.min(w, h) * 0.47;
    if (view.circle > 0) {
      this.circle.setAttribute("d", arc(cx, cy, r, view.circle));
      const m = r * 0.05;
      this.marks.setAttribute("d", `M${cx} ${cy - r}v${m}M${cx} ${cy + r}v${-m}M${cx - r} ${cy}h${m}M${cx + r} ${cy}h${-m}`);
    }
    this.dot.setAttribute("cx", String(cx + w / 2 - 18));
    this.dot.setAttribute("cy", String(cy - h / 2 + 18));
  }

  private at(x: number, y: number, z: number, part?: Part) {
    return this.stage!.locate(this.p.set(x, y, z), part);
  }

  private segment(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const a = this.at(x0, y0, z0);
    const start = `M${a.x} ${a.y}`;
    const b = this.at(x1, y1, z1);
    return `${start}L${b.x} ${b.y}`;
  }

  /** Lines tied to the watch itself. */
  drawWatch(view: View, apart: number, behind: number) {
    if (!this.stage) return;
    show(this.measure, Math.min(1, view.measure * 2));
    if (view.measure > 0) {
      const k = view.measure;
      const x = 2.19;
      const y = 2.45;
      this.measure.setAttribute("d",
        this.segment(-x * k, 2.95, 0, x * k, 2.95, 0) + this.segment(-x * k, 2.86, 0, -x * k, 3.04, 0) + this.segment(x * k, 2.86, 0, x * k, 3.04, 0) +
        this.segment(-2.6, -y * k, 0, -2.6, y * k, 0) + this.segment(-2.69, -y * k, 0, -2.51, -y * k, 0) + this.segment(-2.69, y * k, 0, -2.51, y * k, 0));
    }

    const axis = apart * (1 - behind) * 0.5 * (1 - view.guides);
    show(this.axis, axis);
    if (axis > 0) this.axis.setAttribute("d", this.segment(0, 0, 6 * apart, 0, 0, -5.4 * apart));

    // Two sets of labels take turns: the parts of the watch, then the layers of its movement.
    const layered = view.layerLabels > 0;
    const amount = layered ? view.layerLabels : view.labels;
    show(this.leaders, amount * 0.8);
    this.hush(layered ? this.labels : this.layerLabels);
    if (amount > 0) this.point(layered ? this.layerLabels : this.labels, amount);
    else this.hush(this.labels);

    show(this.guides, view.guides * 0.35);
    if (view.guides > 0) {
      const a = this.at(-2.16, 2.46, 0);
      const x0 = a.x;
      const y0 = a.y;
      const b = this.at(2.19, -2.46, 0);
      const c = this.stage.locate(this.q.set(0, 0, 0));
      const w = this.width * view.guides;
      const h = this.height * view.guides;
      this.guides.setAttribute("d", `M0 ${y0}H${w}M${this.width} ${b.y}H${this.width - w}M${x0} 0V${h}M${b.x} ${this.height}V${this.height - h}M0 ${c.y}H${w}M${c.x} 0V${h}`);
    }
  }

  private hush(labels: Label[]) {
    for (const l of labels) if (l.el.style.opacity !== "0") l.el.style.opacity = "0";
  }

  /** One thin line from every name down to its part. */
  private point(labels: Label[], amount: number) {
    const narrow = this.width < this.height;
    let d = "";
    for (let i = 0; i < labels.length; i++) {
      const { el, part, layer, x, y, z } = labels[i]!;
      const a = this.stage!.locate(this.p.set(x, y, z), part, layer);
      const top = this.height * (narrow ? 0.16 + (i % 3) * 0.035 : 0.135);
      // A small ring sits on the part itself, so the line never seems to point at a neighbour.
      d += `M${a.x - 2.5} ${a.y}a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M${a.x} ${a.y - 2.5}V${a.y - 2.5 + (top + 12.5 - a.y) * amount}`;
      el.style.transform = `translate(${a.x}px, ${top}px) translate(-50%, -60%)`;
      el.style.opacity = String(Math.max(0, amount * 2 - 1));
    }
    this.leaders.setAttribute("d", d);
  }
}

function label({ node }: { node: keyof typeof ANCHOR }): Label {
  return { ...ANCHOR[node], el: document.querySelector<HTMLElement>(`[data-part="${node}"]`)! };
}

function show(el: SVGElement, opacity: number) {
  el.style.opacity = opacity.toFixed(3);
  el.style.visibility = opacity > 0.002 ? "visible" : "hidden";
}

/** Circle from twelve o'clock, drawn up to `ratio` of a full turn. */
function arc(cx: number, cy: number, r: number, ratio: number) {
  const a = Math.min(ratio, 0.9999) * Math.PI * 2;
  return `M${cx} ${cy - r}A${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${cx + Math.sin(a) * r} ${cy - Math.cos(a) * r}`;
}
