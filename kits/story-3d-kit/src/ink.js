// Screen-space black ink for the 3D world (port of the toolkit's templates/bridge/ink.ts to a plain
// three/examples Pass, three 0.170, no postprocessing library).
//
//  1. Re-render the scene into a small non-MSAA target with one override material: view-space normal (rgb),
//     a KIND code (a) and a depth texture. Kind: 0 = empty/sky, 0.5 = occluder (character card: cut-out, no ink,
//     but it hides world lines behind it), 0.75 = "shell" (big floors / walls / ground: no concave lines between two
//     shells, so no wall/floor or baseboard lines, like the reference), 1.0 = world object.
//     Sprites, Points, Lines, inverted hulls, decals and anything with depthWrite=false are skipped (layer NOINK).
//  2. Edge mask: signed 2nd difference of 1/z (exactly 0 on planes, near side of a depth jump only) + normal-angle
//     creases at equal depth (convex full, concave * concaveGain, never shell-vs-shell). Width set by the sampling
//     radius with continuous coverage (no popping, built-in AA); widths are given at 1080x1920 and scaled by
//     output height / 1920, so half-scale stills match the full render. Width / opacity thin a little with distance.
//  3. Composite: 3x3 tent filter, near-black ink blended in display gamma, written back into the SAME target
//     (needsSwap = false). Put this pass right after the scene render and BEFORE the lens blur so the blur
//     softens the ink together with the background. extra() returns more {target, camera, fog} jobs (the
//     DualRenderPass shot-B target during crossfades), so both shots are inked before they are mixed.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export const NOINK = 3; // layer: never inked, never in the ink buffers (sprites, flames, smoke, dots, sky, decals)
export const INKOCC = 4; // layer: occluders (character cards): hide world ink behind them, get no ink themselves

const DEF = {
  color: '#050406', strength: 1.0,
  widthNear: 5.1, widthFar: 3.3, distNear: 1.5, distFar: 40, creaseScale: 0.8,
  depthLo: 0.006, depthHi: 0.018, angleLo: 35, angleHi: 50, concaveGain: 0.6,
  farOpacity: 0.85, fadeNear: 120, fadeFar: 400, fogStart: 8, fogInk: 0.45,
  shellRadius: 2.8, // world bounding radius (m) above which a mesh counts as room shell / ground
};

const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const NORMAL_VERT = /* glsl */ `
#include <common>
uniform mat3 cutUv;
varying vec3 vN;
varying vec3 vV;
varying vec2 vCut;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  vN = transformedNormal;
  vCut = (cutUv * vec3(uv, 1.0)).xy;
  #include <begin_vertex>
  #include <project_vertex>
  vV = mvPosition.xyz;
}`;
const NORMAL_FRAG = /* glsl */ `
uniform sampler2D tCut;
uniform float cut;
uniform float kind;
varying vec3 vN;
varying vec3 vV;
varying vec2 vCut;
void main() {
  if (cut > 0.0 && texture2D(tCut, vCut).a < cut) discard;
  vec3 n;
  if (dot(vN, vN) < 1e-8) n = normalize(cross(dFdx(vV), dFdy(vV)));
  else n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  gl_FragColor = vec4(n, kind);
}`;

const MASK_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tNormal;
uniform sampler2D tDepth;
uniform vec2 texel;
uniform float cNear, cFar, p00, p11;
uniform float wNear, wFar, dNear, dFar, creaseScale, depthLo, depthHi, cosLo, cosHi, concaveGain;
uniform float farOpacity, fadeNear, fadeFar, strength, pxScale;
uniform vec2 fogRange;
uniform float fogStart;
varying vec2 vUv;
const vec2 STEP[4] = vec2[4](vec2(1.0, 0.0), vec2(0.0, 1.0), vec2(1.0, 1.0), vec2(1.0, -1.0));
const float SLEN[4] = float[4](1.0, 1.0, 1.41421, 1.41421);
#define RMAX 8
float dist(vec2 uv) { return -perspectiveDepthToViewZ(textureLod(tDepth, uv, 0.0).x, cNear, cFar); }
vec3 viewPos(vec2 uv, float d) { vec2 n = uv * 2.0 - 1.0; return vec3(n.x * d / p00, n.y * d / p11, -d); }
float crease(vec3 n0, vec3 P0, float zc, float shell0, vec2 uq, float zq) {
  vec4 nq = textureLod(tNormal, uq, 0.0);
  if (nq.a < 0.6 || abs(zq - zc) > zc * depthLo) return 0.0;      // empty / card / depth jump: not a crease
  float k = 1.0 - smoothstep(cosHi, cosLo, dot(n0, nq.xyz));
  if (dot(viewPos(uq, zq) - P0, n0) > 0.0) {                       // concave fold
    bool shellQ = nq.a < 0.875;
    k *= (shell0 > 0.5 && shellQ) ? 0.0 : concaveGain;             // wall/floor, baseboard: none (reference)
  }
  return k;
}
void main() {
  vec4 nc = textureLod(tNormal, vUv, 0.0);
  if (nc.a < 0.6) { gl_FragColor = vec4(0.0); return; }            // empty, sky or a character card
  float zc = dist(vUv);
  float shell0 = nc.a < 0.875 ? 1.0 : 0.0;
  float t = clamp(log(zc / dNear) / log(dFar / dNear), 0.0, 1.0);
  float w = mix(wNear, wFar, t) * pxScale;
  float hc = 0.5 * w * creaseScale;
  float Wc = 1.0 / zc;
  vec3 n0 = nc.xyz;
  vec3 P0 = viewPos(vUv, zc);
  float eD = 0.0, eN = 0.0;
  for (int a = 0; a < 4; a++) {
    for (int r = 1; r <= RMAX; r++) {
      vec2 o = STEP[a] * texel * float(r);
      float d = (float(r) - 0.5) * SLEN[a];
      float cw = clamp(w + 0.5 - d, 0.0, 1.0);
      float ch = clamp(hc + 0.5 - d, 0.0, 1.0);
      if (cw <= 0.0 && ch <= 0.0) break;
      float z1 = dist(vUv - o), z2 = dist(vUv + o);
      float s = (1.0 / z1 + 1.0 / z2 - 2.0 * Wc) / Wc;               // < 0: this pixel is the near side
      eD = max(eD, smoothstep(depthLo, depthHi, -s) * cw);
      if (ch > 0.0) eN = max(eN, max(crease(n0, P0, zc, shell0, vUv - o, z1), crease(n0, P0, zc, shell0, vUv + o, z2)) * ch);
    }
  }
  float ink = max(eD, eN) * strength * mix(1.0, farOpacity, t) * (1.0 - smoothstep(fadeNear, fadeFar, zc));
  float f0 = max(fogRange.x, fogStart);
  float fogK = fogRange.y > f0 ? clamp((zc - f0) / (fogRange.y - f0), 0.0, 1.0) : 0.0;
  gl_FragColor = vec4(ink, fogK, 0.0, 1.0);
}`;

const COMP_FRAG = /* glsl */ `
uniform sampler2D tInput;
uniform sampler2D tMask;
uniform sampler2D tNormal;
uniform vec2 texel;
uniform vec3 inkColor;
uniform vec3 fogColor;
uniform float fogInk;
uniform int debug;
varying vec2 vUv;
vec2 m(float x, float y) { return texture2D(tMask, vUv + vec2(x, y) * texel).rg; }
void main() {
  vec2 c0 = m(0.0, 0.0), c1 = m(1.0, 0.0), c2 = m(-1.0, 0.0), c3 = m(0.0, 1.0), c4 = m(0.0, -1.0);
  float a = (4.0 * c0.r + 2.0 * (c1.r + c2.r + c3.r + c4.r)
    + m(1.0, 1.0).r + m(-1.0, 1.0).r + m(1.0, -1.0).r + m(-1.0, -1.0).r) / 16.0;
  vec4 c = texture2D(tInput, vUv);
  if (debug == 1) { gl_FragColor = vec4(vec3(1.0 - a), 1.0); return; }
  if (debug == 2) { vec4 nn = texture2D(tNormal, vUv); gl_FragColor = vec4(nn.xyz * 0.5 + 0.5, 1.0) * nn.a; return; }
  float fk = max(c0.g, max(max(c1.g, c2.g), max(c3.g, c4.g)));
  vec3 inkC = mix(inkColor, fogColor, fk * fogInk);
  vec3 g = pow(max(c.rgb, 0.0), vec3(1.0 / 2.2));
  gl_FragColor = vec4(pow(mix(g, pow(inkC, vec3(1.0 / 2.2)), a), vec3(2.2)), c.a);
}`;

const COPY_FRAG = 'uniform sampler2D tSrc; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tSrc, vUv); }';

const _s = new THREE.Vector3();
const _sph = new THREE.Sphere();

// Which ink role an object has. userData.ink = 'off' | 'occ' | 'shell' | 'world' overrides the automatic rules.
export function inkRole(o, shellRadius = DEF.shellRadius) {
  const u = o.userData.ink;
  if (u) return u;
  if (o.isSprite || o.isPoints || o.isLine) return 'off';
  if (!o.isMesh) return null;
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  const m0 = mats[0];
  if (!m0) return 'off';
  if (mats.some((m) => m.depthWrite === false || m.blending === THREE.AdditiveBlending)) return 'off'; // glows, shadows, sky
  if (m0.isShaderMaterial && m0.side === THREE.BackSide && m0.uniforms && m0.uniforms.col) return 'off'; // old inverted hull
  if (m0.isMeshBasicMaterial && m0.alphaTest > 0 && m0.map) return 'occ';                    // character card billboard
  if (mats.some((m) => m.transparent && !(m.alphaTest > 0))) return 'off';                    // decals, fading overlays
  const g = o.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  o.getWorldScale(_s);
  const r = g.boundingSphere.radius * Math.max(_s.x, _s.y, _s.z);
  return r > shellRadius ? 'shell' : 'world';
}

export class InkPass extends Pass {
  constructor(scene, camera, options = {}) {
    super();
    const o = { ...DEF, ...options };
    this.o = o;
    this.scene = scene;
    this.camera = camera;
    this.debug = 0;
    this.extra = () => []; // more jobs: [{ target, camera, fog }]
    this.needsSwap = false;
    camera.layers.enable(NOINK); camera.layers.enable(INKOCC);
    this.rt = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      generateMipmaps: false, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
    });
    this.maskRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false });
    this.tmpRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: false });

    this.normalMat = new THREE.ShaderMaterial({
      vertexShader: NORMAL_VERT, fragmentShader: NORMAL_FRAG, side: THREE.DoubleSide,
      uniforms: { tCut: { value: null }, cut: { value: 0 }, cutUv: { value: new THREE.Matrix3() }, kind: { value: 1 } },
    });
    this.normalMat.onBeforeRender = (_r, _sc, _c, _g, object, group) => {
      const mat = object.material;
      const src = Array.isArray(mat) ? mat[(group && group.materialIndex) || 0] : mat;
      const un = this.normalMat.uniforms;
      const map = src && src.alphaTest > 0 ? src.map : null;
      un.tCut.value = map; un.cut.value = map ? src.alphaTest : 0;
      if (map) { map.updateMatrix(); un.cutUv.value.copy(map.matrix); }
      const role = object.userData._inkRole;
      un.kind.value = role === 'occ' ? 0.5 : role === 'shell' ? 0.75 : 1.0;
      this.normalMat.uniformsNeedUpdate = true;
    };
    const texel = new THREE.Vector2(1, 1);
    const fs = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.maskMat = fs(MASK_FRAG, {
      tNormal: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture }, texel: { value: texel },
      cNear: { value: 0.05 }, cFar: { value: 900 }, p00: { value: 1 }, p11: { value: 1 },
      wNear: { value: o.widthNear }, wFar: { value: o.widthFar }, dNear: { value: o.distNear }, dFar: { value: o.distFar },
      creaseScale: { value: o.creaseScale }, depthLo: { value: o.depthLo }, depthHi: { value: o.depthHi },
      cosLo: { value: Math.cos((o.angleLo * Math.PI) / 180) }, cosHi: { value: Math.cos((o.angleHi * Math.PI) / 180) },
      concaveGain: { value: o.concaveGain }, farOpacity: { value: o.farOpacity }, fadeNear: { value: o.fadeNear },
      fadeFar: { value: o.fadeFar }, strength: { value: o.strength }, pxScale: { value: 1 },
      fogRange: { value: new THREE.Vector2() }, fogStart: { value: o.fogStart },
    });
    this.compMat = fs(COMP_FRAG, {
      tInput: { value: null }, tMask: { value: this.maskRT.texture }, tNormal: { value: this.rt.texture }, texel: { value: texel },
      inkColor: { value: new THREE.Color(o.color) }, fogColor: { value: new THREE.Color() }, fogInk: { value: o.fogInk }, debug: { value: 0 },
    });
    this.copyMat = fs(COPY_FRAG, { tSrc: { value: this.tmpRT.texture } });
    this.fsq = new FullScreenQuad(this.maskMat);
    this.clearCol = new THREE.Color();
  }

  // live tuning: ink.set({ widthNear: 5, concaveGain: 0 })
  set(opts) {
    Object.assign(this.o, opts);
    const u = this.maskMat.uniforms, o = this.o;
    u.wNear.value = o.widthNear; u.wFar.value = o.widthFar; u.dNear.value = o.distNear; u.dFar.value = o.distFar;
    u.creaseScale.value = o.creaseScale; u.depthLo.value = o.depthLo; u.depthHi.value = o.depthHi;
    u.cosLo.value = Math.cos((o.angleLo * Math.PI) / 180); u.cosHi.value = Math.cos((o.angleHi * Math.PI) / 180);
    u.concaveGain.value = o.concaveGain; u.farOpacity.value = o.farOpacity; u.fadeNear.value = o.fadeNear;
    u.fadeFar.value = o.fadeFar; u.strength.value = o.strength; u.fogStart.value = o.fogStart;
    this.compMat.uniforms.inkColor.value.set(o.color); this.compMat.uniforms.fogInk.value = o.fogInk;
  }

  setSize(w, h) {
    this.rt.setSize(w, h); this.maskRT.setSize(w, h); this.tmpRT.setSize(w, h);
    this.maskMat.uniforms.texel.value.set(1 / w, 1 / h);
    this.maskMat.uniforms.pxScale.value = h / 1920; // widths are specified at 1080x1920
  }

  // put every mesh on its ink layer (cheap; run each frame so lazily added objects are covered)
  classify() {
    const R = this.o.shellRadius;
    this.scene.traverse((o) => {
      const role = inkRole(o, R);
      if (!role) return;
      o.userData._inkRole = role;
      if (role === 'off') o.layers.set(NOINK);
      else if (role === 'occ') o.layers.set(INKOCC);
      else if (o.layers.mask & ((1 << NOINK) | (1 << INKOCC))) o.layers.set(0);
    });
  }

  inkTarget(renderer, target, cam, fog) {
    const scene = this.scene;
    const mask = cam.layers.mask, override = scene.overrideMaterial, bg = scene.background;
    const shadowAuto = renderer.shadowMap.autoUpdate, autoClear = renderer.autoClear;
    renderer.getClearColor(this.clearCol); const clearAlpha = renderer.getClearAlpha();
    // 1) world + occluder normals / kind / depth (no sprites, sky, hulls; shadow maps untouched)
    cam.layers.set(0); cam.layers.enable(INKOCC);
    scene.overrideMaterial = this.normalMat; scene.background = null;
    renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.rt); renderer.clear(true, true, false);
    renderer.render(scene, cam);
    cam.layers.mask = mask; scene.overrideMaterial = override; scene.background = bg;
    renderer.shadowMap.autoUpdate = shadowAuto; renderer.setClearColor(this.clearCol, clearAlpha);
    // 2) mask
    const u = this.maskMat.uniforms, e = cam.projectionMatrix.elements;
    u.cNear.value = cam.near; u.cFar.value = cam.far; u.p00.value = e[0]; u.p11.value = e[5];
    if (fog && fog.isFog) { u.fogRange.value.set(fog.near, fog.far); this.compMat.uniforms.fogColor.value.copy(fog.color); }
    else u.fogRange.value.set(0, 0);
    this.fsq.material = this.maskMat; renderer.setRenderTarget(this.maskRT); this.fsq.render(renderer);
    // 3) composite into tmp, 4) copy back (colour only)
    this.compMat.uniforms.tInput.value = target.texture; this.compMat.uniforms.debug.value = this.debug;
    this.fsq.material = this.compMat; renderer.setRenderTarget(this.tmpRT); this.fsq.render(renderer);
    this.fsq.material = this.copyMat; renderer.setRenderTarget(target); this.fsq.render(renderer);
    renderer.autoClear = autoClear;
  }

  render(renderer, writeBuffer, readBuffer) {
    this.classify();
    this.inkTarget(renderer, readBuffer, this.camera, this.scene.fog);
    for (const j of this.extra()) this.inkTarget(renderer, j.target, j.camera, j.fog);
  }

  dispose() {
    this.rt.depthTexture.dispose(); this.rt.dispose(); this.maskRT.dispose(); this.tmpRT.dispose();
    this.normalMat.dispose(); this.maskMat.dispose(); this.compMat.dispose(); this.copyMat.dispose(); this.fsq.dispose();
  }
}
