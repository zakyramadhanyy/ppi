import {
  Box3, BufferGeometry, Color, EdgesGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Plane, Quaternion, Texture, Vector3,
} from "three";
import type { Camera, WebGLRenderer } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { watch as content } from "../../content/watch";
import type { Almanac } from "../almanac";
import type { Rig } from "../state";
import { Calendar } from "./calendar";
import { finish } from "./finish";
import { Mechanism, type Layer } from "./mechanism";
import { signature } from "./signature";
import { StudioShadow } from "./studio-shadow";
import { Strap, type StrapData } from "./strap";

const NAMES = [
  "crystal", "bezel", "hand_hour", "hand_minute", "indices", "dial", "movement", "case", "crown", "caseback",
  "strap_top", "strap_bottom", "buckle", "buckle_bar",
] as const;
type PartName = (typeof NAMES)[number];

/** Offsets along the watch axis: seen from the front, then seen from behind. */
const APART: Record<PartName, readonly [front: number, behind: number]> = {
  crystal: [4.6, 5], bezel: [3.1, 3.6], hand_hour: [1.8, 2.3], hand_minute: [2.05, 2.55],
  indices: [0.85, 1.6], dial: [0.55, 1.4], movement: [0.15, -4.2], case: [-2.1, 0], crown: [-2.1, 0],
  caseback: [-3.9, -4.2], strap_top: [0, 0], strap_bottom: [0, 0], buckle: [0, 0], buckle_bar: [0, 0],
};

const STRAP: Partial<Record<PartName, number>> = { strap_top: 1, strap_bottom: -1, buckle: 1, buckle_bar: 1 };
const TAU = Math.PI * 2;

export interface Cloth {
  map: Texture;
  normalMap: Texture;
}

export class Watch {
  readonly root = new Group();
  readonly cloth: Cloth;
  readonly lineMaterial: LineMaterial;
  private readonly body = new Group();
  private readonly parts = new Map<PartName, Object3D>();
  private readonly home = new Map<PartName, Vector3>();
  private readonly solidPlane = new Plane(new Vector3(0, -1, 0), 100);
  private readonly linePlane = new Plane(new Vector3(0, 1, 0), 100);
  private readonly edges: LineSegments2[] = [];
  private readonly mechanism: Mechanism;
  private readonly calendar: Calendar;
  private layers = 0;
  private readonly strap: Strap;
  private readonly centre = new Vector3();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly turned = new Quaternion();
  private pending: { mesh: Mesh; angle: number }[] = [];

  private constructor(model: Object3D) {
    finish(model);
    this.root.add(this.body);
    this.body.add(model);
    const piece = (name: PartName) => {
      const found = model.getObjectByName(name);
      if (!found) throw new Error(`Missing part: ${name}`);
      return found;
    };
    if (content.signature) signature(piece("dial"));
    this.strap = new Strap(model.userData.strap as StrapData, {
      top: piece("strap_top"), bottom: piece("strap_bottom"), buckle: piece("buckle"), bar: piece("buckle_bar"),
    });
    let cloth: Cloth | undefined;
    for (const name of NAMES) {
      const part = piece(name);
      this.parts.set(name, part);
      this.home.set(name, part.position.clone());
      part.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const material = o.material as MeshStandardMaterial;
        material.clippingPlanes = [this.solidPlane];
        if (material.map) material.map.anisotropy = 8;
        if (material.name === "anyaman" && material.map && material.normalMap) {
          cloth = { map: material.map, normalMap: material.normalMap };
        }
        // Stitches and folded buckle plates are too dense to read as a drawing.
        // Of the movement only the flat faces are drawn: one clean contour per bridge and wheel.
        const dense = material.name === "benang" || (name === "movement" && !DRAWN.has(material.name));
        const mirrored = o.name.startsWith("gear_front_"); // the same wheel again, on the dial side
        if (!dense && !mirrored) this.pending.push({ mesh: o, angle: name.startsWith("strap") ? 50 : 32 });
      });
    }
    if (!cloth) throw new Error("Missing strap material");
    const part = (name: PartName) => this.parts.get(name)!;
    this.mechanism = new Mechanism(part("movement"));
    this.calendar = new Calendar(part("dial"));
    this.cloth = cloth;
    this.lineMaterial = new LineMaterial({ color: new Color("#bcd0f2"), linewidth: 1, transparent: true, opacity: 0.75 });
    this.lineMaterial.clippingPlanes = [this.linePlane];
    this.lineMaterial.clipping = true;
  }

  static async load(url: string, onProgress: (ratio: number) => void): Promise<Watch> {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(url, (e) => onProgress(e.total ? e.loaded / e.total : 0));
    const model = gltf.scene.getObjectByName("watch");
    if (!model) throw new Error("Missing node: watch");
    return new Watch(model);
  }

  /** Builds one outline per call so no single frame has to pay for all of them. */
  buildNextOutline(): boolean {
    const next = this.pending.pop();
    if (!next) return false;
    const source = next.mesh.geometry as BufferGeometry;
    const edges = new EdgesGeometry(source, next.angle);
    if (edges.attributes.position!.count > 1) {
      const geometry = new LineSegmentsGeometry().fromEdgesGeometry(edges);
      const line = new LineSegments2(geometry, this.lineMaterial);
      line.visible = false;
      line.frustumCulled = false;
      next.mesh.add(line);
      this.edges.push(line);
    }
    edges.dispose();
    return this.pending.length > 0;
  }

  update(rig: Rig, userYaw: number, now: Date, almanac: Almanac) {
    this.root.rotation.set(rig.lean, (rig.yaw * Math.PI) / 180 + userYaw, 0, "YXZ");
    // The tumble turns around a diagonal, like a coin rolled between two fingers.
    this.body.quaternion.setFromAxisAngle(TUMBLE_AXIS, rig.tumble * TAU);
    const model = this.body.children[0]!;
    model.position.z = rig.pivot;

    const leaving = Math.min(1, rig.layers * 1.9);
    const clear = leaving ** 2;
    for (const name of NAMES) {
      const part = this.parts.get(name)!;
      const home = this.home.get(name)!;
      const [front, behind] = APART[name];
      part.position.z = home.z + rig.apart * (front + (behind - front) * rig.behind);
      // While the movement opens, the rest of the watch clears the stage: the back upwards, the front along the axis.
      if (name === "caseback") {
        // Off the movement first, then up and away.
        part.position.z -= 1.7 * Math.min(1, leaving * 3.5);
        part.position.y = home.y + 11 * Math.max(0, (leaving - 0.22) / 0.78) ** 2;
      }
      else if (name !== "movement") part.position.z += 20 * clear;
      const side = STRAP[name];
      if (side !== undefined) {
        part.position.y = home.y + side * rig.strap * 11;
        part.visible = rig.strap < 0.995 && rig.alone < 0.5;
      } else if (name !== "movement") {
        part.visible = rig.alone < 0.5;
      }
    }

    this.strap.update(rig);

    const minutes = now.getMinutes() + (now.getSeconds() + now.getMilliseconds() / 1000) / 60;
    const hours = (now.getHours() % 12) + minutes / 60;
    this.parts.get("hand_minute")!.rotation.z = -(minutes / 60) * TAU + rig.turns * TAU;
    this.parts.get("hand_hour")!.rotation.z = -(hours / 12) * TAU + (rig.turns / 12) * TAU;

    this.calendar.update(almanac, now, rig.turns);

    this.mechanism.spread(rig.layers);
    this.layers = rig.layers;
    // Turning the watch swings the weight, as gravity would.
    this.mechanism.update(rig.wind + userYaw / TAU / 2, this.parts.get("hand_minute")!.rotation.z, now);

    // One horizontal plane divides metal from drawing.
    const level = 5.2 - rig.drawn * 10.4;
    this.solidPlane.constant = rig.drawn <= 0 ? 100 : level;
    this.linePlane.constant = rig.drawn <= 0 ? -100 : -level;
    const drawing = rig.drawn > 0;
    for (const line of this.edges) line.visible = drawing;
  }

  /** Direction the dial faces, in world space. */
  facing(out: Vector3) {
    this.body.updateWorldMatrix(true, false);
    return out.set(0, 0, 1).transformDirection(this.body.matrixWorld);
  }

  /** Middle of the dial, or of the movement when seen from behind, in world space. */
  face(out: Vector3, behind: boolean) {
    return this.project(out.set(0, 0, behind ? -0.4 : DIAL_FACE), "movement");
  }

  studioShadow(size: number) {
    return new StudioShadow(this.root, this.parts.get("movement")!, size);
  }

  /** The shadows follow the pose of the watch and fall away from the lamp. */
  shade(studio: StudioShadow, rig: Rig, camera: Camera, behind: boolean, lamp: Vector3, strength: number) {
    this.project(this.centre.set(0, 0, 0));
    this.body.matrixWorld.decompose(this.spot, this.turned, this.size);
    studio.update(rig, camera, this.centre, this.turned, behind, this.parts.get("hand_minute")!.rotation.z, lamp, strength);
  }

  /** World position of a point given in watch coordinates; `part` follows the exploded offset. */
  project(target: Vector3, part?: PartName, layer?: Layer) {
    if (layer) target.z += Mechanism.way(layer, this.layers);
    if (part) target.z += this.parts.get(part)!.position.z - this.home.get(part)!.z;
    target.z += this.body.children[0]!.position.z;
    return target.applyMatrix4(this.body.matrixWorld);
  }

  async compile(renderer: WebGLRenderer, compile: () => Promise<unknown>) {
    this.root.traverse((o) => {
      if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) {
        for (const t of [o.material.map, o.material.normalMap, o.material.roughnessMap, o.material.emissiveMap]) {
          if (t) renderer.initTexture(t);
        }
      }
    });
    await compile();
  }

  bounds() {
    return new Box3().setFromObject(this.root);
  }

  dispose() {
    this.strap.dispose();
    this.root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      const m = o.material as MeshStandardMaterial;
      for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap]) t?.dispose();
      m.dispose();
    });
  }
}

/** Height of the face of the dial, just above the subdials, in cm. */
const DIAL_FACE = 0.358;
const DRAWN = new Set(["lit_mesin_belakang_roda", "mesin_baja", "mesin_baja_gelap", "mesin_kuningan", "mesin_balans"]);
const TUMBLE_AXIS = new Vector3(0.86, 0.5, 0.1).normalize();
