// SETS pass: set dressing for every location (dense, layered sets like the reference).
// Everything here is NEW geometry added after the base world is built; nothing in world.js is changed except one call:
//   dressSets(scene, W0)   (at the end of buildWorld, after the crowd cards are parked, before `return W0`)
// Design rules (from the look-match study):
//  - 3-4 depth layers per shot: a near foreground object at 0.3-0.5 x the focus distance on key shots, a busy
//    midground, a detailed background, and a far layer seen through windows / in the haze.
//  - props are built from parts (rounded "bevel" boxes, rims, handles, labels), with ink outlines.
//  - cheap to render: each location's dressing is merged into a few meshes (vertex colours, one ink hull each).
//  - nothing may block the cameras or the characters: every piece is tested against sight lines sampled from the
//    SHOTS camera paths (camera -> look point and camera -> every character card) and dropped if it is in the way;
//    every merged piece also leaves an invisible Box proxy so the Check composition still sees it as a solid.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toon, outlined, hash } from './kit.js';
import { canvasTex } from './props.js';
import { SHOTS, cameraFor, LOC } from './story.js';

// ---------------------------------------------------------------- sight lines
const _v = new THREE.Vector3();
const HALF_H = Math.tan(THREE.MathUtils.degToRad(35 + 4)), HALF_W = Math.tan(THREE.MathUtils.degToRad(21.6 + 4)); // fov 70 at 720x1280, + margin
function sightFor(loc, targetsAt) {
  const rays = [], cams = [];
  for (const s of SHOTS) {
    if (s.loc !== loc) continue;
    for (let f = s.f0 - 4; f <= s.f1 + 4; f += 2) {
      const c = cameraFor(s, f); cams.push(c.pos.clone());
      // camera basis: only targets inside the frame (plus a margin) need a clear line
      const fw = c.look.clone().sub(c.pos).normalize(), rt = new THREE.Vector3().crossVectors(fw, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(rt, fw);
      const T = [c.look, ...targetsAt(f)];
      T.forEach((t, i) => { const d = t.clone().sub(c.pos); const len = d.length(); d.divideScalar(len);
        const z = d.dot(fw); if (i && (z <= 0.05 || Math.abs(d.dot(rt) / z) > HALF_W || Math.abs(d.dot(up) / z) > HALF_H)) return;
        rays.push({ o: c.pos.clone(), d, len: len - 0.06, core: i === 0, f, i }); });
    }
  }
  return { rays, cams };
}
function rayHitsBox(r, b) {
  let t0 = 0.02, t1 = r.len;
  for (const ax of ['x', 'y', 'z']) {
    const o = r.o[ax], d = r.d[ax], a = b.min[ax], c = b.max[ax];
    if (Math.abs(d) < 1e-9) { if (o < a || o > c) return false; continue; }
    const ta = (a - o) / d, tb = (c - o) / d;
    t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb)); if (t0 > t1) return false;
  }
  return true;
}

// ---------------------------------------------------------------- merged, vertex-coloured batches
const geoCache = new Map();
const unitBox = () => { if (!geoCache.has('box')) geoCache.set('box', new THREE.BoxGeometry(1, 1, 1)); return geoCache.get('box'); };
const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _E = new THREE.Euler(), _S = new THREE.Vector3(), _P = new THREE.Vector3();
class Batch {
  constructor(scene, sight, name, ink = 0.01) { this.scene = scene; this.sight = sight; this.name = name; this.ink = ink; this.parts = []; this.proxies = []; this.frames = [new THREE.Matrix4()]; this.dropped = []; }
  get M() { return this.frames[this.frames.length - 1]; }
  // local frame: position + yaw (ry), so furniture is built in its own coordinates
  // (all-or-nothing: if any piece of the group is in a sight line, the whole object is dropped)
  at(x, y, z, ry, fn) { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), new THREE.Vector3(1, 1, 1)); this.frames.push(this.M.clone().multiply(m)); const ok = this.all(fn); this.frames.pop(); return ok; }
  all(fn) { const outer = this.depth || 0; this.depth = outer + 1; const n0 = this.parts.length, p0 = this.proxies.length, d0 = this.dropped.length; fn(); this.depth = outer;
    if (this.dropped.length > d0) { this.parts.length = n0; this.proxies.length = p0; if (outer) this.dropped.push('(group)'); return false; } return true; }
  add(geo, col, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, o = {}) {
    _M.compose(_P.set(x, y, z), _Q.setFromEuler(_E.set(rx, ry, rz)), _S.set(sx, sy, sz)).premultiply(this.M);
    let g = (geo.index ? geo.toNonIndexed() : geo.clone()); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(_M); g.computeBoundingBox(); const b = g.boundingBox.clone();
    if (!o.force && this.sight && this.blocked(b, o)) { this.dropped.push((o.tag || this.name) + '@' + b.getCenter(_v).toArray().map((v) => v.toFixed(2)).join(',') + (this.why ? ` [ray f${this.why.f} t${this.why.i}]` : ' [cam]')); this.why = null; return null; }
    const c = new THREE.Color(col); if (o.haze) c.lerp(new THREE.Color(o.haze[0]), o.haze[1]);
    const n = g.attributes.position.count, ca = new Float32Array(n * 3); for (let i = 0; i < n; i++) { ca[i * 3] = c.r; ca[i * 3 + 1] = c.g; ca[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); this.parts.push(g);
    const bs = b.getSize(_v); if (o.solid !== false && Math.max(bs.x, bs.y, bs.z) > 0.04) this.proxies.push(b);
    return b;
  }
  blocked(b, o) {
    const bb = b.clone().expandByScalar(o.pad ?? 0.02);
    const cc = o.camClear ?? (o.fg ? 0.12 : 0.35); for (const c of this.sight.cams) if (bb.distanceToPoint(c) < cc) return true;
    for (const r of this.sight.rays) if (rayHitsBox(r, bb)) { this.why = r; return true; }
    return false;
  }
  box(w, h, d, x, y, z, col, o = {}) { return this.add(unitBox(0), col, x, y, z, w, h, d, o.rx, o.ry, o.rz, o); }
  rod(a, b, r, col, o = {}) { const d = b.clone().sub(a), m = a.clone().add(b).multiplyScalar(0.5); const g = new THREE.CylinderGeometry(r, r, d.length(), o.seg || 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return this.add(g, col, m.x, m.y, m.z, 1, 1, 1, 0, 0, 0, o); }
  // bevelled box: rounded edges of radius r metres (true-size RoundedBoxGeometry, cached per size)
  bbox(w, h, d, x, y, z, col, r = 0.012, o = {}) { r = Math.min(r, Math.min(w, h, d) * 0.45); if (r < 0.007 || Math.min(w, h, d) < 0.03) return this.box(w, h, d, x, y, z, col, o); const k = `rb${w}_${h}_${d}_${r}`; if (!geoCache.has(k)) geoCache.set(k, new RoundedBoxGeometry(w, h, d, 2, r)); return this.add(geoCache.get(k), col, x, y, z, 1, 1, 1, o.rx, o.ry, o.rz, o); }
  cyl(rt, rb, h, x, y, z, col, o = {}) { const seg = o.seg || 14; const k = `c${rt}_${rb}_${seg}`; if (!geoCache.has(k)) geoCache.set(k, new THREE.CylinderGeometry(rt, rb, 1, seg)); return this.add(geoCache.get(k), col, x, y, z, 1, h, 1, o.rx, o.ry, o.rz, o); }
  sph(r, x, y, z, col, o = {}) { const k = 's' + (o.lo ? 1 : 0); if (!geoCache.has(k)) geoCache.set(k, new THREE.SphereGeometry(1, o.lo ? 9 : 14, o.lo ? 6 : 10)); return this.add(geoCache.get(k), col, x, y, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), o.rx, o.ry, o.rz, o); }
  cone(r, h, x, y, z, col, o = {}) { const seg = o.seg || 16; const k = 'k' + seg; if (!geoCache.has(k)) geoCache.set(k, new THREE.ConeGeometry(1, 1, seg)); return this.add(geoCache.get(k), col, x, y, z, r, h, r, o.rx, o.ry, o.rz, o); }
  geo(g, col, o = {}) { return this.add(g, col, 0, 0, 0, 1, 1, 1, 0, 0, 0, o); }
  done(mat) {
    if (!this.parts.length) return null;
    const g = mergeGeometries(this.parts, false); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat || toon('#ffffff', { vertexColors: true })); m.name = 'sets:' + this.name;
    if (this.ink) outlined(m, this.ink); this.scene.add(m);
    // invisible solids for the Check composition (Box3 -> BoxGeometry proxy)
    for (const b of this.proxies) { const s = b.getSize(new THREE.Vector3()); const p = new THREE.Mesh(new THREE.BoxGeometry(Math.max(s.x, 0.005), Math.max(s.y, 0.005), Math.max(s.z, 0.005))); p.position.copy(b.getCenter(new THREE.Vector3())); p.visible = false; p.userData.proxy = true; p.raycast = () => {}; this.scene.add(p); }
    return m;
  }
}

// ---------------------------------------------------------------- textured cards (atlas): pictures, signs, decals
function atlas(n, cw, ch, draw) {
  const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
  const tex = canvasTex(cols * cw, rows * ch, (g) => { for (let i = 0; i < n; i++) { g.save(); g.translate((i % cols) * cw, Math.floor(i / cols) * ch); g.beginPath(); g.rect(0, 0, cw, ch); g.clip(); draw(g, i, cw, ch); g.restore(); } });
  const uv = (i) => ({ u0: (i % cols) / cols, u1: (i % cols + 1) / cols, v1: 1 - Math.floor(i / cols) / rows, v0: 1 - (Math.floor(i / cols) + 1) / rows });
  return { tex, uv };
}
class Cards {
  constructor(scene, sight, at) { this.scene = scene; this.sight = sight; this.at = at; this.parts = []; }
  // plane of size w x h centred at (x,y,z), yaw ry, pitch rx, showing atlas cell i
  card(i, w, h, x, y, z, ry = 0, rx = 0, o = {}) {
    const g = new THREE.PlaneGeometry(w, h); const { u0, u1, v0, v1 } = this.at.uv(i); const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * (u1 - u0), v0 + uv.getY(k) * (v1 - v0));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    this.parts.push(g.toNonIndexed());
  }
  done(mat) { if (!this.parts.length) return null; const m = new THREE.Mesh(mergeGeometries(this.parts, false), mat || toon('#ffffff', { map: this.at.tex })); this.scene.add(m); return m; }
}

// ---------------------------------------------------------------- reusable furniture (local frame: x across, y up, z out of the wall)
const BOOK = ['#b8323a', '#2f5a8a', '#3d7a4a', '#d9a63a', '#6a3a6a', '#e7dcc4', '#8a4a2a', '#2a3a5a', '#c86a3a', '#4a8a8a', '#7a1f2a', '#556b2f'];
function bookRow(B, x0, x1, y, depth, hMax, seed, o = {}) {
  let x = x0, k = 0;
  while (x < x1 - 0.03) {
    const r = hash(seed, k, 1), r2 = hash(seed, k, 2);
    if (r < 0.06 && x < x1 - 0.25) { // a gap with a small ornament or a lying stack
      if (r2 < 0.5) { for (let j = 0; j < 3; j++) B.bbox(0.2 - j * 0.02, 0.035, depth * 0.8, x + 0.11, y + 0.0175 + j * 0.035, depth / 2 + 0.01, BOOK[(k + j * 3) % BOOK.length], 0.006, o); x += 0.24; }
      else { B.cyl(0.035, 0.045, 0.12, x + 0.06, y + 0.06, depth / 2, ['#e8e0cc', '#4a6a8a', '#c8a050'][k % 3], { ...o, seg: 12 }); x += 0.13; }
      k++; continue;
    }
    const binder = o.binders && r2 < 0.55; const w = binder ? 0.055 + hash(seed, k, 3) * 0.02 : 0.022 + hash(seed, k, 3) * 0.035;
    const h = Math.min(hMax, (binder ? 0.30 : 0.17 + hash(seed, k, 4) * 0.12)); const lean = hash(seed, k, 5) < 0.08 ? 0.18 : 0;
    const col = binder ? ['#2f4a7a', '#3a5a3a', '#7a2a2a', '#3a3a3a', '#5a4a7a'][Math.floor(hash(seed, k, 6) * 5)] : BOOK[Math.floor(hash(seed, k, 6) * BOOK.length)];
    B.bbox(w, h, depth * (binder ? 0.92 : 0.75 + hash(seed, k, 7) * 0.15), x + w / 2 + lean * h * 0.5, y + h / 2, depth / 2, col, 0.004, { ...o, rz: -lean, solid: false });
    if (binder) B.box(w * 0.7, 0.05, 0.004, x + w / 2, y + h * 0.7, depth * 0.96, '#f2ead6', { ...o, solid: false }); // spine label
    else if (hash(seed, k, 8) < 0.5) B.box(w * 1.02, 0.012, 0.004, x + w / 2, y + h * 0.82, depth * 0.88, '#e8c96a', { ...o, solid: false }); // gilt band
    x += w + 0.003 + lean * h * 0.6; k++;
  }
}
function bookshelf(B, W, H, D, n, seed, col = '#6a4228', o = {}) {
  const t = 0.03;
  B.bbox(t, H, D, -W / 2 + t / 2, H / 2, D / 2, col, 0.008, o); B.bbox(t, H, D, W / 2 - t / 2, H / 2, D / 2, col, 0.008, o);
  B.bbox(W + 0.04, 0.04, D + 0.03, 0, H + 0.02, D / 2 + 0.01, col, 0.01, o); B.box(W, 0.08, D, 0, 0.04, D / 2, '#4a2e1a', o);
  B.box(W - 2 * t, H, 0.012, 0, H / 2, 0.006, '#4e3020', { ...o, solid: false });
  const sp = (H - 0.1) / n;
  for (let i = 0; i < n; i++) { const y = 0.08 + i * sp; if (i) B.box(W - 2 * t, 0.022, D - 0.01, 0, y, D / 2, col, { ...o, solid: false }); bookRow(B, -W / 2 + t + 0.01, W / 2 - t - 0.01, y + 0.011, D - 0.04, sp - 0.04, seed + i * 7, { ...o, binders: o.binders }); }
}
function filingCabinet(B, W, H, D, n, col, o = {}) {
  B.bbox(W, H, D, 0, H / 2, D / 2, col, 0.018, o);
  const dh = (H - 0.06) / n;
  for (let i = 0; i < n; i++) {
    const y = 0.04 + dh * (i + 0.5);
    B.bbox(W - 0.04, dh - 0.025, 0.02, 0, y, D + 0.008, new THREE.Color(col).multiplyScalar(1.08).getStyle(), 0.006, { ...o, solid: false });
    B.bbox(0.14, 0.022, 0.03, 0, y + dh * 0.12, D + 0.03, '#c9ccd2', 0.008, { ...o, solid: false }); // pull
    B.box(0.09, 0.045, 0.006, 0, y + dh * 0.3, D + 0.02, '#f2ead6', { ...o, solid: false }); // label card
  }
}
function fedora(B, x, y, z, col, band, o = {}) { B.cyl(0.15, 0.15, 0.012, x, y, z, col, { ...o, seg: 20, solid: false }); B.cyl(0.085, 0.1, 0.1, x, y + 0.055, z, col, { ...o, seg: 16, solid: false }); B.cyl(0.101, 0.101, 0.022, x, y + 0.02, z, band, { ...o, seg: 16, solid: false }); }
function coatRack(B, o = {}) {
  B.cyl(0.022, 0.026, 1.78, 0, 0.89, 0, '#5a3820', o);
  for (let i = 0; i < 3; i++) { const a = i * 2.09; B.bbox(0.34, 0.03, 0.04, Math.cos(a) * 0.16, 0.03, Math.sin(a) * 0.16, '#4a2e1a', 0.01, { ...o, ry: -a }); }
  B.sph(0.035, 0, 1.8, 0, '#4a2e1a', o);
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; B.cyl(0.01, 0.01, 0.16, Math.cos(a) * 0.06, 1.68, Math.sin(a) * 0.06, '#c9a050', { ...o, rz: Math.cos(a) * 0.9, rx: -Math.sin(a) * 0.9, solid: false }); }
  fedora(B, 0.12, 1.7, 0.02, '#5a5048', '#2a2420', o); fedora(B, -0.1, 1.62, -0.06, '#3a4458', '#1a1a22', o);
  // a raincoat hanging from a hook: drape = two stretched, bevelled slabs + collar
  B.bbox(0.32, 0.9, 0.1, 0.04, 1.2, 0.1, '#b89a68', 0.04, { ...o, rz: 0.05 }); B.bbox(0.26, 0.5, 0.08, 0.06, 0.62, 0.11, '#a88a5a', 0.035, { ...o, rz: 0.08 });
  B.bbox(0.2, 0.08, 0.12, 0.02, 1.62, 0.1, '#9a7c4e', 0.03, o); B.box(0.3, 0.03, 0.11, 0.04, 1.02, 0.12, '#6a5030', o); // belt
}
function pottedPlant(B, s, seed, o = {}) {
  B.cyl(0.16 * s, 0.11 * s, 0.26 * s, 0, 0.13 * s, 0, '#b85a38', { ...o, seg: 16 }); B.cyl(0.175 * s, 0.175 * s, 0.05 * s, 0, 0.255 * s, 0, '#c8683f', { ...o, seg: 16, solid: false });
  B.cyl(0.15 * s, 0.15 * s, 0.01, 0, 0.275 * s, 0, '#4a3020', { ...o, seg: 14, solid: false });
  const G = ['#3f8f3c', '#4f9a44', '#2f7a3a', '#5aa84a'];
  for (let i = 0; i < 11; i++) { const a = hash(seed, i) * 6.28, tilt = 0.25 + hash(seed, i, 2) * 0.75, L = (0.28 + hash(seed, i, 3) * 0.2) * s;
    const cx = Math.sin(tilt) * L * 0.5, cy = 0.28 * s + Math.cos(tilt) * L * 0.55;
    B.sph(1, Math.cos(a) * cx, cy, Math.sin(a) * cx, G[i % 4], { ...o, sx: 0.06 * s, sy: L * 0.55, sz: 0.018 * s, rz: -Math.cos(a) * tilt, rx: Math.sin(a) * tilt, ry: 0, solid: false }); }
}
function radiator(B, W, o = {}) {
  const n = Math.floor(W / 0.06);
  for (let i = 0; i < n; i++) B.bbox(0.045, 0.56, 0.13, -W / 2 + 0.03 + i * 0.06, 0.4, 0.09, '#d8d2c2', 0.02, { ...o, solid: i % 4 === 0 });
  B.cyl(0.02, 0.02, W, 0, 0.66, 0.09, '#c8c2b2', { ...o, rz: Math.PI / 2, solid: false }); B.cyl(0.02, 0.02, W, 0, 0.14, 0.09, '#c8c2b2', { ...o, rz: Math.PI / 2, solid: false });
  for (const s of [-1, 1]) B.box(0.05, 0.1, 0.1, s * (W / 2 - 0.05), 0.06, 0.09, '#b8b2a2', o);
  B.cyl(0.035, 0.035, 0.05, W / 2 + 0.04, 0.6, 0.09, '#8a2a2a', { ...o, rz: Math.PI / 2 }); // valve
}
function pendant(B, x, yBot, z, ceil, col, o = {}) {
  return B.all(() => pendant0(B, x, yBot, z, ceil, col, o)) ? new THREE.Vector3(x, yBot + 0.03, z) : null;
}
function pendant0(B, x, yBot, z, ceil, col, o = {}) {
  B.cyl(0.006, 0.006, ceil - yBot - 0.2, x, (ceil + yBot + 0.2) / 2, z, '#2a2420', { ...o, seg: 6, solid: false });
  B.cyl(0.035, 0.035, 0.06, x, yBot + 0.23, z, '#c9a050', { ...o, seg: 12 });
  B.cyl(0.04, 0.2, 0.2, x, yBot + 0.1, z, col, { ...o, seg: 20 });
  B.cyl(0.201, 0.201, 0.02, x, yBot + 0.005, z, '#f2ead6', { ...o, seg: 20, solid: false });
}
function glowBulbs(scene, pts, r, col = [2.4, 2.0, 1.4]) {
  if (!pts.length) return; const gs = pts.map((p) => new THREE.SphereGeometry(r, 10, 8).translate(p.x, p.y, p.z));
  const m = new THREE.Mesh(mergeGeometries(gs, false), new THREE.MeshBasicMaterial({ color: new THREE.Color(...col) })); scene.add(m); return m;
}
// smooth storybook tree / bush (lobes = smooth spheres; two greens, darker belly)
function softTree(B, x, z, s, seed, o = {}) { B.all(() => softTree0(B, x, z, s, seed, o)); }
function softTree0(B, x, z, s, seed, o = {}) {
  const G = ['#5a9c3e', '#4c8e38', '#68ad47', '#3f7f35'];
  B.cyl(0.11 * s, 0.17 * s, 1.7 * s, x, 0.85 * s, z, '#7a5034', { ...o, seg: 10 });
  for (let k = 0; k < 6; k++) { const r = (0.65 + hash(seed, k) * 0.35) * s; B.sph(r, x + (hash(seed, k, 1) - 0.5) * 1.3 * s, (2.0 + hash(seed, k, 2) * 1.0 - (k > 3 ? 0.35 : 0)) * s, z + (hash(seed, k, 3) - 0.5) * 1.1 * s, G[k % 4], { ...o, lo: o.lo, sy: 0.88 }); }
}
function bush(B, x, z, s, seed, o = {}) { B.all(() => bush0(B, x, z, s, seed, o)); }
function bush0(B, x, z, s, seed, o = {}) {
  const G = ['#4f8f3a', '#5c9c42', '#447f34'];
  for (let k = 0; k < 3; k++) B.sph((0.38 + hash(seed, k) * 0.15) * s, x + (k - 1) * 0.32 * s, 0.3 * s + hash(seed, k, 1) * 0.1 * s, z + (hash(seed, k, 2) - 0.5) * 0.2 * s, G[k % 3], { ...o, sy: 0.75 });
}
function flowerBed(B, x0, x1, z0, z1, seed, o = {}) {
  B.box(Math.abs(x1 - x0), 0.08, Math.abs(z1 - z0), (x0 + x1) / 2, 0.04, (z0 + z1) / 2, '#6a4a32', { ...o, solid: false });
  const F = ['#e0453a', '#f2c94c', '#f4f0e6', '#e86a9a', '#f08a3a'];
  const n = Math.floor(Math.abs((x1 - x0) * (z1 - z0)) * 22);
  for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * hash(seed, i, 1), z = z0 + (z1 - z0) * hash(seed, i, 2);
    B.sph(0.07, x, 0.12, z, i % 3 ? '#4f8f3a' : '#3f7f35', { ...o, lo: true, sy: 0.7, solid: false }); if (hash(seed, i, 3) < 0.7) B.sph(0.035, x + 0.02, 0.19, z, F[i % 5], { ...o, lo: true, solid: false }); }
}
function lampPost(B, x, z, h, o = {}) {
  return B.all(() => lampPost0(B, x, z, h, o)) ? new THREE.Vector3(x, h + 0.24, z) : null;
}
function lampPost0(B, x, z, h, o = {}) {
  B.cyl(0.11, 0.14, 0.3, x, 0.15, z, '#2a2e36', { ...o, seg: 12 }); B.cyl(0.045, 0.06, h, x, h / 2, z, '#2f343e', { ...o, seg: 10 });
  B.cyl(0.07, 0.07, 0.06, x, h + 0.02, z, '#2a2e36', { ...o, seg: 10 }); B.sph(0.2, x, h + 0.24, z, '#f6f0dc', o); B.cone(0.12, 0.12, x, h + 0.48, z, '#2a2e36', { ...o, seg: 10 });
}
function lightSlits(scene, x, z, w, d, n, rot = 0, op = 0.22, col = '#ffd9a0') {
  const t = canvasTex(256, 256, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#555');
    for (let i = 0; i < n; i++) { g.fillStyle = gr; g.fillRect(0, (i + 0.25) * 256 / n, 256, 256 / n * 0.55); } g.globalCompositeOperation = 'destination-in'; });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(col).multiplyScalar(op), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, 0.006, z); scene.add(m); return m;
}

// ---------------------------------------------------------------- painted pictures
const INKC = '#351f22';
function framedPicture(g, i, w, h) {
  const kinds = [
    () => { g.fillStyle = '#d9c9a4'; g.fillRect(0, 0, w, h); g.fillStyle = '#8a7a5a'; g.beginPath(); g.ellipse(w / 2, h * 0.42, w * 0.18, h * 0.2, 0, 0, 7); g.fill(); g.fillRect(w * 0.22, h * 0.62, w * 0.56, h * 0.4); g.fillStyle = '#6a5a3a'; g.fillRect(w * 0.44, h * 0.62, w * 0.12, h * 0.2); }, // sepia portrait
    () => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#7fb0e0'); gr.addColorStop(0.55, '#d8e6f0'); gr.addColorStop(0.56, '#3a6a9a'); gr.addColorStop(1, '#2a4a7a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7a8492'; g.beginPath(); g.moveTo(w * 0.1, h * 0.55); g.lineTo(w * 0.9, h * 0.55); g.lineTo(w * 0.8, h * 0.66); g.lineTo(w * 0.18, h * 0.66); g.fill(); g.fillRect(w * 0.42, h * 0.38, w * 0.16, h * 0.17); g.fillRect(w * 0.49, h * 0.22, w * 0.025, h * 0.18); }, // destroyer at sea
    () => { g.fillStyle = '#cfd8e0'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f0e6'; g.beginPath(); g.moveTo(w * 0.5, h * 0.1); g.lineTo(w * 0.58, h * 0.3); g.lineTo(w * 0.58, h * 0.72); g.lineTo(w * 0.42, h * 0.72); g.lineTo(w * 0.42, h * 0.3); g.fill(); g.strokeStyle = INKC; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#f2a03a'; g.beginPath(); g.moveTo(w * 0.44, h * 0.72); g.lineTo(w * 0.5, h * 0.95); g.lineTo(w * 0.56, h * 0.72); g.fill(); g.fillStyle = '#b8b0a0'; g.beginPath(); g.ellipse(w * 0.3, h * 0.92, w * 0.3, h * 0.08, 0, 0, 7); g.ellipse(w * 0.72, h * 0.93, w * 0.3, h * 0.07, 0, 0, 7); g.fill(); }, // rocket launch
    () => { g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, w, h); for (let k = 0; k < 6; k++) { const x = w * (0.12 + k * 0.15), y = h * (0.45 + (k % 2) * 0.08); g.fillStyle = '#6a5a4a'; g.beginPath(); g.arc(x, y, w * 0.05, 0, 7); g.fill(); g.fillRect(x - w * 0.06, y + h * 0.05, w * 0.12, h * 0.3); } }, // group photo
    () => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9cc4e4'); gr.addColorStop(1, '#e8eef0'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#5a8a42'; g.beginPath(); g.moveTo(0, h * 0.7); g.quadraticCurveTo(w * 0.4, h * 0.45, w, h * 0.65); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.fillStyle = '#e8e2d2'; g.fillRect(w * 0.55, h * 0.48, w * 0.25, h * 0.16); g.fillStyle = '#b8483a'; g.beginPath(); g.moveTo(w * 0.52, h * 0.49); g.lineTo(w * 0.675, h * 0.36); g.lineTo(w * 0.83, h * 0.49); g.fill(); }, // landscape
    () => { g.fillStyle = '#f4efe2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9a050'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#2a1a1a'; g.font = `bold ${Math.round(h * 0.09)}px serif`; g.textAlign = 'center'; g.fillText('CERTIFICATE', w / 2, h * 0.3);
      for (let k = 0; k < 4; k++) g.fillRect(w * 0.2, h * (0.45 + k * 0.09), w * 0.6, 3); g.fillStyle = '#b8323a'; g.beginPath(); g.arc(w * 0.75, h * 0.82, w * 0.07, 0, 7); g.fill(); }, // certificate / diploma
  ];
  kinds[i % kinds.length](); g.strokeStyle = 'rgba(53,31,34,0.5)'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
}
function frame(B, w, h, x, y, z, ry, col = '#3a2418', o = {}) { // picture frame (bevelled), facing local +z after yaw
  B.at(x, y, z, ry, () => { B.bbox(w + 0.06, h + 0.06, 0.03, 0, 0, 0.015, col, 0.01, { ...o, solid: false }); });
}

// ================================================================= A: 1961 conference room (x = 0)
export function dressConference(scene, W0) {
  const C = W0.cards, pts = [];
  ['wiley', 'muzzey', 'bossA', 'bossB'].forEach((k) => { const c = C[k]; const p = c.mesh.position, h = 1.667 * c.scale; pts.push(p.clone().setY(h * 0.62), p.clone().setY(h * 0.82)); });
  pts.push(new THREE.Vector3(-0.1, 2.05, -4.85), new THREE.Vector3(-0.8, 2.3, -4.85), new THREE.Vector3(0.6, 1.8, -4.85)); // chalkboard (shot 6 push-in)
  const sight = sightFor('conf', () => pts);
  const F = new Batch(scene, sight, 'conf-furniture', 0.012), S = new Batch(scene, sight, 'conf-small', 0.006);
  const pics = atlas(8, 256, 200, framedPicture);
  const P = new Cards(scene, sight, pics);
  // left wall (inner face x = -3.4): bookshelf, two filing cabinets, the missile diagram, coat rack in the corner
  F.at(-3.4, 0, -1.9, Math.PI / 2, () => bookshelf(F, 1.3, 2.0, 0.34, 5, 11, '#6a4228', { binders: true }));
  F.at(-3.4, 0, -3.35, Math.PI / 2, () => filingCabinet(F, 0.47, 1.32, 0.62, 4, '#7d8a78'));
  F.at(-3.4, 0, -3.85, Math.PI / 2, () => filingCabinet(F, 0.47, 1.32, 0.62, 4, '#7d8a78'));
  S.at(-3.4, 1.32, -3.6, Math.PI / 2, () => { for (let j = 0; j < 4; j++) S.bbox(0.32, 0.03, 0.26, 0.02 * j, 0.015 + j * 0.03, 0.3, ['#e7cf8a', '#d8c08a', '#f2ead6', '#e0c890'][j], 0.004, { ry: (j - 1.5) * 0.08 }); // folders on top
    S.cyl(0.06, 0.05, 0.14, -0.18, 0.07, 0.35, '#3a5a8a', { seg: 12 }); for (let j = 0; j < 5; j++) S.cyl(0.005, 0.005, 0.17, -0.18 + (j - 2) * 0.012, 0.16, 0.35, ['#f2c94c', '#c8323a', '#2a2a2a'][j % 3], { rz: (j - 2) * 0.12, seg: 6, solid: false }); }); // pencil cup
  F.at(-3.0, 0, -4.55, 0.3, () => coatRack(F));
  const diag = canvasTex(1024, 576, (g, w, h) => {
    g.fillStyle = '#1f3c6e'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(200,220,255,0.18)'; g.lineWidth = 1; for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = '#eef4ff'; g.fillStyle = 'rgba(238,244,255,0.08)'; g.lineWidth = 5; const y0 = 300;
    g.beginPath(); g.moveTo(120, y0 - 55); g.lineTo(720, y0 - 55); g.quadraticCurveTo(900, y0 - 50, 960, y0); g.quadraticCurveTo(900, y0 + 50, 720, y0 + 55); g.lineTo(120, y0 + 55); g.closePath(); g.fill(); g.stroke();
    for (const x of [280, 480, 720]) { g.beginPath(); g.moveTo(x, y0 - 55); g.lineTo(x, y0 + 55); g.stroke(); }
    g.beginPath(); g.moveTo(120, y0 - 55); g.lineTo(60, y0 - 130); g.lineTo(170, y0 - 55); g.moveTo(120, y0 + 55); g.lineTo(60, y0 + 130); g.lineTo(170, y0 + 55); g.stroke();
    g.setLineDash([10, 8]); g.lineWidth = 3; g.strokeStyle = '#ffd27a'; g.beginPath(); g.ellipse(830, y0, 70, 32, 0, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#eef4ff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center';
    [['MOTOR', 200], ['GUIDANCE', 380], ['DEPTH BOMB', 600]].forEach(([t, x]) => { g.fillText(t, x, y0 + 100); g.beginPath(); g.moveTo(x, y0 + 75); g.lineTo(x, y0 + 30); g.stroke(); });
    g.fillStyle = '#ffd27a'; g.fillText('NOSE CONE  (NEW ALLOY)', 820, y0 - 90); g.font = 'bold 52px sans-serif'; g.fillStyle = '#eef4ff'; g.fillText('SUBROC  -  GENERAL ARRANGEMENT', w / 2, 80);
    g.font = '24px sans-serif'; g.fillText('U.S. NAVAL ORDNANCE LABORATORY  -  WHITE OAK MD  -  DWG 61-0447', w / 2, 120); g.textAlign = 'right'; g.fillText('SCALE 1:20', w - 40, h - 30);
    g.strokeStyle = '#eef4ff'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28); });
  const dg = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), toon('#ffffff', { map: diag })); dg.rotation.y = Math.PI / 2; dg.position.set(-3.385, 1.95, -3.6); scene.add(dg);
  F.at(-3.4, 1.95, -3.6, Math.PI / 2, () => { F.box(1.66, 0.035, 0.03, 0, 0.465, 0.015, '#8a8e96'); F.box(1.66, 0.035, 0.03, 0, -0.465, 0.015, '#8a8e96'); });
  // back wall (inner face z = -4.9): credenza under the chalkboard (phone, binders, globe, in-tray), radiator + blinds + plant at the window
  F.at(-0.15, 0, -4.9, 0, () => {
    F.bbox(1.9, 0.72, 0.46, 0, 0.42, 0.23, '#6a4228', 0.02); F.bbox(1.96, 0.035, 0.5, 0, 0.795, 0.25, '#5a3820', 0.01);
    for (let i = 0; i < 4; i++) { F.bbox(0.44, 0.6, 0.02, -0.705 + i * 0.47, 0.42, 0.465, '#7a4e30', 0.008, { solid: false }); F.bbox(0.025, 0.12, 0.025, -0.705 + i * 0.47 + (i % 2 ? -0.17 : 0.17), 0.45, 0.485, '#c9a050', 0.008, { solid: false }); }
    for (const s of [-1, 1]) F.cyl(0.02, 0.012, 0.06, s * 0.88, 0.03, 0.38, '#3a2414', { seg: 8 });
  });
  S.at(-0.15, 0.81, -4.9, 0, () => {
    // rotary phone
    S.bbox(0.2, 0.08, 0.22, -0.5, 0.04, 0.24, '#1e1e22', 0.03); S.cyl(0.06, 0.06, 0.012, -0.5, 0.085, 0.28, '#e8e2d2', { rx: -0.35, seg: 16 });
    S.bbox(0.26, 0.04, 0.05, -0.5, 0.11, 0.17, '#1e1e22', 0.02); for (const s of [-1, 1]) S.sph(0.035, -0.5 + s * 0.12, 0.11, 0.17, '#1e1e22', { sy: 0.8 });
    // binders lying + standing
    for (let j = 0; j < 4; j++) S.bbox(0.3, 0.045, 0.26, 0.2 + (j % 2) * 0.02, 0.0225 + j * 0.045, 0.2, ['#2f4a7a', '#7a2a2a', '#3a5a3a', '#c8a050'][j], 0.006, { ry: (j - 1.5) * 0.06 }); // binders, stacked flat
    // globe on a stand
    S.cyl(0.07, 0.09, 0.03, -0.86, 0.015, 0.22, '#3a2414', { seg: 14 }); S.cyl(0.012, 0.012, 0.18, -0.86, 0.11, 0.22, '#c9a050', { seg: 8 }); S.sph(0.14, -0.86, 0.33, 0.22, '#3d7ab8');
    S.sph(0.141, -0.86, 0.33, 0.22, '#6aa84a', { sx: 0.7, sy: 0.5, sz: 0.75, ry: 0.6 }); // continents blob (cartoon)
    // in-tray with papers
    S.bbox(0.32, 0.06, 0.24, 0.72, 0.03, 0.22, '#8a8e96', 0.01); for (let j = 0; j < 3; j++) S.box(0.28, 0.008, 0.2, 0.72, 0.065 + j * 0.008, 0.22, '#f4efe2', { ry: (j - 1) * 0.08, solid: false });
  });
  const winX = 2.55; // window: frame from world.js (1.2 x 1.3 at y 1.65); our outside view, blinds, radiator, plant, light slits
  const view = canvasTex(512, 560, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.55); sky.addColorStop(0, '#4f8fd8'); sky.addColorStop(1, '#cfe0ee'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.85)'; [[120, 90, 60], [170, 80, 45], [380, 130, 50], [420, 120, 38]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
    g.fillStyle = '#9fb3a8'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(i * 48, h * 0.5, 34 + hash(i, 4) * 18, 0, 7); g.fill(); } // far hazy tree line
    g.fillStyle = '#c9c0b0'; g.fillRect(300, h * 0.38, 150, h * 0.14); g.fillStyle = '#a8a090'; for (let k = 0; k < 5; k++) g.fillRect(312 + k * 28, h * 0.41, 14, 18); // distant lab building
    g.fillStyle = '#78a84a'; g.fillRect(0, h * 0.52, w, h); g.fillStyle = '#6a9a40'; for (let i = 0; i < 30; i++) g.fillRect(hash(i, 1) * w, h * 0.55 + hash(i, 2) * h * 0.4, 30, 5);
    g.fillStyle = '#d8d0c0'; g.beginPath(); g.moveTo(0, h * 0.72); g.lineTo(w, h * 0.66); g.lineTo(w, h * 0.74); g.lineTo(0, h * 0.82); g.fill(); // road
    const car = (x, y, s, c) => { g.fillStyle = c; g.strokeStyle = INKC; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 150 * s, y); g.quadraticCurveTo(x + 160 * s, y - 30 * s, x + 130 * s, y - 34 * s); g.lineTo(x + 105 * s, y - 34 * s); g.quadraticCurveTo(x + 90 * s, y - 62 * s, x + 50 * s, y - 60 * s); g.quadraticCurveTo(x + 30 * s, y - 40 * s, x + 10 * s, y - 34 * s); g.quadraticCurveTo(x - 8 * s, y - 20 * s, x, y); g.fill(); g.stroke();
      g.fillStyle = '#bcd8ee'; g.fillRect(x + 50 * s, y - 54 * s, 45 * s, 18 * s); g.fillStyle = '#2a2a2e'; for (const wx of [32, 118]) { g.beginPath(); g.arc(x + wx * s, y, 14 * s, 0, 7); g.fill(); } g.fillStyle = '#f4f0e6'; g.fillRect(x, y - 14 * s, 150 * s, 5 * s); };
    car(60, h * 0.79, 1.15, '#d9524a'); car(330, h * 0.72, 0.7, '#5fb3b0');
    const tr = (x, y, s) => { g.fillStyle = '#7a5034'; g.fillRect(x - 7 * s, y - 70 * s, 14 * s, 70 * s); [[0, -110, 60], [-40, -85, 42], [40, -85, 44], [0, -150, 42]].forEach(([dx, dy, r], k) => { g.fillStyle = ['#4c8e38', '#5a9c3e', '#3f7f35', '#68ad47'][k]; g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, 7); g.fill(); g.strokeStyle = 'rgba(53,31,34,0.6)'; g.lineWidth = 3; g.stroke(); }); };
    tr(70, h * 0.64, 1.0); tr(460, h * 0.6, 0.8); tr(250, h * 0.57, 0.55);
    g.fillStyle = 'rgba(255,235,200,0.12)'; g.fillRect(0, 0, w, h); });
  const vw = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.3), new THREE.MeshBasicMaterial({ map: view, color: new THREE.Color(1.15, 1.12, 1.05) })); vw.position.set(winX, 1.65, -4.815); scene.add(vw);
  S.at(winX, 0, -4.72, 0, () => { // venetian blinds over the top half of the window, slats tilted
    S.bbox(1.22, 0.05, 0.06, 0, 2.27, 0.02, '#e8e2d2', 0.01, { solid: false });
    for (let i = 0; i < 16; i++) S.box(1.16, 0.006, 0.05, 0, 2.22 - i * 0.033, 0.02, '#f0ebdd', { rx: 0.55, solid: false });
    S.bbox(1.18, 0.03, 0.055, 0, 2.22 - 16 * 0.033, 0.02, '#e8e2d2', 0.008, { solid: false });
    for (const s of [-0.4, 0.4]) S.box(0.005, 0.56, 0.005, s, 1.98, 0.05, '#d8d0bc', { solid: false });
    S.cyl(0.003, 0.003, 0.7, 0.55, 1.85, 0.05, '#d8d0bc', { seg: 4, solid: false }); S.cyl(0.015, 0.01, 0.04, 0.55, 1.48, 0.05, '#c9a050', { seg: 8, solid: false });
  });
  F.at(winX, 0, -4.9, 0, () => radiator(F, 1.1));
  F.at(3.12, 0, -4.55, 0, () => pottedPlant(F, 1.6, 5));
  lightSlits(scene, winX - 0.25, -3.95, 1.1, 1.3, 8, 0.25, 0.1);
  // right wall (inner face x = 3.4): framed photos, low bookcase, umbrella stand
  P.card(0, 0.36, 0.46, 3.365, 1.75, -1.3, -Math.PI / 2); frame(S, 0.36, 0.46, 3.4, 1.75, -1.3, -Math.PI / 2);
  P.card(1, 0.6, 0.42, 3.365, 1.95, -2.0, -Math.PI / 2); frame(S, 0.6, 0.42, 3.4, 1.95, -2.0, -Math.PI / 2, '#c9a050');
  P.card(2, 0.34, 0.44, 3.365, 1.65, -2.7, -Math.PI / 2); frame(S, 0.34, 0.44, 3.4, 1.65, -2.7, -Math.PI / 2);
  P.card(3, 0.62, 0.4, 3.365, 2.25, -3.35, -Math.PI / 2); frame(S, 0.62, 0.4, 3.4, 2.25, -3.35, -Math.PI / 2);
  F.at(3.4, 0, -3.0, -Math.PI / 2, () => bookshelf(F, 1.4, 1.05, 0.34, 3, 23, '#6a4228', {}));
  F.at(3.4, 0, -1.7, -Math.PI / 2, () => { F.cyl(0.12, 0.11, 0.55, 0, 0.275, 0.18, '#3a5a4a', { seg: 16 }); F.cyl(0.015, 0.015, 0.9, 0.03, 0.75, 0.18, '#2a2420', { rz: 0.08, seg: 6 }); F.cyl(0.02, 0.02, 0.85, -0.04, 0.72, 0.16, '#1e1e22', { rz: -0.1, seg: 6 }); });
  // back wall left: two framed photos under the clock/emblem gap
  P.card(4, 0.5, 0.38, -1.75, 2.35, -4.865); frame(S, 0.5, 0.38, -1.75, 2.35, -4.9, 0);
  P.card(3, 0.42, 0.32, -1.75, 1.82, -4.865); frame(S, 0.42, 0.32, -1.75, 1.82, -4.9, 0, '#c9a050');
  // table clutter: slide projector (Kodak Carousel, 1961), a 2nd ashtray with butts, cigarettes, matches, pencils, folders, notepad
  S.at(0.0, 0.75, -2.75, 0.0, () => {
    S.bbox(0.3, 0.12, 0.27, 0, 0.06, 0, '#b9b4a6', 0.02); S.bbox(0.31, 0.02, 0.28, 0, 0.125, 0, '#6a6a70', 0.008);
    S.cyl(0.13, 0.13, 0.045, 0, 0.155, 0.01, '#3a3a40', { seg: 24 }); S.cyl(0.04, 0.04, 0.05, 0, 0.17, 0.01, '#c8c2b2', { seg: 12 });
    S.cyl(0.032, 0.036, 0.11, 0, 0.065, -0.18, '#2a2a2e', { rx: Math.PI / 2, seg: 14 }); S.cyl(0.026, 0.026, 0.005, 0, 0.065, -0.237, '#9ab8d8', { rx: Math.PI / 2, seg: 14, solid: false });
    for (const s of [-1, 1]) S.cyl(0.012, 0.012, 0.03, s * 0.12, -0.0, 0.1, '#2a2a2e', { seg: 6, solid: false });
  });
  S.at(-0.95, 0.75, -2.55, 0, () => {
    S.cyl(0.075, 0.065, 0.03, 0, 0.015, 0, '#7aa8b8', { seg: 18 }); S.cyl(0.055, 0.055, 0.005, 0, 0.031, 0, '#9a9488', { seg: 16, solid: false });
    for (let j = 0; j < 5; j++) { const a = j * 1.3; S.cyl(0.005, 0.005, 0.05, Math.cos(a) * 0.035, 0.036, Math.sin(a) * 0.035, '#f4f0e6', { rz: Math.PI / 2, ry: a + 0.3, seg: 6, solid: false }); }
    S.bbox(0.06, 0.09, 0.022, 0.14, 0.012, 0.05, '#c8323a', 0.006, { rx: -Math.PI / 2, rz: 0.4 }); S.bbox(0.045, 0.008, 0.03, 0.12, 0.004, -0.08, '#f2ead6', 0.002, { ry: 0.7 });
  });
  S.at(0.9, 0.75, -2.1, 0, () => { S.bbox(0.3, 0.02, 0.23, 0, 0.01, 0, '#e7cf8a', 0.004, { ry: -0.2 }); S.bbox(0.22, 0.012, 0.3, -0.42, 0.006, -0.12, '#f6f2e6', 0.003, { ry: 0.15 }); S.box(0.2, 0.004, 0.04, -0.42, 0.014, -0.25, '#c8323a', { ry: 0.15, solid: false });
    for (let j = 0; j < 3; j++) S.cyl(0.004, 0.004, 0.17, 0.15 + j * 0.03, 0.025 + j * 0.0, 0.1 - j * 0.02, ['#f2c94c', '#f2c94c', '#2a2a2a'][j], { rz: Math.PI / 2, ry: 0.5 + j * 0.3, seg: 6, solid: false }); });
  S.at(-0.7, 0.75, -2.85, 0, () => { S.bbox(0.11, 0.025, 0.05, 0, 0.0125, 0, '#2a3a5a', 0.008, { ry: 0.3 }); }); // eyeglass case
  // ceiling: two enamel pendants over the table + one near the lens on the wide shot (foreground layer, shot 3)
  const bulbs = [];
  // (merged build) the two table pendants come from lights.js, which also lights them
  bulbs.push(pendant(F, -0.02, 1.98, 0.12, 3.0, '#3d6a4a', { fg: true, tag: 'FG pendant' }));
  glowBulbs(scene, bulbs.filter(Boolean), 0.045);
  const fm = F.done(), sm = S.done(), pm = P.done();
  return { meshes: [fm, sm, pm, dg, vw], dropped: [...F.dropped, ...S.dropped] };
}

// ================================================================= B: NOL exterior (x = 60)
export function dressExterior(scene, W0) {
  const ex = LOC.ext;
  const pts = [new THREE.Vector3(ex - 0.4, 0.9, -4.3), new THREE.Vector3(ex + 1.5, 1.5, -11.9), new THREE.Vector3(ex - 2.2, 0.7, -4.3), new THREE.Vector3(ex + 1.4, 0.7, -4.3)];
  const sight = sightFor('ext', () => pts);
  const F = new Batch(scene, sight, 'ext', 0.02), far = new Batch(scene, null, 'ext-far', 0.03);
  // foreground flower beds along the walk (lens bottom at the end of the crane-down)
  flowerBed(F, ex + 0.05, ex + 0.35, 0.9, -3.2, 3, { camClear: 0.5 }); flowerBed(F, ex + 2.65, ex + 2.95, 0.9, -3.2, 4, { camClear: 0.5 });
  flowerBed(F, ex - 2.8, ex + 0.3, -3.75, -3.35, 5);
  // foundation plantings and ornamental trees along the building
  for (let i = 0; i < 9; i++) { const x = ex - 12 + i * 3.1; if (x < ex + 3.5) continue; bush(F, x, -10.6, 1.1, i + 3); }
  softTree(F, ex - 3.6, -9.8, 1.25, 7); softTree(F, ex + 6.8, -9.6, 1.15, 8); softTree(F, ex + 10.5, 0.5, 1.4, 9); softTree(F, ex - 7.5, -2.0, 1.2, 10);
  // second lamp post, bench, trash can, mailbox, bike rack, "visitors" sign
  const lp = [lampPost(F, ex - 1.2, -8.6, 3.0), lampPost(F, ex + 4.2, -8.6, 3.0)];
  F.at(ex + 3.6, 0, -2.0, -Math.PI / 2, () => { for (let j = 0; j < 3; j++) F.bbox(1.5, 0.04, 0.1, 0, 0.45, -0.12 + j * 0.12, '#a8744a', 0.01); for (let j = 0; j < 2; j++) F.bbox(1.5, 0.1, 0.03, 0, 0.62 + j * 0.13, -0.2, '#a8744a', 0.01, { rx: -0.15 });
    for (const s of [-0.65, 0.65]) { F.box(0.05, 0.45, 0.05, s, 0.225, 0.1, '#2f343e'); F.box(0.05, 0.85, 0.05, s, 0.42, -0.18, '#2f343e'); } });
  F.cyl(0.22, 0.2, 0.75, ex + 3.6, 0.375, -3.3, '#3d6a4a', { seg: 14 }); F.cyl(0.24, 0.24, 0.06, ex + 3.6, 0.77, -3.3, '#2f343e', { seg: 14 });
  F.at(ex - 2.9, 0, -1.4, 0.3, () => { F.box(0.08, 0.9, 0.08, 0, 0.45, 0, '#2f343e'); F.bbox(0.42, 0.42, 0.55, 0, 1.12, 0, '#2a4a8a', 0.12); F.bbox(0.44, 0.04, 0.57, 0, 0.92, 0, '#1f3a6a', 0.01); });
  for (let j = 0; j < 5; j++) F.cyl(0.018, 0.018, 0.6, ex + 4.6 + j * 0.25, 0.3, -7.6, '#c9ccd2', { rx: Math.PI / 2, seg: 8, solid: false, rz: 0 });
  // distant layer: water tower, smokestack, radio mast and lab blocks beyond the tree line, painted toward the haze
  const hz = ['#e8dcc8', 0.45];
  far.at(ex + 14, 0, -52, 0, () => { for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.78; far.cyl(0.25, 0.35, 20, Math.cos(a) * 3, 10, Math.sin(a) * 3, '#8a8e96', { haze: hz, rx: Math.sin(a) * 0.08, rz: -Math.cos(a) * 0.08, seg: 6 }); }
    far.cyl(4.6, 4.6, 5.0, 0, 22.5, 0, '#c8ccd4', { haze: hz, seg: 24 }); far.cone(4.9, 2.2, 0, 26.1, 0, '#8a3a34', { haze: hz, seg: 24 }); far.cyl(4.7, 4.7, 0.3, 0, 20.1, 0, '#6a6e76', { haze: hz, seg: 24 }); });
  far.cyl(1.2, 1.7, 32, ex - 22, 16, -64, '#a86a52', { haze: hz, seg: 16 }); for (let k = 0; k < 3; k++) far.cyl(1.25 - k * 0.1, 1.3 - k * 0.1, 0.8, ex - 22, 22 + k * 4, -64, '#e8e2d2', { haze: hz, seg: 16, solid: false });
  far.cyl(0.25, 0.6, 38, ex + 30, 19, -70, '#c8323a', { haze: hz, seg: 4 }); far.sph(0.7, ex + 30, 38.3, -70, '#f2c94c', { haze: hz, lo: true });
  for (let i = 0; i < 6; i++) { const x = ex - 40 + i * 15 + hash(i, 1) * 5, h = 9 + hash(i, 2) * 8; far.box(10 + hash(i, 3) * 6, h, 8, x, h / 2, -58 - hash(i, 4) * 8, ['#c9b49a', '#b8a890', '#d0c0a8'][i % 3], { haze: hz }); }
  const fm = F.done(), farm = far.done();
  const gb = glowBulbs(scene, lp.filter(Boolean), 0.12, [1.4, 1.3, 1.1]);
  return { meshes: [fm, farm, gb], dropped: F.dropped };
}

// ================================================================= D: parade square (x = 140)
export function dressParade(scene, W0) {
  const px = LOC.parade;
  const pts = [];
  W0.spots.forEach((s) => pts.push(s.clone().setY(0.5), s.clone().setY(1.1)));
  W0.jumble.forEach((s) => pts.push(s.clone().setY(0.6), s.clone().setY(1.1)));
  W0.crowdPath.forEach((c) => { pts.push(c.home.clone().setY(0.6), c.home.clone().setY(1.2), c.inside.clone().setY(0.6), c.inside.clone().setY(1.2)); });
  pts.push(new THREE.Vector3(px - 1.9, 0.7, 0.8), new THREE.Vector3(px - 1.9, 1.3, 0.6));
  const sight = sightFor('parade', () => pts);
  const F = new Batch(scene, sight, 'parade', 0.02), S = new Batch(scene, sight, 'parade-small', 0.01);
  const signs = atlas(8, 512, 128, (g, i, w, h) => {
    const T = [['BAKERY', '#f4efe2', '#b8323a'], ['HARDWARE', '#1f3a6a', '#f2c94c'], ['DINER', '#c8323a', '#f4efe2'], ['DRUGS', '#2a6a4a', '#f4efe2'], ['5 & 10', '#f2c94c', '#b8323a'], ['BARBER', '#f4efe2', '#1f3a6a'], ['', '', ''], ['', '', '']][i];
    if (i >= 6) { for (let k = 0; k < 13; k++) { g.fillStyle = k % 2 ? '#f6f3ea' : '#c0303a'; g.fillRect(0, k * h / 13, w, h / 13 + 1); } g.fillStyle = '#2a3a7a'; g.fillRect(0, 0, w * 0.4, h * 7 / 13); return; }
    g.fillStyle = T[1]; g.fillRect(0, 0, w, h); g.strokeStyle = INKC; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = T[2]; g.font = 'bold 78px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(T[0], w / 2, h / 2 + 4); });
  const P = new Cards(scene, sight, signs);
  // shop fronts on the ground floor: striped awnings + painted signs + goods boxes, flower boxes on the upper floor
  const AW = [['#c8323a', '#f4efe2'], ['#2a6a4a', '#f4efe2'], ['#1f3a6a', '#f2c94c'], ['#e08a2a', '#f4efe2']];
  for (let c = 0; c < 9; c++) {
    const x = px - 9.6 + c * 2.4, a = AW[c % 4];
    S.at(x, 2.55, -11.9, 0, () => { for (let k = 0; k < 7; k++) S.box(0.2, 0.03, 0.85, -0.6 + k * 0.2, 0, 0.42, a[k % 2], { rx: 0.42, solid: false }); S.box(1.42, 0.16, 0.02, 0, -0.24, 0.8, a[0], { solid: false });
      for (let k = 0; k < 7; k++) S.cone(0.1, 0.1, -0.6 + k * 0.2, -0.36, 0.8, a[(k + 1) % 2], { rx: Math.PI, seg: 3, solid: false }); });
    P.card(c % 6, 1.3, 0.32, x, 3.05, -11.94);
    S.at(x, 3.85, -11.9, 0, () => { S.bbox(1.1, 0.16, 0.2, 0, 0.0, 0.1, '#8a5a3a', 0.02); for (let k = 0; k < 7; k++) S.sph(0.07, -0.45 + k * 0.15, 0.11, 0.12, ['#e0453a', '#f2c94c', '#f4f0e6', '#e86a9a'][(k + c) % 4], { lo: true, solid: false }); });
  }
  // flags on angled poles between the upper windows
  for (const c of [1, 4, 7]) { const x = px - 9.6 + c * 2.4 + 1.2; S.cyl(0.025, 0.025, 1.6, x, 5.6, -11.4, '#e6e6ea', { rx: 0.9, seg: 6 }); P.card(6 + (c % 2), 1.0, 0.6, x + 0.52, 5.85, -10.78, 0, 0.0); }
  // bunting: more strings, plus one close to the lens across the top of frame (foreground layer)
  const pennants = (a, b, n, sag, size, o = {}) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag;
    S.cone(size, size * 1.6, p.x, p.y - size * 0.8, p.z, ['#c8323a', '#f4efe2', '#2a4a9a', '#f2c94c'][i % 4], { rx: Math.PI, seg: 3, solid: false, ...o }); }
    const at = (t) => { const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag; return p; };
    for (let i = 0; i < n * 2; i++) { const p0 = at(i / (n * 2)), p1 = at((i + 1) / (n * 2)), d = p1.clone().sub(p0), m = p0.clone().add(p1).multiplyScalar(0.5);
      S.add(new THREE.CylinderGeometry(0.008, 0.008, d.length(), 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())), '#f4efe2', m.x, m.y, m.z, 1, 1, 1, 0, 0, 0, { solid: false, ...o }); } };
  pennants(new THREE.Vector3(px - 10, 6.2, -11.8), new THREE.Vector3(px - 1, 4.6, -8.2), 14, 0.5, 0.18);
  pennants(new THREE.Vector3(px + 10, 6.2, -11.8), new THREE.Vector3(px + 1, 4.6, -8.2), 14, 0.5, 0.18);
  pennants(new THREE.Vector3(px - 6, 3.2, 0.4), new THREE.Vector3(px + 6, 3.2, 0.4), 20, 0.55, 0.13, { fg: true, tag: 'FG bunting' });
  for (const x of [px - 6, px + 6]) S.cyl(0.05, 0.06, 3.3, x, 1.65, 0.4, '#e6e6ea', { seg: 8 });
  // bleachers (back left) and bandstand (back right)
  F.at(px - 5.6, 0, -7.6, 0.25, () => { for (let k = 0; k < 4; k++) { F.bbox(4.2, 0.07, 0.34, 0, 0.4 + k * 0.38, -k * 0.5, ['#4a6a9a', '#c8323a'][k % 2], 0.02); F.bbox(4.2, 0.36, 0.04, 0, 0.2 + k * 0.38, -k * 0.5 + 0.18, '#8a8e96', 0.01, { solid: false }); }
    for (const s of [-2.0, 0, 2.0]) for (let k = 0; k < 4; k++) F.box(0.06, 0.4 + k * 0.38, 0.06, s, (0.4 + k * 0.38) / 2, -k * 0.5, '#6a6e76', { solid: false });
    F.box(4.3, 0.05, 0.05, 0, 2.0, -1.75, '#6a6e76'); });
  F.at(px + 4.8, 0, -9.3, 0, () => { F.cyl(1.9, 2.0, 0.6, 0, 0.3, 0, '#f4efe2', { seg: 8 }); F.cyl(2.0, 2.0, 0.08, 0, 0.62, 0, '#c8323a', { seg: 8 });
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8; F.cyl(0.07, 0.07, 2.4, Math.cos(a) * 1.8, 1.8, Math.sin(a) * 1.8, '#f4efe2', { seg: 8 });
      F.box(1.35, 0.05, 0.05, Math.cos(a + Math.PI / 8) * 1.7, 1.25, Math.sin(a + Math.PI / 8) * 1.7, '#f4efe2', { ry: -(a + Math.PI / 8) + Math.PI / 2, solid: false }); }
    F.cone(2.5, 1.3, 0, 3.65, 0, '#c8323a', { seg: 8 }); F.cyl(2.5, 2.5, 0.12, 0, 3.0, 0, '#f4efe2', { seg: 8 }); F.sph(0.15, 0, 4.4, 0, '#f2c94c'); F.cyl(0.02, 0.02, 0.6, 0, 4.7, 0, '#e6e6ea', { seg: 6 }); });
  // trees and lamp posts behind the band (depth between band and facade), balloon clusters
  softTree(F, px - 8.5, -9.5, 1.2, 21); softTree(F, px + 10.5, -10.5, 1.25, 22); softTree(F, px - 11.5, -4.5, 1.3, 23); softTree(F, px + 11.5, -4.0, 1.2, 24);
  const glows = [lampPost(F, px - 3.4, -9.6, 3.2), lampPost(F, px + 1.6, -10.2, 3.2)];
  const balloons = (x, y, z, n, seed) => { for (let i = 0; i < n; i++) { const bx = x + (hash(seed, i) - 0.5) * 0.7, by = y + hash(seed, i, 2) * 0.6, bz = z + (hash(seed, i, 3) - 0.5) * 0.4;
    S.sph(0.17, bx, by, bz, ['#e0453a', '#f2c94c', '#3a7ac0', '#f4f0e6', '#e86a9a', '#4aa86a'][(i + seed) % 6], { sy: 1.18 }); const d = new THREE.Vector3(bx - x, by - 0.2 - (y - 1.4), bz - z); const L = d.length();
    S.cyl(0.004, 0.004, L, (bx + x) / 2, (by - 0.2 + y - 1.4) / 2, (bz + z) / 2, '#f4efe2', { rz: -Math.atan2(d.x, d.y), rx: Math.atan2(d.z, d.y), seg: 3, solid: false }); } };
  balloons(px - 3.4, 3.9, -9.4, 6, 1); balloons(px + 4.8, 5.0, -9.3, 5, 2); balloons(px - 7.6, 2.6, -7.2, 5, 3);
  // street furniture along the facade: benches, hydrant, mailbox, newspaper stand, barber pole
  for (const x of [px - 7.5, px - 1.4]) F.at(x, 0, -10.8, 0, () => { for (let j = 0; j < 3; j++) F.bbox(1.4, 0.04, 0.1, 0, 0.45, -0.12 + j * 0.12, '#a8744a', 0.01); F.bbox(1.4, 0.1, 0.03, 0, 0.7, -0.22, '#a8744a', 0.01); for (const s of [-0.6, 0.6]) F.box(0.05, 0.45, 0.3, s, 0.225, 0, '#2f343e'); });
  F.at(px - 4.8, 0, -10.9, 0, () => { F.cyl(0.13, 0.15, 0.55, 0, 0.275, 0, '#c8323a', { seg: 12 }); F.sph(0.13, 0, 0.58, 0, '#c8323a'); F.cyl(0.05, 0.05, 0.3, 0, 0.38, 0, '#c8323a', { rz: Math.PI / 2, seg: 8 }); });
  F.at(px + 8.6, 0, -11.3, 0, () => { F.bbox(0.45, 1.0, 0.4, 0, 0.5, 0, '#2a6a4a', 0.04); F.bbox(0.47, 0.05, 0.42, 0, 0.6, 0.0, '#f2c94c', 0.01); });
  F.at(px - 4.9, 2.0, -11.8, 0, () => { F.cyl(0.07, 0.07, 0.9, 0, 0, 0.12, '#f4efe2', { seg: 12 }); for (let k = 0; k < 3; k++) F.cyl(0.072, 0.072, 0.1, 0, -0.3 + k * 0.3, 0.12, k % 2 ? '#2a4a9a' : '#c8323a', { seg: 12, solid: false }); F.sph(0.08, 0, 0.5, 0.12, '#f2c94c'); });
  const fm = F.done(), sm = S.done(), pm = P.done(); const gb = glowBulbs(scene, glows.filter(Boolean), 0.16, [1.6, 1.4, 1.1]);
  return { meshes: [fm, sm, pm, gb], dropped: [...F.dropped, ...S.dropped] };
}

// ================================================================= E: hangar (x = 200)
export function dressHangar(scene, W0) {
  const hx = LOC.hangar;
  const pts = [new THREE.Vector3(hx + 0.3, 1.15, -3.1), new THREE.Vector3(hx + 2.6, 1.15, -3.1), new THREE.Vector3(hx + 3.8, 1.15, -3.1), new THREE.Vector3(hx - 1.6, 1.15, -3.1)];
  const sight = sightFor('hangar', () => pts);
  const F = new Batch(scene, sight, 'hangar', 0.02), S = new Batch(scene, sight, 'hangar-small', 0.01), far = new Batch(scene, null, 'hangar-far', 0.03);
  const haze = ['#a8b2c6', 0.5];
  // scaffolding towers (pipe frames with planks) left and right of the bay
  const scaffold = (x, z, w, d, h, lv) => F.at(x, 0, z, 0, () => {
    for (const sx of [-w / 2, w / 2]) for (const sz of [-d / 2, d / 2]) F.cyl(0.03, 0.03, h, sx, h / 2, sz, '#c8a030', { seg: 6 });
    for (let k = 1; k <= lv; k++) { const y = k * h / lv; F.cyl(0.025, 0.025, w, 0, y, -d / 2, '#c8a030', { rz: Math.PI / 2, seg: 6, solid: false }); F.cyl(0.025, 0.025, w, 0, y, d / 2, '#c8a030', { rz: Math.PI / 2, seg: 6, solid: false });
      F.bbox(w, 0.05, d * 0.9, 0, y - 0.05, 0, '#9a7448', 0.01); const a = Math.atan2(h / lv, w); F.cyl(0.02, 0.02, Math.hypot(w, h / lv), 0, y - h / lv / 2, d / 2, '#c8a030', { rz: a + Math.PI / 2, seg: 5, solid: false }); } });
  scaffold(hx - 3.4, -10.0, 2.2, 1.2, 5.2, 3); scaffold(hx + 6.0, -8.0, 2.0, 1.2, 4.2, 3);
  // workbench with vise, tools and a pegboard on the right
  F.at(hx + 7.2, 0, -5.2, -Math.PI / 2, () => { F.bbox(2.2, 0.08, 0.7, 0, 0.9, 0, '#9a6a3a', 0.015); for (const s of [-1, 1]) for (const t of [-0.28, 0.28]) F.box(0.07, 0.88, 0.07, s * 1.0, 0.44, t, '#4a5060');
    F.box(2.1, 0.04, 0.6, 0, 0.25, 0, '#6a6e76', { solid: false }); F.bbox(2.2, 1.0, 0.03, 0, 1.6, -0.33, '#c8a878', 0.01);
    F.bbox(0.2, 0.12, 0.12, -0.7, 1.0, 0.25, '#2a5a8a', 0.02); F.cyl(0.012, 0.012, 0.25, -0.7, 1.0, 0.36, '#c9ccd2', { rz: Math.PI / 2, seg: 6, solid: false }); });
  S.at(hx + 7.2, 0, -5.2, -Math.PI / 2, () => { for (let k = 0; k < 9; k++) { const x = -0.9 + k * 0.22; S.box(0.03, 0.22 + hash(k, 1) * 0.12, 0.02, x, 1.62, -0.3, ['#c9ccd2', '#c8323a', '#2a2a2e'][k % 3], { rz: (hash(k, 2) - 0.5) * 0.3, solid: false }); }
    for (let k = 0; k < 5; k++) S.bbox(0.16, 0.05, 0.1, 0.2 + k * 0.17, 0.965, 0.05, ['#c8323a', '#2a5a8a', '#e0b43a'][k % 3], 0.01); S.cyl(0.08, 0.08, 0.16, 0.85, 1.02, 0.1, '#3a7a4a', { seg: 12 }); });
  // rolling tool chests, oil drums, cable reels, cables
  const chest = (x, z, ry) => F.at(x, 0, z, ry, () => { F.bbox(0.75, 0.95, 0.48, 0, 0.55, 0, '#c8323a', 0.03); for (let k = 0; k < 5; k++) { F.box(0.68, 0.012, 0.01, 0, 0.2 + k * 0.17, 0.245, '#7a1a1a', { solid: false }); F.box(0.4, 0.02, 0.025, 0, 0.27 + k * 0.17, 0.255, '#d8dce2', { solid: false }); }
    F.bbox(0.75, 0.3, 0.48, 0, 1.18, 0, '#b8282e', 0.03); for (const s of [-0.3, 0.3]) F.cyl(0.05, 0.05, 0.04, s, 0.05, 0.18, '#1e1e22', { rx: Math.PI / 2, seg: 10, solid: false }); });
  chest(hx + 5.3, -6.6, -0.3); chest(hx - 4.6, -3.2, 0.5);
  const drum = (x, z, col, lay) => { if (lay) { F.cyl(0.29, 0.29, 0.88, x, 0.29, z, col, { rz: Math.PI / 2, seg: 18 }); for (const s of [-0.25, 0.25]) F.cyl(0.3, 0.3, 0.04, x + s, 0.29, z, '#2a2a2e', { rz: Math.PI / 2, seg: 18, solid: false }); return; }
    F.cyl(0.29, 0.29, 0.88, x, 0.44, z, col, { seg: 18 }); for (const y of [0.2, 0.68]) F.cyl(0.3, 0.3, 0.035, x, y, z, '#2a2a2e', { seg: 18, solid: false }); F.cyl(0.04, 0.04, 0.02, x + 0.15, 0.89, z, '#c9ccd2', { seg: 8, solid: false }); };
  drum(hx - 6.6, -6.0, '#2a5a8a'); drum(hx - 6.0, -6.4, '#c8323a'); drum(hx - 6.5, -6.75, '#3a6a3a'); drum(hx - 6.2, -5.4, '#2a5a8a', true);
  drum(hx + 6.8, -2.2, '#e0b43a'); drum(hx + 7.2, -2.8, '#2a5a8a');
  const reel = (x, z, r, ry) => F.at(x, r, z, ry, () => { for (const s of [-0.28, 0.28]) F.cyl(r, r, 0.05, 0, 0, s, '#9a6a3a', { rx: Math.PI / 2, seg: 18 }); F.cyl(r * 0.72, r * 0.72, 0.52, 0, 0, 0, '#1e1e22', { rx: Math.PI / 2, seg: 18 }); F.cyl(0.08, 0.08, 0.62, 0, 0, 0, '#6a6e76', { rx: Math.PI / 2, seg: 8, solid: false }); });
  reel(hx - 3.0, -7.2, 0.6, 0.4); reel(hx + 4.4, -9.6, 0.75, -0.2);
  const cable = (pts3, r = 0.03) => { const cv = new THREE.CatmullRomCurve3(pts3.map((p) => new THREE.Vector3(...p))); F.geo(new THREE.TubeGeometry(cv, 40, r, 6), '#1e1e22', { solid: false }); };
  cable([[hx - 3.0, 0.05, -6.8], [hx - 2.2, 0.03, -5.6], [hx - 1.5, 0.03, -4.6], [hx - 1.1, 0.03, -3.6], [hx - 0.9, 0.21, -3.1]]);
  cable([[hx + 4.4, 0.05, -9.0], [hx + 3.2, 0.03, -7.5], [hx + 3.6, 0.03, -5.5], [hx + 2.4, 0.03, -4.0], [hx + 1.6, 0.21, -3.4]], 0.025);
  // hanging industrial lights (with glowing bulbs) deeper in the hangar
  const bulbs = [];
  for (const [x, z] of [[-3, -7.5], [3, -7.5], [-3, -12], [3, -12]]) { F.cyl(0.012, 0.012, 2.6, hx + x, 6.6, z, '#2a2a34', { seg: 5, solid: false }); F.cone(0.42, 0.34, hx + x, 5.2, z, '#3e4454', { seg: 16, rx: 0 }); bulbs.push(new THREE.Vector3(hx + x, 5.02, z)); }
  // second aircraft silhouette in the haze at the back of the hangar (swept-wing jet, side-on)
  far.at(hx - 0.5, 0, -12.2, 0, () => { far.cyl(0.75, 0.6, 9.0, 0, 1.9, 0, '#9aa2b4', { haze, rz: Math.PI / 2, seg: 16 }); far.cone(0.75, 2.2, 5.6, 1.9, 0, '#9aa2b4', { haze, rz: -Math.PI / 2, seg: 16 });
    far.cone(0.55, 0.9, -4.95, 1.9, 0, '#7a8294', { haze, rz: Math.PI / 2, seg: 14 }); far.sph(0.6, 3.6, 2.45, 0, '#c8d4e4', { haze, sx: 1.4, sy: 0.55, sz: 0.6 });
    far.box(3.2, 0.12, 6.0, 0.3, 1.6, 0, '#8a92a4', { haze, ry: 0 }); far.box(1.8, 2.2, 0.12, -3.8, 3.0, 0, '#8a92a4', { haze, rz: -0.45 }); far.box(1.7, 0.1, 3.0, -4.0, 2.0, 0, '#8a92a4', { haze });
    for (const [x, z] of [[3.4, 0], [0, -1.6], [0, 1.6]]) { far.cyl(0.05, 0.05, 1.0, x, 0.6, z, '#5a6070', { haze, seg: 6 }); far.cyl(0.28, 0.28, 0.18, x, 0.28, z, '#2a2a34', { haze, rx: Math.PI / 2, seg: 14 }); } });
  // back wall (front face z = -15.35): a big flag, safety signs, pallet racking with stock
  const hs = atlas(4, 512, 256, (g, i, w, h) => {
    if (i === 0) { for (let k = 0; k < 13; k++) { g.fillStyle = k % 2 ? '#f6f3ea' : '#c0303a'; g.fillRect(0, k * h / 13, w, h / 13 + 1); } g.fillStyle = '#2a3a7a'; g.fillRect(0, 0, w * 0.4, h * 7 / 13); g.fillStyle = '#f6f3ea';
      for (let r = 0; r < 9; r++) for (let c = 0; c < (r % 2 ? 5 : 6); c++) { g.beginPath(); g.arc(14 + c * 32 + (r % 2) * 16, 10 + r * 14.5, 3.4, 0, 7); g.fill(); } return; }
    const T = [null, ['SAFETY FIRST', '#f2c94c', '#1a1a1a'], ['NO SMOKING', '#f4efe2', '#c8323a'], ['AUTHORIZED PERSONNEL ONLY', '#1f3a6a', '#f4efe2']][i];
    g.fillStyle = T[1]; g.fillRect(0, 0, w, h); g.strokeStyle = '#1a1a1a'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = T[2]; g.font = `bold ${i === 3 ? 44 : 70}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(T[0], w / 2, h / 2 + 4); });
  const HP = new Cards(scene, null, hs);
  HP.card(0, 3.6, 1.9, hx + 1.0, 5.2, -15.2); HP.card(1, 2.4, 0.6, hx + 5.2, 6.4, -15.17); HP.card(2, 1.2, 0.6, hx + 3.6, 2.6, -15.17); HP.card(3, 1.6, 0.4, hx - 2.6, 2.4, -15.17);
  const rack = (x, z, w) => F.at(x, 0, z, 0, () => { for (const s of [-w / 2, 0, w / 2]) for (const t of [-0.45, 0.45]) F.box(0.08, 3.2, 0.08, s, 1.6, t, '#2a5a9a', { solid: false });
    for (let k = 0; k < 3; k++) { const y = 0.15 + k * 1.05; F.box(w + 0.1, 0.1, 0.06, 0, y, 0.45, '#e08a2a', { solid: false }); F.box(w + 0.1, 0.1, 0.06, 0, y, -0.45, '#e08a2a', { solid: false });
      for (let j = 0; j < 4; j++) { const bw = 0.5 + hash(k, j, x) * 0.35, bh = 0.35 + hash(k, j, 2) * 0.45; F.bbox(bw, bh, 0.7, -w / 2 + 0.35 + j * (w / 4), y + 0.05 + bh / 2, 0, ['#b8905a', '#9a7448', '#6a7a5a', '#c8a878'][(j + k) % 4], 0.015, { solid: false }); } } });
  rack(hx + 5.6, -14.6, 3.2); rack(hx - 5.6, -14.6, 3.2);
  // foreground layer: a rolling tool cart at the left edge near the lens (start of the hangar shot)
  F.at(hx + 0.9, 0, 1.6, 0.2, () => { const o = { fg: true, tag: 'FG cart' }; F.bbox(0.6, 0.05, 0.42, 0, 0.82, 0, '#2a5a8a', 0.015, o); F.bbox(0.6, 0.05, 0.42, 0, 0.35, 0, '#2a5a8a', 0.015, o);
    for (const s of [-0.27, 0.27]) for (const t of [-0.18, 0.18]) F.box(0.03, 0.8, 0.03, s, 0.45, t, '#c9ccd2', o); F.bbox(0.4, 0.16, 0.24, -0.05, 0.93, 0, '#c8323a', 0.02, o); F.cyl(0.012, 0.012, 0.36, -0.05, 1.05, 0, '#2a2a2e', { ...o, rz: Math.PI / 2, seg: 6 });
    F.bbox(0.05, 0.02, 0.28, 0.2, 0.86, 0.0, '#c9ccd2', 0.008, { ...o, ry: 0.5 }); F.cyl(0.07, 0.07, 0.12, 0.15, 0.43, 0.05, '#e0b43a', { ...o, seg: 12 }); });
  const fm = F.done(), sm = S.done(), farm = far.done(), hp = HP.done(); const gb = glowBulbs(scene, bulbs, 0.16, [2.2, 1.9, 1.4]);
  return { meshes: [fm, sm, farm, gb, hp], dropped: [...F.dropped, ...S.dropped] };
}

// ================================================================= F: dentist (x = 260)
export function dressDentist(scene, W0) {
  const dx = LOC.dent, k = W0.cards.kid; const kp = k.mesh.position, kh = 1.667 * k.scale;
  const pts = [kp.clone().setY(kh * 0.35), kp.clone().setY(kh * 0.6), kp.clone().setY(kh * 0.8), kp.clone().add(new THREE.Vector3(-0.25, kh * 0.6, 0)), kp.clone().add(new THREE.Vector3(0.25, kh * 0.6, 0))];
  const sight = sightFor('dent', () => pts);
  const F = new Batch(scene, sight, 'dent', 0.012), S = new Batch(scene, sight, 'dent-small', 0.006);
  const pics = atlas(6, 256, 200, framedPicture); const P = new Cards(scene, sight, pics);
  const enamel = '#eef0ea', chrome = '#c9ccd2';
  // back wall left: base cabinet + counter with jars, upper glass cabinet with jars
  F.at(dx - 1.55, 0, -3.9, 0, () => { F.bbox(1.7, 0.82, 0.55, 0, 0.43, 0.275, enamel, 0.02); F.bbox(1.76, 0.04, 0.6, 0, 0.86, 0.3, '#5aa0a0', 0.01);
    for (let i = 0; i < 3; i++) { F.bbox(0.52, 0.18, 0.02, -0.56 + i * 0.56, 0.7, 0.56, '#ffffff', 0.006, { solid: false }); F.bbox(0.52, 0.42, 0.02, -0.56 + i * 0.56, 0.3, 0.56, '#ffffff', 0.006, { solid: false }); F.box(0.12, 0.02, 0.025, -0.56 + i * 0.56, 0.7, 0.58, chrome, { solid: false }); } });
  S.at(dx - 1.55, 0.88, -3.9, 0, () => { const J = [['#f4f4f0', 0.09], ['#e8d8b0', 0.11], ['#8ad0c0', 0.08], ['#f2a0b0', 0.07], ['#f4f4f0', 0.1]];
    J.forEach(([c, r], i) => { const x = -0.7 + i * 0.22; S.cyl(r * 0.55, r * 0.55, r * 1.7, x, r * 0.85, 0.25, '#d8eef0', { seg: 14 }); S.cyl(r * 0.5, r * 0.5, r * 1.1, x, r * 0.6, 0.25, c, { seg: 12, solid: false }); S.cyl(r * 0.6, r * 0.6, 0.03, x, r * 1.72, 0.25, chrome, { seg: 14, solid: false }); });
    S.bbox(0.3, 0.16, 0.2, 0.55, 0.08, 0.22, chrome, 0.02); S.box(0.2, 0.02, 0.02, 0.55, 0.14, 0.33, '#2a2a2e'); }); // sterilizer
  F.at(dx - 1.95, 1.45, -3.9, 0, () => { F.bbox(0.8, 0.85, 0.3, 0, 0.425, 0.15, enamel, 0.015); F.box(0.7, 0.74, 0.01, 0, 0.425, 0.305, '#bfe0e4', { solid: false });
    for (let s = 0; s < 2; s++) for (let i = 0; i < 4; i++) { const x = -0.24 + i * 0.16, y = 0.12 + s * 0.38; F.cyl(0.045, 0.045, 0.13, x, y + 0.065, 0.16, ['#f4f4f0', '#e8d8b0', '#8ad0c0', '#f2c94c'][(i + s) % 4], { seg: 10, solid: false }); } });
  // X-ray lightbox (glowing) between the poster and the window
  const xr = canvasTex(256, 200, (g, w, h) => { g.fillStyle = '#e8f2ff'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a2230'; g.fillRect(14, 14, w - 28, h - 28);
    g.fillStyle = '#cfe0f0'; for (let i = 0; i < 8; i++) { const x = 30 + i * 26; g.beginPath(); g.ellipse(x, 70 + Math.abs(i - 3.5) * 6, 10, 22, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, 135 - Math.abs(i - 3.5) * 6, 10, 22, 0, 0, 7); g.fill(); } });
  const lb = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.44), new THREE.MeshBasicMaterial({ map: xr, color: new THREE.Color(1.5, 1.55, 1.7) })); lb.position.set(dx + 0.15, 1.95, -3.86); scene.add(lb);
  F.at(dx + 0.15, 1.95, -3.9, 0, () => F.bbox(0.62, 0.5, 0.05, 0, 0, 0.012, '#d8dce2', 0.01));
  // counter with a sink under the window (right), faucet, soap, towel; a plant on the corner
  F.at(dx + 1.55, 0, -3.9, 0, () => { F.bbox(1.65, 0.82, 0.55, 0, 0.43, 0.275, enamel, 0.02); F.bbox(1.7, 0.04, 0.6, 0, 0.86, 0.3, '#5aa0a0', 0.01); F.bbox(0.5, 0.025, 0.36, -0.15, 0.885, 0.3, '#d8eef0', 0.01, { solid: false });
    for (let i = 0; i < 3; i++) { F.bbox(0.5, 0.6, 0.02, -0.53 + i * 0.53, 0.42, 0.56, '#ffffff', 0.006, { solid: false }); F.box(0.02, 0.12, 0.025, -0.53 + i * 0.53 + 0.18, 0.5, 0.58, chrome, { solid: false }); } });
  S.at(dx + 1.55, 0.88, -3.9, 0, () => { S.cyl(0.018, 0.018, 0.22, -0.15, 0.11, 0.1, chrome, { seg: 8 }); S.cyl(0.015, 0.015, 0.15, -0.15, 0.22, 0.17, chrome, { rx: Math.PI / 2, seg: 8 }); for (const s of [-0.08, 0.08]) S.cyl(0.02, 0.02, 0.04, -0.15 + s, 0.03, 0.12, '#e05a6a', { seg: 8, solid: false });
    S.cyl(0.03, 0.03, 0.12, 0.25, 0.06, 0.25, '#f2c94c', { seg: 10 }); S.bbox(0.25, 0.02, 0.18, 0.5, 0.01, 0.3, '#e05a6a', 0.004, { solid: false }); });
  F.at(dx + 2.15, 0.88, -3.65, 0, () => pottedPlant(F, 1.0, 9));
  lightSlits(scene, dx + 1.1, -3.1, 0.9, 1.1, 7, 0.3, 0.08);
  // left wall: two diplomas, a hanging white coat; right wall: a framed photo and a tooth-chart
  for (const [z, y, i] of [[-1.9, 1.75, 5], [-2.75, 1.85, 5]]) { P.card(i, 0.42, 0.32, dx - 2.365, y, z, Math.PI / 2); frame(S, 0.42, 0.32, dx - 2.4, y, z, Math.PI / 2, '#c9a050'); }
  F.at(dx - 2.4, 0, -1.05, Math.PI / 2, () => { F.cyl(0.02, 0.02, 0.1, 0, 1.75, 0.05, '#c9a050', { rx: Math.PI / 2, seg: 6 }); F.bbox(0.4, 0.95, 0.1, 0, 1.25, 0.1, '#f8f8f4', 0.04); F.bbox(0.3, 0.12, 0.12, 0, 1.68, 0.1, '#ecece6', 0.04); });
  P.card(4, 0.5, 0.38, dx + 2.365, 1.75, -2.2, -Math.PI / 2); frame(S, 0.5, 0.38, dx + 2.4, 1.75, -2.2, -Math.PI / 2);
  // toy box with a teddy, ball, blocks, toy boat (front left floor)
  F.at(dx - 1.55, 0, -1.05, 0.35, () => { F.bbox(0.62, 0.36, 0.4, 0, 0.18, 0, '#e0b43a', 0.03); F.box(0.64, 0.05, 0.42, 0, 0.3, 0, '#c8323a', { solid: false }); F.bbox(0.62, 0.04, 0.4, 0, 0.5, -0.2, '#e0b43a', 0.01, { rx: -1.2 });
    F.sph(0.12, 0.12, 0.46, 0, '#a8744a'); F.sph(0.09, 0.12, 0.62, 0.02, '#a8744a'); for (const s of [-1, 1]) F.sph(0.035, 0.12 + s * 0.07, 0.69, 0.02, '#a8744a'); F.sph(0.03, 0.12, 0.6, 0.1, '#e8d0b0'); // teddy
    F.sph(0.09, -0.4, 0.09, 0.22, '#3a7ac0'); F.sph(0.0905, -0.4, 0.09, 0.22, '#f4f0e6', { sx: 1.0, sy: 0.3, sz: 1.0, rx: 0.5 }); // beach ball
    for (let i = 0; i < 3; i++) F.bbox(0.08, 0.08, 0.08, 0.38 + i * 0.05, 0.04 + (i === 2 ? 0.08 : 0), 0.28 - (i === 2 ? 0.04 : i * 0.09), ['#c8323a', '#2a6a4a', '#f2c94c'][i], 0.012);
    F.bbox(0.22, 0.06, 0.08, -0.15, 0.03, 0.32, '#f4efe2', 0.02); F.box(0.04, 0.1, 0.06, -0.15, 0.11, 0.32, '#c8323a'); });
  // stool, and a cuspidor (spittoon on a post, with a paper cup) beside the chair
  F.at(dx - 0.85, 0, -1.35, 0, () => { F.cyl(0.18, 0.18, 0.06, 0, 0.55, 0, '#2a2a2e', { seg: 16 }); F.cyl(0.025, 0.025, 0.5, 0, 0.27, 0, chrome, { seg: 8 }); for (let i = 0; i < 4; i++) F.box(0.3, 0.025, 0.03, 0, 0.03, 0, '#3a3a40', { ry: i * 0.785 }); });
  F.at(dx - 0.45, 0, -1.6, 0, () => { const o = { tag: 'cuspidor' }; F.cyl(0.03, 0.035, 0.72, 0.08, 0.36, 0, chrome, { ...o, seg: 8 }); F.cyl(0.11, 0.06, 0.08, 0, 0.74, 0, '#d8eef0', { ...o, seg: 18 }); F.cyl(0.115, 0.115, 0.015, 0, 0.785, 0, chrome, { ...o, seg: 18 });
    F.cyl(0.03, 0.024, 0.075, 0.12, 0.82, 0.02, '#f4f0e6', { ...o, seg: 12 }); F.cyl(0.031, 0.031, 0.012, 0.12, 0.85, 0.02, '#8ad0c0', { ...o, seg: 12, solid: false }); });
  const fm = F.done(), sm = S.done(), pm = P.done();
  return { meshes: [fm, sm, pm, lb], dropped: [...F.dropped, ...S.dropped] };
}

// ================================================================= C: atoms (x = 1000): far lattice planes receding into the dark
export function dressAtom(scene, W0) {
  const ax = LOC.atom, sph = new THREE.IcosahedronGeometry(1, 1);
  const layers = [[-2.2, 0.55], [-4.8, 0.32], [-8.5, 0.16]], mats = [];
  const group = new THREE.Group(); scene.add(group);
  layers.forEach(([z, a], li) => {
    const n = 26, rows = 16, A = 0.36 + li * 0.04, list = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) list.push([ax + (i - n / 2 + (j % 2) * 0.5) * A + li * 0.13, (j - rows / 2) * A * 0.9, z]);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: a, depthWrite: false, fog: false }); mats.push(mat);
    const im = new THREE.InstancedMesh(sph, mat, list.length); const m = new THREE.Matrix4();
    list.forEach((p, k) => { m.compose(new THREE.Vector3(...p), new THREE.Quaternion(), new THREE.Vector3().setScalar((k % 3 ? 0.07 : 0.055) * (1 + li * 0.15))); im.setMatrixAt(k, m); im.setColorAt(k, new THREE.Color(k % 3 ? '#5a74c8' : '#c8a050')); });
    im.frustumCulled = false; im.renderOrder = -1; group.add(im);
  });
  // follow the heat of the main lattice (read at render time from the dome uniform, no extra hook)
  const cool = new THREE.Color('#9ab4ff'), hot = new THREE.Color('#ffb070');
  group.children.forEach((im, i) => { im.onBeforeRender = () => { const h = W0.atomDome.material.uniforms.heat.value; mats[i].color.copy(cool).lerp(hot, h).multiplyScalar(0.9); }; });
  return { meshes: [group], dropped: [] };
}

// ================================================================= hook
export function dressSets(scene, W0) {
  const R = { conf: dressConference(scene, W0), ext: dressExterior(scene, W0), parade: dressParade(scene, W0), hangar: dressHangar(scene, W0), dent: dressDentist(scene, W0), atom: dressAtom(scene, W0) };
  W0.sets = R;
  const dropped = Object.entries(R).flatMap(([k, r]) => r.dropped.map((d) => k + ':' + d));
  if (typeof window !== 'undefined' && window.__SETS_LOG) console.log('SETS_DROPPED ' + JSON.stringify(dropped));
  return R;
}
