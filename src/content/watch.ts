/** Single source for every word and specification shown on the page. */

export type SceneId = "opening" | "dial" | "case" | "movement" | "wrist" | "closing";

export interface Scene {
  id: SceneId;
  label: string;
  /** The line is set in two pieces so the layout can place them apart. */
  lead: string;
  /** Set in italic. */
  rest: string;
  /** At most one supporting sentence, 16 words or fewer. */
  support?: string;
  /** Position on the master timeline, in screens of scroll. */
  start: number;
  /** Where the navigation lands: the calm moment of the scene. */
  rest_at: number;
  alt: string;
}

export interface Specification {
  label: string;
  /** null means TODO(spec): the owner has not supplied it, so it is not rendered. */
  value: string | null;
}

export const watch = {
  brand: "BRAND",
  model: "MODEL",
  /** The maker's name on the 3D dial. A registered trademark: turn off before publishing without permission. */
  signature: true,
  description: "One watch, in six scenes.",
  scroll: "Scroll",
  action: "Enquire",
  /** There is no backend yet, so the button says so instead of pretending. */
  actionNote: "Preview only",
  turn: "Turn the watch",
  /** Shown on phones that ask before a page may feel how they are held. */
  tilt: "Tilt for light",
} as const;

/** Total length of the master timeline, in screens. */
export const SCREENS = 39;

export const scenes: readonly Scene[] = [
  { id: "opening", label: "Origin", lead: "Made to", rest: "outlast the moment.", support: "One watch, seen slowly, from the outside in.", start: 0, rest_at: 0, alt: "The watch from the front" },
  { id: "dial", label: "Dial", lead: "Every hour,", rest: "in its place.", support: "Day, date, month and moon, each with room to breathe.", start: 4.8, rest_at: 6.2, alt: "The blue dial, close" },
  { id: "case", label: "Case", lead: "Shaped by", rest: "restraint.", support: "Straight edges, brushed surfaces, and nothing that asks for attention.", start: 12, rest_at: 14.6, alt: "The case, turned to the side" },
  { id: "movement", label: "Movement", lead: "Beauty,", rest: "beneath the surface.", support: "Every wheel has a task, and none asks to be seen.", start: 19.6, rest_at: 21.9, alt: "The watch taken apart along one axis" },
  { id: "wrist", label: "Strap", lead: "At ease", rest: "on the wrist.", support: "The strap goes round, the buckle closes, and the watch stays.", start: 29.3, rest_at: 31.3, alt: "The strap and buckle" },
  { id: "closing", label: "Invitation", lead: "Yours,", rest: "in time.", support: "Turn it slowly, from the dial to the movement.", start: 36, rest_at: 39, alt: "The complete watch" },
];

/** Labels of the exploded view, front to back. */
export const parts = [
  { node: "crystal", label: "Crystal" },
  { node: "bezel", label: "Bezel" },
  { node: "hands", label: "Hands" },
  { node: "dial", label: "Dial" },
  { node: "movement", label: "Movement" },
  { node: "case", label: "Case" },
  { node: "caseback", label: "Caseback" },
] as const;

/** Labels of the opened movement, in the order the layers come off. */
export const layers = [
  { node: "rotor", label: "Rotor" },
  { node: "bridge", label: "Bridges" },
  { node: "balance", label: "Balance" },
  { node: "train", label: "Wheel train" },
  { node: "plate", label: "Main plate" },
] as const;

/** Names of the moon's phases, from one new moon to the next. */
export const moonPhases = [
  "New moon", "Waxing crescent", "First quarter", "Waxing gibbous",
  "Full moon", "Waning gibbous", "Last quarter", "Waning crescent",
] as const;

/** Close views shown in the moving frame. */
export const details = [
  { file: "bezel", alt: "Brushed bezel" },
  { file: "crown", alt: "Crown" },
  { file: "moon", alt: "Moon phase" },
  { file: "weave", alt: "Woven strap" },
  { file: "buckle", alt: "Buckle" },
  { file: "movement", alt: "Movement" },
] as const;

/** Views offered in the closing scene, with the turn they need in degrees. */
export const views = [
  { label: "Dial", turn: 0 },
  { label: "Case", turn: -90 },
  { label: "Movement", turn: -180 },
] as const;

// TODO(spec): values must come from the owner, never from an estimate.
export const specifications: readonly Specification[] = [
  { label: "Diameter", value: null },
  { label: "Thickness", value: null },
  { label: "Material", value: null },
  { label: "Movement", value: null },
];
