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
  /** null means the owner has not supplied it: the page shows TODO(spec). */
  value: string | null;
}

export const watch = {
  brand: "Aurelle",
  model: "MODEL",
  /** The maker's name on the 3D dial. A registered trademark: turn off before publishing without permission. */
  signature: true,
  description: "One watch, in six scenes.",
  menu: "Menu",
  close: "Close",
  turn: "Turn the watch",
  /** Shown on phones that ask before a page may feel how they are held. */
  tilt: "Tilt for light",
} as const;

/** Total length of the master timeline, in screens. */
export const SCREENS = 46;

export const scenes: readonly Scene[] = [
  { id: "opening", label: "Origin", lead: "Made to", rest: "outlast the moment.", start: 0, rest_at: 0, alt: "The watch from the front" },
  { id: "dial", label: "Dial", lead: "Every hour,", rest: "in its place.", start: 2, rest_at: 3, alt: "The blue dial, close" },
  { id: "case", label: "Case", lead: "Shaped by", rest: "restraint.", start: 12.2, rest_at: 15, alt: "The case, turned to the side" },
  { id: "movement", label: "Movement", lead: "Beauty,", rest: "beneath the surface.", start: 18, rest_at: 22.7, alt: "The watch taken apart along one axis" },
  { id: "wrist", label: "Strap", lead: "At ease", rest: "on the wrist.", start: 34, rest_at: 38.1, alt: "The strap and buckle" },
  { id: "closing", label: "Invitation", lead: "Yours,", rest: "in time.", support: "Turn it slowly, from the dial to the movement.", start: 43, rest_at: 46, alt: "The complete watch" },
];

/** Chapters of the film, listed in the footer. `at` is where a click lands, in screens of the film. */
export const chapters: readonly { label: string; scene: SceneId; at: number }[] = [
  { label: "The dial", scene: "dial", at: 3 },
  { label: "The case", scene: "case", at: 12.25 },
  { label: "The movement", scene: "movement", at: 19.3 },
  { label: "Layer by layer", scene: "movement", at: 27.5 },
  { label: "The strap", scene: "wrist", at: 35.1 },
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

/** Views offered in the closing scene, with the turn they need in degrees. */
export const views = [
  { label: "Dial", turn: 0 },
  { label: "Case", turn: -90 },
  { label: "Movement", turn: -180 },
] as const;

export const specWords = {
  title: "Specifications",
  note: "Marked rows wait for the maker’s own figures. The others can be read or counted on the 3D model.",
};

// DUMMY figures, made up at the owner's request: diameter, thickness, material, water resistance, caliber,
// power reserve, frequency and strap width. Replace them with the maker's figures before publishing.
// The rest is seen on the model.
export const specGroups: readonly { id: string; name: string; rows: readonly Specification[] }[] = [
  { id: "case", name: "Case", rows: [
    { label: "Diameter", value: "40 mm" },
    { label: "Thickness", value: "10 mm" },
    { label: "Material", value: "White gold" },
    { label: "Water resistance", value: "30 m" },
    { label: "Shape", value: "Eight straight edges around the dial" },
    { label: "Finish", value: "Brushed and polished" },
    { label: "Caseback", value: "A frame with a window" },
  ] },
  { id: "dial", name: "Dial", rows: [
    { label: "Color", value: "Blue" },
    { label: "Time", value: "Hours, minutes, and a small 24-hour dial" },
    { label: "Calendar", value: "Day, date, month and leap year" },
    { label: "Moon", value: "Phase on a turning disc" },
  ] },
  { id: "movement", name: "Movement", rows: [
    { label: "Caliber", value: "PPC 01" },
    { label: "Power reserve", value: "48 hours" },
    { label: "Frequency", value: "4 Hz" },
    { label: "Rotor", value: "Half a disc, seen through the caseback" },
  ] },
  { id: "strap", name: "Strap", rows: [
    { label: "Width", value: "21 mm" },
    { label: "Material", value: "Woven cloth with a pale seam" },
    { label: "Buckle", value: "Frame with one bar" },
  ] },
];
