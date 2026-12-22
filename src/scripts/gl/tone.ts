import { CustomToneMapping, ShaderChunk } from "three";

/**
 * The textures were calibrated without a tone curve, and the ready-made ones shift the blue of the
 * dial or flatten the steel. This one leaves everything below 0.8 untouched and only rolls off
 * the glints above it, so polished edges keep their colour instead of burning to white.
 */
const SHOULDER = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  const float start = 0.8;
  float peak = max( color.r, max( color.g, color.b ) );
  if ( peak <= start ) return color;
  const float room = 1.0 - start;
  float soft = 1.0 - room * room / ( peak + room - start );
  color *= soft / peak;
  float white = 1.0 - 1.0 / ( 0.15 * ( peak - soft ) + 1.0 );
  return mix( color, vec3( soft ), white );
}`;

/** Call before the first shader is compiled. */
export function highlightRollOff() {
  const stock = "vec3 CustomToneMapping( vec3 color ) { return color; }";
  if (ShaderChunk.tonemapping_pars_fragment.includes(stock)) {
    ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(stock, SHOULDER);
  }
  return CustomToneMapping;
}
