import {
  AddEquation, Color, CustomBlending, DoubleSide, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, OneFactor,
  OneMinusSrcAlphaFactor, ShaderChunk,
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
      // The movement is open: its plates and bridges are also seen from below, through the openings.
      if (OPEN.test(source.name)) source.side = DoubleSide;
      result = upgrade(source, "uv" in o.geometry.attributes);
      done.set(source, result);
    }
    o.material = result;
  });
  for (const [source, result] of done) if (source !== result) source.dispose();
}

/** Everything in the movement except polished walls, which close every shape already. */
const OPEN = /^(mesin_(?!poles)|lit_mesin|bingkai)/;

function upgrade(source: MeshStandardMaterial, hasUv: boolean) {
  if (source.name === "kaca") return sapphire();
  if (GRAINED.has(source.name) && hasUv) return grained(source);
  if (TURNED.has(source.name) && hasUv) return turned(source);
  if (source.name === "lit_logam_brushed" && hasUv) {
    const metal = physical(source);
    metal.anisotropy = 0.4;
    metal.anisotropyRotation = Math.PI / 2; // the grain runs from twelve to six
    return metal;
  }
  if (source.name === "anyaman") {
    const cloth = physical(source);
    cloth.color.setRGB(0.82, 0.92, 1.06); // the photo shows a deeper blue than the calibrated weave
    cloth.sheen = 0.2;
    cloth.sheenRoughness = 0.55;
    cloth.sheenColor = new Color("#5f7fb4");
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

const GRAINED = new Set(["mesin_pelat", "mesin_alas"]);

/**
 * Circular graining: rows of round brush marks, each lapping over the one before. Every mark gathers the
 * light in two fans, as a small lathe-turned disc does. Computed, not painted, so it stays sharp up close.
 */
function grained(material: MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vMark; varying vec3 vAcross; varying vec3 vUpward;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vMark = uv * vec2( 1728.0, 1716.0 );
        vAcross = normalMatrix * vec3( 1.0, 0.0, 0.0 );
        vUpward = normalMatrix * vec3( 0.0, 1.0, 0.0 );`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec2 vMark; varying vec3 vAcross; varying vec3 vUpward;
        const float MARK = 43.0;
        const vec2 PITCH = vec2( 58.0, 47.0 );
        vec2 markAt( vec2 cell ) {
          float n = fract( sin( dot( cell, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
          return ( cell + vec2( mod( cell.y, 2.0 ) * 0.5, 0.0 ) ) * PITCH + ( vec2( n, fract( n * 57.0 ) ) - 0.5 ) * 3.0;
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 home = floor( vMark / PITCH );
        vec2 arm = vec2( 0.0 );
        // The last mark that reaches this point lies on top.
        for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) {
          vec2 off = vMark - markAt( home + vec2( float( i ), float( j ) ) );
          if ( dot( off, off ) < MARK * MARK ) arm = off;
        }
        float reach = length( arm );
        vec3 groove = normalize( ( -arm.y * vAcross + arm.x * vUpward ) + vec3( 1e-4 ) );
        vec3 toEye = normalize( vViewPosition );
        float a = dot( groove, normalize( toEye + vec3( -0.55, 0.75, 0.35 ) ) );
        float fan = pow( 1.0 - a * a, 2.5 );
        float wide = max( length( dFdx( vMark ) ), length( dFdy( vMark ) ) );
        float lines = ( 1.0 - smoothstep( 0.5, 1.6, wide ) ) * 0.045 * ( sin( reach * 2.6 ) + sin( reach * 4.3 + 1.0 ) );
        float rim = smoothstep( MARK - 3.0, MARK, reach );
        float mark = ( 0.80 + 0.27 * fan ) * ( 1.0 + lines ) * ( 1.0 - 0.09 * rim );
        diffuseColor.rgb *= mix( mark, 0.92, smoothstep( 5.0, 16.0, wide ) );`);
  };
  material.customProgramCacheKey = () => "grained";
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
  const glass = new MeshPhysicalMaterial({
    name: "kaca", color: 0x000000, metalness: 0, roughness: 0.03, ior: 1.77, specularIntensity: 0.05,
    transparent: true, opacity: 0.035, depthWrite: false,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  });
  // The studio lights are softboxes: a flat crystal would mirror the bare key light as one hard spot.
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>",
      ShaderChunk.lights_fragment_begin.replace("#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )", "#if 0"));
  };
  glass.customProgramCacheKey = () => "sapphire";
  return glass;
}
