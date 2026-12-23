import { DirectionalLight, Mesh, MeshStandardMaterial, ShaderChunk, Vector3 } from "three";
import type { Camera, Object3D, Quaternion } from "three";
import type { Rig } from "../state";

/** How dark the reflections become where the key light cannot reach: 0 = black, 1 = no shadow. */
const DEPTH = 0.3;
/** Where the light stands, seen from the camera: right, up, towards the eye. */
const PLACE = new Vector3(-0.36, 0.56, 0.86).normalize();
const AWAY = 24;
/** Blur of the edges, in cm. */
const SOFT = 0.017;

/**
 * Metal shows its surroundings, and an environment casts no shadow: a shadow of the key light alone would
 * hardly be seen on it. Here the reflections dim as well, which is what the parts do to each other in a
 * light tent. Surfaces that turn away from the light darken gently instead of all at once.
 */
export function shadeReflections() {
  const chunk = ShaderChunk.aomap_fragment;
  if (chunk.includes("keyShade")) return;
  ShaderChunk.aomap_fragment = `${chunk}
#if defined( USE_SHADOWMAP ) && defined( STANDARD ) && NUM_DIR_LIGHT_SHADOWS > 0
  if ( receiveShadow ) {
    DirectionalLightShadow keyShadow = directionalLightShadows[ 0 ];
    // Three rings of samples: one alone leaves visible grain in the soft edge.
    float keyShade = ( getShadow( directionalShadowMap[ 0 ], keyShadow.shadowMapSize, 1.0, keyShadow.shadowBias, keyShadow.shadowRadius, vDirectionalShadowCoord[ 0 ] )
      + getShadow( directionalShadowMap[ 0 ], keyShadow.shadowMapSize, 1.0, keyShadow.shadowBias, keyShadow.shadowRadius * 0.66, vDirectionalShadowCoord[ 0 ] )
      + getShadow( directionalShadowMap[ 0 ], keyShadow.shadowMapSize, 1.0, keyShadow.shadowBias, keyShadow.shadowRadius * 0.33, vDirectionalShadowCoord[ 0 ] ) ) / 3.0;
    keyShade = min( keyShade, smoothstep( -0.35, 0.3, dot( normalize( vNormal ), directionalLights[ 0 ].direction ) ) );
    keyShade = mix( 1.0, mix( ${DEPTH.toFixed(2)}, 1.0, keyShade ), keyShadow.shadowIntensity );
    reflectedLight.indirectDiffuse *= keyShade;
    reflectedLight.indirectSpecular *= keyShade;
    totalEmissiveRadiance *= keyShade;
    #ifdef USE_SHEEN
      sheenSpecularIndirect *= keyShade;
    #endif
  }
#endif
`;
}

/** The key light of the studio and the one shadow map it casts over the whole watch. */
export class StudioShadow {
  readonly light = new DirectionalLight("#fff3e6", 0);
  private readonly centre = new Vector3();
  private readonly way = new Vector3();
  private readonly toLamp = new Vector3();
  private readonly inside: Mesh[] = [];
  private readonly seen = new Float64Array(14);
  private half = 0;

  constructor(watch: Object3D, movement: Object3D, size: number) {
    watch.traverse((o) => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return;
      if (o.material.name === "kaca") return; // glass lets the light through
      o.castShadow = o.receiveShadow = true;
    });
    movement.traverse((o) => o instanceof Mesh && this.inside.push(o));
    const { light } = this;
    light.castShadow = true;
    light.shadow.autoUpdate = false;
    light.shadow.bias = -0.00012;
    light.shadow.normalBias = 0.006;
    light.shadow.camera.near = 6;
    light.shadow.camera.far = 46;
    this.resize(size);
  }

  resize(size: number) {
    const { shadow } = this.light;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
    this.half = 0;
  }

  /** `centre` is the middle of the watch in world space, `behind` whether its back is in view. */
  update(rig: Rig, camera: Camera, centre: Vector3, turned: Quaternion, behind: boolean, minute: number, lamp: Vector3, strength: number) {
    const { light, way } = this;
    way.copy(PLACE).transformDirection(camera.matrixWorld);
    this.toLamp.subVectors(lamp, centre).normalize();
    way.lerp(this.toLamp, strength * 0.4).normalize();
    this.centre.copy(centre);
    light.target.position.copy(centre);
    light.position.copy(centre).addScaledVector(way, AWAY);
    light.target.updateMatrixWorld();

    // The view grows with whatever the watch does: parts leaving along the axis, the strap lying open.
    const half = 3.7 + 3.6 * rig.apart + 1.5 * Math.min(1, rig.layers * 4) + 8 * (1 - Math.min(rig.wrap, 1));
    if (half !== this.half) {
      this.half = half;
      const view = light.shadow.camera;
      view.left = view.bottom = -half;
      view.right = view.top = half;
      view.updateProjectionMatrix();
      const texel = (2 * half) / light.shadow.mapSize.x;
      light.shadow.radius = Math.max(1, SOFT / texel);
      // Coarser steps in the map need more room, or a surface shades itself in stripes.
      light.shadow.normalBias = Math.max(0.006, texel * 2);
      light.shadow.bias = -Math.max(0.00012, texel / 40);
    }
    light.shadow.intensity = Math.max(0, 1 - rig.drawn * 10);

    // Closed and seen from the front, the movement is hidden: half of all triangles need not be drawn twice.
    const open = behind || rig.apart > 0 || rig.layers > 0;
    if (this.inside[0]!.castShadow !== open) for (const mesh of this.inside) mesh.castShadow = open;
    light.shadow.needsUpdate = this.moved(rig, turned, minute) || open;
  }

  warm() {
    for (const mesh of this.inside) {
      mesh.castShadow = true;
      mesh.frustumCulled = false; // small, and always in view together
    }
    this.light.shadow.needsUpdate = true;
  }

  private moved(rig: Rig, turned: Quaternion, minute: number) {
    const { seen, way, centre } = this;
    let changed = false;
    const check = (i: number, value: number, step: number) => {
      if (Math.abs(seen[i]! - value) <= step) return;
      seen[i] = value;
      changed = true;
    };
    check(0, way.x, 1e-4); check(1, way.y, 1e-4); check(2, way.z, 1e-4);
    check(3, turned.x, 1e-5); check(4, turned.y, 1e-5); check(5, turned.z, 1e-5); check(6, turned.w, 1e-5);
    check(7, centre.z, 1e-4); check(8, minute, 1e-3); check(9, this.half, 0);
    check(10, rig.wrap, 0); check(11, rig.slide, 0); check(12, rig.clasp, 0); check(13, rig.strap + rig.days, 0);
    return changed;
  }

  dispose() {
    this.light.dispose();
  }
}
