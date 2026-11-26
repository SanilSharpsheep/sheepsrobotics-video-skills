// PAINT pass: material model for painted surfaces. Replaces kit.js toon() (3-band Nearest gradient) on textured
// world surfaces with a Lambert / Blinn-Phong material whose light response is a SMOOTH ramp:
//   f(N.L) = lo at the back, mid at the terminator, 1.0 in full light (smoothstep blends, no bands),
//   cool tint in the shade half, a faint warm band at the terminator (painted look),
//   cast shadows land on the form-shadow level (not black) because the shadow visibility is captured per light.
// Plus two cheap surface terms that every painted world surface can use:
//   grime: darkens surfaces near a world height (floor contact / skirting / wall bases), with a noisy edge;
//   macro: low-frequency world-space value noise on albedo, breaks texture tiling on lawns, floors, walls.
// All uniforms that set the LOOK are shared in RAMP (lights agent can tune them per location in applyLight).
import * as THREE from 'three';

export const RAMP = {
  uRamp: { value: new THREE.Vector3(0.42, 0.7, 0.88) },     // f at N.L = -1, f at N.L = 0, (t where f reaches 1, t = N.L*.5+.5)
  uShadeTint: { value: new THREE.Color(0.86, 0.9, 1.08) },   // multiplies the shade side (cool shadows)
  uTermCol: { value: new THREE.Color(1.0, 0.5, 0.32) },      // warm terminator band colour
  uTermK: { value: 0.07 },                                   // its strength (0 = off)
  uCastLevel: { value: -0.3 },                               // cast-shadow areas get f(N.L = this) at most
};

const COMMON = /* glsl */`
uniform vec3 uRamp; uniform vec3 uShadeTint; uniform vec3 uTermCol; uniform float uTermK; uniform float uCastLevel;
float pVis = 1.0;
float pRampF( float x ) {
  float t = clamp( x * 0.5 + 0.5, 0.0, 1.0 );
  float a = smoothstep( 0.0, 0.5, t ), b = smoothstep( 0.5, uRamp.z, t );
  return mix( mix( uRamp.x, uRamp.y, a ), 1.0, b );
}
// ramped irradiance for one light: N.L (unclamped), light colour WITHOUT shadow, visibility 0..1
vec3 pIrr( float ndl, vec3 col, float vis ) {
  float f = pRampF( ndl );
  f = mix( min( pRampF( uCastLevel ), f ), f, vis );
  float lit = smoothstep( pRampF( -0.2 ), 1.0, f );
  vec3 tint = mix( uShadeTint, vec3( 1.0 ), lit );
  float t = ndl * 0.5 + 0.5;
  vec3 term = uTermCol * uTermK * exp( -( ( t - 0.5 ) * ( t - 0.5 ) ) * 100.0 ) * vis;
  return col * ( f * tint + term );
}
`;

const LAMBERT_OLD = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tvec3 irradiance = dotNL * directLight.color;';
const LAMBERT_NEW = 'float ndlP = dot( geometryNormal, directLight.direction );\n\tvec3 irradiance = pIrr( ndlP, directLight.color, pVis );\n\tfloat dotNL = saturate( ndlP ) * pVis;';
const SPEC_OLD = 'reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong';
const SPEC_NEW = 'reflectedLight.directSpecular += dotNL * directLight.color * BRDF_BlinnPhong';

function patchLights(sh) {
  let fs = sh.fragmentShader
    .replace('#include <common>', '#include <common>\n' + COMMON)
    .replace('#include <lights_lambert_pars_fragment>', THREE.ShaderChunk.lights_lambert_pars_fragment.replace(LAMBERT_OLD, LAMBERT_NEW))
    .replace('#include <lights_phong_pars_fragment>', THREE.ShaderChunk.lights_phong_pars_fragment.replace(LAMBERT_OLD, LAMBERT_NEW).replace(SPEC_OLD, SPEC_NEW))
    .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin
      .split('directLight.color *= ( directLight.visible && receiveShadow ) ? ').join('pVis = ( directLight.visible && receiveShadow ) ? ')
      .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight ); pVis = 1.0;')
      .replace('getSpotLightInfo( spotLight, geometryPosition, directLight );', 'getSpotLightInfo( spotLight, geometryPosition, directLight ); pVis = 1.0;')
      .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); pVis = 1.0;'));
  if (!fs.includes('pIrr( ndlP')) throw new Error('shade.js: three lighting chunks changed');
  sh.fragmentShader = fs;
  Object.assign(sh.uniforms, RAMP);
}

const NOISE = /* glsl */`
varying vec3 vPW;
uniform vec4 uGrime; uniform vec3 uGrimeCol; uniform vec2 uMacro;
float pH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float pVN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( pH( i ), pH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( pH( i + vec2( 0.0, 1.0 ) ), pH( i + 1.0 ), f.x ), f.y ); }
`;
const SURF = /* glsl */`
{
  vec2 q = vec2( vPW.x + vPW.z * 0.61, vPW.y * 0.8 + vPW.z * 0.79 );
  if ( uMacro.x > 0.0 ) {
    float m = pVN( q / uMacro.y ) * 0.62 + pVN( q / uMacro.y * 2.7 + 17.0 ) * 0.38;
    diffuseColor.rgb *= 1.0 + uMacro.x * ( m * 2.0 - 1.0 );
  }
  if ( uGrime.z > 0.0 ) {
    float edge = uGrime.y * ( 0.55 + 0.9 * pVN( q * uGrime.w ) );
    float g = uGrime.z * ( 1.0 - smoothstep( 0.0, edge, vPW.y - uGrime.x ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * uGrimeCol, g );
  }
}
`;

/**
 * addPaint(material, opts): patch any Lambert / Phong material in place (chains an existing onBeforeCompile, e.g.
 * a lights agent's twoTone; then pass ramp:false so the two lighting models do not stack).
 * opts.ramp  (default true)  smooth painted light ramp
 * opts.grime [y0, h, k] darken by k towards world height y0 over h metres (noisy edge); grimeCol multiply colour
 * opts.macro [k, size] +-k albedo variation with world-space noise of `size` metres
 */
export function addPaint(m, o = {}) {
  const ramp = o.ramp !== false, gr = o.grime || null, mc = o.macro || null;
  const U = {
    uGrime: { value: new THREE.Vector4(gr ? gr[0] : 0, gr ? gr[1] : 1, gr ? gr[2] : 0, gr && gr[3] ? gr[3] : 2.2) },
    uGrimeCol: { value: new THREE.Color(o.grimeCol || '#5a4636') },
    uMacro: { value: new THREE.Vector2(mc ? mc[0] : 0, mc ? mc[1] : 3) },
  };
  m.userData.paint = U;
  const prev = m.onBeforeCompile;
  const surf = !!(gr || mc);
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    if (ramp) patchLights(sh);
    if (surf) {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\n vPW = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;\n#else\n vPW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE)
        .replace('#include <map_fragment>', '#include <map_fragment>\n' + SURF);
    }
  };
  const pk = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.customProgramCacheKey = () => pk() + `|paint${ramp ? 'R' : ''}${surf ? 'S' : ''}`;
  return m;
}

/**
 * paintMat(colorOrMap, opts): the textured world material. opts.map / opts.color / opts.gloss (0..1, uses Blinn-Phong
 * with a broad soft highlight: walnut, leather, vinyl, tiles, painted steel) / any THREE material params, plus the
 * addPaint options. Materials are cached by key when opts.key is given.
 */
const _mc = new Map();
export function paintMat(opts = {}) {
  if (opts.key && _mc.has(opts.key)) return _mc.get(opts.key);
  const { gloss = 0, ramp, grime, grimeCol, macro, key, ...rest } = opts;
  if (rest.map && rest.color === undefined) rest.color = '#ffffff';
  const m = gloss > 0
    ? new THREE.MeshPhongMaterial({ shininess: 8 + 40 * gloss, specular: new THREE.Color(0.1 + 0.25 * gloss, 0.1 + 0.25 * gloss, 0.1 + 0.25 * gloss), ...rest })
    : new THREE.MeshLambertMaterial(rest);
  addPaint(m, { ramp, grime, grimeCol, macro });
  if (key) _mc.set(key, m);
  return m;
}

/** smooth replacement for kit.js gradMap(): same average level as the old 150/205/255 bands, no steps.
 *  Drop-in: kit.js `gradMap()` body -> `return smoothGradMap();` softens every remaining toon() material. */
let _sg;
export function smoothGradMap() {
  if (_sg) return _sg;
  const n = 32, d = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = THREE.MathUtils.smoothstep(t, 0, 0.5), b = THREE.MathUtils.smoothstep(t, 0.5, 0.88);
    const f = (0.5 + (0.76 - 0.5) * a) * (1 - b) + b;
    d.set([f * 255, f * 255, f * 255, 255], i * 4);
  }
  _sg = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat);
  _sg.minFilter = _sg.magFilter = THREE.LinearFilter; _sg.needsUpdate = true;
  return _sg;
}
