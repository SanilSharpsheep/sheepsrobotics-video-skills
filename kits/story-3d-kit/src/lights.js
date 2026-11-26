// Motivated lighting rig, one per location (replaces world.js LIGHT / applyLight).
// One FIXED set of lights is reused by every location (1 hemi + 1 directional + 3 spots + 2 points), so the light
// count never changes and no shader is recompiled between shots / during A-B crossfades. applyLight(w, loc) moves and
// recolours that set for the location being rendered (DualRenderPass calls it once per camera).
//
// Also owned here: the toon ramp (kit.js gradMap, patched in place so the key actually models form), the visible
// practicals (pendant lamps, bulbs, glowing windows), additive light-shaft prisms + dust motes in the beams, a window
// "cookie" (blinds / panes) projected by the sun spot so light patches land on floor, table and props, and a per-card
// tint estimated from the rig (cards are MeshBasic, so this is how they pick up the scene light).
//
// Shadow casters (for the SHADOWS area): RIG.casterFor(loc) returns the light that should cast; see CASTER below.
import * as THREE from 'three';
import { gradMap, hash, dotTex, outlined, toon } from './kit.js';
import { LOC } from './story.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);

// ---------------- toon ramp ----------------
// three's toon samples the ramp at dot(N,L)*0.5+0.5, unclamped: the old ramp (150,205,255) gave back faces 59 % of the
// key, i.e. no form shadow at all. Reference same-surface shade/lit ~0.5 (cast) and down to 0.07 on turned-away faces
// (lighting.md R03-R05, M06). Bands: N.L < -0.5 -> 0, -0.5..0 -> 0.16, 0..0.5 -> 0.62, > 0.5 -> 1.0. The hemisphere
// fill is NOT banded, so the shade side keeps the cool fill colour instead of going black.
export const RAMP = [0, 41, 158, 255];
function patchRamp() {
  const t = gradMap(); const d = new Uint8Array(RAMP.length * 4);
  RAMP.forEach((v, i) => { d.set([v, v, v, 255], i * 4); });
  t.image = { data: d, width: RAMP.length, height: 1 }; t.needsUpdate = true;
}

// ---------------- per-location rig table ----------------
// hemi: [sky, ground, I]   key: directional, dir = unit-ish vector TOWARD the light, focus = target
// win: sun through windows = cookie spot (decay 0); d = travel direction of the light; rects = window openings
//      (all on walls facing +z): c centre, w, h, mull (vertical bars), slats (horizontal blinds), shaft = beam card
//      strength, dust = mote count multiplier
// spots: up to 3 practical spots [pos, target, colour, I, angle, penumbra, distance]
// pB: coloured rim / bounce point [pos, colour, I, distance]
// card: how much card tint follows the light (0 = fixed) + floor brightness
const ox = LOC.shop, bx = LOC.gears;
export const LIGHTS = {
  shop: { // team workshop, evening: cool daylight from the left window + a warm desk lamp over the printer
    hemi: ['#c8c4e8', '#6a4c3c', 0.55],
    key: { col: '#ffe2bc', I: 1.1, dir: [-0.5, 0.85, 0.45], focus: [ox, 0.9, -0.2] },
    win: null,
    spots: [[[ox - 0.4, 2.3, 0.6], [ox - 0.5, 1.3, 0.05], '#ffc884', 4, 0.7, 0.6, 4], [[ox - 2.1, 2.0, 0.3], [ox - 0.3, 0.9, -0.2], '#cfe0ff', 9, 0.5, 0.8, 6], null],
    pB: [[ox + 0.9, 1.4, 0.8], '#8f9cf0', 1.5, 4],
    card: 0.75,
  },
  gears: { // blueprint explainer: cold blue key + violet back rim
    hemi: ['#4a6ad8', '#0a0a26', 0.5],
    key: { col: '#b4ccff', I: 2.6, dir: [0.4, 0.7, 0.8], focus: [bx, 1.6, 0] },
    win: null, spots: [null, null, null],
    pB: [[bx, 3.2, -2], '#b46cff', 10, 12],
    card: 0,
  },
};
export const CASTER = { shop: 'key', gears: 'key' };

// ---------------- helpers ----------------
const unit = (a) => V(a[0], a[1], a[2]).normalize();
function rectCorners(r) { const [x, y, z] = r.c, w = r.w / 2, h = r.h / 2; return [V(x - w, y - h, z), V(x + w, y - h, z), V(x + w, y + h, z), V(x - w, y + h, z)]; }

// sun spot placement + cookie painted by projecting the real window openings through the spot's own camera
function winSetup(cfg) {
  const d = unit(cfg.d); const ctr = V(0, 0, 0); cfg.rects.forEach((r) => ctr.add(V(...r.c))); ctr.multiplyScalar(1 / cfg.rects.length);
  const pos = ctr.clone().addScaledVector(d, -cfg.R), tgt = ctr.clone().addScaledVector(d, 2);
  let ang = 0, near = 0;
  cfg.rects.forEach((r) => rectCorners(r).forEach((p) => { const v = p.clone().sub(pos); ang = Math.max(ang, v.angleTo(d)); near = Math.max(near, v.dot(d)); }));
  ang *= 1.12;
  const cam = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * ang), 1, 0.1, 100); cam.position.copy(pos); cam.lookAt(tgt); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const P = (p) => { const n = p.clone().project(cam); return [(n.x * 0.5 + 0.5) * S, (1 - (n.y * 0.5 + 0.5)) * S]; };
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const quad = (q) => { g.beginPath(); g.moveTo(...q[0]); for (let i = 1; i < 4; i++) g.lineTo(...q[i]); g.closePath(); g.fill(); };
  g.filter = 'blur(2px)';
  cfg.rects.forEach((r) => {
    const k = rectCorners(r).map(P); // bl, br, tr, tl
    g.fillStyle = '#fff'; quad(k);
    g.fillStyle = '#000';
    const nm = r.mull || 0; for (let i = 1; i <= nm; i++) { const t = i / (nm + 1), bw = 0.035 * (1.2 / r.w); quad([lerp2(k[0], k[1], t - bw), lerp2(k[0], k[1], t + bw), lerp2(k[3], k[2], t + bw), lerp2(k[3], k[2], t - bw)]); }
    if (r.cross) { const bw = 0.035; quad([lerp2(k[0], k[3], 0.5 - bw), lerp2(k[1], k[2], 0.5 - bw), lerp2(k[1], k[2], 0.5 + bw), lerp2(k[0], k[3], 0.5 + bw)]); }
    const ns = r.slats || 0; for (let i = 0; i < ns; i++) { const t0 = (i + 0.55) / ns, t1 = (i + 0.95) / ns; quad([lerp2(k[0], k[3], t0), lerp2(k[1], k[2], t0), lerp2(k[1], k[2], t1), lerp2(k[0], k[3], t1)]); }
    // frame border
    g.strokeStyle = '#000'; g.lineWidth = 6; g.beginPath(); g.moveTo(...k[0]); for (let i = 1; i < 4; i++) g.lineTo(...k[i]); g.closePath(); g.stroke();
  });
  g.filter = 'none';
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace;
  const px = g.getImageData(0, 0, S, S).data;
  return { d, pos, tgt, ang, near: near + 0.25, tex, cam, sample: (p) => { const n = p.clone().project(cam); if (n.z > 1 || Math.abs(n.x) > 1 || Math.abs(n.y) > 1) return 0; const i = Math.floor((1 - (n.y * 0.5 + 0.5)) * (S - 1)) * S + Math.floor((n.x * 0.5 + 0.5) * (S - 1)); return px[i * 4] / 255; } };
}

// additive light-shaft prism from a window opening along the light direction
const SHAFT_VS = `varying vec2 vUv; varying float vDist; varying float vF;
void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vDist = -mv.z;
  vec3 n = normalize(normalMatrix * normal); vF = 1.0 - abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`;
const SHAFT_FS = `uniform vec3 uCol; uniform float uI; uniform float uT; uniform float uSeed; varying vec2 vUv; varying float vDist; varying float vF;
void main(){ float v = clamp(vUv.y, 0.0, 1.0); float a = pow(1.0 - v, 1.6) * smoothstep(0.0, 0.05, v);
  a *= pow(max(sin(3.14159 * clamp(vUv.x, 0.0, 1.0)), 0.0), 0.8);
  a *= 0.72 + 0.28 * sin(vUv.x * 23.0 + uSeed * 7.0 + v * 4.0 + uT * 0.015);
  a *= 0.55 + 0.45 * vF;
  a *= smoothstep(0.35, 1.8, vDist);
  gl_FragColor = vec4(max(uCol * a * uI, 0.0), 1.0); }`;
function shaftMesh(r, d, len, col, seed) {
  const c0 = rectCorners(r), pos = [], uv = [], idx = [];
  // inset slightly so the shaft starts inside the frame
  for (let s = 0; s < 4; s++) { const a = c0[s], b = c0[(s + 1) % 4]; const base = pos.length / 3;
    for (const [p, u, v] of [[a, 0, 0], [b, 1, 0], [b.clone().addScaledVector(d, len), 1, 1], [a.clone().addScaledVector(d, len), 0, 1]]) { pos.push(p.x, p.y, p.z + 0.04); uv.push(u, v); }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({ uniforms: { uCol: { value: C(col) }, uI: { value: 0 }, uT: { value: 0 }, uSeed: { value: seed } }, vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 5; mesh.frustumCulled = false; return mesh;
}
// dust motes floating inside a beam (only bright where the beam is)
const DUST_VS = `uniform float uT; uniform float uScale; attribute float aSeed; varying float vA;
void main(){ vec3 p = position; float s = aSeed;
  p += vec3(sin(uT * 0.021 + s * 40.0) * 0.05, sin(uT * 0.013 + s * 17.0) * 0.06 - fract(uT * 0.0015 + s) * 0.08, cos(uT * 0.017 + s * 29.0) * 0.05);
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  vA = (0.45 + 0.55 * sin(uT * 0.09 + s * 60.0)) * smoothstep(0.3, 1.2, -mv.z);
  gl_PointSize = uScale * (0.006 + 0.008 * fract(s * 13.0)) / -mv.z; }`;
const DUST_FS = `uniform sampler2D uMap; uniform vec3 uCol; uniform float uI; varying float vA;
void main(){ float a = texture2D(uMap, gl_PointCoord).a; gl_FragColor = vec4(uCol * a * vA * uI, 1.0); }`;
let _dot;
function dustPoints(r, d, len, n, col, seed) {
  const c = rectCorners(r), pos = [], sd = [];
  for (let i = 0; i < n; i++) { const u = 0.1 + 0.8 * hash(i, seed, 1), v = 0.1 + 0.8 * hash(i, seed, 2), t = 0.08 + 0.75 * hash(i, seed, 3);
    const p = c[0].clone().lerp(c[1], u).lerp(c[3].clone().lerp(c[2], u), v).addScaledVector(d, len * t); pos.push(p.x, p.y, p.z); sd.push(hash(i, seed, 4)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(sd, 1));
  _dot = _dot || dotTex();
  const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uScale: { value: 640 }, uMap: { value: _dot }, uCol: { value: C(col) }, uI: { value: 0 } }, vertexShader: DUST_VS, fragmentShader: DUST_FS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const pts = new THREE.Points(g, m); pts.renderOrder = 6; pts.frustumCulled = false;
  pts.onBeforeRender = (renderer) => { m.uniforms.uScale.value = renderer.getDrawingBufferSize(_v2).y * 0.5; };
  return pts;
}
const _v2 = new THREE.Vector2();

// conference-room pendant: green enamel shade, glowing inside, bare bulb that blooms
function pendant(scene, x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 3.0 - y, 6), toon('#241a1c')); cord.position.y = (3.0 - y) / 2 + 0.1; g.add(cord);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.27, 0.2, 28, 1, true), toon('#2f6a52', { side: THREE.DoubleSide })); outlined(shade, 0.008); g.add(shade);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.05, 16), toon('#c9a24a')); cap.position.y = 0.12; outlined(cap, 0.005); g.add(cap);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.265, 0.195, 28, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.55, 0.8), side: THREE.BackSide })); g.add(inner);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6.5, 3.6) })); bulb.position.y = -0.07; g.add(bulb);
  scene.add(g); return g;
}

// ---------------- install ----------------
export function installLights(w) {
  const scene = w.scene;
  patchRamp();
  // drop every light world.js made except hemi + key; the fixed rig below replaces them
  const old = []; scene.traverse((o) => { if (o.isLight && o !== w.hemi && o !== w.key) old.push(o); });
  old.forEach((o) => o.parent.remove(o));
  const R = { hemi: w.hemi, key: w.key, spots: [], points: [], win: null, wins: {}, shafts: {}, loc: null, f: 0 };
  scene.add(w.key.target);
  // cookie spot (sun through windows) + 2 practical spots; every spot carries a map so the spot-map count is constant
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  R.win = new THREE.SpotLight('#ffffff', 0, 0, 0.5, 0, 0); scene.add(R.win); scene.add(R.win.target);
  for (let i = 0; i < 2; i++) { const s = new THREE.SpotLight('#ffffff', 0, 6, 0.7, 0.6, 2); scene.add(s); scene.add(s.target); R.spots.push(s); }
  R.blank = blank; R.win.map = blank;
  for (let i = 0; i < 2; i++) { const p = new THREE.PointLight('#ffffff', 0, 5, 2); scene.add(p); R.points.push(p); }
  // per-location window cookies, shafts, dust
  for (const [loc, L] of Object.entries(LIGHTS)) {
    if (!L.win) continue; const ws = winSetup(L.win); R.wins[loc] = ws; R.shafts[loc] = [];
    L.win.rects.forEach((r, i) => { const len = (r.c[1] + r.h / 2) / -ws.d.y * 0.98; const sm = shaftMesh(r, ws.d, len, L.win.col, i + 1); scene.add(sm); R.shafts[loc].push(sm);
      const dp = dustPoints(r, ws.d, len, Math.round(70 * L.win.dust), L.win.col, i + 3); scene.add(dp); R.shafts[loc].push(dp); });
  }
  // practicals: conference pendants replace the flat ceiling discs; glow up windows/bulbs so they bloom
  const hide = []; scene.traverse((o) => { const p = o.geometry && o.geometry.parameters; if (o.isMesh && o.material.isMeshBasicMaterial && o.geometry.type === 'CylinderGeometry' && p.radiusTop === 0.35 && p.height === 0.04) hide.push(o); });
  hide.forEach((o) => { o.visible = false; });
  scene.traverse((o) => {
    if (!o.isMesh || !o.material.isMeshBasicMaterial) return; const p = o.position, wp = o.getWorldPosition(V(0, 0, 0));
    // window backdrops (outside view): overexposed so the window reads as the source
    if (o.parent && o.parent !== scene && o.geometry.type === 'PlaneGeometry' && o.material.map && Math.abs(p.z + 0.05) < 1e-3) o.material.color.setRGB(1.9, 1.8, 1.6);
    // hangar lamp discs, dentist lamp lens: hot so they bloom
    if (o.geometry.type === 'CircleGeometry' && o.material.color.r > 1.5) o.material.color.multiplyScalar(1.6);
  });
  w.rig = R;
  return R;
}

// ---------------- per frame / per pass ----------------
export function updateLights(w, f) { if (w.rig) w.rig.f = f; }

const _c = new THREE.Color(), _c2 = new THREE.Color();
function setSpot(s, a) {
  if (!a) { s.intensity = 0; return; }
  s.position.set(...a[0]); s.target.position.set(...a[1]); s.color.set(a[2]); s.intensity = a[3]; s.angle = a[4]; s.penumbra = a[5]; s.distance = a[6]; s.decay = 2;
  s.target.updateMatrixWorld(); s.updateMatrixWorld();
}
function setPoint(p, a) { if (!a) { p.intensity = 0; return; } p.position.set(...a[0]); p.color.set(a[1]); p.intensity = a[2]; p.distance = a[3]; p.decay = 2; p.updateMatrixWorld(); }

export function applyLight(w, loc) {
  const R = w.rig, L = LIGHTS[loc]; if (!R || !L) return; const f = R.f; R.loc = loc;
  let heat = 0; if (loc === 'atom' && w.atomDome) heat = Math.min(1, w.atomDome.material.uniforms.heat.value / 0.85);
  // fill
  R.hemi.color.set(L.hemi[0]); R.hemi.groundColor.set(L.hemi[1]); R.hemi.intensity = L.hemi[2];
  if (heat > 0) { R.hemi.color.lerp(_c.set(L.hemiHot[0]), heat); R.hemi.groundColor.lerp(_c.set(L.hemiHot[1]), heat); R.hemi.intensity += (L.hemiHot[2] - L.hemi[2]) * heat; }
  // key
  const k = L.key, fo = V(...k.focus); R.key.color.set(k.col); R.key.intensity = k.I;
  if (heat > 0) { R.key.color.lerp(_c.set(L.keyHot.col), heat); R.key.intensity += (L.keyHot.I - k.I) * heat; }
  R.key.position.copy(fo).addScaledVector(unit(k.dir), 40); R.key.target.position.copy(fo); R.key.target.updateMatrixWorld(); R.key.updateMatrixWorld();
  // sun through windows (cookie spot)
  const ws = R.wins[loc];
  if (ws) { R.win.position.copy(ws.pos); R.win.target.position.copy(ws.tgt); R.win.angle = ws.ang; R.win.penumbra = 0; R.win.decay = 0; R.win.distance = 0;
    R.win.color.set(L.win.col); R.win.intensity = L.win.I; R.win.map = ws.tex; R.win.shadow.camera.near = ws.near; R.win.shadow.camera.updateProjectionMatrix(); R.win.target.updateMatrixWorld(); R.win.updateMatrixWorld();
  } else { R.win.intensity = 0; R.win.map = R.blank; }
  for (const [l, arr] of Object.entries(R.shafts)) arr.forEach((m) => { m.visible = l === loc; m.material.uniforms.uI.value = l === loc ? (m.isPoints ? 1.1 : LIGHTS[l].win.shaft * 10) : 0; m.material.uniforms.uT.value = f; });
  // practical spots
  setSpot(R.spots[0], L.spots[0]); setSpot(R.spots[1], L.spots[1]);
  // points: pA = flame / heat, pB = coloured rim
  const pA = R.points[0];
  if (false && w.lighter && w.lighter.userData.flame.visible) {
    w.lighter.userData.flame.getWorldPosition(pA.position); pA.color.set('#ff9a3c'); pA.intensity = 1.0 * (w.lighter.userData.light.intensity / 0.12); pA.distance = 1.2; pA.decay = 2; pA.updateMatrixWorld();
  } else if (loc === 'atom') { const h = L.heat; setPoint(pA, [h[0], h[1], h[2] * heat * (0.85 + 0.3 * hash(Math.floor(f / 2), 3)), h[3]]); }
  else pA.intensity = 0;
  setPoint(R.points[1], L.pB);
  if (loc === 'atom' && L.pB) R.points[1].intensity = L.pB[2] * (1 - 0.6 * heat);
  // cards: tint from the light that actually reaches the card's chest/head
  if (L.card > 0) Object.values(w.cards).forEach((cd) => { if (cd.mesh.visible) cd.mat.color.copy(cardLightAt(w, cardHead(cd), cd, L)); });
}
function cardHead(cd) { const p = cd.mesh.position; return V(p.x, p.y + 1.15 * cd.scale, p.z + 0.02); }

// light estimate at a point for a camera-facing card (linear RGB, radiance of a white surface, before exposure)
const TONE_FLOOR = 0.78, TONE_MAX = 1.0;
export function cardLightAt(w, p, cd, L) {
  const R = w.rig; const n = V(Math.sin(cd.mesh.rotation.y), 0, Math.cos(cd.mesh.rotation.y));
  const e = new THREE.Color(0, 0, 0);
  e.add(_c.copy(R.hemi.color).lerp(R.hemi.groundColor, 0.35).multiplyScalar(R.hemi.intensity));
  const kd = R.key.position.clone().sub(R.key.target.position).normalize(); e.add(_c.copy(R.key.color).multiplyScalar(R.key.intensity * ramp(n.dot(kd))));
  const spot = (s, cookie) => { if (s.intensity <= 0) return; const v = s.position.clone().sub(p); const dist = v.length(); v.normalize();
    const ax = s.target.position.clone().sub(s.position).normalize(); const cosA = -v.dot(ax); const c0 = Math.cos(s.angle), c1 = Math.cos(s.angle * (1 - s.penumbra));
    let a = THREE.MathUtils.smoothstep(cosA, c0, c1); if (a <= 0) return; if (cookie) a *= cookie.sample(p);
    const att = s.decay === 0 ? 1 : 1 / Math.max(dist * dist, 0.01) * (s.distance > 0 ? Math.pow(THREE.MathUtils.clamp(1 - Math.pow(dist / s.distance, 4), 0, 1), 2) : 1);
    e.add(_c.copy(s.color).multiplyScalar(s.intensity * a * att * Math.max(0.35, ramp(n.dot(v))))); };
  spot(R.win, R.wins[R.loc]); R.spots.forEach((s) => spot(s));
  R.points.forEach((pt) => { if (pt.intensity <= 0) return; const v = pt.position.clone().sub(p); const dist = v.length();
    const att = 1 / Math.max(dist * dist, 0.01) * (pt.distance > 0 ? Math.pow(THREE.MathUtils.clamp(1 - Math.pow(dist / pt.distance, 4), 0, 1), 2) : 1); e.add(_c.copy(pt.color).multiplyScalar(pt.intensity * att * 0.8)); });
  e.multiplyScalar(1 / Math.PI);
  const lum = 0.2126 * e.r + 0.7152 * e.g + 0.0722 * e.b || 1e-3;
  const hue = _c2.setRGB(e.r / lum, e.g / lum, e.b / lum); const m = Math.max(hue.r, hue.g, hue.b); hue.multiplyScalar(1 / m);
  const t = THREE.MathUtils.clamp(TONE_FLOOR + 0.35 * lum, TONE_FLOOR, TONE_MAX);
  const out = new THREE.Color(1, 1, 1).lerp(hue, 0.35 * L.card).multiplyScalar(THREE.MathUtils.lerp(0.95, t, L.card));
  return out;
}
function ramp(ndl) { const i = Math.min(RAMP.length - 1, Math.max(0, Math.floor((ndl * 0.5 + 0.5) * RAMP.length))); return RAMP[i] / 255; }

export const RIG = { casterFor: (w, loc) => { const R = w.rig, c = CASTER[loc]; return c === 'win' ? R.win : c === 'key' ? R.key : c === 'spot0' ? R.spots[0] : null; } };
