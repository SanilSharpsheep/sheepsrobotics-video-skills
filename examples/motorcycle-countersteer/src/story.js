// "Turn right to go left": a sport bike at sunset in a desert canyon. Real-time pass through a left bend, a rewind, then a
// slow-motion replay that shows countersteering: push left grip -> wheel points right -> tyres run out right -> bike falls left
// -> wheel steers into the lean -> bike carves; why the lean holds (gravity vs the outward pull); lean vs speed. No captions.
import * as THREE from 'three';
import T from './sentence_times.json';
import { V_MS } from './path.js';

export const FPS = 30;
export const LINE = T.map((x) => ({ ...x, f0: x.start * FPS, f1: x.end * FPS }));
export function W(line, word, occ = 1) {
  const L = LINE[line - 1]; const txt = L.text.toLowerCase(); let idx = -1, from = 0;
  for (let k = 0; k < occ; k++) { idx = txt.indexOf(word.toLowerCase(), from); from = idx + 1; }
  if (idx < 0) throw new Error('word not found: ' + word);
  return Math.round(L.f0 + (L.f1 - L.f0) * (idx / txt.length));
}
export const CUT = LINE.map((l, i) => (i === 0 ? 0 : Math.round(l.f0) - 3));
export const DURATION = Math.round(LINE[LINE.length - 1].f1) + 62;
export const smooth = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
export const ramp = (f, a, d = 20) => smooth((f - a) / d);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const REW = 16; // frames of rewind at the end of shot 2

// camera keys: [frame, pos, look, fov]; fr: 'bike' (bike position + heading; +z = bike's right), 'world', or { s } (lane frame at distance s)
export const SHOTS = [
  { fr: 'bike', keys: [[0, V(9, 0.6, -2.6), V(0, 0.75, 0), 38], [70, V(4.8, 1.3, -4.0), V(0, 0.8, 0), 38], [CUT[1] + 2, V(-4, 2.6, -6.5), V(1, 0.6, 0), 40]] },
  { fr: 'bike', keys: [[CUT[1], V(-9, 13, -12), V(3, 0, 0), 40], [CUT[2] + 2, V(-7, 11, -14), V(3, 0, 0), 40]] },
  { fr: 'bike', keys: [[CUT[2], V(2.7, 2.6, -1.9), V(0.55, 0.5, 0.0), 38], [CUT[3] + 2, V(2.5, 2.7, -1.8), V(0.55, 0.5, 0), 38]] },
  { fr: 'bike', keys: [[CUT[3], V(-5.8, 1.1, 0.0), V(0, 0.75, -0.2), 34], [CUT[4] + 2, V(-5.4, 1.15, 0.2), V(0, 0.75, -0.3), 34]] },
  { fr: 'bike', keys: [[CUT[4], V(5.4, 1.4, 2.6), V(0, 0.75, -0.4), 34], [CUT[5] + 2, V(5.2, 1.3, 1.6), V(0, 0.75, -0.4), 34]] },
  { fr: 'bike', keys: [[CUT[5], V(-8, 38, 0.01), V(-6, 0, 0), 40], [CUT[6] + 2, V(-8, 38, 0.01), V(-6, 0, 0), 40]] },
  { fr: 'bike', keys: [[CUT[6], V(4.8, 1.3, 3.0), V(0, 0.75, -0.4), 34], [CUT[7] + 2, V(5.6, 1.0, 0.6), V(0, 0.75, -0.3), 32]] },
  { fr: 'bike', keys: [[CUT[7], V(6.4, 0.95, 0.4), V(0, 0.75, -0.3), 30], [CUT[8] + 2, V(6.6, 0.95, 0.2), V(0, 0.75, -0.3), 30]] },
  { fr: 'bike', keys: [[CUT[8], V(-2.6, 0.6, -3.0), V(0.4, 0.55, -0.3), 36], [CUT[9] + 2, V(-1.2, 0.65, -3.4), V(0.8, 0.55, -0.3), 36]] },
  { fr: 'bike', keys: [[CUT[9], V(-6.5, 2.0, 1.8), V(1, 0.8, 0), 40], [DURATION - 1, V(-15, 5, 3.5), V(4, 1, 0), 40]] },
];
function path(keys, f, k) {
  const n = keys.length; if (f <= keys[0][0]) return keys[0][k]; if (f >= keys[n - 1][0]) return keys[n - 1][k];
  let i = 0; while (f > keys[i + 1][0]) i++;
  const t0 = keys[i][0], t1 = keys[i + 1][0], h = t1 - t0, u = (f - t0) / h, val = (j) => keys[j][k], isV = val(0).isVector3;
  const tan = (j) => { if (j === 0 || j === n - 1) return isV ? new THREE.Vector3() : 0; const dt = keys[j + 1][0] - keys[j - 1][0]; return isV ? val(j + 1).clone().sub(val(j - 1)).multiplyScalar(1 / dt) : (val(j + 1) - val(j - 1)) / dt; };
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
  if (!isV) return h00 * val(i) + h10 * h * tan(i) + h01 * val(i + 1) + h11 * h * tan(i + 1);
  return val(i).clone().multiplyScalar(h00).addScaledVector(tan(i), h10 * h).addScaledVector(val(i + 1), h01).addScaledVector(tan(i + 1), h11 * h);
}
export function shotIndex(f) { let i = 0; while (i + 1 < CUT.length && f >= CUT[i + 1]) i++; return i; }
export function camAt(f) { const i = shotIndex(f), K = SHOTS[i].keys; return { pos: path(K, f, 1), look: path(K, f, 2), fov: path(K, f, 3), fr: SHOTS[i].fr, i }; }

// ---- time: real speed, rewind, slow-motion replay ----
export const SLOW = [1, 1, 0.1, 0.08, 0.05, 0.06, 0.02, 0.03, 0.15, 1];
const ACC = (() => { const N = DURATION + 2, s = new Float64Array(N); let x = -110; const dv = V_MS / FPS; let rew0 = 0;
  for (let f = 0; f < N; f++) { const i = shotIndex(f);
    if (i === 1 && f >= CUT[2] - REW) { if (!rew0) rew0 = x; const u = smooth((f - (CUT[2] - REW)) / REW); s[f] = rew0 + (-27 - rew0) * u; if (f === CUT[2] - 1) x = -27; continue; }
    s[f] = x; x += dv * SLOW[i]; }
  return s; })();
export function stateAt(f) {
  const ff = Math.max(0, Math.min(DURATION, Math.round(f))), i = shotIndex(f);
  const rew = i === 1 ? smooth((f - (CUT[2] - REW - 2)) / 5) : 0;
  return { i, s: ACC[ff], slow: SLOW[i], rew, tracks: i === 5 ? ramp(f, CUT[5] + 4, 14) : 0, hl: 0 };
}
