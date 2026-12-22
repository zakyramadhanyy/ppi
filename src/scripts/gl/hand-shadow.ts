import { DirectionalLight, Mesh, PlaneGeometry, ShadowMaterial, Vector3 } from "three";
import type { Object3D } from "three";

/** Farthest the light moves sideways, in cm: lower light would draw the shadow off the dial. */
const LEAN = 4;

/**
 * The hands cast a real shadow on the dial. The studio light is an environment, which casts none,
 * and the dial is metal, which shows none: a dark light and a shadow-only sheet add just that.
 */
export class HandShadow {
  private readonly light = new DirectionalLight(0xffffff, 0);
  private readonly sheet: Mesh<PlaneGeometry, ShadowMaterial>;
  private readonly from = new Vector3(-1.5, 2.6, 5);
  private readonly lamp = new Vector3();

  constructor(private readonly root: Object3D, dial: Object3D, hands: Object3D[], depth: number) {
    this.sheet = new Mesh(new PlaneGeometry(2.7, 2.7), new ShadowMaterial({ color: 0x05070f, transparent: true, depthWrite: false }));
    // Quantized meshes carry a scale; undo it so the sheet is measured in cm.
    this.sheet.scale.setScalar(1).divide(dial.scale);
    this.sheet.position.z = (depth - dial.position.z) / dial.scale.z;
    this.sheet.receiveShadow = true;
    this.sheet.renderOrder = 1;
    dial.add(this.sheet);
    for (const hand of hands) hand.traverse((o) => (o.castShadow = true));

    const { light } = this;
    light.castShadow = true;
    light.position.copy(this.from);
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.radius = 3;
    light.shadow.autoUpdate = false;
    const view = light.shadow.camera;
    view.left = view.bottom = -1.7;
    view.right = view.top = 1.7;
    view.near = 3;
    view.far = 9;
    root.add(light, light.target);
  }

  /** Leans the light towards the lamp, given in world space. From behind the dial it has no say. */
  aim(lamp: Vector3, strength: number) {
    const to = this.root.worldToLocal(this.lamp.copy(lamp));
    const share = strength * 0.8 * Math.min(1, Math.max(0, to.z - 0.4));
    if (share > 0) to.multiplyScalar(this.from.z / to.z).clampScalar(-LEAN, LEAN).setZ(this.from.z);
    this.light.position.copy(this.from).lerp(to, share);
  }

  /** The shadow leaves as soon as the parts separate or the watch turns into a drawing. */
  update(apart: number, drawn: number) {
    const strength = Math.max(0, 1 - apart * 12) * (drawn > 0 ? 0 : 1);
    this.sheet.visible = strength > 0 && this.root.visible;
    this.sheet.material.opacity = strength * 0.5;
    this.light.shadow.needsUpdate = this.sheet.visible;
  }

  dispose() {
    this.sheet.geometry.dispose();
    this.sheet.material.dispose();
    this.light.dispose();
  }
}
