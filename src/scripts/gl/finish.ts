import {
  AddEquation, Color, CustomBlending, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, OneFactor,
  OneMinusSrcAlphaFactor,
} from "three";
import type { Object3D } from "three";

/** Gives the glass, the brushed front and the woven strap the physical layers glTF did not carry. */
export function finish(model: Object3D) {
  const done = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  model.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const source = o.material as MeshStandardMaterial;
    let result = done.get(source);
    if (!result) {
      result = upgrade(source, "uv" in o.geometry.attributes);
      done.set(source, result);
    }
    o.material = result;
  });
  for (const [source, result] of done) if (source !== result) source.dispose();
}

function upgrade(source: MeshStandardMaterial, hasUv: boolean) {
  if (source.name === "kaca") return sapphire();
  if (TURNED.has(source.name) && hasUv) return turned(source);
  if (source.name === "lit_logam_brushed" && hasUv) {
    const metal = physical(source);
    metal.anisotropy = 0.4;
    metal.anisotropyRotation = Math.PI / 2; // the grain runs from twelve to six
    return metal;
  }
  if (source.name === "anyaman") {
    const cloth = physical(source);
    cloth.sheen = 0.35;
    cloth.sheenRoughness = 0.55;
    cloth.sheenColor = new Color("#7f95b8");
    return cloth;
  }
  return source;
}

const TURNED = new Set(["mesin_baja", "mesin_baja_gelap", "mesin_kuningan", "mesin_pegas"]);

/**
 * Metal finished on a lathe. The grooves run around the axis, so light gathers in two opposite fans
 * that stay where they are while the wheel turns beneath them. The model stores the distance to
 * the axis in the texture coordinates.
 */
function turned(material: MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vArm; varying vec3 vGroove;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vArm = uv - 0.5;
        vGroove = normalMatrix * vec3( -vArm.y, vArm.x, 0.0 );`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vArm; varying vec3 vGroove;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float reach = length( vArm );
        vec3 groove = normalize( vGroove + vec3( 1e-5 ) );
        vec3 toEye = normalize( vViewPosition );
        float a = dot( groove, normalize( toEye + vec3( -0.55, 0.75, 0.35 ) ) );
        float b = dot( groove, normalize( toEye + vec3( 0.9, 0.35, 0.3 ) ) );
        float fan = pow( 1.0 - a * a, 9.0 ) + 0.45 * pow( 1.0 - b * b, 14.0 );
        float line = reach * 800.0;
        float seen = 1.0 - smoothstep( 0.6, 2.4, fwidth( line ) );
        float grain = 1.0 + seen * 0.06 * ( sin( line * 2.1 ) + sin( line * 3.7 + 1.0 ) );
        diffuseColor.rgb *= ( 0.58 + 0.95 * fan ) * grain;`);
  };
  material.customProgramCacheKey = () => "turned";
  return material;
}

/** Physical.copy() expects a physical source, so only the standard half is copied. */
function physical(source: MeshStandardMaterial) {
  const target = new MeshPhysicalMaterial();
  MeshStandardMaterial.prototype.copy.call(target, source);
  target.defines = { STANDARD: "", PHYSICAL: "" };
  return target;
}

/**
 * Coated sapphire: almost no body, faint reflections. Normal blending would dim the reflections by the
 * opacity as well, so the light is added as it is and the opacity only shades what lies behind.
 */
function sapphire() {
  return new MeshPhysicalMaterial({
    name: "kaca", color: 0x000000, metalness: 0, roughness: 0.03, ior: 1.77, specularIntensity: 0.05,
    transparent: true, opacity: 0.035, depthWrite: false,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  });
}
