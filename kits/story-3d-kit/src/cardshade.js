// Lit character cards (port of templates/bridge/cardshade.ts, reworked for our scene lights).
// The card is a MeshLambertMaterial whose normal is replaced by a "pillow" normal built from the card's own alpha:
// the alpha channel is read at two blurred mip levels and its gradient tilts the normal outward toward the silhouette,
// so every scene light (key, hemisphere, practical point lights, the lighter flame, ...) lights one side of the body
// and leaves the other in a soft shade, in that light's colour. Contrast is kept low (wrapped diffuse + limited tilt)
// so the painted flat fills still read. On top:
//  - lavender shade tint where the direct light falls away (characters.md 1.3: shade x(.92,.90,.96)),
//  - INNER rim: only on fill pixels just inside the ink outline (never an offset outer copy, never on the ink),
//    fed by lights behind / beside the card (from three's own light loop) and by a per-location "bright background"
//    term (CARD_U.uRimEnv / uRimDir, set from LIGHT in world.js applyLight),
//  - receives shadows (directional shadow dims only down to uShadowFloor: lighting.md 5, heads never drop below ~.86),
//  - no emissive, alphaTest .5 for clean cut-out edges.
// Cost: 1 map tap + 10 alpha taps at mip LODs per card fragment + the normal Lambert light loop.
import * as THREE from 'three';

/** shared uniforms for every card (one object: set per location / per frame, all cards follow) */
export const CARD_U = {
  uShape: { value: 2.0 },       // pillow strength (outward tilt of the normal near the silhouette)
  uWrap: { value: 0.5 },        // wrapped diffuse: 0 = hard Lambert, 1 = half-Lambert (keeps the far side readable)
  uGain: { value: 1.55 },       // card exposure: outgoing = albedo x tint x uGain x lum(irradiance)^uGamma
  uGamma: { value: 0.7 },       // <1 compresses light/shade and scene-to-scene differences (1 = plain Lambert)
  uTintK: { value: 0.5 },       // share of the light colour (chroma) the card takes
  uShadeTint: { value: new THREE.Vector3(0.93, 0.9, 0.99) }, // multiply where direct light falls away (lavender)
  uShadowFloor: { value: 0.82 },// a cast shadow of the sun/key dims the key light only to this fraction
  uRimK: { value: 0.9 },        // strength of rims from the scene's own lights behind / beside the card
  uRimEnv: { value: new THREE.Vector3(0, 0, 0) }, // bright-background rim colour x strength (linear)
  uRimDir: { value: new THREE.Vector3(0, 0.6, -1).normalize() }, // world dir from the character toward that brightness
};

/** set the per-location card environment: rim colour (css), rim strength, world direction toward the bright area */
const _c = new THREE.Color();
export function setCardEnv(rimCol = '#000000', rimK = 0, dir = [0, 0.6, -1]) {
  _c.set(rimCol); CARD_U.uRimEnv.value.set(_c.r * rimK, _c.g * rimK, _c.b * rimK);
  CARD_U.uRimDir.value.set(dir[0], dir[1], dir[2]).normalize();
}

const VDECL = `#include <common>
varying vec3 vCardT; varying vec3 vCardB;`;
const VNORM = `#include <defaultnormal_vertex>
vCardT = normalize( normalMatrix * vec3( 1.0, 0.0, 0.0 ) );
vCardB = normalize( normalMatrix * vec3( 0.0, 1.0, 0.0 ) );`;

const FDECL = `#include <common>
varying vec3 vCardT; varying vec3 vCardB;
uniform float uShape; uniform float uWrap; uniform float uGain; uniform vec3 uShadeTint; uniform float uShadowFloor;
uniform float uRimK; uniform float uGamma; uniform float uTintK; uniform vec3 uRimEnv; uniform vec3 uRimDir;
vec3 cardEdgeV = vec3( 0.0 ); vec3 cardRim = vec3( 0.0 );`;

// replaces lights_lambert_pars_fragment: wrapped diffuse + rim accumulation inside three's own light loop
const FLAMBERT = `
varying vec3 vViewPosition;
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Card( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  float d = dot( geometryNormal, directLight.direction );
  float dotNL = saturate( ( d + uWrap ) / ( 1.0 + uWrap ) );
  reflectedLight.directDiffuse += dotNL * directLight.color * BRDF_Lambert( material.diffuseColor );
  // rim: light that comes from behind / beside the card, on the silhouette side it reaches
  float back = smoothstep( 0.45, -0.35, dot( directLight.direction, geometryViewDir ) );
  float side = saturate( dot( cardEdgeV, directLight.direction ) * 0.8 + 0.35 * back );
  cardRim += directLight.color * back * side;
}
void RE_IndirectDiffuse_Card( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Card
#define RE_IndirectDiffuse RE_IndirectDiffuse_Card
`;

// after normal_fragment_maps: pillow normal from the blurred alpha (two mip levels), outward edge direction
const FNORMAL = `#include <normal_fragment_maps>
vec3 cardAlb = diffuseColor.rgb;
float cardAF = 1.0;
#ifdef USE_MAP
{
  vec2 ts = 1.0 / vec2( textureSize( map, 0 ) );
  // fine level (~11 design px): silhouette roll-off, rim mask and edge direction
  float LF = 3.5; vec2 oF = ts * exp2( LF );
  float fR = textureLod( map, vMapUv + vec2( oF.x, 0.0 ), LF ).a, fL = textureLod( map, vMapUv - vec2( oF.x, 0.0 ), LF ).a;
  float fU = textureLod( map, vMapUv + vec2( 0.0, oF.y ), LF ).a, fD = textureLod( map, vMapUv - vec2( 0.0, oF.y ), LF ).a;
  cardAF = textureLod( map, vMapUv, 4.5 ).a;                         // ~23 px box: band just inside the ink
  // coarse level (~45 design px): the round of the head / bean body
  float LC = 5.5; vec2 oC = ts * exp2( LC );
  float cR = textureLod( map, vMapUv + vec2( oC.x, 0.0 ), LC ).a, cL = textureLod( map, vMapUv - vec2( oC.x, 0.0 ), LC ).a;
  float cU = textureLod( map, vMapUv + vec2( 0.0, oC.y ), LC ).a, cD = textureLod( map, vMapUv - vec2( 0.0, oC.y ), LC ).a;
  vec2 gF = vec2( fR - fL, fU - fD ), gC = vec2( cR - cL, cU - cD );   // point inward (toward more alpha)
  vec2 gN = ( 0.35 * gF + gC ) * uShape * vec2( 1.0, 0.6 );           // sides roll off more than top / bottom
  vec3 nt = normalize( vec3( - gN, 1.0 ) );                            // tilt outward near the silhouette
  vec3 cT = normalize( vCardT ), cB = normalize( vCardB );
  normal = normalize( cT * nt.x + cB * nt.y + normal * nt.z );
  vec2 e = - ( gF + 0.5 * gC ); e /= max( length( e ), 1e-4 );
  cardEdgeV = normalize( cT * e.x + cB * e.y + 1e-5 );
}
#endif
`;

const FMAT = `LambertMaterial material; material.diffuseColor = vec3( 1.0 ); material.specularStrength = 1.0;`; // light with white

const FOUT = `
vec3 cardE = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;               // irradiance on white
float cardKey = dot( reflectedLight.directDiffuse, vec3( 0.2126, 0.7152, 0.0722 ) ) / max( dot( cardE, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-4 );
cardE *= mix( uShadeTint, vec3( 1.0 ), smoothstep( 0.2, 0.6, cardKey ) );                 // lavender far side
// exposure follows the scene light, compressed (lum^uGamma) so the painted fills stay readable; the light colour
// is applied at uTintK so warm light x warm skin does not go orange (lighting.md 5: heads V ~.97, sat .03-.23)
float cardL = max( dot( cardE, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-4 );
vec3 cardTint = mix( vec3( 1.0 ), cardE / cardL, uTintK );
float cardX = uGain * pow( cardL, uGamma );
cardX = cardX < 0.8 ? cardX : 0.8 + 0.2 * ( 1.0 - exp( - ( cardX - 0.8 ) / 0.2 ) );       // soft clip at 1.0: no bloom on white fills
vec3 outgoingLight = cardAlb * cardTint * cardX;
{
  // inner rim: fill pixels (not ink) within ~1.5 fine texels of the silhouette
  float fill = smoothstep( 0.05, 0.14, max( cardAlb.r, max( cardAlb.g, cardAlb.b ) ) );
  float band = smoothstep( 0.985, 0.8, cardAF ) * fill;
  vec3 dirV = normalize( ( viewMatrix * vec4( uRimDir, 0.0 ) ).xyz );
  float envSide = saturate( dot( cardEdgeV, dirV ) * 0.9 + 0.15 );
  vec3 rim = ( cardRim * uRimK * RECIPROCAL_PI + uRimEnv * envSide ) * band;
  outgoingLight += rim * ( 0.55 * cardAlb + 0.45 );
}
`;

/** lit card material for a character canvas texture (replaces MeshBasicMaterial in world.js card()) */
export function cardMaterial(map) {
  const m = new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.5 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CARD_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VDECL).replace('#include <defaultnormal_vertex>', VNORM);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', FDECL)
      .replace('#include <lights_lambert_pars_fragment>', FLAMBERT)
      .replace('#include <normal_fragment_maps>', FNORMAL)
      .replace('#include <lights_lambert_fragment>', FMAT)
      .replace('#include <lights_fragment_begin>', LFB)
      .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', FOUT);
    if (!sh.fragmentShader.includes('cardE *=')) throw new Error('cardshade: three meshlambert shader changed');
  };
  m.customProgramCacheKey = () => 'card-lit-4';
  return m;
}

// directional shadows dim the key only down to uShadowFloor (cards never go grey in shade)
const LFB = THREE.ShaderChunk.lights_fragment_begin.replace(
  'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;',
  'directLight.color *= mix( uShadowFloor, 1.0, ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0 );');
if (!LFB.includes('uShadowFloor')) throw new Error('cardshade: three lights_fragment_begin changed');

// ---------- painted light direction for char.js (pose.light) ----------
// char.js paints a crescent / torso gradient / thick ink on the side away from pose.light (canvas angle the key
// light comes FROM, y down; default -125 deg = upper left). cardLight() works that angle out from the same scene
// lights the shader uses, so the painted shade and the lit shade agree: every visible directional / point / spot light
// is weighted by its intensity (point lights with three's distance fall-off) and its direction is projected onto the
// card's right / up axes (yaw computed like the billboard loop in world.js). Hemisphere light adds a little "from above".
const _lights = new WeakMap();
const _v = new THREE.Vector3(), _acc = new THREE.Vector3(), _t = new THREE.Vector3();
function sceneLights(scene) {
  let L = _lights.get(scene);
  if (!L) { L = []; scene.traverse((o) => { if (o.isLight) L.push(o); }); _lights.set(scene, L); }
  return L;
}
/** canvas angle (radians) the light comes from, for card cd = card() record, seen from camera cam */
export function cardLight(cd, cam, scene, fallback = -125 * Math.PI / 180) {
  const p = cd.mesh.position, head = _t.set(p.x, p.y + 1.25 * cd.scale, p.z); // ~head height of the card
  const yaw = Math.max(-cd.yawMax, Math.min(cd.yawMax, Math.atan2(cam.position.x - p.x, cam.position.z - p.z)));
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);                                  // card right axis (world)
  _acc.set(0, 0, 0);
  for (const l of sceneLights(scene)) {
    if (!l.visible || !(l.intensity > 0)) continue;
    let w = l.intensity;
    if (l.isHemisphereLight) { _acc.y += 0.15 * w; continue; }
    if (l.isAmbientLight) continue;
    if (l.isDirectionalLight) { l.getWorldPosition(_v); _v.sub(l.target.position).normalize(); }
    else { l.getWorldPosition(_v); _v.sub(head); const d = Math.max(_v.length(), 0.05); _v.divideScalar(d);
      const cut = l.distance > 0 ? Math.pow(Math.max(0, 1 - Math.pow(d / l.distance, 4)), 2) : 1; w *= cut / Math.pow(d, l.decay); }
    _acc.addScaledVector(_v, w);
  }
  const x = _acc.x * rx + _acc.z * rz, y = _acc.y;                                 // on the card plane
  if (Math.hypot(x, y) < 1e-3) return fallback;
  return Math.atan2(-y, x);                                                         // canvas: y down
}
