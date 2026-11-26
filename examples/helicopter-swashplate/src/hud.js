// 2D graphics over the render: pilot-controls strip, labels with leader lines, LIFT / THRUST / PUSH arrows, torque + yaw arcs. No captions.
import * as THREE from 'three';
import { W, CUT, ramp } from './story.js';
const ORANGE = '#ff8a3d', BLUE = '#4aa8ff', CYAN = '#6fe0ff', FONT = '"Inter","Segoe UI","Helvetica Neue",Arial,sans-serif';
const LABELS = () => [
  { s: 1, a: 'swash', t: 'SWASHPLATE', n: '', at: W(2, 'ring'), dx: 1, dy: 1, dist: 1.5, col: BLUE },
  { s: 2, a: 'link', t: 'PITCH LINKS', n: '', at: W(3, 'twisting') - 4, dx: -1, dy: 1, dist: 1.6 },
  { s: 2, a: 'blade', t: 'BLADE TWISTS', n: '', at: W(3, 'bite'), dx: 1, dy: -1, dist: 1.3 },
  { s: 4, a: 'swash', t: 'RING TILTS', n: '', at: W(5, 'tilts'), dx: 1, dy: 1, dist: 1.5, col: BLUE },
  { s: 7, a: 'tail', t: 'TAIL ROTOR', n: '', at: W(8, 'propeller'), dx: 1, dy: -1, dist: 1.3 },
  { s: 8, a: 'tail', t: 'TAIL BLADES TWIST', n: '', at: W(9, 'twist') - 4, dx: 1, dy: -1, dist: 1.0, col: ORANGE },
];
let _L = null;
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function label(g, k, p, L, a, b) {
  if (!p.vis) return;
  const col = L.col || ORANGE; g.save();
  g.font = `800 ${26 * k}px ${FONT}`; const tw = g.measureText(L.t).width; const bw = tw + 34 * k, bh = 46 * k;
  const ds = L.dist || 1; let bx = p.x + L.dx * 70 * k * ds - (L.dx < 0 ? bw : 0), by = p.y + L.dy * 90 * k * ds - bh / 2;
  bx = Math.max(24 * k, Math.min(g.canvas.width - bw - 24 * k, bx)); by = Math.max(280 * k, Math.min(g.canvas.height - 240 * k, by));
  const ex = L.dx > 0 ? bx : bx + bw, ey = by + bh / 2, mx = p.x + (ex - p.x) * 0.45, my = ey;
  g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 2.2 * k; g.globalAlpha = a;
  g.beginPath(); g.arc(p.x, p.y, 6 * k, 0, 7); g.fillStyle = col; g.fill(); g.beginPath(); g.arc(p.x, p.y, 11 * k, 0, 7); g.stroke();
  const L1 = Math.hypot(mx - p.x, my - p.y), L2 = Math.abs(ex - mx), tot = L1 + L2, d = a * tot;
  g.beginPath(); g.moveTo(p.x, p.y); if (d <= L1) g.lineTo(p.x + (mx - p.x) * (d / L1), p.y + (my - p.y) * (d / L1)); else { g.lineTo(mx, my); g.lineTo(mx + Math.sign(ex - mx) * (d - L1), my); } g.stroke();
  g.globalAlpha = b; rr(g, bx, by, bw, bh, 9 * k); g.fillStyle = 'rgba(14,15,19,0.8)'; g.fill(); g.lineWidth = 1.2 * k; g.strokeStyle = 'rgba(255,255,255,0.18)'; g.stroke();
  g.fillStyle = col; rr(g, bx, by, 6 * k, bh, 3 * k); g.fill();
  g.fillStyle = '#ffffff'; g.font = `800 ${26 * k}px ${FONT}`; g.textBaseline = 'middle'; g.fillText(L.t, bx + 20 * k, by + bh / 2 + 1);
  g.restore();
}
function arrow(g, k, p0, p1, bend, col, width, prog, text) {
  if (!p0.vis || !p1.vis || prog <= 0) return; const mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2, dx = p1.x - p0.x, dy = p1.y - p0.y, L = Math.hypot(dx, dy) || 1, cx = mx - (dy / L) * bend, cy = my + (dx / L) * bend;
  const pt = (t) => [(1 - t) ** 2 * p0.x + 2 * (1 - t) * t * cx + t * t * p1.x, (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * cy + t * t * p1.y];
  g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = width; g.lineCap = 'round'; g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 8 * k;
  g.beginPath(); for (let i = 0; i <= 40; i++) { const t = (i / 40) * prog, [x, y] = pt(t); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  const [ex, ey] = pt(prog), [qx, qy] = pt(Math.max(0, prog - 0.03)), an = Math.atan2(ey - qy, ex - qx), hs = width * 2.6;
  g.beginPath(); g.moveTo(ex + Math.cos(an) * hs, ey + Math.sin(an) * hs); g.lineTo(ex + Math.cos(an + 2.4) * hs, ey + Math.sin(an + 2.4) * hs); g.lineTo(ex + Math.cos(an - 2.4) * hs, ey + Math.sin(an - 2.4) * hs); g.closePath(); g.fill();
  if (text && prog > 0.6) tag(g, k, pt(0.55), text, col);
  g.restore();
}
function tag(g, k, [lx, ly], text, col) { g.save(); g.shadowBlur = 0; g.font = `900 ${22 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const tw = g.measureText(text).width + 24 * k; rr(g, lx - tw / 2, ly - 18 * k, tw, 36 * k, 10 * k); g.fillStyle = 'rgba(12,13,17,0.82)'; g.fill(); g.fillStyle = col; g.fillText(text, lx, ly + 1); g.restore(); }
// arc of a 3D circle (centre c, radius r, horizontal at c.y) projected to screen; dir +1 = counter-clockwise from above
function arc3(g, k, toScr, c, r, a0, sweep, col, width, prog, text) {
  if (prog <= 0) return; const P = []; const n = 48; for (let i = 0; i <= n; i++) { const a = a0 + sweep * (i / n) * prog; const p = toScr(new THREE.Vector3(c.x + Math.cos(a) * r, c.y, c.z - Math.sin(a) * r)); if (!p.vis) return; P.push(p); }
  g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = width; g.lineCap = 'round'; g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 8 * k;
  g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke();
  const e = P[P.length - 1], q = P[Math.max(0, P.length - 3)], an = Math.atan2(e.y - q.y, e.x - q.x), hs = width * 2.6;
  g.beginPath(); g.moveTo(e.x + Math.cos(an) * hs, e.y + Math.sin(an) * hs); g.lineTo(e.x + Math.cos(an + 2.4) * hs, e.y + Math.sin(an + 2.4) * hs); g.lineTo(e.x + Math.cos(an - 2.4) * hs, e.y + Math.sin(an - 2.4) * hs); g.closePath(); g.fill();
  if (text && prog > 0.6) { const m = P[Math.floor(P.length * 0.5)]; tag(g, k, [m.x, m.y], text, col); }
  g.restore();
}
// pilot controls strip (top): collective lever, cyclic stick, pedals; the one being talked about is lit
function controls(g, k, f, st, w) {
  const i = st.i; const a = ramp(f, CUT[2] - 2, 10) * (1 - ramp(f, CUT[9] - 6, 6)); if (a <= 0) return;
  const act = i === 2 || i === 3 ? 0 : i === 4 || i === 5 ? 1 : i === 8 ? 2 : -1; const R = st.rotor;
  const sw = 206 * k, gap = 12 * k, x0 = w / 2 - (3 * sw + 2 * gap) / 2, y = 58 * k, h = 196 * k;
  g.save(); g.globalAlpha = a;
  const names = ['COLLECTIVE', 'CYCLIC', 'PEDALS'];
  const vals = [`PITCH ${Math.round(4 + 16 * R.col)}°`, `TILT ${(5.7 * R.cyc).toFixed(1)}°`, `TAIL ${Math.round(8 + 14 * R.ped)}°`];
  for (let j = 0; j < 3; j++) { const x = x0 + j * (sw + gap), on = j === act; const col = on ? ORANGE : 'rgba(255,255,255,0.55)';
    rr(g, x, y, sw, h, 14 * k); g.fillStyle = on ? 'rgba(30,18,10,0.95)' : 'rgba(12,13,17,0.93)'; g.fill(); g.lineWidth = (on ? 2.5 : 1.2) * k; g.strokeStyle = on ? ORANGE : 'rgba(255,255,255,0.14)'; g.stroke();
    g.fillStyle = on ? '#fff' : 'rgba(255,255,255,0.7)'; g.font = `800 ${18 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(names[j], x + sw / 2, y + 24 * k);
    g.fillStyle = col; g.font = `800 ${17 * k}px ${FONT}`; g.fillText(vals[j], x + sw / 2, y + h - 22 * k);
    const cx = x + sw / 2, cy = y + 112 * k; g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round';
    if (j === 0) { const ang = -0.95 + 0.6 * R.col, px = cx - 54 * k, py = cy + 34 * k, L = 108 * k; g.lineWidth = 3 * k; g.strokeStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.moveTo(px - 10 * k, py); g.lineTo(px + 112 * k, py); g.stroke();
      g.strokeStyle = col; g.lineWidth = 9 * k; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(ang) * L, py + Math.sin(ang) * L); g.stroke(); g.beginPath(); g.arc(px, py, 9 * k, 0, 7); g.fill();
      g.lineWidth = 16 * k; g.beginPath(); g.moveTo(px + Math.cos(ang) * (L - 20 * k), py + Math.sin(ang) * (L - 20 * k)); g.lineTo(px + Math.cos(ang) * L, py + Math.sin(ang) * L); g.stroke(); }
    if (j === 1) { const ang = 0.42 * R.cyc, px = cx, py = cy + 40 * k, L = 86 * k; g.lineWidth = 3 * k; g.strokeStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.ellipse(px, py, 44 * k, 10 * k, 0, 0, 7); g.stroke();
      g.strokeStyle = col; g.lineWidth = 9 * k; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(ang) * L, py - Math.cos(ang) * L); g.stroke(); g.beginPath(); g.arc(px + Math.sin(ang) * L, py - Math.cos(ang) * L, 13 * k, 0, 7); g.fill();
      if (on && R.cyc > 0.2) { g.globalAlpha = a * R.cyc; g.font = `900 ${16 * k}px ${FONT}`; g.fillText('▶', px + 62 * k, py - 64 * k); g.globalAlpha = a; } }
    if (j === 2) { for (const sg of [-1, 1]) { const press = Math.max(0, -sg * (R.ped - 0.25)) * 12 * k, px = cx + sg * 40 * k - 20 * k, py = cy - 40 * k + press;
        rr(g, px, py, 40 * k, 66 * k, 8 * k); g.fillStyle = press > 3 * k && on ? ORANGE : 'rgba(255,255,255,0.4)'; g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = `800 ${14 * k}px ${FONT}`; g.fillText('L', cx - 76 * k, cy - 4 * k); g.fillText('R', cx + 76 * k, cy - 4 * k); }
  }
  g.restore();
}
// proj(anchor), projH(heli-local), toScr(world)
export function drawHUD(g, f, st, proj, projH, toScr) {
  const w = g.canvas.width, h = g.canvas.height, k = w / 720; g.clearRect(0, 0, w, h); if (!_L) _L = LABELS(); const i = st.i;
  controls(g, k, f, st, w);
  for (const L of _L) if (L.s === i) { const a = ramp(f, L.at, 10), b = ramp(f, L.at + 5, 8), out = 1 - ramp(f, CUT[i + 1] - 10, 8); if (a > 0) label(g, k, proj(L.a), L, a * out, b * out); }
  if (i === 3) { const p = ramp(f, W(4, 'lift') - 8, 16) * (1 - ramp(f, CUT[4] - 8, 6)); arrow(g, k, projH(0.1, 4.2, 0), projH(0.1, 8.0, 0), 0, CYAN, 15 * k, p, 'LIFT'); }
  if (i === 5) { const p = ramp(f, W(6, 'tips') - 6, 16) * (1 - ramp(f, CUT[6] - 8, 6)), t = 0.42; arrow(g, k, projH(0.1, 4.0, 0), projH(0.1 + 3.6 * Math.sin(t), 4.0 + 3.6 * Math.cos(t), 0), 0, CYAN, 14 * k, p, 'THRUST'); }
  if (i === 6) { const out = 1 - ramp(f, CUT[7] - 8, 6), c = st.heli; const hub = projH(0.1, 3.35, 0);
    arc3(g, k, toScr, new THREE.Vector3(c.x + 0.1, c.y + 3.9, c.z), 4.2, 2.2, 2.4, '#ffffff', 10 * k, ramp(f, W(7, 'spinning'), 18) * out, 'ROTOR');
    arc3(g, k, toScr, new THREE.Vector3(c.x - 1.5, c.y + 0.9, c.z), 5.4, -1.3, -2.0, ORANGE, 12 * k, ramp(f, W(7, 'shoves'), 18) * out, 'BODY'); }
  if (i === 7) { const p = ramp(f, W(8, 'pushes') - 6, 16) * (1 - ramp(f, CUT[8] - 8, 6)); arrow(g, k, projH(-7.75, 1.95, 0.55), projH(-7.75, 1.95, 4.2), 0, CYAN, 14 * k, p, 'PUSH'); }
  if (i === 8) { const out = 1 - ramp(f, CUT[9] - 8, 6), c = st.heli, yaw = c.yaw; const left = ramp(f, W(9, 'pedal'), 14) * (1 - ramp(f, W(9, 'right') - 18, 8)), right = ramp(f, W(9, 'right') - 14, 14);
    arc3(g, k, toScr, new THREE.Vector3(c.x, c.y + 2.4, c.z), 5.2, yaw - 0.45, 0.9, ORANGE, 12 * k, left * out, 'NOSE LEFT');
    arc3(g, k, toScr, new THREE.Vector3(c.x, c.y + 2.4, c.z), 5.2, yaw + 0.45, -0.9, ORANGE, 12 * k, right * out, 'NOSE RIGHT'); }
}
