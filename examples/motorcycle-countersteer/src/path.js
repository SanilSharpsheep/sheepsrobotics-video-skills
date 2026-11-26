// The bend and the bike's line through it. World: y up; the bike rides east (+x) then turns LEFT (counter-clockwise from above,
// toward -z) through a 100 m radius, 90-degree bend. Heading th: direction (cos th, 0, -sin th); left normal (-sin th, 0, -cos th).
import * as THREE from 'three';
export const V_MS = 26.8, R_BEND = 100, G = 9.81;
export const LEAN_MAX = Math.atan((V_MS * V_MS) / (G * R_BEND)); // ~36 deg
const K = 1 / R_BEND, S_IN0 = -6, S_IN1 = 10, ARC = (Math.PI / 2) * R_BEND, S_OUT0 = S_IN1 + ARC - 8, S_OUT1 = S_OUT0 + 16;
export const S_EXIT = S_OUT1;
const sm = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
const bump = (s, a, b) => { const u = (s - a) / (b - a); return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2; };
export function curv(s) { if (s < S_IN0 || s > S_OUT1) return 0; if (s < S_IN1) return K * (s - S_IN0) / (S_IN1 - S_IN0); if (s < S_OUT0) return K; return K * (1 - (s - S_OUT0) / (S_OUT1 - S_OUT0)); }
// integrate the lane centre line once (0.25 m steps) from s = -600 to 900
const S0 = -600, DS = 0.25, NS = Math.round(1500 / DS) + 1; const PX = new Float64Array(NS), PZ = new Float64Array(NS), TH = new Float64Array(NS);
{ let x = S0, z = 0, th = 0; for (let i = 0; i < NS; i++) { PX[i] = x; PZ[i] = z; TH[i] = th; const s = S0 + i * DS; const k = curv(s + DS / 2); const thm = th + k * DS / 2; x += Math.cos(thm) * DS; z -= Math.sin(thm) * DS; th += k * DS; } }
export function lane(s) { const u = Math.min(NS - 1.001, Math.max(0, (s - S0) / DS)), i = Math.floor(u), f = u - i;
  return { x: PX[i] + (PX[i + 1] - PX[i]) * f, z: PZ[i] + (PZ[i + 1] - PZ[i]) * f, th: TH[i] + (TH[i + 1] - TH[i]) * f }; }
export const leftN = (th) => new THREE.Vector3(-Math.sin(th), 0, -Math.cos(th));
export const fwd = (th) => new THREE.Vector3(Math.cos(th), 0, -Math.sin(th));
// countersteer: the bars go right (wheel points right) for a moment, the tyres run right, the bike falls left, then steers into the lean
export const steerAt = (s) => THREE.MathUtils.degToRad(-8) * bump(s, -24, -12) + THREE.MathUtils.degToRad(1.6) * sm((s + 3) / 6) * (1 - sm((s - S_OUT0 + 6) / 12)) + THREE.MathUtils.degToRad(-5) * bump(s, S_OUT0 - 6, S_OUT0 + 6);
export const offAt = (s) => -1.0 * Math.sin(Math.PI * Math.min(1, Math.max(0, (s + 24) / 22))) ** 2 * (s < -2 ? 1 : 0);
export const leanAt = (s) => LEAN_MAX * sm((s + 21) / 19) * (1 - sm((s - S_OUT0 + 2) / 18));
export function bikeAt(s) {
  const L = lane(s), e = offAt(s), e2 = offAt(s + 0.5), n = leftN(L.th);
  return { pos: new THREE.Vector3(L.x, 0, L.z).addScaledVector(n, e), th: L.th + Math.atan2(e2 - e, 0.5), lean: leanAt(s), steer: steerAt(s) };
}
