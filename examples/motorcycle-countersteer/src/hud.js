// 2D graphics over the render: telemetry strip (speed / steer / lean), labels, arrows, coin inset, lean-vs-speed chart. No captions.
import * as THREE from 'three';
import { W, CUT, ramp, REW } from './story.js';
import { bikeAt, V_MS, R_BEND, G } from './path.js';
const ORANGE = '#ff8a3d', BLUE = '#4aa8ff', CYAN = '#6fe0ff', FONT = '"Inter","Segoe UI","Helvetica Neue",Arial,sans-serif';
const LABELS = () => [
  { s: 2, a: 'gripL', t: 'LEFT GRIP', at: W(3, 'left') - 4, dx: 1, dy: -1, dist: 1.2 },
  { s: 3, a: 'com', t: 'CENTER OF MASS', at: W(4, 'bike') - 6, dx: 1, dy: -1, dist: 1.4, col: CYAN },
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

const deg = (r) => Math.round(Math.abs(r) * 180 / Math.PI);
function strip(g, k, f, st, w) {
  const i = st.i; const a = ramp(f, CUT[2] - 2, 10) * (1 - ramp(f, CUT[9] - 6, 6)) * (i === 5 ? 0 : 1); if (a <= 0) return; const b = bikeAt(st.s); // strip hidden in the top-down tracks shot
  const act = i === 2 || i === 5 ? 1 : i === 3 || i === 4 || i >= 6 ? 2 : -1;
  const sw = 206 * k, gap = 12 * k, x0 = w / 2 - (3 * sw + 2 * gap) / 2, y = 58 * k, h = 196 * k;
  g.save(); g.globalAlpha = a; const names = ['SPEED', 'STEERING', 'LEAN'];
  const vals = [st.slow < 1 ? `SLOW MO ×${st.slow}` : 'REAL TIME', b.steer < -0.004 ? `${Math.max(1, deg(b.steer))}° RIGHT*` : b.steer > 0.004 ? `${Math.max(1, deg(b.steer))}° LEFT` : 'STRAIGHT', b.lean > 0.01 ? `${deg(b.lean)}° LEFT` : 'UPRIGHT'];
  for (let j = 0; j < 3; j++) { const x = x0 + j * (sw + gap), on = j === act; const col = on ? ORANGE : 'rgba(255,255,255,0.6)';
    rr(g, x, y, sw, h, 14 * k); g.fillStyle = on ? 'rgba(30,18,10,0.94)' : 'rgba(12,13,17,0.92)'; g.fill(); g.lineWidth = (on ? 2.5 : 1.2) * k; g.strokeStyle = on ? ORANGE : 'rgba(255,255,255,0.14)'; g.stroke();
    g.fillStyle = on ? '#fff' : 'rgba(255,255,255,0.75)'; g.font = `800 ${18 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(names[j], x + sw / 2, y + 24 * k);
    g.fillStyle = col; g.font = `800 ${17 * k}px ${FONT}`; g.fillText(vals[j], x + sw / 2, y + h - 22 * k);
    const cx = x + sw / 2, cy = y + 106 * k; g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round';
    if (j === 0) { g.font = `900 ${50 * k}px ${FONT}`; g.fillStyle = '#fff'; g.fillText('60', cx, cy - 6 * k); g.font = `800 ${16 * k}px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillText('MPH', cx, cy + 30 * k); }
    if (j === 1) { // top view: bike outline + front wheel turned (exaggerated x3 for readability)
      g.save(); g.translate(cx, cy + 8 * k); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3 * k; g.beginPath(); g.moveTo(0, 50 * k); g.lineTo(0, -8 * k); g.stroke();
      g.rotate(-b.steer * 3); g.strokeStyle = col; g.lineWidth = 10 * k; g.beginPath(); g.moveTo(0, -10 * k); g.lineTo(0, -56 * k); g.stroke(); g.restore();
      g.lineWidth = 4 * k; g.beginPath(); g.moveTo(cx - 30 * k, cy + 6 * k); g.lineTo(cx + 30 * k, cy + 6 * k); g.stroke(); }
    if (j === 2) { g.save(); g.translate(cx, cy + 46 * k); g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 2 * k; g.beginPath(); g.moveTo(-60 * k, 0); g.lineTo(60 * k, 0); g.stroke();
      g.rotate(-b.lean); g.strokeStyle = col; g.lineWidth = 12 * k; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -70 * k); g.stroke(); g.beginPath(); g.arc(0, -78 * k, 11 * k, 0, 7); g.fill(); g.restore();
      g.setLineDash([4 * k, 5 * k]); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2 * k; g.beginPath(); g.moveTo(cx, cy + 46 * k); g.lineTo(cx, cy - 36 * k); g.stroke(); g.setLineDash([]); }
  }
  if (act === 1 && b.steer < -0.004) { g.font = `700 ${13 * k}px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.55)'; g.textAlign = 'center'; g.fillText('* exaggerated', x0 + 1.5 * sw + gap, y + h + 16 * k); }
  g.restore();
}
function coin(g, k, f, w, a) { if (a <= 0) return; const x = w / 2 - 170 * k, y = 290 * k, pw = 340 * k, ph = 230 * k; g.save(); g.globalAlpha = a;
  rr(g, x, y, pw, ph, 14 * k); g.fillStyle = 'rgba(12,13,17,0.86)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.15)'; g.lineWidth = 1.2 * k; g.stroke();
  g.fillStyle = '#fff'; g.font = `800 ${17 * k}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('A TIPPED COIN ROLLS IN A CURVE', x + 18 * k, y + 24 * k);
  const cx = x + pw / 2 + 40 * k, cy = y + 150 * k, R = 95 * k; const t = Math.min(1, Math.max(0, (f - W(5, 'coin') + 8) / 70)); const an = Math.PI * 0.95 - t * Math.PI * 0.9;
  g.setLineDash([6 * k, 6 * k]); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2 * k; g.beginPath(); g.ellipse(cx, cy, R, R * 0.38, 0, Math.PI * 0.05, Math.PI * 0.95); g.stroke(); g.setLineDash([]);
  const px = cx + Math.cos(an) * R, py = cy + Math.sin(an) * R * 0.38; g.save(); g.translate(px, py - 30 * k); g.rotate(-0.45 * Math.cos(an) + 0.1);
  const gr = g.createLinearGradient(-20 * k, -30 * k, 20 * k, 30 * k); gr.addColorStop(0, '#ffe08a'); gr.addColorStop(1, '#b8862a'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 14 * k, 30 * k, 0, 0, 7); g.fill();
  g.strokeStyle = '#8a6118'; g.lineWidth = 2 * k; g.stroke(); g.restore(); g.restore(); }
function chart(g, k, f, w, a) { if (a <= 0) return; const x = w / 2 - 230 * k, y = 286 * k, pw = 460 * k, ph = 300 * k; g.save(); g.globalAlpha = a;
  rr(g, x, y, pw, ph, 14 * k); g.fillStyle = 'rgba(12,13,17,0.88)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.15)'; g.lineWidth = 1.2 * k; g.stroke();
  g.fillStyle = '#fff'; g.font = `800 ${17 * k}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('LEAN NEEDED', x + 18 * k, y + 24 * k);
  const ax = x + 60 * k, ay = y + ph - 46 * k, aw = pw - 90 * k, ah = ph - 100 * k; const X = (mph) => ax + (mph / 80) * aw, Y = (dg) => ay - (dg / 60) * ah;
  g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 1.5 * k; g.beginPath(); g.moveTo(ax, ay - ah); g.lineTo(ax, ay); g.lineTo(ax + aw, ay); g.stroke();
  g.font = `700 ${13 * k}px ${FONT}`; g.fillStyle = 'rgba(255,255,255,0.55)'; g.textAlign = 'center'; for (const m of [20, 40, 60, 80]) g.fillText(String(m), X(m), ay + 16 * k); g.fillText('MPH', X(70), ay + 32 * k);
  g.textAlign = 'right'; for (const d of [0, 20, 40, 60]) g.fillText(d + '°', ax - 8 * k, Y(d));
  const curve = (R, col, prog, dash) => { g.save(); g.strokeStyle = col; g.lineWidth = 4 * k; if (dash) g.setLineDash([8 * k, 6 * k]); g.beginPath(); for (let m = 0; m <= 80 * prog; m += 1) { const v = m * 0.447; const d = Math.atan(v * v / (G * R)) * 180 / Math.PI; if (d >= 60) break; m ? g.lineTo(X(m), Y(d)) : g.moveTo(X(m), Y(d)); } g.stroke(); g.restore(); };
  const p1 = ramp(f, W(9, 'faster') - 4, 30); curve(R_BEND, ORANGE, Math.max(0.02, p1), false);
  const p2 = ramp(f, W(9, 'tighter') - 4, 30); if (p2 > 0) { curve(50, CYAN, p2, true); g.fillStyle = CYAN; g.textAlign = 'left'; g.font = `800 ${14 * k}px ${FONT}`; g.globalAlpha = a * p2; g.fillText('TIGHTER BEND', X(4), Y(52)); g.globalAlpha = a; }
  g.fillStyle = ORANGE; g.textAlign = 'left'; g.font = `800 ${14 * k}px ${FONT}`; g.fillText('THIS BEND', X(62), Y(25));
  const p3 = ramp(f, W(9, 'sixty') - 4, 12); if (p3 > 0) { const d = Math.atan(V_MS * V_MS / (G * R_BEND)) * 180 / Math.PI; g.globalAlpha = a * p3; g.beginPath(); g.arc(X(60), Y(d), 9 * k, 0, 7); g.fillStyle = '#fff'; g.fill();
    g.setLineDash([4 * k, 4 * k]); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.5 * k; g.beginPath(); g.moveTo(X(60), ay); g.lineTo(X(60), Y(d)); g.lineTo(ax, Y(d)); g.stroke(); g.setLineDash([]);
    g.font = `900 ${20 * k}px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'right'; g.fillText(`${Math.round(d)}°`, X(60) + 34 * k, Y(d) + 22 * k); }
  g.restore(); }
// proj(anchor), projB(body-local, leaned), projR(heading frame, not leaned; +z = right), toScr(world)
export function drawHUD(g, f, st, proj, projB, projR, toScr) {
  const w = g.canvas.width, h = g.canvas.height, k = w / 720; g.clearRect(0, 0, w, h); if (!_L) _L = LABELS(); const i = st.i;
  strip(g, k, f, st, w);
  for (const L of _L) if (L.s === i) { const a = ramp(f, L.at, 10), b = ramp(f, L.at + 5, 8), out = 1 - ramp(f, CUT[i + 1] - 10, 8); if (a > 0) label(g, k, proj(L.a), L, a * out, b * out); }
  if (i === 1 && st.rew > 0) { g.save(); g.globalAlpha = st.rew; tag(g, k, [w / 2, 140 * k], '◀◀  REPLAY', '#ffffff'); g.restore(); }
  const out = 1 - ramp(f, CUT[i + 1] - 8, 6);
  if (i === 2) { arrow(g, k, projB(0.28, 1.0, -0.36), projB(0.78, 1.0, -0.36), 0, CYAN, 12 * k, ramp(f, W(3, 'press'), 14) * out, 'PUSH');
    { const p = projR(0.9, 0.2, 0.25), a2 = ramp(f, W(3, 'right') - 6, 10) * out; if (p.vis && a2 > 0) { g.save(); g.globalAlpha = a2; tag(g, k, [Math.max(150 * k, p.x), p.y], 'WHEEL POINTS RIGHT', ORANGE); g.restore(); } } }
  if (i === 3) { arrow(g, k, projR(-0.1, 0.3, 0.05), projR(-0.1, 0.3, 0.42), 0, ORANGE, 13 * k, ramp(f, W(4, 'tires'), 14) * out, 'TYRES RUN RIGHT');
    arrow(g, k, projR(0, 1.2, 0.1), projR(0, 0.95, -0.62), -30 * k, CYAN, 11 * k, ramp(f, W(4, 'fall'), 14) * out, 'FALLS LEFT'); }
  if (i === 4) coin(g, k, f, w, ramp(f, W(5, 'coin') - 10, 10) * out);
  if (i === 5) { const p1 = ramp(f, CUT[5] + 10, 12) * out, p2 = ramp(f, W(6, 'carves') - 6, 12) * out; const a = toScr(bikeAt(-13).pos.clone().setY(0.05)), b2 = toScr(bikeAt(3).pos.clone().setY(0.05));
    if (a.vis && a.y < 0.78 * h) { g.save(); g.globalAlpha = p1; tag(g, k, [a.x + 90 * k, a.y], 'A STEP RIGHT…', ORANGE); g.restore(); }
    if (b2.vis && p2 > 0) { g.save(); g.globalAlpha = p2; tag(g, k, [b2.x - 100 * k, b2.y], '…THEN LEFT', ORANGE); g.restore(); } }
  if (i === 7) {     const pg = ramp(f, W(8, 'gravity') - 6, 14) * out, po = ramp(f, W(8, 'flings') - 6, 14) * out, pb = ramp(f, W(8, 'lean') - 6, 14) * out;
    arrow(g, k, projR(-0.05, 0.5, -0.36), projR(-0.05, 0.02, -0.36), 0, CYAN, 13 * k, pg, 'GRAVITY');
    arrow(g, k, projR(-0.05, 0.5, -0.36), projR(-0.05, 0.5, 0.5), 0, ORANGE, 13 * k, po, 'OUTWARD PULL');
    if (pb > 0) { const p0 = projR(0, 0, 0), p1 = projB(0, 1.6, 0); g.save(); g.globalAlpha = pb; g.setLineDash([8 * k, 6 * k]); g.strokeStyle = '#ffffff'; g.lineWidth = 3 * k; g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.stroke(); g.setLineDash([]); tag(g, k, [p1.x, p1.y - 30 * k], 'BALANCED', '#ffffff'); g.restore(); } }
  if (i === 8) chart(g, k, f, w, ramp(f, CUT[8] + 4, 12) * out);
}
