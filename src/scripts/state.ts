/**
 * Room around the watch where it is seen whole: the camera stands this much further back on a wide screen.
 * A tall screen keeps the distance it had (2.4 is the most that `place` in gl/stage.ts backs away there).
 */
const ROOM = 1.32;
export const whole = (dist: number, fit = 1, room = ROOM) => ({
  dist: dist * room,
  fit: ((1 + 1.4 * fit) / room - 1) / 1.4,
});

/**
 * Every value the scroll can change. Scenes tween these plain numbers on one master timeline;
 * the stage and the interface read them once per frame. No property belongs to two animations.
 */
export const rig = {
  // Camera, spherical around a target (cm, degrees)
  dist: whole(20).dist, az: 0, el: 0, fov: 24,
  tx: 0, ty: 0, tz: 0,
  /** Tilt of the camera in degrees, on wide screens only: a long strap lies along the long side. */
  roll: 0,
  /** Shift of the picture, as a fraction of the viewport. */
  ox: 0.21, oy: 0.01,
  /** The same shift, on tall screens only, where the title stands above the watch. */
  low: -0.41,
  /** How strongly the camera backs away on narrow screens. */
  fit: whole(20).fit,
  // Watch
  yaw: 0, tumble: 0, lean: 0, pivot: 0,
  apart: 0, behind: 0, strap: 0,
  /** Movement: 0 = closed, 1 = its own layers apart. */
  layers: 0,
  /** 1 = the movement alone, without the watch around it. */
  alone: 0,
  /** Strap: 0 = both ends lie open, 1 = bent round; then the tail slides in, then the bar closes. */
  wrap: 1, slide: 1, clasp: 1,
  /** Whole turns left before the hands reach local time. */
  turns: 12,
  /** How many days before today the calendar stands. */
  days: 0,
  /** Position of the winding weight, in turns. */
  wind: 0,
  /** 0 = metal, 1 = line drawing. */
  drawn: 0,
  // Light
  env: 1, sweep: 0, key: 0, shadow: 1,
  watch: 1,
  // Cloth curtain
  cover: 0, part: 0,
};

export const view = {
  /** The construction lines of the first screen. */
  light: 1,
  measure: 0, labels: 0, layerLabels: 0,
};

export type Rig = typeof rig;
export type View = typeof view;
