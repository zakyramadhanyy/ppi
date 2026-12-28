/** Words of the sections below the film. Scenes and header live in watch.ts. Moments are screens on the master timeline. */
import type { SceneId } from "./watch";

/** Address of a moment of the film, from any page. Without the film it still lands on the right scene. */
export const moment = (scene: SceneId, at: number) => `/?at=${at}#${scene}`;

interface Moment {
  scene: SceneId;
  at: number;
}

export const kinds = {
  label: "What there is to see",
  text: "Four things make this watch: a dial to read, a case to hold it, a movement to drive it, and a strap to keep it close.",
  link: { label: "See it all from the start", scene: "opening", at: 0 },
  cards: [
    { id: "dial", title: "Dial", text: "Hours, calendar and moon, read in one look.", scene: "dial", at: 8.4 },
    { id: "case", title: "Case", text: "Eight straight edges around one opening.", scene: "case", at: 14.6 },
    { id: "movement", title: "Movement", text: "Wheels, bridges and a rotor that swings.", scene: "movement", at: 21.9 },
    { id: "strap", title: "Strap", text: "Two halves of cloth and one buckle.", scene: "wrist", at: 32.8 },
  ],
} as const satisfies { cards: readonly (Moment & Record<string, unknown>)[]; [k: string]: unknown };

/** Figures below are counted on the model or fixed by the calendar; none is a specification of the watch. */
export const stories = [
  {
    id: "calendar", name: "Calendar", title: "A whole month in one turn", tag: "Dial", chips: ["Day", "Date", "Month", "Moon"],
    text: "The date goes round once, the moon through every phase, and both stop at today.",
    figures: [{ value: "31", label: "Dates around the ring" }, { value: "4 years", label: "For the leap year hand to go round" }],
    scene: "dial", at: 10.4,
  },
  {
    id: "layers", name: "Movement", title: "It opens, layer by layer", tag: "Movement", chips: ["Rotor", "Bridges", "Wheel train"],
    text: "What came last at the bench comes off first, all along one axis.",
    figures: [{ value: "5", label: "Layers, from rotor to main plate" }, { value: "12:1", label: "Turns of the minute hand to the hour hand" }],
    scene: "movement", at: 25.9,
  },
  {
    id: "strap", name: "Strap", title: "Round the wrist, and closed", tag: "Strap", chips: ["Cloth", "Buckle"],
    text: "Both halves bend, the tail slides home, and the bar comes down.",
    figures: [{ value: "2", label: "Halves that meet at the buckle" }, { value: "1", label: "Bar that locks them" }],
    scene: "wrist", at: 33.6,
  },
] as const;
export const storyCursor = "Watch it move";

export const words = { line: "Piece by piece", pictures: ["bezel", "moon", "crown", "weave", "movement", "buckle"] } as const;

export const about = {
  label: "How it was made",
  text: [
    "This watch was not filmed. It was built.",
    "Every part was measured from photographs and modelled one at a time, so each can be lifted off and put back.",
    "The wheels turn through their own teeth. The hands follow your clock.",
    "What no photograph shows is our own reconstruction.",
  ],
  link: { label: "Look inside", scene: "movement", at: 21.9 },
} as const;

export const grid = {
  title: "Parts and layers",
  cells: [
    { id: "case", label: "Case", scene: "movement", at: 21.9 }, { id: "bezel", label: "Bezel", scene: "movement", at: 21.9 },
    { id: "dial", label: "Dial", scene: "movement", at: 21.9 }, { id: "hands", label: "Hands", scene: "movement", at: 21.9 },
    { id: "movement", label: "Movement", scene: "movement", at: 21.9 }, { id: "caseback", label: "Caseback", scene: "movement", at: 21.9 },
    { id: "rotor", label: "Rotor", scene: "movement", at: 25.9 }, { id: "bridge", label: "Bridges", scene: "movement", at: 25.9 },
    { id: "balance", label: "Balance", scene: "movement", at: 25.9 }, { id: "train", label: "Wheel train", scene: "movement", at: 25.9 },
    { id: "strap", label: "Strap", scene: "wrist", at: 32.8 }, { id: "buckle", label: "Buckle", scene: "wrist", at: 34.9 },
  ],
} as const;

export const closeups = {
  title: "Look closer",
  previous: "Previous detail",
  next: "Next detail",
  link: "See it in 3D",
  items: [
    { file: "bezel", name: "Bezel", place: "Around the crystal", text: "Brushed on top, polished on the edge, so the light breaks where the shape does.", facts: [["Shape", "Eight sides"], ["Finish", "Brushed"], ["Moves", "Never"]], at: 16.9 },
    { file: "crown", name: "Crown", place: "On the right of the case", text: "The one part made to be touched, and the only round thing on the outside.", facts: [["Shape", "Round"], ["Finish", "Fluted"], ["Moves", "By hand"]], at: 17.35 },
    { file: "moon", name: "Moon phase", place: "Lower dial", text: "The disc turns with the real moon and shows tonight’s phase.", facts: [["Shape", "One disc"], ["Finish", "Night blue"], ["Moves", "With the moon"]], at: 17.77 },
    { file: "weave", name: "Woven strap", place: "Both sides of the case", text: "Cloth woven thread over thread, with a pale seam along each edge.", facts: [["Shape", "Two halves"], ["Finish", "Woven"], ["Moves", "Round the wrist"]], at: 18.19 },
    { file: "buckle", name: "Buckle", place: "Inside of the wrist", text: "The tail goes through, the bar comes down, and it stays there.", facts: [["Shape", "Frame and bar"], ["Finish", "Polished"], ["Moves", "Twice a day"]], at: 18.61 },
    { file: "movement", name: "Movement", place: "Behind the dial", text: "Bridges cut into ribs, with the wheels in plain view between them.", facts: [["Shape", "Open"], ["Finish", "Circular grain"], ["Moves", "All the time"]], at: 19.03 },
  ],
} as const;

export const notes = {
  title: "Notes",
  close: "Close",
  read: "Read",
  items: [
    { id: "calendar", image: "/stills/dial.webp", tag: "Dial", title: "Four hands that count the days",
      summary: "Day, date, month and leap year each keep their own pace.",
      text: ["Four small hands share the calendar of this dial. The first needs a week to go round, the second a month, the third a year. The slowest points at the leap year and needs four years.",
        "They are set from your own device, so the dial shows today. Scroll through the dial scene and a month passes: each hand rests on a day, then steps to the next, as a calendar does at midnight."] },
    { id: "moon", image: "/details/moon.webp", tag: "Moon", title: "What the moon is doing tonight",
      summary: "From one new moon to the next takes about 29 and a half days.",
      text: ["From one new moon to the next takes about 29 and a half days. The disc under the dial turns once in that time, and the opening shows as much of the moon as the sky does.",
        "It is not a loop. The phase is worked out from the places of the sun and the moon at this moment."] },
    { id: "rotor", image: "/details/movement.webp", tag: "Movement", title: "Why the rotor swings",
      summary: "Half a disc, heavy on one side, and free to turn.",
      text: ["The rotor is half a disc on a bearing: heavy on one side, and free to turn. On a wrist it swings with every movement, and its wheels wind the spring.",
        "Here your scrolling takes the place of the wrist. The rotor turns, and the wheels behind it follow through their teeth."] },
    { id: "making", image: "/details/bezel.webp", tag: "Making", title: "From photographs to metal",
      summary: "The model is written in code, one part at a time.",
      text: ["The model is written in code, from sizes measured on photographs. Every part has its own axis, so the watch can come apart and close again exactly as it was.",
        "Some places no photograph shows, such as the floor beneath the rotor. Those are our own reconstruction."] },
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
