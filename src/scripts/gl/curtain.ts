import { Mesh, OrthographicCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, Vector2 } from "three";
import type { WebGLRenderer } from "three";
import type { Rig } from "../state";
import type { Cloth } from "./watch";

const vertex = /* glsl */ `
  uniform float uSide, uCover, uPart, uAspect;
  varying vec2 vPos;
  varying float vSeam, vCurl;
  void main() {
    // x: -1..1 across the screen, y: 0 at the seam, 1 at the far edge
    vec2 p = vec2(position.x * 2.2, (position.y + 0.5) * 1.5);
    vSeam = p.y;
    // The cloth lets go at the left first, then the opening travels to the right.
    float reach = smoothstep(0.0, 1.0, clamp(uPart * 2.1 - (p.x * 0.25 + 0.55), 0.0, 1.0));
    float lift = reach * (1.35 + 0.18 * sin(p.x * 2.4 + uSide));
    float wave = sin(p.x * 5.0 + uPart * 6.0) * 0.035 * sin(3.14159 * reach);
    vCurl = reach * (1.0 - smoothstep(0.0, 0.5, p.y));
    float y = p.y * (1.0 - 0.35 * reach) + lift + wave + (1.0 - uCover) * 1.35;
    vPos = vec2(p.x * uAspect, p.y);
    gl_Position = vec4(p.x, y * uSide, 0.0, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D uMap, uNormal;
  uniform float uSide, uScale, uPx;
  varying vec2 vPos;
  varying float vSeam, vCurl;
  void main() {
    vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * vec2(vPos.x, vPos.y * uSide) * uScale;
    vec3 base = texture2D(uMap, q).rgb;
    base *= base;
    vec3 n = normalize(texture2D(uNormal, q).xyz * 2.0 - 1.0);
    n.y += vCurl * 1.1 * uSide;
    float light = max(dot(normalize(n), normalize(vec3(-0.55, 0.5, 0.62))), 0.0);
    float fold = 1.0 - 0.75 * smoothstep(0.035, 0.0, vSeam);
    vec3 c = base * (0.25 + 1.9 * light) * fold * (1.0 - 0.35 * vSeam);
    // One line of stitches follows the seam.
    float along = abs(fract(vPos.x * 7.0) - 0.5);
    float s = smoothstep(0.36, 0.34, along) * smoothstep(0.0075 + uPx, 0.0075, abs(vSeam - 0.085));
    float hole = smoothstep(0.40, 0.36, along) * smoothstep(0.02, 0.008, abs(vSeam - 0.085));
    c *= 1.0 - 0.55 * hole;
    c = mix(c, vec3(0.62, 0.53, 0.42) * (0.35 + light), s);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Two halves of the strap cloth that close over the screen and part again. */
export class Curtain {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly halves: Mesh<PlaneGeometry, ShaderMaterial>[];

  constructor(cloth: Cloth) {
    for (const t of [cloth.map, cloth.normalMap]) t.wrapS = t.wrapT = RepeatWrapping;
    const geometry = new PlaneGeometry(1, 1, 96, 24);
    this.halves = [1, -1].map((side) => {
      const material = new ShaderMaterial({
        vertexShader: vertex, fragmentShader: fragment, side: 2, depthTest: false,
        uniforms: {
          uMap: { value: cloth.map }, uNormal: { value: cloth.normalMap }, uSide: { value: side },
          uCover: { value: 0 }, uPart: { value: 0 }, uAspect: { value: 1 }, uScale: { value: 1.15 }, uPx: { value: 0.003 },
        },
      });
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      return mesh;
    });
  }

  render(renderer: WebGLRenderer, rig: Rig, size: Vector2) {
    if (rig.cover <= 0 || rig.part >= 1) return;
    for (const { material } of this.halves) {
      const u = material.uniforms;
      u.uCover!.value = rig.cover;
      u.uPart!.value = rig.part;
      u.uAspect!.value = size.x / size.y;
      u.uPx!.value = 2 / size.y;
    }
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }

  /** Compiles during loading, not in the middle of the scroll. */
  warm(renderer: WebGLRenderer) {
    renderer.compile(this.scene, this.camera);
  }

  dispose() {
    this.halves[0]!.geometry.dispose();
    for (const h of this.halves) h.material.dispose();
  }
}
