const DAY = 86_400_000;
const RAD = Math.PI / 180;
/** Longest look back, in days: one lunation, plus the step that is under way. */
const BACK = 32;

/** The moon returns to the same phase after this many days. */
export const LUNATION = 29.530588853;

/** Angle between sun and moon as seen from the earth, in turns: 0 new, 0.25 first quarter, 0.5 full. */
export function moonPhase(time: number) {
  // Leading terms of the lunar theory (Meeus, Astronomical Algorithms, ch. 48): right to about an hour.
  const t = (time / DAY + 2440587.5 - 2451545) / 36525;
  const d = (297.8501921 + 445267.1114034 * t) * RAD;
  const sun = (357.5291092 + 35999.0502909 * t) * RAD;
  const moon = (134.9633964 + 477198.8675055 * t) * RAD;
  const lag = 6.289 * Math.sin(moon) - 2.1 * Math.sin(sun) + 1.274 * Math.sin(2 * d - moon)
    + 0.658 * Math.sin(2 * d) + 0.214 * Math.sin(2 * moon) + 0.11 * Math.sin(d);
  const turns = (d / RAD + lag) / 360;
  return turns - Math.floor(turns);
}

/**
 * What the calendar shows, `days` before today. Hands rest on whole days and step between them,
 * as a calendar does at midnight; the moon moves all the time. All angles are clockwise turns from twelve.
 */
export class Almanac {
  weekday = 0;
  date = 0;
  month = 0;
  leap = 0;
  moon = 0;
  /** The day the hands are nearest to. */
  readonly shown = new Date();
  private today = "";
  /** One row per day, oldest first, counted on without wrapping so a hand never runs back. */
  private readonly rows = Array.from({ length: BACK + 2 }, () => ({ weekday: 0, date: 0, month: 0, leap: 0 }));
  private first = 0;

  update(now: Date, days: number) {
    const key = now.toDateString();
    if (key !== this.today) this.fill(now, key);
    const x = Math.min(Math.max(BACK - days, 0), BACK);
    const from = Math.floor(x);
    const f = x - from;
    const step = f * f * (3 - 2 * f);
    const a = this.rows[from]!;
    const b = this.rows[from + 1]!;
    this.weekday = a.weekday + (b.weekday - a.weekday) * step;
    this.date = a.date + (b.date - a.date) * step;
    this.month = a.month + (b.month - a.month) * step;
    this.leap = a.leap + (b.leap - a.leap) * step;
    this.moon = moonPhase(now.getTime() - days * DAY);
    const index = from + (f > 0.5 ? 1 : 0);
    if (index !== this.first) {
      this.first = index;
      this.shown.setTime(now.getTime());
      this.shown.setDate(now.getDate() + index - BACK);
    }
  }

  private fill(now: Date, key: string) {
    this.today = key;
    this.first = -1;
    // Noon keeps clear of the hour that summer time adds or removes.
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - BACK, 12);
    let previous = { weekday: 0, date: 0, month: 0, leap: 0 };
    for (const row of this.rows) {
      const m = day.getMonth();
      row.weekday = after(day.getDay() / 7, previous.weekday);
      row.date = after(day.getDate() / 31, previous.date);
      row.month = after(m / 12, previous.month);
      // Four fields from twelve onwards: first, second, third and leap year. The hand creeps with the months.
      row.leap = after((((day.getFullYear() + 3) % 4) + (m + 0.5) / 12) / 4, previous.leap);
      previous = row;
      day.setDate(day.getDate() + 1);
    }
  }
}

/** The next time a hand reaches `turn`, never before `previous`. */
const after = (turn: number, previous: number) => turn + Math.ceil(previous - turn - 1e-9);
