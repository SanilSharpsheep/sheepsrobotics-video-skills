// "Three controls, one ring": a rescue helicopter hovers over a trawler in a night storm. Time slows to bullet-time to show
// the swashplate (collective = slide, cyclic = tilt), the torque problem, the tail rotor and the pedals, then a lightning
// flash snaps back to real speed as the survivor is winched up. No captions (the user adds his own).
import * as THREE from 'three';
import T from './sentence_times.json';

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

// camera keys: [frame, pos, look, fov]; frame 'world' | 'heli' (heli position + yaw) | 'pos' (heli position only)
export const SHOTS = [
  { fr: 'world', keys: [[0, V(38, 6.5, 32), V(1.0, 9.0, 0.5), 40], [W(1, 'climb'), V(33, 7.5, 28), V(0.6, 9.6, 0.6), 40], [CUT[1] + 2, V(28, 8.5, 24), V(0.2, 10.6, 0.6), 40]] },
  { fr: 'heli', keys: [[CUT[1], V(28, 8, 29), V(-1.6, 2.0, 0), 34], [W(2, 'ring'), V(7.0, 3.12, 6.3), V(0.1, 3.0, 0), 19], [CUT[2] + 2, V(6.5, 3.12, 5.8), V(0.1, 3.0, 0), 18]] },
  { fr: 'heli', keys: [[CUT[2], V(6.4, 3.12, 5.1), V(0.1, 3.02, 0), 18], [CUT[3] + 2, V(5.0, 3.12, 6.5), V(0.1, 3.05, 0), 17.5]] },
  { fr: 'world', keys: [[CUT[3], V(-30, 14, -33), V(-1.5, 22.5, 0), 34], [CUT[4] + 2, V(-27, 15, -31), V(-1.5, 23.0, 0), 34]] },
  { fr: 'heli', keys: [[CUT[4], V(1.4, 3.12, 8.3), V(0.1, 3.0, 0), 18], [CUT[5] + 2, V(-0.5, 3.12, 8.1), V(0.1, 3.0, 0), 18]] },
  { fr: 'world', keys: [[CUT[5], V(0, 26, 46), V(3, 18.5, 0), 40], [CUT[6] + 2, V(11, 27, 46), V(11, 18.5, 0), 40]] },
  { fr: 'pos', keys: [[CUT[6], V(-17, 20, 12), V(0, 1.2, 0), 44], [CUT[7] + 2, V(-15, 21.5, 11), V(0, 1.2, 0), 44]] },
  { fr: 'heli', keys: [[CUT[7], V(-14.8, 5.6, 7.8), V(-7.5, 1.9, 0.38), 34], [CUT[8] + 2, V(-13.8, 5.0, 8.6), V(-7.3, 1.95, 0.38), 34]] },
  { fr: 'pos', keys: [[CUT[8], V(-12, 34, 0.3), V(0.3, 0, 0), 42], [CUT[9] + 2, V(-11.5, 35, 0.3), V(0.3, 0, 0), 42]] },
  { fr: 'world', keys: [[CUT[9], V(22, 9, 24), V(-0.5, 8.8, 1.5), 40], [W(10, 'lift'), V(26, 10, 28), V(-0.5, 9.4, 1.5), 42], [DURATION - 1, V(32, 11.5, 34), V(-0.5, 10, 1.5), 44]] },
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

// ---- time: bullet-time during the explanation (close-ups slower than wides) ----
function slowAt(f) {
  const i = shotIndex(f);
  if (i === 0) return 1; if (i === 1) return 1 - 0.89 * ramp(f, CUT[1] + 6, 44);
  if (i === 9) return 1; return [0, 0, 0.11, 0.3, 0.11, 0.3, 0.3, 0.11, 0.3][i];
}
const ACC = (() => { const N = DURATION + 2, wt = new Float32Array(N), fall = new Float32Array(N), psi = new Float32Array(N), tpsi = new Float32Array(N); let a = 0, b = 0, c = 0, d = 0;
  for (let f = 0; f < N; f++) { wt[f] = a; fall[f] = b; psi[f] = c; tpsi[f] = d; const s = slowAt(f); a += s / FPS; b += (11 * s) / FPS; c += 37 * s;
    const i = shotIndex(f); const tailRun = i === 6 ? 0 : i === 7 ? ramp(f, W(8, 'propeller') - 4, 16) : 1; d += 37 * 4.6 * s * tailRun; }
  return { wt, fall, psi, tpsi }; })();

// lightning: [frame, bolt index, strength]
export const STRIKES = [[52, 0, 0.7], [W(7, 'spinning'), 1, 0.55], [CUT[9], 2, 1.0]];
function flashAt(f) { let fl = 0, b = -1; for (const [at, bi, k] of STRIKES) { const d = f - at; if (d >= -1 && d < 14) { const v = k * (d < 0 ? 0.4 : Math.exp(-d / 3.5) * (d === 2 || d === 3 ? 0.35 : 1)); if (v > fl) { fl = v; b = d < 8 ? bi : -1; } } } return { fl, b }; }

function heliAt(f, wt) {
  const i = shotIndex(f); let x = 0, y = 15, yaw = 0, pitch = 0;
  if (i >= 3 && i < 9) y = 15 + 5 * ramp(f, W(4, 'lift') - 6, 60);
  if (i >= 5 && i < 9) x = 16 * ramp(f, W(6, 'tips') - 4, 75);
  if (i === 5) pitch = -0.17 * ramp(f, W(6, 'tips') - 10, 18) * (1 - 0.55 * ramp(f, W(6, 'follows'), 30));
  if (i === 6) { pitch = -0.075 * (1 - ramp(f, CUT[6], 30)); yaw = -0.95 * Math.pow(ramp(f, W(7, 'shoves') - 10, 95), 1.4); }
  if (i === 7) yaw = -0.95 * (1 - ramp(f, W(8, 'pushes') - 6, 50));
  if (i === 8) yaw = 0.42 * ramp(f, W(9, 'pedal'), 34) * (1 - ramp(f, W(9, 'right') - 16, 40)) - 0.36 * ramp(f, W(9, 'right') - 16, 40);
  if (i === 9) { y = 14; }
  return { x: x + 0.18 * Math.sin(wt * 0.8), y: y + 0.22 * Math.sin(wt * 1.1 + 1), z: 0.12 * Math.sin(wt * 0.6), yaw, pitch, roll: 0.025 * Math.sin(wt * 0.9) };
}

export function stateAt(f) {
  const ff = Math.max(0, Math.min(DURATION, Math.round(f))), i = shotIndex(f), slow = slowAt(f), wt = ACC.wt[ff];
  const col = 0.32 + 0.68 * ramp(f, W(3, 'lift'), 26) * (1 - ramp(f, W(4, 'climbs') + 18, 30)) + 0.12 * ramp(f, W(4, 'climbs') + 18, 30);
  const cyc = i >= 4 && i <= 6 ? ramp(f, W(5, 'push'), 22) * (1 - 0.55 * ramp(f, W(6, 'follows'), 30)) * (1 - ramp(f, CUT[6], 30)) : 0;
  let ped = 0.25; if (i === 8) ped = 0.25 + 0.9 * ramp(f, W(9, 'pedal') - 6, 16) * (1 - ramp(f, W(9, 'right') - 24, 18)) - 0.75 * ramp(f, W(9, 'right') - 24, 18);
  if (i === 6) ped = 0;
  const on = (a, b) => (f >= a && f < b ? 1 : 0);
  const glow = {
    swash: (ramp(f, W(2, 'ring'), 12) * on(CUT[1], CUT[3])) + ramp(f, W(5, 'ring'), 12) * on(CUT[4], CUT[5]),
    links: ramp(f, W(3, 'twisting'), 12) * on(CUT[2], CUT[3]) + ramp(f, W(5, 'bites'), 12) * on(CUT[4], CUT[5]),
    blades: ramp(f, W(3, 'bite'), 12) * on(CUT[2], CUT[3]) + ramp(f, W(5, 'harder'), 12) * on(CUT[4], CUT[5]),
    tail: ramp(f, W(8, 'propeller'), 12) * on(CUT[7], CUT[9]),
  };
  const blur = smooth((slow - 0.45) / 0.45);
  const rotor = { psi: ACC.psi[ff], tpsi: ACC.tpsi[ff], col, cyc, disc: cyc, ped, blur, tblur: blur, glow, fair: i >= 1 && i <= 4 ? 1 - 1.0 * (i === 1 ? ramp(f, W(2, 'ring') - 14, 14) : 1) : 1 };
  const { fl, b } = flashAt(f);
  const white = Math.min(1, Math.max(0, 1 - Math.abs(f - CUT[9]) / 9) * 1.8);
  return { i, slow, wt, fall: ACC.fall[ff], heli: heliAt(f, wt), rotor, flash: fl, bolt: b, white, hoist: i === 9 ? 0.85 * ramp(f, CUT[9] + 8, DURATION - CUT[9] - 20) : -1, wash: 1, cone: 1 };
}
