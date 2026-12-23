import {
  CanvasTexture, DirectionalLight, EquirectangularReflectionMapping, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry,
  PMREMGenerator, PointLight, Scene, SRGBColorSpace, Vector3,
} from "three";
import type { Camera, Texture, WebGLRenderer } from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import type { Pointer } from "../pointer";
import type { Rig } from "../state";
import type { StudioShadow } from "./studio-shadow";
import type { Watch } from "./watch";

/** How far the reflections slide with the cursor, in radians. */
const SWING = 0.3;
const TILT = 0.22;
/** Height of the lamp, as a part of the camera distance, and its strength on the watch below. */
const HEIGHT = 0.24;
const BRIGHT = 1.6;

/** Studio light: one environment for the metal, one key light that casts the shadows, a quiet rim, and the lamp in the visitor's hand. */
export class Lighting {
  private readonly rim = new DirectionalLight("#f1ece6", 0);
  /** Always in the scene, dark or not: adding a light later would compile every material again. */
  readonly lamp = new PointLight("#ffe8da", 0);
  private readonly ray = new Vector3();
  private readonly normal = new Vector3();
  private readonly face = new Vector3();
  readonly shadow: Mesh<PlaneGeometry, MeshBasicMaterial>;

  private constructor(private readonly scene: Scene, private readonly environment: Texture, private readonly studio: StudioShadow) {
    scene.environment = environment;
    this.rim.position.set(7, -3, -6);
    this.shadow = new Mesh(
      new PlaneGeometry(16, 20),
      new MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false }),
    );
    this.shadow.position.set(1.5, -1.7, -6.2);
    this.shadow.renderOrder = -1;
    scene.add(studio.light, studio.light.target, this.rim, this.lamp, this.shadow);
  }

  static async load(renderer: WebGLRenderer, scene: Scene, url: string, watch: Promise<Watch>, shadowSize: number) {
    const hdr = await new HDRLoader().loadAsync(url);
    hdr.mapping = EquirectangularReflectionMapping;
    const generator = new PMREMGenerator(renderer);
    const { texture } = generator.fromEquirectangular(hdr);
    hdr.dispose();
    generator.dispose();
    return new Lighting(scene, texture, (await watch).studioShadow(shadowSize));
  }

  /** Expects the camera and the watch in place for this frame. */
  update(rig: Rig, pointer: Pointer, camera: Camera, target: Vector3, watch: Watch) {
    this.scene.environmentIntensity = rig.env * 1.1; // makes up for what the shadows take
    this.scene.environmentRotation.set(-pointer.y * pointer.strength * TILT, rig.sweep * Math.PI * 2 + pointer.x * pointer.strength * SWING, 0);
    this.studio.light.intensity = 0.26 + rig.key * 0.12;
    this.rim.intensity = rig.key * 0.45;
    watch.facing(this.normal);
    // A glint shows where the surface mirrors the lamp towards the eye. So the lamp goes on the mirrored
    // line of sight above the point under the cursor, and the glint lands under the cursor at any angle.
    // Its height grows with the distance of the camera, to keep the pool of light one size on the screen.
    const { ray, normal } = this;
    const dist = camera.position.distanceTo(target);
    const height = dist * HEIGHT;
    const sight = this.lamp.position.subVectors(camera.position, target).normalize();
    const facing = normal.dot(sight);
    watch.face(this.face, facing < 0);
    if (facing < 0) normal.negate();
    // Seen edge-on the dial mirrors nothing useful: let the lamp face the eye instead.
    normal.lerp(sight, 1 - smoothstep(Math.abs(facing), 0.35, 0.75)).normalize();
    ray.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position).normalize();
    const slope = Math.min(ray.dot(normal), -0.2);
    const reach = Math.min(Math.max(this.face.sub(camera.position).dot(normal) / slope, dist * 0.4), dist * 1.5);
    this.lamp.position.copy(camera.position).addScaledVector(ray, reach)
      .addScaledVector(ray, height).addScaledVector(normal, -2 * ray.dot(normal) * height);
    this.lamp.intensity = pointer.strength * (1 - rig.drawn) * BRIGHT * height * height;

    watch.shade(this.studio, rig, camera, facing < 0, this.lamp.position, pointer.strength);

    this.shadow.material.opacity = rig.shadow * 0.62;
    this.shadow.visible = rig.shadow > 0.001;
  }

  /** Prepares the next frame to draw every shadow there is. */
  warm() {
    this.studio.warm();
  }

  set shadowSize(size: number) {
    this.studio.resize(size);
  }

  dispose() {
    this.studio.dispose();
    this.environment.dispose();
    this.shadow.geometry.dispose();
    this.shadow.material.map?.dispose();
    this.shadow.material.dispose();
  }
}

const smoothstep = MathUtils.smoothstep;

function softShadow() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 320;
  const g = c.getContext("2d")!;
  // One long pool under the strap, one round pool under the case
  for (const [rx, ry, strength] of [[62, 140, 0.55], [104, 96, 0.62]] as const) {
    g.save();
    g.translate(128, 160);
    g.scale(rx, ry);
    const pool = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      pool.addColorStop(k, `rgba(28, 15, 18, ${strength * (1 - k * k * (3 - 2 * k))})`);
    }
    g.fillStyle = pool;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
