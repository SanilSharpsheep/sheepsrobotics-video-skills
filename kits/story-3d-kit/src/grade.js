// Colour grade (port of templates/bridge/grade.ts to a three/examples ShaderPass).
// Runs LAST, after OutputPass: its input is already tone-mapped (NeutralToneMapping) AND sRGB-encoded, so the maths
// works directly on display values (no encode/decode) and writes display values to the canvas.
//   0. clarity: small unsharp mask on luma (4 taps at +-1.5 px), restores local contrast lost in pastel areas
//   1. RGB tone curve: monotone cubic Hermite through 7 knots at x = 0, .1, .25, .5, .75, .9, 1
//   2. saturation around luma Y' (Rec.709 weights on encoded values), separately for shadows / mids / highlights
//   3. split tone: zero-luma RGB offsets (BT.709 Cb/Cr) in shadows / mids / highlights
//   4. vignette x (1 - k * smoothstep(r0, 1, r)), r = elliptical radius, corners = 1
//   5. flash (white-out for impacts; same uniform as the old Grade pass)
// tools/gradenp.py is the numpy twin used to fit the presets (tools/fit.py) against reference-frame statistics.
import * as THREE from 'three';

// Presets fitted by tools/fit.py (targets: reference cluster medians, see REPORT.md), then rounded / hand-checked.
// ky: curve knots; sat: [shadows, mids, highlights]; tS/tM/tH: (Cb, Cr) split-tone per zone; vig: [k, r0];
// exp: multiplies renderer exposure (1.35 * shot.exp * exp); cl: clarity amount.
export const GRADES = {
  'day-warm': { ky: [0.035, 0.11, 0.245, 0.52, 0.78, 0.915, 0.98], sat: [1.05, 1, 1], tS: [0.025, -0.004], tM: [0.004, -0.002], tH: [-0.006, 0.004], vig: [0.18, 0.45], exp: 1.05, cl: 0.1 },
  'room-warm': { ky: [0.03, 0.1, 0.24, 0.52, 0.78, 0.92, 0.985], sat: [1, 0.9, 1], tS: [0.06, -0.008], tM: [0.025, -0.006], tH: [0.016, -0.006], vig: [0.3, 0.45], exp: 1, cl: 0.3 },
  'dentist': { ky: [0.04, 0.13, 0.255, 0.49, 0.76, 0.93, 1], sat: [1.05, 1.35, 1.3], tS: [0.03, -0.006], tM: [0, -0.006], tH: [0.0, 0.0], vig: [0.12, 0.45], exp: 0.97, cl: 0.45 },
  'parade-golden': { ky: [0.03, 0.12, 0.26, 0.5, 0.76, 0.93, 0.995], sat: [0.85, 0.8, 0.95], tS: [0.05, 0.0], tM: [0.02, -0.008], tH: [-0.006, 0.004], vig: [0.22, 0.42], exp: 0.95, cl: 0.15 },
  'atom-cold': { ky: [0.02, 0.075, 0.185, 0.43, 0.72, 0.89, 0.99], sat: [1.05, 1.1, 1.1], tS: [0.01, 0.02], tM: [0, 0], tH: [-0.006, 0.004], vig: [0.3, 0.4], exp: 0.95, cl: 0.25 },
  'atom-hot': { ky: [0.02, 0.07, 0.18, 0.42, 0.72, 0.91, 1], sat: [1.1, 1.1, 1], tS: [-0.035, 0.025], tM: [-0.01, 0.01], tH: [-0.015, 0.01], vig: [0.28, 0.4], exp: 1, cl: 0.1 },
  'hangar': { ky: [0.025, 0.08, 0.19, 0.43, 0.71, 0.88, 0.98], sat: [1.1, 1.25, 1.05], tS: [0.02, 0.012], tM: [0.005, 0], tH: [-0.03, 0.015], vig: [0.3, 0.4], exp: 0.9, cl: 0.25 },
};
export const GRADE_DEFAULT = 'room-warm';
// which preset a location uses when a shot has no `grade` field ('atom' blends atom-cold -> atom-hot by heat)
export const GRADE_BY_LOC = { conf: 'room-warm', ext: 'day-warm', parade: 'parade-golden', hangar: 'hangar', dent: 'dentist', atom: 'atom' };
// bloom: threshold above every lit surface (max lit scene luminance ~0.9-1.2) so only emissives (lamps 1.4+, bulbs ~1.9,
// flames, glowing cube) bloom; strength/radius slightly up so those glows read.
export const BLOOM = { strength: 0.8, radius: 0.55, threshold: 1.25 };

const E_CB = [0.0, -0.18733, 1.8556], E_CR = [1.5748, -0.46813, 0.0];
const tintV = (t) => new THREE.Vector3(t[0] * E_CB[0] + t[1] * E_CR[0], t[0] * E_CB[1] + t[1] * E_CR[1], t[0] * E_CB[2] + t[1] * E_CR[2]);
const KX = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
function mono(ky) {
  const n = 7, h = [], d = [], m = new Array(n).fill(0);
  for (let k = 0; k < n - 1; k++) { h.push(KX[k + 1] - KX[k]); d.push((ky[k + 1] - ky[k]) / h[k]); }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let k = 1; k < n - 1; k++) {
    if (d[k - 1] * d[k] <= 0) { m[k] = 0; continue; }
    const w1 = 2 * h[k] + h[k - 1], w2 = h[k] + 2 * h[k - 1]; m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k]);
  }
  return m;
}

export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, texel: { value: new THREE.Vector2(1 / 720, 1 / 1280) },
    ky: { value: KX.slice() }, km: { value: [1, 1, 1, 1, 1, 1, 1] },
    sat: { value: new THREE.Vector3(1, 1, 1) },
    tS: { value: new THREE.Vector3() }, tM: { value: new THREE.Vector3() }, tH: { value: new THREE.Vector3() },
    vig: { value: new THREE.Vector2(0.1, 0.45) }, clarity: { value: 0 }, amount: { value: 1 }, flash: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 texel;
uniform float ky[7]; uniform float km[7];
uniform vec3 sat; uniform vec3 tS; uniform vec3 tM; uniform vec3 tH;
uniform vec2 vig; uniform float clarity; uniform float amount; uniform float flash;
varying vec2 vUv;
float herm(float v, float x0, float x1, float y0, float y1, float m0, float m1) {
  float h = x1 - x0, t = (v - x0) / h, t2 = t * t, t3 = t2 * t;
  return (2.0*t3 - 3.0*t2 + 1.0)*y0 + (t3 - 2.0*t2 + t)*h*m0 + (-2.0*t3 + 3.0*t2)*y1 + (t3 - t2)*h*m1;
}
float curve(float v) {
  v = clamp(v, 0.0, 1.0);
  if (v < 0.1)  return herm(v, 0.0, 0.1, ky[0], ky[1], km[0], km[1]);
  if (v < 0.25) return herm(v, 0.1, 0.25, ky[1], ky[2], km[1], km[2]);
  if (v < 0.5)  return herm(v, 0.25, 0.5, ky[2], ky[3], km[2], km[3]);
  if (v < 0.75) return herm(v, 0.5, 0.75, ky[3], ky[4], km[3], km[4]);
  if (v < 0.9)  return herm(v, 0.75, 0.9, ky[4], ky[5], km[4], km[5]);
  return herm(v, 0.9, 1.0, ky[5], ky[6], km[5], km[6]);
}
void main() {
  const vec3 W = vec3(0.2126, 0.7152, 0.0722);
  vec4 s4 = texture2D(tDiffuse, vUv); vec3 src = s4.rgb;
  vec3 c = src;
  if (clarity > 0.0) {
    vec2 o = texel * 1.5;
    float yb = 0.25 * (dot(texture2D(tDiffuse, vUv + vec2(o.x, o.y)).rgb, W) + dot(texture2D(tDiffuse, vUv + vec2(-o.x, o.y)).rgb, W)
                     + dot(texture2D(tDiffuse, vUv + vec2(o.x, -o.y)).rgb, W) + dot(texture2D(tDiffuse, vUv + vec2(-o.x, -o.y)).rgb, W));
    c = clamp(c + clarity * (dot(c, W) - yb), 0.0, 1.0);
  }
  c = vec3(curve(c.r), curve(c.g), curve(c.b));
  float y = dot(c, W);
  float wS = 1.0 - smoothstep(0.0, 0.55, y), wH = smoothstep(0.45, 1.0, y), wM = 1.0 - wS - wH;
  float s = sat.y + (sat.x - sat.y) * wS + (sat.z - sat.y) * wH;
  c = vec3(y) + s * (c - vec3(y));
  c += wS * tS + wM * tM + wH * tH;
  float r = length(vUv * 2.0 - 1.0) * 0.70710678;
  c *= 1.0 - vig.x * smoothstep(vig.y, 1.0, r);
  c = clamp(c, 0.0, 1.0);
  c = mix(src, c, amount);
  c = mix(c, vec3(1.0, 0.97, 0.9), flash);
  gl_FragColor = vec4(c, s4.a);
}`,
};

/** linear blend of two presets (crossfades, heat) */
export function blendGrade(a, b, t) {
  if (!b || t <= 0) return a; if (t >= 1) return b;
  const L = (x, y) => x + (y - x) * t, LA = (x, y) => x.map((v, i) => L(v, y[i]));
  return { ky: LA(a.ky, b.ky), sat: LA(a.sat, b.sat), tS: LA(a.tS, b.tS), tM: LA(a.tM, b.tM), tH: LA(a.tH, b.tH),
    vig: LA(a.vig, b.vig), exp: L(a.exp, b.exp), cl: L(a.cl || 0, b.cl || 0) };
}
/** preset for a shot: shot.grade (name) or its location's default; 'atom' follows the lattice heat (0..1) */
export function gradeForShot(shot, heat = 0) {
  const name = (shot && shot.grade) || GRADE_BY_LOC[shot && shot.loc] || GRADE_DEFAULT;
  if (name === 'atom') return blendGrade(GRADES['atom-cold'], GRADES['atom-hot'], heat);
  return GRADES[name] || GRADES[GRADE_DEFAULT];
}
/** write a preset into the ShaderPass uniforms */
export function applyGrade(pass, p, w, h) {
  const u = pass.uniforms;
  u.ky.value = p.ky.slice(); u.km.value = mono(p.ky);
  u.sat.value.set(p.sat[0], p.sat[1], p.sat[2]);
  u.tS.value.copy(tintV(p.tS)); u.tM.value.copy(tintV(p.tM)); u.tH.value.copy(tintV(p.tH));
  u.vig.value.set(p.vig[0], p.vig[1]); u.clarity.value = p.cl || 0;
  if (w && h) u.texel.value.set(1 / w, 1 / h);
}
