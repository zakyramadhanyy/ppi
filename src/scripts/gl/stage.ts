import { PerspectiveCamera, Scene, Vector2, Vector3, WebGLRenderer } from "three";
import type { Quality } from "../quality";
import type { Almanac } from "../almanac";
import type { Pointer } from "../pointer";
import type { Rig } from "../state";
import { Curtain } from "./curtain";
import { Lighting } from "./lighting";
import { shadeReflections } from "./studio-shadow";
import { highlightRollOff } from "./tone";
import { Watch } from "./watch";

/** Owns the renderer. `render` is called by the single gsap ticker and allocates nothing. */
export class Stage {
  readonly size = new Vector2();
  readonly camera = new PerspectiveCamera(24, 1, 0.5, 120);
  private readonly target = new Vector3();

  private constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    readonly watch: Watch,
    readonly lighting: Lighting,
    private readonly curtain: Curtain,
    private readonly quality: Quality,
  ) {
    this.resize();
    quality.onChange = () => {
      this.lighting.shadowSize = quality.shadowSize;
      this.resize();
    };
  }

  static async create(canvas: HTMLCanvasElement, quality: Quality, onProgress: (ratio: number) => void) {
    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    shadeReflections();
    renderer.toneMapping = highlightRollOff();
    renderer.localClippingEnabled = true;
    renderer.shadowMap.enabled = true;
    renderer.autoClear = false;
    renderer.setClearColor(0, 0);
    const scene = new Scene();
    const loading = Watch.load("/models/watch.glb", onProgress);
    const [watch, lighting] = await Promise.all([
      loading, Lighting.load(renderer, scene, "/models/studio.hdr", loading, quality.shadowSize),
    ]);
    scene.add(watch.root);
    const stage = new Stage(renderer, scene, watch, lighting, new Curtain(watch.cloth), quality);
    await watch.compile(renderer, () => renderer.compileAsync(scene, stage.camera));
    // One hidden frame with every part casting: otherwise the first shadow of the movement stops the scroll.
    lighting.warm();
    renderer.render(scene, stage.camera);
    stage.curtain.warm(renderer);
    return stage;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.size.set(w, h);
    this.renderer.setPixelRatio(this.quality.pixelRatio);
    // In pixels, not 100vh: on a phone that includes the space under the address bar and would stretch the watch.
    this.renderer.setSize(w, h);
    this.watch.lineMaterial.resolution.set(w, h);
  }

  place(rig: Rig) {
    const { camera, size } = this;
    const aspect = size.x / size.y;
    const narrow = Math.min(Math.max(1.12 / aspect, 1), 2.4);
    const dist = rig.dist * (1 + (narrow - 1) * rig.fit);
    const az = (rig.az * Math.PI) / 180;
    const el = (rig.el * Math.PI) / 180;
    this.target.set(rig.tx, rig.ty, rig.tz);
    camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(this.target);
    camera.lookAt(this.target);
    if (aspect > 1) camera.rotateZ((rig.roll * Math.PI) / 180);
    camera.fov = rig.fov;
    camera.aspect = aspect;
    const ox = aspect > 1 ? rig.ox : 0;
    camera.setViewOffset(size.x, size.y, -ox * size.x, (rig.oy + (aspect > 1 ? 0 : rig.ox * 0.7 + rig.low)) * size.y, size.x, size.y);
    camera.updateMatrixWorld();
  }

  render(rig: Rig, userYaw: number, now: Date, almanac: Almanac, pointer: Pointer) {
    this.watch.update(rig, userYaw, now, almanac);
    this.place(rig);
    this.lighting.update(rig, pointer, this.camera, this.target, this.watch);
    this.renderer.clear();
    this.watch.root.visible = rig.watch > 0.001;
    this.renderer.render(this.scene, this.camera);
    this.curtain.render(this.renderer, rig, this.size);
  }

  /** Screen position, in CSS pixels, of a point in watch coordinates. */
  locate(out: Vector3, part?: Parameters<Watch["project"]>[1], layer?: Parameters<Watch["project"]>[2]) {
    this.watch.project(out, part, layer).project(this.camera);
    out.x = (out.x * 0.5 + 0.5) * this.size.x;
    out.y = (0.5 - out.y * 0.5) * this.size.y;
    return out;
  }

  dispose() {
    this.watch.dispose();
    this.lighting.dispose();
    this.curtain.dispose();
    this.renderer.dispose();
  }
}
