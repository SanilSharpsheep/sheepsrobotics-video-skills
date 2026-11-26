// Thin-lens depth of field as a plain three.js Pass (port of the toolkit's templates/bridge/lensblur.ts).
// CoC radius (px at 1080x1920) = blur * |1 - focus / depth|, x nearScale in front of the focus plane, clamped to maxCoC.
// Every pixel size is scaled in the shader by (buffer height / 1920), so a still at --scale 0.5 looks like the final.
//   pre  : small gather over 0.29 x the CoC; fills the gaps between the main taps (smooth disc, no ghost copies).
//   main : Vogel-disc gather over 0.96 x the CoC + a near-field gather that lets a blurred foreground object spread
//          over the sharper pixels behind it.
// Occlusion rules: a sample counts only if its own CoC reaches this pixel; a farther sample never spreads wider than
// this pixel's own CoC (sharp subjects keep clean silhouettes, no halos); result renormalised by accepted weights.
// Depth comes from the scene render itself (DepthTexture on the composer targets and on the crossfade target), so
// alphaTest cards are exact: discarded texels write no depth, the background around a character is blurred.
// Fixed sample pattern: no noise, no shimmer. Disabled (or blur 0) = a copy.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { cardPoint } from './world.js';

const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const frag = /* glsl */ `
#include <packing>
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform float cameraNear, cameraFar;
uniform float focus;      // focus distance along the view axis (m)
uniform float cInf;       // blur-disc radius (px at 1080x1920) of things at infinity; 0 = off
uniform float nearScale;  // extra blur in front of the focus plane
uniform float maxCoC;     // px at 1080x1920
uniform vec2 res;         // buffer size in px
varying vec2 vUv;
#define GOLDEN 2.39996323
float cocAt(float d, float s) {
  float c = cInf * s * (1.0 - focus / max(d, 1e-3));
  if (c < 0.0) c *= nearScale;
  return clamp(c, -maxCoC * s, maxCoC * s);
}
float distAt(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar); }
void main() {
  vec4 inputColor = texture2D(tColor, vUv);
  if (cInf < 0.25) { gl_FragColor = inputColor; return; }
  vec2 texel = 1.0 / res;
  float s = res.y / 1920.0;
  float d0 = distAt(vUv);
  float r0 = abs(cocAt(d0, s));
  float R = r0 * SPREAD;
  vec3 acc = inputColor.rgb; float wsum = 1.0;
  if (R > 0.5) {
    for (int i = 0; i < TAPS; i++) {
      float rr = sqrt((float(i) + 0.5) / float(TAPS)) * R;
      float a = float(i) * GOLDEN + ROT;
      vec2 suv = vUv + vec2(cos(a), sin(a)) * rr * texel;
      float ds = distAt(suv);
      float rs = abs(cocAt(ds, s)) * SPREAD;
      if (ds > d0) rs = min(rs, R);
      float w = clamp(rs - rr + 0.5, 0.0, 1.0);
      acc += texture2D(tColor, suv).rgb * w; wsum += w;
    }
  }
  vec3 col = acc / wsum;
#if NEAR_TAPS > 0
  float M = maxCoC * s;
  vec3 fg = vec3(0.0); float fw = 0.0, cov = 0.0;
  for (int i = 0; i < NEAR_TAPS; i++) {
    float rr = sqrt((float(i) + 0.5) / float(NEAR_TAPS)) * M;
    if (rr <= R) continue;
    float a = float(i) * GOLDEN + 1.0;
    vec2 suv = vUv + vec2(cos(a), sin(a)) * rr * texel;
    float ds = distAt(suv);
    if (ds >= d0 * 0.97) continue;
    float rs = abs(cocAt(ds, s));
    float w = clamp(rs - rr + 0.5, 0.0, 1.0);
    fg += texture2D(tColor, suv).rgb * w; fw += w;
    cov += w * (M * M) / max(rs * rs, 1.0);
  }
  if (fw > 0.0) col = mix(col, fg / fw, clamp(cov / float(NEAR_TAPS), 0.0, 1.0));
#endif
  gl_FragColor = vec4(col, inputColor.a);
}`;

function stageMat(taps, spread, nearTaps, rot, maxCoC, nearScale) {
  return new THREE.ShaderMaterial({
    defines: { TAPS: taps, SPREAD: spread.toFixed(4), NEAR_TAPS: nearTaps, ROT: rot.toFixed(4) },
    uniforms: {
      tColor: { value: null }, tDepth: { value: null }, cameraNear: { value: 0.05 }, cameraFar: { value: 900 },
      focus: { value: 10 }, cInf: { value: 0 }, nearScale: { value: nearScale }, maxCoC: { value: maxCoC }, res: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false,
  });
}

/** HalfFloat render target with a DepthTexture: pass it to `new EffectComposer(gl, lensTarget(w, h))` and use the
 *  same options for the crossfade target, so every scene render leaves its depth for the lens pass. */
// clone()/copy() would share the depth texture's Source, and three caches GL textures per Source: the composer's two
// buffers would then share ONE depth texture (feedback loop, black frames). Give every copy its own DepthTexture.
class DepthRT extends THREE.WebGLRenderTarget {
  copy(src) { super.copy(src); if (src.depthTexture) this.depthTexture = new THREE.DepthTexture(src.width, src.height); return this; }
}
export function lensTarget(w, h, extra = {}) {
  return new DepthRT(w, h, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(w, h), ...extra });
}

/** Thin-lens DOF pass. Set `a` (main shot) and `b` (crossfade target, optional) each frame:
 *  { camera, focus (m along view axis), blur (px radius at infinity @1080x1920) }. When B is blurred the result is in
 *  `texB` (else null) — MixPass should read `lens.texB || dual.rtB.texture`.
 *  SwiftShader budget: pre 12 + main 48 + near 24 taps (the template used 16/64/32). */
export class LensBlurPass extends Pass {
  constructor({ maxCoC = 24, nearScale = 1.2, preTaps = 12, taps = 48, nearTaps = 24 } = {}) {
    super(); this.needsSwap = true;
    this.pre = stageMat(preTaps, 0.287, 0, 0.61, maxCoC, nearScale);
    this.main = stageMat(taps, 0.958, nearTaps, 0, maxCoC, nearScale);
    this.fsq = new FullScreenQuad(this.main);
    this.tmp = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.outB = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.a = { camera: null, focus: 10, blur: 0 }; this.b = null; this.srcB = null; this.texB = null;
  }
  setSize(w, h) { this.tmp.setSize(w, h); this.outB.setSize(w, h); }
  _blur(renderer, src, dst, p) {
    const w = src.width, h = src.height;
    const stage = (mat, color, out) => {
      const u = mat.uniforms; u.tColor.value = color; u.tDepth.value = src.depthTexture; u.res.value.set(w, h);
      u.cameraNear.value = p.camera.near; u.cameraFar.value = p.camera.far; u.focus.value = p.focus; u.cInf.value = p.blur;
      this.fsq.material = mat; renderer.setRenderTarget(out); this.fsq.render(renderer);
    };
    if (p.blur >= 0.25 && src.depthTexture) { stage(this.pre, src.texture, this.tmp); stage(this.main, this.tmp.texture, dst); }
    else { const b = p.blur; p.blur = 0; stage(this.main, src.texture, dst); p.blur = b; }   // plain copy
  }
  render(renderer, writeBuffer, readBuffer) {
    if (this.tmp.width !== readBuffer.width || this.tmp.height !== readBuffer.height) this.setSize(readBuffer.width, readBuffer.height);
    this._blur(renderer, readBuffer, this.renderToScreen ? null : writeBuffer, this.a);
    this.texB = null;
    if (this.b && this.srcB && this.b.blur >= 0.25) { this._blur(renderer, this.srcB, this.outB, this.b); this.texB = this.outB.texture; }
  }
  dispose() { this.pre.dispose(); this.main.dispose(); this.tmp.dispose(); this.outB.dispose(); this.fsq.dispose(); }
}

// ---------------- per-shot lens settings ----------------
const _fwd = new THREE.Vector3(), _p = new THREE.Vector3();
const ss = (t) => t * t * (3 - 2 * t);
/** keyed value: number, or [[frame, value], ...] (smoothstep between keys), or (f) => number */
export function keyed(v, f, dflt = 0) {
  if (v == null) return dflt;
  if (typeof v === 'number') return v;
  if (typeof v === 'function') return v(f);
  if (f <= v[0][0]) return v[0][1];
  for (let i = 0; i + 1 < v.length; i++) {
    const [f0, a] = v[i], [f1, b] = v[i + 1];
    if (f < f1) return a + (b - a) * ss((f - f0) / Math.max(1, f1 - f0));
  }
  return v[v.length - 1][1];
}
/** Lens for one shot at frame f. shot.blur: px radius at infinity @1080x1920 (number | keys | fn); falls back to
 *  legacy shot.ap x 8. shot.focus: undefined = the camera's look point; a number = metres along the view axis;
 *  a card name ('muzzey') = that character's eyes; a THREE.Vector3; or (f, world) => Vector3 | number. */
export function lensFor(shot, f, cam, look, world) {
  const blur = keyed(shot.blur, f, (shot.ap || 0) * 8);
  let fp = shot.focus;
  if (typeof fp === 'function') fp = fp(f, world);
  if (typeof fp === 'string') { const cd = world.cards[fp]; fp = cd ? cardPoint(cd, 300, 280) : look; }
  if (fp == null) fp = look;
  cam.getWorldDirection(_fwd);
  const focus = typeof fp === 'number' ? fp : _p.copy(fp).sub(cam.position).dot(_fwd);
  return { camera: cam, focus: Math.max(0.05, focus), blur };
}
