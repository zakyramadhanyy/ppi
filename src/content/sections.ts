/** Words of the sections below the film. Scenes and header live in watch.ts. Moments are screens on the master timeline. */
import type { SceneId } from "./watch";

/** Address of a moment of the film, from any page. Without the film it still lands on the right scene. */
export const moment = (scene: SceneId, at: number) => `/?at=${at}#${scene}`;

interface Moment {
  scene: SceneId;
  at: number;
}

/** Home, from the first screen to the end of chapter 1. Figures are counted on the model or fixed by the calendar. */
export const hero = {
  title: "5840P-001",
  line: "Perpetual calendar. Skeleton.",
  alt: "Close view of the blue dial, with the moon, month and day dials",
} as const;

export const highlights = {
  title: "One watch, every part in view.",
  /** Nine tiles in rows of two, two, two and three. `mood` pictures are in public/photos, `product` ones in public/product. */
  tiles: [
    { id: "dial", photo: "product", title: "A dial that reads itself", scene: "dial", at: 4.8 },
    { id: "today", title: "Today", scene: "dial", at: 7.2 },
    { id: "calendar", photo: "mood", title: "A whole month in one turn", scene: "dial", at: 6.3 },
    { id: "movement", photo: "product", title: "It opens, layer by layer", scene: "movement", at: 22.7 },
    { id: "case", photo: "mood", title: "Eight sides around one opening", scene: "case", at: 15 },
    { id: "strap", photo: "mood", title: "Round the wrist, and closed", scene: "wrist", at: 38.1 },
    { id: "moon", photo: "mood", title: "The moon, as it stands tonight", scene: "dial", at: 7.2 },
    { id: "time", title: "Your time", scene: "dial", at: 10.9 },
    { id: "rotor", photo: "product", title: "A rotor that swings", scene: "movement", at: 31 },
  ],
} as const;

export const dialChapter = {
  time: {
    label: "Local time", title: "It runs on your time.",
    text: "The hands race ahead, then settle on the clock you carry.",
    figures: [{ value: "12:1", label: "Turns of the minute hand to the hour hand" }, { value: "24", label: "Hours on a small dial of its own" }, { value: null, label: "On your clock now" }],
  },
  calendar: {
    label: "Calendar", title: "One month, in passing.",
    text: "The date goes round once, the moon through every phase, and both stop at today.",
    figures: [{ value: "31", label: "Dates around the ring" }, { value: "29.5", label: "Days from new moon to new moon" }, { value: "4", label: "Years for the leap year hand to go round" }],
  },
  films: [
    { id: "moon", photo: { src: "/photos/moon-phases.webp", width: 2400, height: 469 }, label: "Moon phase", title: "The same moon as outside.", text: "Its phase is worked out from the places of the sun and the moon at this moment.", alt: "Seven phases of the moon in a row, from crescent to full and back" },
    { id: "relief", folder: "videos", label: "Relief", title: "Every edge has its shadow.", text: "One lamp crosses the dial. Markers, hands and rings answer in turn.", alt: "Light passing over the dial, the case and the movement of the watch" },
  ],
  halves: [
    { id: "leap", photo: "/photos/leap-year.webp", label: "Leap year", title: "The slowest hand of all.", text: "It shares the month’s small dial, points at the leap year, and needs four years to go round.", alt: "The watch from the front, with month and leap year on the small dial at the right" },
    { id: "hours", photo: "/photos/day-night.webp", label: "Day and night", title: "Twenty-four hours, one small hand.", text: "It goes round once a day, so morning and evening never look alike.", alt: "The watch lying on its side, with the small 24-hour dial at the top" },
  ],
  whole: { label: "Light", title: "Move, and the light follows.", text: "The lamp above the dial goes where your cursor goes, or where you tilt your phone." },
} as const;

/** Chapters 2 to 5. Figures are counted on the model; "reconstruction" marks what no photograph shows. */
export const caseChapter = {
  turn: {
    label: "All the way round", title: "One shape, from every side.",
    text: "Eight straight edges around one opening, and nothing that asks for attention.",
    figures: [{ value: "8", label: "Straight edges around the dial" }, { value: "2", label: "Finishes: brushed and polished" }, { value: "1", label: "Crown, on the right" }],
  },
  film: { id: "edge", label: "Bezel", title: "The light breaks where the shape does.", text: "Brushed on top, polished on the edge, so one lamp draws every line.", alt: "Light passing over the bezel" },
  tabs: {
    title: "Look closer.",
    items: [
      { id: "case-bezel", photo: "look-bezel", name: "Bezel", text: "Brushed strokes all run one way, right up to the polished edge." },
      { id: "case-side", photo: "look-side", name: "Side", text: "The flank steps in twice before it meets the strap." },
      { id: "case-lug", photo: "look-lug", name: "Lug", text: "One block at each end holds the strap in the middle of the case." },
      { id: "case-back", name: "Caseback", text: "A frame with a window, so the movement can be seen at work." },
    ],
  },
} as const;

export const movementChapter = {
  /** The title stands on both sides of the watch, two words left and two right. */
  title: [["Beauty,", "the"], ["beneath", "surface."]],
  name: "Beauty, beneath the surface.",
  parts: { label: "One axis", title: "It comes apart in seven.", text: "Crystal, bezel, hands, dial, movement, case and caseback leave along one line." },
  film: { id: "swing", label: "Rotor", title: "Your scroll winds it.", text: "The weight swings as you move down the page, and its wheels follow through their teeth.", alt: "The rotor swinging over the movement" },
  cards: [
    { id: "gears", big: "12:1", title: "Teeth that add up", text: "Sixteen teeth drive forty-eight, then fourteen drive fifty-six: twelve turns of the minute hand for one of the hour hand." },
    { id: "front", big: "", title: "The side nobody sees", text: "Under the dial lie the wheels of the hands and the calendar. No photograph shows it whole, so this side is our own reconstruction." },
  ],
} as const;

export const layersChapter = {
  title: ["Last on,", "first off."],
  open: { label: "Layer by layer", title: "The movement opens too.", text: "Rotor, bridges, balance and wheels lift away until only the main plate is left." },
} as const;

export const strapChapter = {
  close: { label: "Strap and buckle", title: "Round the wrist, and closed.", text: "Both halves bend, the tail slides home, and the bar comes down." },
} as const;

export const kinds = {
  label: "What there is to see",
  text: "Four things make this watch: a dial to read, a case to hold it, a movement to drive it, and a strap to keep it close.",
  link: { label: "See it all from the start", scene: "opening", at: 0 },
  cards: [
    { id: "dial", title: "Dial", text: "Hours, calendar and moon, read in one look.", scene: "dial", at: 4.8 },
    { id: "case", title: "Case", text: "Eight straight edges around one opening.", scene: "case", at: 15 },
    { id: "movement", title: "Movement", text: "Wheels, bridges and a rotor that swings.", scene: "movement", at: 22.7 },
    { id: "strap", title: "Strap", text: "Two halves of cloth and one buckle.", scene: "wrist", at: 38.1 },
  ],
} as const satisfies { cards: readonly (Moment & Record<string, unknown>)[]; [k: string]: unknown };

/** Every part as a card of its own, each leading to its moment of the film. */
export const partCards = {
  /** false = hidden from Home at the owner's request; true brings the row back. */
  show: false as boolean,
  title: "Twelve parts, one watch.",
  previous: "Previous parts",
  next: "Next parts",
  link: "See it in 3D",
  items: [
    { id: "case", name: "Case", text: "Holds everything, and the strap.", scene: "case", at: 15 },
    { id: "bezel", name: "Bezel", text: "Eight edges around the crystal.", scene: "movement", at: 22.7 },
    { id: "dial", name: "Dial", text: "Hours, calendar and moon.", scene: "dial", at: 4.8 },
    { id: "hands", name: "Hands", text: "They follow your own clock.", scene: "dial", at: 10.9 },
    { id: "movement", name: "Movement", text: "All the wheels, on one plate.", scene: "movement", at: 24.2 },
    { id: "rotor", name: "Rotor", text: "Half a disc, free to swing.", scene: "movement", at: 31 },
    { id: "bridge", name: "Bridges", text: "They keep the wheels in place.", scene: "movement", at: 31 },
    { id: "balance", name: "Balance", text: "It swings, the rest keeps its beat.", scene: "movement", at: 31 },
    { id: "train", name: "Wheel train", text: "Each wheel turns the next.", scene: "movement", at: 31 },
    { id: "caseback", name: "Caseback", text: "A window onto the movement.", scene: "movement", at: 22.7 },
    { id: "strap", name: "Strap", text: "Two halves of woven cloth.", scene: "wrist", at: 38.1 },
    { id: "buckle", name: "Buckle", text: "One bar, and it stays shut.", scene: "wrist", at: 39.9 },
  ],
} as const;

export const invite = {
  label: "World time",
  lines: ["Wherever you are,", "it keeps your time."],
  day: "Day",
  night: "Night",
  cities: [
    { name: "New York", zone: "America/New_York" }, { name: "London", zone: "Europe/London" }, { name: "Dubai", zone: "Asia/Dubai" },
    { name: "Jakarta", zone: "Asia/Jakarta" }, { name: "Tokyo", zone: "Asia/Tokyo" },
  ],
} as const;
