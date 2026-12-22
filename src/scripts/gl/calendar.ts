import type { Object3D } from "three";
import type { Almanac } from "../almanac";

const TAU = Math.PI * 2;

/** Turns the small hands and the moon disc of the dial. Every part was modelled pointing at twelve. */
export class Calendar {
  readonly hands: Object3D[];
  private readonly moon: Object3D;

  constructor(dial: Object3D) {
    const piece = (name: string) => {
      const found = dial.getObjectByName(name);
      if (!found) throw new Error(`Missing part: ${name}`);
      return found;
    };
    this.hands = ["hand_day", "hand_24h", "hand_date", "hand_month", "hand_leap"].map(piece);
    this.moon = piece("moon_disc");
  }

  update(almanac: Almanac, now: Date, turns: number) {
    const [day, hours, date, month, leap] = this.hands;
    day!.rotation.z = -almanac.weekday * TAU;
    date!.rotation.z = -almanac.date * TAU;
    month!.rotation.z = -almanac.month * TAU;
    leap!.rotation.z = -almanac.leap * TAU;
    // Noon stands at the top; the hand goes round once while the hour hand goes round twice.
    const h = now.getHours() + now.getMinutes() / 60;
    hours!.rotation.z = (-(h - 12) / 24 + turns / 24) * TAU;
    // The new moon hides under the cover at twelve, the full moon stands at six.
    this.moon.rotation.z = -almanac.moon * TAU;
  }
}
