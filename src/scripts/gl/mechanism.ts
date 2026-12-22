import type { Object3D } from "three";

const TAU = Math.PI * 2;
/** How the wheel train runs, in radians per second. Slower than it looks, faster than a real one. */
const TRAIN = 0.6;
const BEAT = 1.25; // balance swings per second
const SWING = 1.9; // radians to each side

/** The layers of the movement as they come off, seen from behind, and how far each one travels in cm. */
const LAYERS = { rotor: -5.8, bridge: -4.2, balance: -3, train: -1.8 } as const;
/** They leave one after the other. */
const WAIT: Record<keyof typeof LAYERS, number> = { rotor: 0.12, bridge: 0.26, balance: 0.38, train: 0.5 };
export type Layer = keyof typeof LAYERS;

/** The wheels between bridge and plate leave together; those under the dial stay with the plate. */
function layerOf({ name, userData }: Object3D): Layer | undefined {
  if (name === "rotor" || name === "bridge" || name === "balance") return name;
  // Only the node on the axis carries a drive; the meshes below it have similar names.
  if (userData.drive && userData.drive !== "minute" && !name.startsWith("gear_front_")) return "train";
}

type Drive = "rotor" | "train" | "balance" | "minute";

/** Turns the wheels. Ratios come with the model, so meshing teeth stay meshed. */
export class Mechanism {
  private readonly wheels: { node: Object3D; drive: Drive; rate: number }[] = [];

  private readonly angles: Record<Drive, number> = { rotor: 0, train: 0, balance: 0, minute: 0 };

  private readonly layers: { node: Object3D; home: number; layer: Layer }[] = [];

  constructor(movement: Object3D) {
    movement.traverse((node) => {
      const layer = layerOf(node);
      if (layer) this.layers.push({ node, home: node.position.z, layer });
      const { drive, rate } = node.userData as { drive?: Drive; rate?: number };
      if (drive && rate !== undefined) this.wheels.push({ node, drive, rate });
    });
  }

  /** `open` is 0 for the closed movement and 1 for all layers apart. */
  spread(open: number) {
    for (const { node, home, layer } of this.layers) node.position.z = home + Mechanism.way(layer, open);
  }

  /** How far a layer has travelled along the axis. */
  static way(layer: Layer, open: number) {
    const k = Math.min(1, Math.max(0, open * 1.5 - WAIT[layer]));
    return LAYERS[layer] * k * k * (3 - 2 * k);
  }

  /** `wind` is the rotor position in turns, `minute` the angle of the minute hand; the rest follows the clock. */
  update(wind: number, minute: number, now: Date) {
    const seconds = (now.getTime() % 86_400_000) / 1000;
    // The weight never hangs perfectly still
    const { angles } = this;
    angles.rotor = wind * TAU + Math.sin(seconds * 0.7) * 0.07;
    angles.train = seconds * TRAIN;
    angles.balance = Math.sin(seconds * BEAT * TAU) * SWING;
    angles.minute = minute;
    for (const { node, drive, rate } of this.wheels) {
      node.rotation.z = rate * angles[drive];
    }
  }
}
