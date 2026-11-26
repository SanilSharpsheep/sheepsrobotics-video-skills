// Camera grammar matched to the reference (references/reports/motion.md, re-measured for Nitinol in measure/REPORT.md):
//  - holds are never dead: slow push-in toward the look point (reference quiet frames 0.14 %/f median, 0.34 p75)
//  - distinct moves land ON a word: symmetric smootherstep glide of `dur` frames that ENDS on the key frame
//    (reference: ~23 f per move, 10 in / 10 out, peak ~14 px/f at 720p, ~6 moves per 10 s)
//  - roll (dutch) on emphasis beats, glided with the move (reference 3.6 deg median over 18 f, ~3 per 10 s)
//  - impact kicks flip sign every frame for 7 f, ~3 px at 720p per unit gain, roll +-0.23 deg per unit
//  - cut: true jumps instantly (a cut inside a shot; hide reveals behind it)
// Backward compatible: a shot without `glide: true` keeps story.js cameraFor() (Catmull-Rom + warpU).
//
// Key format (glide shots): [frame, pos, look, opt]
//   frame  = frame where the move LANDS (put it on the word, 0-3 f early)
//   pos    = THREE.Vector3 or null on key 0 = inherit the previous shot's pose at shot.f0 (continuous 'cont' cuts)
//   opt    = { dur = 22 (move length in frames, ending at frame), roll = 0 (deg, held after landing),
//              push = 0.0015 (fraction of the camera-to-look distance closed per frame while holding),
//              cut = false }
import * as THREE from 'three';

export const DEF_PUSH = 0.0015;
// global push dial: 1.6 puts our quiet frames at the reference's speed mix (see measure/REPORT.md, task 2)
export const PUSH_GAIN = 0.7; // user note: v2 pushed in too far; holds now creep, capped below
export const glide = (u) => { const x = Math.min(1, Math.max(0, u)); return x * x * x * (x * (6 * x - 15) + 10); };
const D2R = Math.PI / 180;

function rest(base, opt, f, f0) {
  // pose held after landing at f0, pushing in toward the look point
  const n = Math.max(0, f - f0), r = (opt.push ?? DEF_PUSH) * PUSH_GAIN, s = Math.max(0.9, Math.pow(1 - r, n)); // push never closes more than 10 % of the distance
  return { pos: base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(s)), look: base.look.clone(), roll: base.roll };
}

function key0Base(shot) {
  const K = shot.keys;
  if (K[0][1] == null) { // inherit the previous shot's pose at the cut (continuous 'cont' transitions)
    const p = shot.prev ? camGlideOrOld(shot.prev, shot.f0) : null;
    return p ? { pos: p.pos.clone(), look: p.look.clone(), roll: p.roll } : { pos: new THREE.Vector3(0, 1, 4), look: new THREE.Vector3(0, 1, 0), roll: 0 };
  }
  return { pos: K[0][1].clone(), look: K[0][2].clone(), roll: ((K[0][3] || {}).roll || 0) * D2R };
}

// pose at frame f using keys 0..n-1 only
function poseUpTo(shot, base0, n, f) {
  const K = shot.keys;
  let cur = rest(base0, K[0][3] || {}, f, K[0][0]);
  for (let i = 1; i < n; i++) {
    const [kf, pos, look, o = {}] = K[i];
    const dur = o.cut ? 0 : (o.dur ?? 22), start = kf - dur;
    if (f < start) break;
    const from = dur > 0 ? poseUpTo(shot, base0, i, start) : null;
    const to = rest({ pos, look, roll: (o.roll || 0) * D2R }, o, f, kf);
    if (dur === 0 || f >= kf) { cur = to; continue; }
    const u = glide((f - start) / dur);
    cur = { pos: from.pos.lerp(to.pos, u), look: from.look.lerp(to.look, u), roll: from.roll + (to.roll - from.roll) * u };
  }
  return cur;
}

export function camGlide(shot, f) {
  return poseUpTo(shot, key0Base(shot), shot.keys.length, f);
}

let OLD = null; // story.js cameraFor, injected to avoid an import cycle
export function setOldCamera(fn) { OLD = fn; }
export function camGlideOrOld(shot, f) {
  if (shot.glide) return camGlide(shot, f);
  const c = OLD(shot, f); return { pos: c.pos, look: c.look, roll: 0 };
}

// impact kicks: shot.kicks = [[frame, gain], ...]; returns { d: Vector3 world offset for pos AND look, roll: rad }
export function kickAt(shot, f, cam, fovDeg = 70) {
  const out = { d: new THREE.Vector3(), roll: 0 };
  const list = shot.kicks || (shot.kickAt != null ? [[shot.kickAt, 1]] : []);
  let a = 0;
  for (const [k0, g] of list) { const n = Math.round(f - k0); if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * Math.pow(1 - n / 7, 1.5); }
  if (!a) return out;
  const d = cam.look.clone().sub(cam.pos), L = d.length(); d.normalize();
  const right = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, d);
  // 3 px at 720p (1280 px tall) per unit gain, measured at the look distance
  const m = (3 / 640) * Math.tan((fovDeg * D2R) / 2) * L * a;
  out.d.addScaledVector(right, m).addScaledVector(up, 0.6 * m);
  out.roll = a * 0.004; // ~0.23 deg per unit
  return out;
}
