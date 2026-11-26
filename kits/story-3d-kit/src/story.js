// Timeline, shots and cameras, keyed to the voice-over's sentence timings.
import * as THREE from 'three';
import T from './sentence_times.json';
import { warpU } from './kit.js';
import { setOldCamera, camGlide } from './camfx.js';

export const FPS = 30;
export const LINE = T.map((x) => ({ ...x, f0: x.start * FPS, f1: x.end * FPS }));

// frame where a word is spoken (character-proportional inside the line); occ = which occurrence
export function W(line, word, occ = 1) {
  const L = LINE[line - 1]; const txt = L.text.toLowerCase(); let idx = -1, from = 0;
  for (let k = 0; k < occ; k++) { idx = txt.indexOf(word.toLowerCase(), from); from = idx + 1; }
  if (idx < 0) throw new Error('word not found: ' + word);
  return Math.round(L.f0 + (L.f1 - L.f0) * (idx / txt.length));
}

// cuts land 3 frames before each line
const C0 = LINE.map((l, i) => (i === 0 ? 0 : Math.round(l.f0) - 3));
export const CUT = C0;
export const DURATION = Math.round(LINE[LINE.length - 1].f1) + 32;

// locations: x offsets in one scene
export const LOC = { shop: 0, gears: 1000 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// CNC + part constants (the CNC from the last Short stays on the bench as set dressing)
export const MX = 0.12, MZ = -0.52, SB = 0.83, TH = 0.006, PT = SB + TH;
export const PART = { w: 0.12, h: 0.046, r: 0.012, hole: 0.006, hx: 0.038, tool: 0.0016, tabs: [-0.025, 0.025], tabW: 0.007, tabH: 0.0015 };
export const STOCK = { w: 0.16, h: 0.09 };
export const H1 = V(MX - PART.hx, PT, MZ), H2 = V(MX + PART.hx, PT, MZ);
export const OUT0 = V(MX + 0.035, PT, MZ + PART.h / 2 + PART.tool);
export const BENCH = V(-0.42, 0.783, -0.33), CADP = V(1000, 1.0, 0), CADS = 5;

// floor run: robot drives from RX0 to RX1 (2 m) along x at z RZ
export const RX0 = -1.0, RX1 = 1.0, RZ = 0.65, WR = 0.048;           // wheel radius 48 mm (circumference 30.2 cm)
export const MOT = V(999.0, 1.7, 0), WHL = V(1002.6, 1.0, 0);        // blueprint: motor cutaway, gearbox + wheel

export const SHOTS = [
  { id: 1, loc: 'shop', glide: true, cap: 0.17,
    keys: [[0, V(-0.2, 0.55, 3.0), V(-0.1, 0.25, 0.6), { push: 0.0005 }], [W(1, 'meters'), V(0.25, 0.5, 2.9), V(0.3, 0.22, 0.6), { dur: 50, push: 0.0004 }]] },
  { id: 2, loc: 'shop', glide: true, cap: 0.17,
    keys: [[CUT[1], V(0.55, 1.0, 2.9), V(0.85, 0.7, 0.9), { push: 0.0006 }]] },
  { id: 3, loc: 'shop', glide: true, cap: 0.17,
    keys: [[CUT[2], V(RX1 + 0.02, 0.24, RZ + 0.45), V(RX1 + 0.15, 0.075, RZ + 0.12), { push: 0.0005 }]] },
  { id: 4, loc: 'gears', glide: true, cap: 0.17,
    keys: [[CUT[3], V(999.0, 1.95, 4.3), V(999.0, 1.75, 0), { push: 0.0004 }]] },
  { id: 5, loc: 'gears', glide: true, cap: 0.17,
    keys: [[CUT[4], null, null, { push: 0.0004 }]] },
  { id: 6, loc: 'gears', glide: true, cap: 0.17,
    keys: [[CUT[5], V(999.4, 1.9, 3.2), V(999.2, 1.75, 0), { push: 0.0004 }]] },
  { id: 7, loc: 'gears', glide: true, cap: 0.17,
    keys: [[CUT[6], V(999.9, 2.0, 4.6), V(999.9, 1.85, 0), { push: 0.0004 }]] },
  { id: 8, loc: 'gears', glide: true, cap: 0.17,
    keys: [[CUT[7], null, null, { push: 0.0004 }]] },
  { id: 9, loc: 'gears', glide: true, cap: 0.17,
    keys: [[CUT[8], V(1001.4, 2.0, 5.6), V(1001.4, 1.6, 0), { push: 0.0003 }], [W(9, 'rolled') - 10, V(1002.2, 2.0, 5.8), V(1002.2, 1.6, 0), { dur: 80, push: 0.0003 }]] },
  { id: 10, loc: 'shop', glide: true, cap: 0.17,
    keys: [[CUT[9], V(RX1 + 0.45, 0.28, RZ + 0.55), V(RX1 - 0.05, 0.08, RZ), { push: 0.0005 }]] },
  { id: 11, loc: 'shop', glide: true, cap: 0.17,
    keys: [[CUT[10], V(1.2, 1.0, 2.75), V(1.3, 0.75, 1.2), { push: 0.0006 }]] },
];
SHOTS.forEach((s, i) => { s.f0 = CUT[i]; s.f1 = i + 1 < CUT.length ? CUT[i + 1] : DURATION; s.prev = i ? SHOTS[i - 1] : null; s.exp = 1.0; s.fog = null; });
SHOTS.forEach((s) => { s.grade = s.loc === 'gears' ? 'atom-cold' : 'room-warm'; });
const LENS = { 1: { blur: 6 }, 2: { blur: 9, focus: 'leo' }, 3: { blur: 13 }, 4: { blur: 0 }, 5: { blur: 0 }, 6: { blur: 3 }, 7: { blur: 0 }, 8: { blur: 0 }, 9: { blur: 0 }, 10: { blur: 12 }, 11: { blur: 10, focus: 'leo' } };
SHOTS.forEach((s) => Object.assign(s, LENS[s.id]));
export const TRANS = [null, 'x', 'x', 'cut', 'cont', 'x', 'x', 'cont', 'x', 'x', 'x'];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return new THREE.Vector3().addScaledVector(p1, 2).addScaledVector(p2.clone().sub(p0), t)
    .addScaledVector(p0.clone().multiplyScalar(2).sub(p1.clone().multiplyScalar(5)).add(p2.clone().multiplyScalar(4)).sub(p3), t2)
    .addScaledVector(p0.clone().negate().add(p1.clone().multiplyScalar(3)).sub(p2.clone().multiplyScalar(3)).add(p3), t3).multiplyScalar(0.5);
}

export function cameraFor(shot, f) {
  if (shot.glide) return camGlide(shot, f); // { pos, look, roll } (camfx.js); Check.jsx / Debug.jsx keep working
  const K = shot.keys; const Ts = K.map((k) => k[0]);
  const P = K.map((k) => k[1]), L = K.map((k) => k[2]);
  let pos, look;
  if (K.length === 1) { pos = P[0].clone(); look = L[0].clone(); }
  else {
    const u = warpU(Ts, f) * (K.length - 1); const i = Math.min(K.length - 2, Math.floor(u)), t = u - i;
    const g = (A, j) => A[Math.max(0, Math.min(A.length - 1, j))];
    pos = catmull(g(P, i - 1), P[i], P[i + 1], g(P, i + 2), t); look = catmull(g(L, i - 1), L[i], L[i + 1], g(L, i + 2), t);
  }
  const last = Ts[Ts.length - 1];
  const extra = f > last ? f - last : (f < Ts[0] ? f - Ts[0] : 0);
  if (extra !== 0) { const dir = look.clone().sub(pos); pos.addScaledVector(dir, 0.0015 * extra); }
  return { pos, look };
}

setOldCamera(cameraFor);

export function shotAt(f) { let i = 0; while (i + 1 < SHOTS.length && f >= SHOTS[i + 1].f0) i++; return i; }

export function camerasAt(f) {
  const i = shotAt(f); const A = SHOTS[i];
  let mix = 0, B = null;
  if (i + 1 < SHOTS.length && TRANS[i + 1] === 'x' && f >= SHOTS[i + 1].f0 - 4) { B = SHOTS[i + 1]; mix = (f - (SHOTS[i + 1].f0 - 4)) / 8; }
  if (i >= 1 && TRANS[i] === 'x' && f < A.f0 + 4) { B = SHOTS[i - 1]; mix = 1 - (f - (A.f0 - 4)) / 8; }
  const kick = (f0, amp) => { const a = f - f0; if (a < 0 || a > 7) return 0; return amp * (a % 2 ? -1 : 1) * (1 - a / 8); };
  return { A, B, mix, flash: 0, kick };
}
