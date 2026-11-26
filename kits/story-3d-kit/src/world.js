// CNC short: team workshop with a 3-axis CNC router cutting a bracket from an aluminium plate + CAD/CAM viewport.
// Built on the v2 kit (paint, shade, lights, shadows, cardshade, char v2) in the bridging Short's look.
// Material removal: the plate's top face is alpha-masked along the cut path, and a trench mesh (walls + floor) is rebuilt
// from the current depth of every path sample, so metal only disappears where the bit has been.
import * as THREE from 'three';
import { toon, hash, dotTex, smooth } from './kit.js';
import { drawChar } from './char.js';
import { canvasTex } from './props.js';
import { textTex, box, cyl } from './props2.js';
import { LOC, W, CUT, DURATION, MX, MZ, SB, TH, PT, PART, STOCK, H1, H2, OUT0, BENCH, CADP, CADS, RX0, RX1, RZ, WR, MOT, WHL } from './story.js';
import { paintMat } from './shade.js';
import { rep, woodTrimTex, concreteHD } from './paint.js';
import { setupShadows, fitShadow } from './shadows.js';
import { installLights, updateLights, applyLight as rigLight, LIGHTS } from './lights.js';
import { cardMaterial, setCardEnv, cardLight } from './cardshade.js';

const PAL = { maya: { style: 'maya', skin: '#e2b996', hair: '#2a1c18', shirtA: '#f08a24', shirtB: '#d06f12', tie: '#e0405a' },
  leo: { style: 'leo', skin: '#f3dcc4', hair: '#6a4a30', shirtA: '#2f6fd0', shirtB: '#2556a8', tie: '#f2c94c' } };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const RT = PART.tool;                                   // tool radius
const ALU = '#c7ccd4', ALU_CUT = '#eef2f7', MDF = '#c9a46a';

// ---------------- character cards (same as v2) ----------------
function card(scale = 1, yawMax = 0.7) {
  const c = document.createElement('canvas'); c.width = 600; c.height = 1000;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const mat = cardMaterial(t);
  const w = 1.0 * scale, h = 1.667 * scale;
  const geo = new THREE.PlaneGeometry(w, h); geo.translate(0, h / 2 - 0.04 * scale, 0);
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true;
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.3 * scale, 20), new THREE.MeshBasicMaterial({ color: '#2a1a30', transparent: true, opacity: 0.32, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.scale.set(1, 0.45, 1);
  return { mesh: m, ctx: c.getContext('2d'), tex: t, mat, scale, shadow: sh, yawMax };
}
export function cardPoint(cd, px, py) {
  const s = cd.scale; const p = cd.mesh.position;
  return new THREE.Vector3(p.x + (px - 300) / 600 * s, p.y + ((1000 - py) / 600 - 0.04) * s, p.z);
}
function blinkAt(f, seed) { const per = 40 + Math.floor(hash(seed, 1) * 30); const ph = (f + seed * 17) % per; return [0, 0.5, 1, 1, 0.5][ph] || 0; }

// ---------------- paths (plate-local u = x, v = z, metres) ----------------
function roundedRectPts(A, B, R, u0, step = 0.00025) {
  // closed loop starting at (u0, +B) going +u along the front edge, clockwise seen from above
  const P = [], push = (u, v) => P.push([u, v]);
  const line = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)); for (let i = 0; i < n; i++) push(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); };
  const arc = (cu, cv, p0, p1) => { const n = Math.max(2, Math.round(Math.abs(p1 - p0) * R / step)); for (let i = 0; i < n; i++) { const p = p0 + (p1 - p0) * i / n; push(cu + R * Math.cos(p), cv + R * Math.sin(p)); } };
  const a = A - R, b = B - R;
  line([u0, B], [a, B]); arc(a, b, Math.PI / 2, 0); line([A, b], [A, -b]); arc(a, -b, 0, -Math.PI / 2);
  line([a, -B], [-a, -B]); arc(-a, -b, -Math.PI / 2, -Math.PI); line([-A, -b], [-A, b]); arc(-a, b, Math.PI, Math.PI / 2); line([-a, B], [u0, B]);
  return P;
}
function circlePts(cu, cv, R, step = 0.00025) { const n = Math.round(2 * Math.PI * R / step), P = []; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; P.push([cu + R * Math.cos(a), cv - R * Math.sin(a)]); } return P; }
function makePath(pts) {
  const n = pts.length, s = [0];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = s[n - 1] + Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]);
  const nor = pts.map((p, i) => { const q = pts[(i + 1) % n], o = pts[(i + n - 1) % n]; const tx = q[0] - o[0], tz = q[1] - o[1], l = Math.hypot(tx, tz) || 1; return [-tz / l, tx / l]; });
  const at = (x) => { x = ((x % L) + L) % L; let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m] <= x) lo = m; else hi = m - 1; }
    const i = lo, j = (i + 1) % n, seg = (j === 0 ? L : s[j]) - s[i], k = seg > 0 ? (x - s[i]) / seg : 0; return [pts[i][0] + (pts[j][0] - pts[i][0]) * k, pts[i][1] + (pts[j][1] - pts[i][1]) * k]; };
  return { pts, s, L, nor, at, n };
}
export const OUT = makePath(roundedRectPts(PART.w / 2 + RT, PART.h / 2 + RT, PART.r + RT, OUT0.x - MX));
const HR = PART.hole - RT;                                               // hole toolpath radius
export const HOLE1 = makePath(circlePts(H1.x - MX, 0, HR)), HOLE2 = makePath(circlePts(H2.x - MX, 0, HR));
const S_A = 0.0464;                                                      // outer pass portion shown in real time (start -> past the corner)
const DEP = [0.0015, 0.003, 0.0045, TH];
const inTab = (u, v) => Math.abs(Math.abs(v) - (PART.h / 2 + RT)) < 0.002 && PART.tabs.some((t) => Math.abs(u - t) < PART.tabW / 2);

// passes: [path, f0, f1, depth, progressFn(f) -> covered arc length]
const lin = (f0, f1, a, b) => (f) => (f <= f0 ? a : f >= f1 ? b : a + (b - a) * (f - f0) / (f1 - f0));
function holePasses(path, list) { return list.map(([a, b], k) => ({ path, f0: a, f1: b, d: DEP[k], prog: (f) => (f < a ? -1 : lin(a, b, 0, path.L)(f)) })); }
const P1 = holePasses(HOLE1, [[645, 735], [738, 768], [771, 801], [804, 834]]);
const P2 = holePasses(HOLE2, [[866, 886], [888, 908], [910, 930], [932, 952]]);
const PO = [
  { path: OUT, f0: 1000, f1: 1125, d: DEP[0], prog: (f) => (f < 1000 ? -1 : f < 1125 ? lin(1000, 1118, 0, S_A)(f) : OUT.L) },
  { path: OUT, f0: 1128, f1: 1245, d: DEP[1], prog: (f) => (f < 1128 ? -1 : f < 1222 ? lin(1128, 1222, 0, S_A)(f) : lin(1222, 1245, S_A, OUT.L)(f)) },
  { path: OUT, f0: 1245, f1: 1263, d: DEP[2], prog: (f) => (f < 1245 ? -1 : lin(1245, 1263, 0, OUT.L)(f)) },
  { path: OUT, f0: 1263, f1: 1283, d: DEP[3], prog: (f) => (f < 1263 ? -1 : lin(1263, 1283, 0, OUT.L)(f)) },
];
const PASSES = [...P1, ...P2, ...PO];
const worldOf = (uv, y) => V(MX + uv[0], y, MZ + uv[1]);

// bit tip position + spindle speed per frame
const HOME = V(MX - 0.05, PT + 0.05, MZ - 0.06);
export function bitAt(f) {
  const hole1 = worldOf(HOLE1.at(0), 0), hole2 = worldOf(HOLE2.at(0), 0), out0 = worldOf(OUT.at(0), 0);
  const K = [ // rapid / feed moves [f0, f1, from, to]
    [492, 525, HOME, V(MX + 0.04, HOME.y, HOME.z)],
    [527, 560, V(MX + 0.04, HOME.y, HOME.z), V(MX + 0.04, HOME.y, MZ)],
    [562, 598, V(MX + 0.04, HOME.y, MZ), V(hole1.x, HOME.y, MZ)],
    [600, 636, V(hole1.x, HOME.y, MZ), V(hole1.x, PT + 0.0002, MZ)],
    [834, 842, V(hole1.x, PT - TH, MZ), V(hole1.x, PT + 0.004, MZ)],
    [842, 858, V(hole1.x, PT + 0.004, MZ), V(hole2.x, PT + 0.004, MZ)],
    [858, 864, V(hole2.x, PT + 0.004, MZ), V(hole2.x, PT + 0.0002, MZ)],
    [952, 958, V(hole2.x, PT - TH, MZ), V(hole2.x, PT + 0.004, MZ)],
    [958, 982, V(hole2.x, PT + 0.004, MZ), V(out0.x, PT + 0.004, out0.z)],
    [982, 996, V(out0.x, PT + 0.004, out0.z), V(out0.x, PT + 0.0002, out0.z)],
    [1415, 1442, V(out0.x, PT - TH, out0.z), V(out0.x, PT + 0.06, out0.z)],
  ];
  const rpm = smooth(400, 440, f) * (1 - smooth(1445, 1485, f));
  for (const p of PASSES) if (f >= p.f0 && f <= p.f1 + 2) {
    const x = Math.max(0, Math.min(p.prog(f), p.path.L - 1e-6)); const uv = p.path.at(x);
    const tab = p.path === OUT && p.d > DEP[2] && inTab(uv[0], uv[1]);
    return { p: worldOf(uv, PT - (tab ? TH - PART.tabH : p.d)), rpm, cutting: f <= p.f1, pass: p };
  }
  let pos = HOME.clone(), last = null;
  for (const [a, b, A, B] of K) { if (f >= b) last = B; if (f >= a && f < b) return { p: A.clone().lerp(B, smooth(a, b, f)), rpm, cutting: false }; }
  if (last) pos = last.clone();
  // between passes of the same path the bit waits at the pass start, one step deeper
  for (const p of PASSES) if (f > p.f1 && f < p.f1 + 6) { const nxt = PASSES[PASSES.indexOf(p) + 1]; if (nxt && nxt.path === p.path && nxt.f0 > f) return { p: worldOf(p.path.at(0), PT - p.d), rpm, cutting: false }; }
  if (f >= 1283 && f < 1415) pos = worldOf(OUT.at(0), PT - TH);
  return { p: pos, rpm, cutting: false };
}

// depth of each sample of a path at frame f
export function depthsOf(path, f) {
  const d = new Float32Array(path.n);
  for (const p of PASSES) { if (p.path !== path) continue; const c = p.prog(f); if (c < 0) continue;
    for (let i = 0; i < path.n; i++) if (path.s[i] <= c) { let dd = p.d; if (path === OUT && inTab(path.pts[i][0], path.pts[i][1])) dd = Math.min(dd, TH - PART.tabH); if (dd > d[i]) d[i] = dd; } }
  return d;
}

// trench mesh (walls + floor) for a path's current depths
function trenchGeo(path, d) {
  const pos = [], col = [], idx = []; const cWall = new THREE.Color('#8c949f'), cFloor = new THREE.Color('#6a727e'), cThru = new THREE.Color('#e0a052');
  const n = path.n; let vi = 0;
  const vert = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); return vi++; };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; if (d[i] <= 0 || d[j] <= 0) continue;
    const quads = [];
    for (const [k, dd] of [[i, d[i]], [j, d[j]]]) {
      const [u, v] = path.pts[k], [nx, nz] = path.nor[k], x = MX + u, z = MZ + v;
      const yb = PT - dd + (dd >= TH - 1e-6 ? 0.0003 : 0);
      const fc = dd >= TH - 1e-6 ? cThru : cFloor;
      quads.push([x - nx * RT, z - nz * RT, x + nx * RT, z + nz * RT, yb, fc]);
    }
    const [a, b] = quads;
    // inner wall, outer wall, floor
    const w1 = [vert(a[0], PT, a[1], cWall), vert(b[0], PT, b[1], cWall), vert(b[0], b[4], b[1], cWall), vert(a[0], a[4], a[1], cWall)];
    const w2 = [vert(a[2], PT, a[3], cWall), vert(b[2], PT, b[3], cWall), vert(b[2], b[4], b[3], cWall), vert(a[2], a[4], a[3], cWall)];
    const fl = [vert(a[0], a[4], a[1], a[5]), vert(b[0], b[4], b[1], b[5]), vert(b[2], b[4], b[3], b[5]), vert(a[2], a[4], a[3], a[5])];
    for (const q of [w1, w2, fl]) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---------------- textures ----------------
function brushedTex(base = ALU) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.strokeStyle = hash(i, 1) > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(40,50,70,0.10)'; g.lineWidth = 1; const y = hash(i, 2) * h, x = hash(i, 3) * w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 60 + hash(i, 4) * 160, y); g.stroke(); }
  });
}
function mdfTex() {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = MDF; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) { g.fillStyle = hash(i, 1) > 0.5 ? 'rgba(120,80,40,0.18)' : 'rgba(255,230,180,0.15)'; g.fillRect(hash(i, 2) * w, hash(i, 3) * h, 3, 3); }
    g.strokeStyle = 'rgba(90,60,30,0.35)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(w, x); g.stroke(); }
    for (let i = 0; i < 18; i++) { g.strokeStyle = 'rgba(80,50,30,0.25)'; g.lineWidth = 3; g.beginPath(); g.arc(hash(i, 5) * w, hash(i, 6) * h, 10 + hash(i, 7) * 40, 0, 7); g.stroke(); } // old cut marks
  });
}
function pegboardTex() {
  return canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#d8c29a'; g.fillRect(0, 0, w, h);
    for (let y = 12; y < h; y += 24) for (let x = 12; x < w; x += 24) { g.fillStyle = 'rgba(70,50,30,0.55)'; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); }
  }, [3, 1]);
}
function wallTex() {
  return canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#e4dccb'; g.fillRect(0, 0, w, h); g.fillStyle = '#3c6f8a'; g.fillRect(0, h * 0.7, w, h);
    g.fillStyle = '#f08a24'; g.fillRect(0, h * 0.68, w, 12);
    g.strokeStyle = 'rgba(70,60,50,0.22)'; g.lineWidth = 2;
    for (let r = 0; r < 16; r++) { g.beginPath(); g.moveTo(0, r * 32); g.lineTo(w, r * 32); g.stroke(); for (let c = 0; c < 17; c++) { const x = c * 64 + (r % 2) * 32; g.beginPath(); g.moveTo(x, r * 32); g.lineTo(x, r * 32 + 32); g.stroke(); } }
  }, [3, 1]);
}
function skyTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#6f8fc8'); gr.addColorStop(0.6, '#f2c9a0'); gr.addColorStop(1, '#e89a6a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) { const x = i * 80, hh = 80 + hash(i, 7) * 140; g.fillStyle = '#4a4a6a'; g.fillRect(x, h - hh, 60, hh); }
  });
}
function cadGridTex() {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#2a3442'; g.fillRect(0, 0, w, h);
    for (let i = 0; i <= 64; i++) { g.strokeStyle = i % 8 ? 'rgba(160,185,215,0.12)' : 'rgba(170,200,235,0.32)'; g.lineWidth = i % 8 ? 1 : 2.5; g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 16); g.lineTo(w, i * 16); g.stroke(); }
  }, [3, 3]);
}
function fluteTex() {
  return canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = '#c9ced8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4a505c'; for (let k = -4; k < 8; k++) { g.beginPath(); g.moveTo(0, k * 64); g.lineTo(w, k * 64 + 40); g.lineTo(w, k * 64 + 58); g.lineTo(0, k * 64 + 18); g.closePath(); g.fill(); }
  });
}
function arrowLabel(letter, col = '#f2c94c') {
  return canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = col; g.strokeStyle = '#351f22'; g.lineWidth = 10;
    g.beginPath(); g.moveTo(20, 55); g.lineTo(380, 55); g.lineTo(380, 20); g.lineTo(490, 80); g.lineTo(380, 140); g.lineTo(380, 105); g.lineTo(20, 105); g.closePath(); g.fill(); g.stroke();
    g.font = 'bold 120px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 12; g.strokeText(letter, 190, 82); g.fillStyle = '#ffffff'; g.fillText(letter, 190, 82);
  });
}
function gcodeTex() {
  const L = ['G21 G90 G17', 'M3 S18000', 'G0 X-38 Y0 Z5', 'G1 Z-1.5 F300', 'G2 X-38 Y0 I-4.4 J0', 'G1 Z-3.0', 'G2 X-38 Y0 I-4.4 J0', '...', 'G0 Z5', 'G0 X38 Y0', 'G1 Z-1.5', 'G2 X38 Y0 I-4.4 J0', '...', 'G0 X35 Y24.6', 'G1 Z-1.5 F450', 'G1 X48 Y24.6', 'G2 X61.6 Y11 I0 J-13.6', '...'];
  return canvasTex(512, 640, (g, w, h) => {
    g.fillStyle = '#0f1a24'; g.fillRect(0, 0, w, h); g.font = 'bold 30px monospace'; g.fillStyle = '#7fd0ff'; g.fillText('PROGRAM: BRACKET.NC', 20, 44);
    L.forEach((t, i) => { g.fillStyle = t.startsWith('G2') ? '#f2c94c' : '#d9e6f2'; g.fillText(t, 20, 96 + i * 30); });
  });
}

// ---------------- finished bracket (shape shared by the hand-held part, the bench part and the CAD model) ----------------
function bracketShape(S = 1) {
  const w = PART.w * S / 2, h = PART.h * S / 2, r = PART.r * S, sh = new THREE.Shape();
  sh.moveTo(-w + r, -h); sh.lineTo(w - r, -h); sh.absarc(w - r, -h + r, r, -Math.PI / 2, 0); sh.lineTo(w, h - r); sh.absarc(w - r, h - r, r, 0, Math.PI / 2);
  sh.lineTo(-w + r, h); sh.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI); sh.lineTo(-w, -h + r); sh.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5);
  for (const hx of [-PART.hx, PART.hx]) { const p = new THREE.Path(); p.absarc(hx * S, 0, PART.hole * S, 0, Math.PI * 2, true); sh.holes.push(p); }
  return sh;
}
function bracketMesh(capMat, sideMat) {
  const g = new THREE.ExtrudeGeometry(bracketShape(), { depth: TH - 0.0008, bevelEnabled: true, bevelThickness: 0.0004, bevelSize: 0.0004, bevelSegments: 1, curveSegments: 28 });
  g.translate(0, 0, -(TH - 0.0008) / 2);
  const m = new THREE.Mesh(g, [capMat, sideMat]); m.castShadow = true; m.receiveShadow = true; return m;
}

// ---------------- CNC router (Omio X8-style: aluminium T-slot table, tall gantry, black steppers, ball screws,
// 80 mm water-cooled spindle with blue coolant hoses). No brand marks. ----------------
function tslotTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#c2c7cf'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { g.strokeStyle = hash(i, 1) > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(40,50,70,0.1)'; g.beginPath(); const x = hash(i, 2) * w; g.moveTo(x, 0); g.lineTo(x + 2, h); g.stroke(); }
    for (let x = 22; x < w; x += 44) { g.fillStyle = '#6a707a'; g.fillRect(x, 0, 6, h); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x - 2, 0, 2, h); }
  });
}
function stepper(scene, x, y, z, parent, rot = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; (parent || scene).add(g);
  box(scene, 0.057, 0.057, 0.06, 0, 0, 0, toon('#1e2026'), 0, g); box(scene, 0.058, 0.058, 0.008, 0, 0, 0.026, toon('#6a6e78'), 0, g); box(scene, 0.058, 0.058, 0.008, 0, 0, -0.026, toon('#6a6e78'), 0, g);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.02), new THREE.MeshBasicMaterial({ map: textTex(256, 128, '#e9e6de', [['NEMA 23', 64, 40, '#1e2026']]) })); lab.position.set(0, 0, 0.0305); lab.visible = false; g.add(lab);
  return g;
}
function buildCNC(scene) {
  const R = {}; const alu = paintMat({ map: brushedTex('#c2c7cf') }), aluT = toon('#c2c7cf'), dark = toon('#1e2026'), grey = toon('#55586a');
  // T-slot table on a black frame; a thin MDF sacrificial board under the plate
  box(scene, 0.62, 0.05, 0.66, MX, 0.795, MZ, dark, 0);
  const bed = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.03, 0.62), [aluT, aluT, paintMat({ map: tslotTex() }), aluT, aluT, aluT]); bed.position.set(MX, 0.805, MZ); bed.receiveShadow = true; scene.add(bed);
  const sb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.01, 0.24), [toon('#a88452'), toon('#a88452'), paintMat({ map: mdfTex() }), toon('#a88452'), toon('#a88452'), toon('#a88452')]);
  sb.position.set(MX, SB - 0.005, MZ); sb.receiveShadow = true; scene.add(sb);
  for (const s of [-1, 1]) { box(scene, 0.62, 0.07, 0.02, MX, 0.795, MZ + s * 0.34, grey, 0); box(scene, 0.022, 0.018, 0.66, MX + s * 0.305, 0.829, MZ, aluT, 0); }
  const ys = cyl(scene, 0.008, 0.008, 0.64, MX, 0.79, MZ, toon('#9aa0aa'), 10, 0); ys.rotation.x = Math.PI / 2;
  stepper(scene, MX, 0.79, MZ - 0.375);
  // gantry (moves in z), X carriage (moves in x), Z plate + spindle (moves in y)
  const gan = new THREE.Group(); scene.add(gan); R.gantry = gan;
  for (const s of [-1, 1]) {
    box(scene, 0.026, 0.3, 0.16, MX + s * 0.318, 0.985, -0.02, alu, 0, gan);
    box(scene, 0.045, 0.03, 0.12, MX + s * 0.305, 0.845, -0.02, dark, 0, gan);                // rail carriages
  }
  box(scene, 0.68, 0.09, 0.075, MX, 1.08, -0.085, alu, 0, gan);                                 // X beam extrusion
  for (const y of [1.055, 1.105]) box(scene, 0.66, 0.012, 0.012, MX, y, -0.042, aluT, 0, gan);  // linear rails
  const xs = cyl(scene, 0.008, 0.008, 0.64, MX, 1.08, -0.044, toon('#9aa0aa'), 10, 0, gan); xs.rotation.z = Math.PI / 2;
  stepper(scene, MX + 0.37, 1.08, -0.085, gan, Math.PI / 2);
  const xLab = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.0375), new THREE.MeshBasicMaterial({ map: arrowLabel('X'), transparent: true, depthWrite: false })); xLab.position.set(MX - 0.19, 1.145, -0.046); gan.add(xLab); R.xLab = xLab;
  const car = new THREE.Group(); gan.add(car); R.car = car;
  box(scene, 0.12, 0.13, 0.016, 0, 1.08, -0.03, dark, 0, car);                                  // X carriage plate
  box(scene, 0.1, 0.3, 0.012, 0, 1.12, -0.016, grey, 0, car);                                    // Z axis module
  stepper(scene, 0, 1.3, -0.03, car);
  const zp = new THREE.Group(); car.add(zp); R.zp = zp;     // y = tip height
  box(scene, 0.11, 0.07, 0.05, 0, 0.16, -0.03, alu, 0, zp);                                      // spindle clamp
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.19, 32), paintMat({ map: brushedTex('#b4bac4') })); body.position.set(0, 0.145, 0); zp.add(body);
  const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.04, 0.02, 28), dark); capT.position.set(0, 0.25, 0); zp.add(capT);
  const conn = cyl(scene, 0.01, 0.01, 0.03, 0.0, 0.272, 0.0, toon('#3a3e48'), 12, 0, zp);
  for (const s of [-1, 1]) { // coolant hoses
    const c = new THREE.CatmullRomCurve3([V(s * 0.022, 0.23, 0.03), V(s * 0.05, 0.27, 0.05), V(s * 0.06, 0.34, 0.0), V(s * 0.05, 0.42, -0.06)]);
    zp.add(new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.0055, 8, false), toon('#2f6fd0')));
  }
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.012, 28), toon('#9aa0aa')); nose.position.set(0, 0.046, 0); zp.add(nose);
  const spin = new THREE.Group(); zp.add(spin); R.spin = spin;
  const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 6), toon('#c9ced8')); nut.position.y = 0.034; spin.add(nut);
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(RT, RT, 0.016, 16), toon('#c9ced8')); shank.position.y = 0.02; spin.add(shank);
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(RT, RT * 0.98, 0.012, 16), new THREE.MeshToonMaterial({ map: fluteTex() })); fl.position.y = 0.006; spin.add(fl);
  const zLab = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.1), new THREE.MeshBasicMaterial({ map: arrowLabel('Z'), transparent: true, depthWrite: false })); zLab.rotation.z = Math.PI / 2; zLab.position.set(-0.066, 0.075, 0.0); zp.add(zLab); R.zLab = zLab;
  const yLab = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.05), new THREE.MeshBasicMaterial({ map: arrowLabel('Y'), transparent: true, depthWrite: false })); yLab.rotation.set(-Math.PI / 2, 0, Math.PI / 2); yLab.position.set(MX + 0.2, 0.8215, MZ + 0.17); scene.add(yLab); R.yLab = yLab;
  // clamps on the plate's long edges (outside the toolpath)
  for (const [u, v, ry] of [[-0.05, -0.046, Math.PI], [0.05, -0.046, Math.PI], [-0.081, 0, -Math.PI / 2], [0.081, 0, Math.PI / 2]]) {
    const c = new THREE.Group(); c.position.set(MX + u, PT, MZ + v); c.rotation.y = ry; scene.add(c);
    box(scene, 0.012, 0.006, 0.03, 0, 0.003, 0.006, toon('#2b2d34'), 0, c); box(scene, 0.012, 0.012, 0.01, 0, -0.0, 0.02, toon('#55586a'), 0, c);
    cyl(scene, 0.003, 0.003, 0.02, 0, 0.006, 0.008, toon('#b9bec8'), 10, 0, c); cyl(scene, 0.005, 0.005, 0.003, 0, 0.0075, 0.008, toon('#b9bec8'), 6, 0, c);
  }
  // control box with G-code screen + e-stop
  box(scene, 0.18, 0.14, 0.12, 0.6, 0.85, -0.8, dark, 0);
  const es = cyl(scene, 0.018, 0.018, 0.015, 0.66, 0.927, -0.78, toon('#c8323a'), 16, 0); box(scene, 0.04, 0.008, 0.04, 0.66, 0.921, -0.78, toon('#f2c94c'), 0);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.15), new THREE.MeshBasicMaterial({ map: gcodeTex(), color: new THREE.Color(1.15, 1.15, 1.15) }));
  scr.position.set(0.55, 1.0, -0.76); scr.rotation.set(-0.15, -0.45, 0); scene.add(scr);
  box(scene, 0.01, 0.1, 0.01, 0.55, 0.94, -0.78, dark, 0);
  const hl = new THREE.Mesh(new THREE.PlaneGeometry(0.118, 0.0072), new THREE.MeshBasicMaterial({ color: '#f2c94c', transparent: true, opacity: 0.35, depthWrite: false })); scr.add(hl); hl.position.z = 0.001; R.gHL = hl;
  return R;
}

// ---------------- shop dressing: bits, drills, stock materials ----------------
function bit(scene, kind, x, y, z, parent, col = '#c9ced8') {
  const g = new THREE.Group(); g.position.set(x, y, z); (parent || scene).add(g);
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 10), toon('#c9ced8')); shank.position.y = 0.035; g.add(shank);
  const fm = kind === 'drill' ? new THREE.MeshToonMaterial({ map: fluteTex(), color: '#e2b04a' }) : new THREE.MeshToonMaterial({ map: fluteTex(), color: col });
  if (kind === 'v') { const c = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.014, 14), toon(col)); c.rotation.x = Math.PI; c.position.y = 0.013; g.add(c); }
  else { const len = kind === 'drill' ? 0.03 : 0.018, r = kind === 'drill' ? 0.0025 : 0.003; const f = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), fm); f.position.y = 0.02 - len / 2 + (kind === 'drill' ? -0.005 : 0); g.add(f);
    if (kind === 'ball') { const s2 = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6), fm); s2.position.y = 0.02 - len; g.add(s2); }
    if (kind === 'drill') { const t = new THREE.Mesh(new THREE.ConeGeometry(r, 0.005, 10), fm); t.rotation.x = Math.PI; t.position.y = 0.02 - len - 0.0075; g.add(t); } }
  return g;
}
function dressTools(scene) {
  const ox = LOC.shop, wood = toon('#b98a52'), dark = toon('#2b2d34');
  // bit rack on the bench (front right of the CNC): end mills, ball nose, V-bits, drill bits
  const rack = new THREE.Group(); rack.position.set(ox + 0.6, 0.78, -0.42); rack.rotation.y = -0.35; scene.add(rack);
  box(scene, 0.22, 0.035, 0.07, 0, 0.0175, 0, wood, 0, rack);
  const kinds = ['flat', 'flat', 'ball', 'v', 'drill', 'flat', 'ball', 'v', 'drill', 'flat', 'drill', 'flat'], cols = ['#c9ced8', '#3a3e48', '#d4a33a', '#c9ced8', '#e2b04a', '#2f6fd0', '#c9ced8', '#3a3e48', '#e2b04a', '#c9ced8', '#e2b04a', '#d4a33a'];
  kinds.forEach((k, i) => bit(scene, k, -0.095 + (i % 6) * 0.038, 0.035, i < 6 ? -0.015 : 0.015, rack, cols[i]));
  const rl = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.025), new THREE.MeshBasicMaterial({ map: textTex(512, 80, '#f2c94c', [['END MILLS  •  V-BITS', 42, 40, '#1e2026']]) })); rl.position.set(0, 0.018, 0.0355); rack.add(rl);
  // cordless drill lying on the bench + an open drill-bit case
  const dr = new THREE.Group(); dr.position.set(ox - 0.52, 0.78, -0.66); dr.rotation.y = 0.6; scene.add(dr);
  box(scene, 0.16, 0.06, 0.05, 0, 0.03, 0, toon('#f2c94c'), 0, dr); box(scene, 0.05, 0.12, 0.045, -0.03, 0.025, 0.06, dark, 0, dr);
  const ch = cyl(scene, 0.016, 0.02, 0.04, 0.1, 0.03, 0, dark, 14, 0, dr); ch.rotation.z = Math.PI / 2;
  const db = cyl(scene, 0.003, 0.003, 0.06, 0.15, 0.03, 0, toon('#e2b04a'), 8, 0, dr); db.rotation.z = Math.PI / 2;
  box(scene, 0.08, 0.035, 0.09, -0.04, 0.0175, 0.12, toon('#3a3e48'), 0, dr);                 // battery
  const caseG = new THREE.Group(); caseG.position.set(ox - 0.28, 0.78, -0.78); caseG.rotation.y = -0.2; scene.add(caseG);
  box(scene, 0.2, 0.012, 0.09, 0, 0.006, 0, toon('#2f6fd0'), 0, caseG);
  for (let i = 0; i < 13; i++) { const L = 0.03 + i * 0.004; const b = cyl(scene, 0.0012 + i * 0.00018, 0.0012 + i * 0.00018, L, -0.085 + i * 0.014, 0.014, 0.0, toon('#e2b04a'), 8, 0, caseG); b.rotation.x = Math.PI / 2; }
  const lidC = box(scene, 0.2, 0.09, 0.008, 0, 0.05, -0.05, toon('#2f6fd0'), 0, caseG); lidC.rotation.x = -0.3;
  // calipers + ER20 wrench + safety glasses on the bench
  box(scene, 0.17, 0.005, 0.02, ox - 0.15, 0.783, -0.32, toon('#c9ced8'), 0);
  const wr = box(scene, 0.14, 0.005, 0.018, ox + 0.42, 0.783, -0.25, toon('#8a8f9c'), 0); wr.rotation.y = 0.5;
  const gl = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 16, Math.PI), toon('#f2c94c')); gl.position.set(ox - 0.75, 0.79, -0.4); gl.rotation.x = -Math.PI / 2; scene.add(gl);
  // stock: plate offcuts + a polycarbonate sheet on the bench, a rack of 1x2 aluminium box tube and sheets by the wall
  for (let i = 0; i < 4; i++) box(scene, 0.22 - i * 0.03, 0.006, 0.16 - i * 0.02, ox - 0.78 + i * 0.01, 0.783 + i * 0.006, -0.78, toon(i % 2 ? '#b9bec8' : '#cfd4dc'), 0);
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.02), new THREE.MeshBasicMaterial({ map: textTex(256, 80, '#ffffff', [['6061', 40, 48, '#c8323a']]) })); tag.position.set(ox - 0.74, 0.808, -0.7); tag.rotation.x = -Math.PI / 2; scene.add(tag);
  const tubeRack = new THREE.Group(); tubeRack.position.set(ox - 1.3, 0, -0.85); scene.add(tubeRack);
  for (const x of [-0.25, 0.25]) box(scene, 0.04, 1.4, 0.04, x, 0.7, 0, dark, 0, tubeRack);
  for (let r = 0; r < 4; r++) { box(scene, 0.6, 0.02, 0.18, 0, 0.3 + r * 0.32, 0.05, dark, 0, tubeRack);
    for (let k = 0; k < 5; k++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.025), paintMat({ map: brushedTex('#c2c7cf') })); t.position.set(0, 0.335 + r * 0.32, -0.02 + k * 0.032); tubeRack.add(t); } }
  const trl = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.07), new THREE.MeshBasicMaterial({ map: textTex(512, 120, '#f08a24', [['1x2 ALUMINUM TUBE', 62, 48, '#ffffff']]) })); trl.position.set(0, 1.46, 0.03); tubeRack.add(trl);
  for (let i = 0; i < 3; i++) { const sh = box(scene, 0.012, 1.0 - i * 0.12, 0.6, ox - 1.75 + i * 0.03, 0.5 - i * 0.06, -0.7, toon(i === 1 ? '#a9c6e8' : '#c2c7cf'), 0); sh.rotation.z = 0.12; }
  // shop vac under the bench
  const vac = new THREE.Group(); vac.position.set(ox + 0.6, 0, -0.55); scene.add(vac);
  cyl(scene, 0.17, 0.15, 0.4, 0, 0.22, 0, toon('#c8323a'), 24, 0, vac); cyl(scene, 0.15, 0.17, 0.08, 0, 0.46, 0, toon('#2b2d34'), 24, 0, vac);
  const hose = new THREE.CatmullRomCurve3([V(0.1, 0.42, 0.05), V(0.25, 0.3, 0.2), V(0.1, 0.05, 0.35), V(-0.2, 0.05, 0.3)]); vac.add(new THREE.Mesh(new THREE.TubeGeometry(hose, 24, 0.02, 8, false), toon('#3a3e48')));
  // pegboard extras: end-mill holder strips, wrenches, hex keys
  for (let r = 0; r < 2; r++) { box(scene, 0.4, 0.03, 0.03, ox + 0.65, 1.2 + r * 0.16, -0.975, wood, 0); for (let i = 0; i < 8; i++) bit(scene, ['flat', 'ball', 'v', 'drill'][i % 4], ox + 0.48 + i * 0.048, 1.2 + r * 0.16 + 0.01, -0.965, null, ['#c9ced8', '#3a3e48', '#d4a33a', '#2f6fd0'][(i + r) % 4]); }
  for (let i = 0; i < 6; i++) { const w = box(scene, 0.014, 0.12 + i * 0.02, 0.006, ox - 0.95 + i * 0.035, 1.25, -0.985, toon('#9aa0aa'), 0); }
}
// ---------------- plate (mask + trench) ----------------
const MASK_W = 1600, MASK_H = 900;
function buildPlate(scene) {
  const P = {};
  const c = document.createElement('canvas'); c.width = MASK_W; c.height = MASK_H; P.ctx = c.getContext('2d'); P.mask = new THREE.CanvasTexture(c);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(STOCK.w, STOCK.h), new THREE.MeshToonMaterial({ map: brushedTex('#b4bac4'), alphaMap: P.mask, alphaTest: 0.5 }));
  top.rotation.x = -Math.PI / 2; top.position.set(MX, PT, MZ); top.receiveShadow = true; scene.add(top); P.top = top;
  const sideM = toon('#b3b9c3'), none = new THREE.MeshBasicMaterial({ visible: false });
  const body = new THREE.Mesh(new THREE.BoxGeometry(STOCK.w, TH, STOCK.h), [sideM, sideM, none, none, sideM, sideM]); body.position.set(MX, SB + TH / 2, MZ); body.castShadow = true; scene.add(body);
  P.trenchMat = new THREE.MeshToonMaterial({ vertexColors: true, side: THREE.DoubleSide });
  P.trenches = [HOLE1, HOLE2, OUT].map((path) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), P.trenchMat); m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return { path, mesh: m, key: '' }; });
  P.key = '';
  return P;
}
function updatePlate(P, f) {
  const D = P.trenches.map((t) => depthsOf(t.path, f));
  const key = D.map((d) => { let s = 0, n = 0; for (let i = 0; i < d.length; i++) if (d[i] > 0) { s += d[i] * (i + 1); n++; } return n + ':' + s.toFixed(5); }).join('|');
  if (key === P.key) return; P.key = key;
  const g = P.ctx; g.fillStyle = '#fff'; g.fillRect(0, 0, MASK_W, MASK_H);
  g.strokeStyle = '#000'; g.fillStyle = '#000'; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = (2 * RT / STOCK.w) * MASK_W * 1.02;
  const toPx = (uv) => [(uv[0] / STOCK.w + 0.5) * MASK_W, (uv[1] / STOCK.h + 0.5) * MASK_H];
  P.trenches.forEach((t, k) => {
    const d = D[k], path = t.path; let open = false;
    g.beginPath();
    for (let i = 0; i <= path.n; i++) { const ii = i % path.n; if (d[ii] > 0) { const [x, y] = toPx(path.pts[ii]); if (!open) { g.moveTo(x, y); open = true; } else g.lineTo(x, y); } else if (open) { g.stroke(); g.beginPath(); open = false; } }
    if (open) g.stroke();
    t.mesh.geometry.dispose(); t.mesh.geometry = trenchGeo(path, d);
  });
  P.mask.needsUpdate = true;
}

// ---------------- chips ----------------
const CHIP_N = 1800;
function buildChips(scene) {
  const g = new THREE.TorusGeometry(0.0008, 0.00028, 4, 8, Math.PI * 1.3);
  const m = new THREE.InstancedMesh(g, toon('#f2f5fa'), CHIP_N); m.frustumCulled = false; m.count = 0; m.userData.ink = 'off'; scene.add(m);
  const list = [];
  for (let f = 0; f < DURATION && list.length < CHIP_N; f++) {
    const b = bitAt(f); if (!b.cutting || b.rpm < 0.5) continue;
    const per = b.pass && (b.pass.f1 - b.pass.f0) < 40 ? 1 : 2;
    for (let k = 0; k < per; k++) list.push({ f, p: b.p.clone(), seed: f * 7 + k });
  }
  return { mesh: m, list };
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
function updateChips(C, f) {
  let n = 0; const G = 0.0009;
  for (const c of C.list) {
    if (c.f > f) break;
    const a = hash(c.seed, 1) * Math.PI * 2, sp = 0.0025 + 0.004 * hash(c.seed, 2), vy = 0.002 + 0.0035 * hash(c.seed, 3);
    const y0 = PT + 0.0006, floorY = PT + 0.0005;
    const tLand = (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, y0 - floorY))) / G;
    const age = f - c.f; if (age > tLand + 70) continue;
    const t = Math.min(age, tLand);
    const x = c.p.x + Math.cos(a) * (RT + sp * t), z = c.p.z + Math.sin(a) * (RT + sp * t), y = Math.max(floorY, y0 + vy * t - 0.5 * G * t * t);
    const spinA = (f - c.f < tLand ? (f - c.f) * 0.7 : tLand * 0.7) + hash(c.seed, 4) * 6;
    _e.set(spinA, hash(c.seed, 5) * 6, spinA * 0.5); _q.setFromEuler(_e); const sc = (0.6 + 0.6 * hash(c.seed, 6)) * (1 - smooth(tLand + 40, tLand + 70, age)); _s.set(sc, sc, sc); _p.set(x, y, z);
    C.mesh.setMatrixAt(n++, _m4.compose(_p, _q, _s));
  }
  C.mesh.count = n; C.mesh.instanceMatrix.needsUpdate = true;
}

// ---------------- the mecanum robot (set dressing, continuity with earlier Shorts) ----------------
function rollerGeo(hl, rr) { const pts = []; for (let i = 0; i <= 10; i++) { const y = -hl + 2 * hl * i / 10, k = y / hl; pts.push(new THREE.Vector2(rr * (1 - 0.32 * k * k), y)); } return new THREE.LatheGeometry(pts, 12); }
function mecWheel(R, Wd, hand) {
  const g = new THREE.Group(); const hubM = toon('#c9ccd4'), rolM = toon('#34363e'); const N = 9, rr = R * 0.2, Rc = R - rr * 0.75, hl = (Wd / 2) / Math.cos(Math.PI / 4) * 0.92;
  for (const sx of [-1, 1]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.86, R * 0.86, Wd * 0.08, 24), hubM); d.rotation.z = Math.PI / 2; d.position.x = sx * Wd * 0.46; g.add(d); }
  const rg = rollerGeo(hl, rr), up = V(0, 1, 0);
  for (let i = 0; i < N; i++) { const ph = (i / N) * Math.PI * 2; const r = new THREE.Mesh(rg, rolM); r.position.set(0, Rc * Math.sin(ph), Rc * Math.cos(ph));
    const dir = V(0, Math.cos(ph), -Math.sin(ph)).multiplyScalar(Math.SQRT1_2).addScaledVector(V(1, 0, 0), hand * Math.SQRT1_2).normalize(); r.quaternion.setFromUnitVectors(up, dir); g.add(r); }
  return g;
}
function buildRobot(scene, x, z, yaw) {
  const r = new THREE.Group(); r.position.set(x, 0, z); r.rotation.y = yaw; scene.add(r);
  const alu = toon('#b9bec8'), orange = toon('#f08a24');
  box(scene, 0.36, 0.012, 0.42, 0, 0.075, 0, alu, 0, r);
  for (const sx of [-1, 1]) box(scene, 0.03, 0.05, 0.46, sx * 0.17, 0.065, 0, orange, 0, r);
  box(scene, 0.13, 0.03, 0.1, -0.07, 0.1, 0.13, toon('#3a7a4a'), 0, r); box(scene, 0.1, 0.05, 0.07, 0.08, 0.105, 0.14, toon('#2b2d34'), 0, r);
  for (const sx of [-1, 1]) box(scene, 0.025, 0.32, 0.025, sx * 0.11, 0.24, 0.19, alu, 0, r);
  [[-0.215, -0.19, 1], [0.215, -0.19, -1], [-0.215, 0.19, -1], [0.215, 0.19, 1]].forEach(([wx, wz, h]) => { const w = mecWheel(0.048, 0.04, h); w.position.set(wx, 0.048, wz); r.add(w); });
  return r;
}


// ---------------- arm test stand: tower, pivot plate, motor (+ gearbox later), 1x2 arm, soda can for scale ----------------
function buildArmRig(scene) {
  const R = {}; const alu = paintMat({ map: brushedTex('#c2c7cf') }), dark = toon('#1e2026'), orange = toon('#f08a24');
  box(scene, 0.5, 0.02, 0.42, TX, 0.01, TZ, dark, 0);
  for (const dx of [-0.045, 0.045]) box(scene, 0.025, PY + 0.06, 0.05, TX + dx, (PY + 0.06) / 2, TZ, alu, 0);
  for (const y of [0.35, 0.9]) box(scene, 0.12, 0.025, 0.05, TX, y, TZ, alu, 0);
  for (const s of [-1, 1]) { const br = box(scene, 0.02, 0.55, 0.02, TX + s * 0.12, 0.25, TZ, alu, 0); br.rotation.z = -s * 0.42; }
  box(scene, 0.17, 0.17, 0.008, TX, PY, TZ + 0.03, toon('#b9bec8'), 0);                       // pivot plate
  for (const [dx, dy] of [[-0.06, -0.06], [0.06, -0.06], [-0.06, 0.06], [0.06, 0.06]]) cyl(scene, 0.006, 0.006, 0.012, TX + dx, PY + dy, TZ + 0.036, toon('#55586a'), 8, 0).rotation.x = Math.PI / 2;
  box(scene, 0.06, 0.03, 0.05, TX + 0.12, PY - 0.045, TZ + 0.06, toon('#3a3e48'), 0);           // hard stop under the arm
  // motor (moves back when the gearbox goes in) + gearbox stages
  R.motor = new THREE.Group(); scene.add(R.motor);
  const mb = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.058, 28), toon('#2b2d34')); mb.rotation.x = Math.PI / 2; R.motor.add(mb);
  const mc = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 28), toon('#8a8f9c')); mc.rotation.x = Math.PI / 2; mc.position.z = -0.03; R.motor.add(mc);
  const ml = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.016), new THREE.MeshBasicMaterial({ map: textTex(256, 80, '#2b2d34', [['60 mm', 40, 44, '#f2c94c']]) })); ml.position.set(0, 0.0305, 0); ml.rotation.x = -Math.PI / 2; R.motor.add(ml);
  for (const s of [-1, 1]) { const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.012, -0.02, -0.03), V(s * 0.02, -0.08, -0.05), V(s * 0.03, -0.3, -0.04), V(s * 0.04, -0.7, 0)]), 16, 0.003, 6, false), toon(s > 0 ? '#c8323a' : '#1e2026')); R.motor.add(wire); }
  R.gbox = new THREE.Group(); scene.add(R.gbox);
  for (let i = 0; i < 3; i++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.026, 28), toon(i % 2 ? '#c2c7cf' : '#f08a24')); st.rotation.x = Math.PI / 2; st.position.z = -0.016 - i * 0.028; R.gbox.add(st); }
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.016), new THREE.MeshBasicMaterial({ map: textTex(256, 80, '#f08a24', [['100 : 1', 40, 50, '#ffffff']]) })); gl.position.set(0, 0.0315, -0.044); gl.rotation.x = -Math.PI / 2; R.gbox.add(gl);
  // soda can on a little shelf next to the motor
  box(scene, 0.1, 0.006, 0.09, TX - 0.1, PY - 0.065, TZ - 0.04, toon('#b9bec8'), 0);
  const can = new THREE.Group(); can.position.set(TX - 0.1, PY - 0.062, TZ - 0.04); scene.add(can);
  const cb = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.122, 28), new THREE.MeshToonMaterial({ map: textTex(512, 256, '#c8323a', [['SODA', 128, 110, '#ffffff']]) })); cb.position.y = 0.061; can.add(cb);
  const ct = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.033, 0.008, 28), toon('#c9ced8')); ct.position.y = 0.126; can.add(ct);
  // the arm: 1x2 aluminium tube on the output shaft, a grab bar at the end
  R.armG = new THREE.Group(); R.armG.position.set(TX, PY, TZ + 0.045); scene.add(R.armG);
  const tube = new THREE.Mesh(new THREE.BoxGeometry(AL + 0.04, 0.05, 0.025), alu); tube.position.set(AL / 2, 0, 0); R.armG.add(tube);
  for (let i = 0; i < 7; i++) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.026, 10), toon('#3a3e48')); h.rotation.x = Math.PI / 2; h.position.set(0.12 + i * 0.1, 0, 0); R.armG.add(h); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 24), orange); hub.rotation.x = Math.PI / 2; R.armG.add(hub);
  const grab = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 14), toon('#2b2d34')); grab.rotation.x = Math.PI / 2; grab.position.set(AL, -0.01, 0.06); R.armG.add(grab);
  return R;
}

// ---------------- gear explainer (blueprint space) ----------------
function gearGeo(z, m, depth) {
  const rp = m * z / 2, ra = rp + m, rd = rp - 1.25 * m, sh = new THREE.Shape();
  for (let i = 0; i < z; i++) {
    const a0 = (i / z) * Math.PI * 2, t = Math.PI * 2 / z;
    const pts = [[rd, a0], [rd, a0 + t * 0.12], [ra, a0 + t * 0.3], [ra, a0 + t * 0.45], [rd, a0 + t * 0.63], [rd, a0 + t]];
    pts.forEach(([r, a], k) => { const x = r * Math.cos(a), y = r * Math.sin(a); if (i === 0 && k === 0) sh.moveTo(x, y); else sh.lineTo(x, y); });
  }
  const hole = new THREE.Path(); hole.absarc(0, 0, Math.max(0.06, rp * 0.18), 0, Math.PI * 2, true); sh.holes.push(hole);
  if (z >= 30) for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2, c = rp * 0.55; const p = new THREE.Path(); p.absarc(c * Math.cos(a), c * Math.sin(a), rp * 0.2, 0, Math.PI * 2, true); sh.holes.push(p); }
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -depth / 2); return g;
}
function panelTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, g: c.getContext('2d'), t, draw }; }
function ringArrow(r, w, col) {
  const s = new THREE.Shape(), a0 = 0.25, a1 = Math.PI * 1.55;
  s.absarc(0, 0, r + w / 2, a0, a1, false); const ex = Math.cos(a1), ey = Math.sin(a1);
  s.lineTo((r + w * 1.6) * ex, (r + w * 1.6) * ey); s.lineTo(r * Math.cos(a1 + 0.3), r * Math.sin(a1 + 0.3)); s.lineTo((r - w * 1.6) * ex, (r - w * 1.6) * ey);
  s.absarc(0, 0, r - w / 2, a1, a0, true); s.closePath();
  return new THREE.Mesh(new THREE.ShapeGeometry(s, 40), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
}
function buildGears(scene) {
  const R = {}; const bx = LOC.gears;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y*0.5+0.5; gl_FragColor = vec4(mix(vec3(0.03,0.05,0.16), vec3(0.09,0.16,0.4), h),1.0);} ',
  }));
  dome.position.set(bx, 0, 0); scene.add(dome);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(30, 16), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#0f1f4a'; g.fillRect(0, 0, w, h); for (let x = 0; x <= w; x += 32) { g.strokeStyle = x % 128 ? 'rgba(110,180,255,0.14)' : 'rgba(120,200,255,0.35)'; g.lineWidth = x % 128 ? 1 : 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 32) { g.strokeStyle = y % 128 ? 'rgba(110,180,255,0.14)' : 'rgba(120,200,255,0.35)'; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }) }));
  back.position.set(bx + 1.5, 2.5, -1.2); scene.add(back);
  const m = 0.06, D = 0.18;
  const mk = (z, col, x, y, zz = 0) => { const mesh = new THREE.Mesh(gearGeo(z, m, D), toon(col)); mesh.position.set(x, y, zz); scene.add(mesh); const ax = cyl(scene, 0.05, 0.05, 0.5, x, y, zz - 0.1, toon('#c9ced8'), 16, 0); ax.rotation.x = Math.PI / 2; return mesh; };
  R.g1 = mk(10, '#f08a24', G1.x, G1.y); R.g2 = mk(50, '#3fb8c8', G2.x, G2.y);
  // later stages (shot 8): pinion on the big gear's shaft -> gear 3; pinion on gear 3 -> gear 4 (40 T)
  R.p2 = mk(10, '#f08a24', G2.x, G2.y, 0.2); R.g3 = mk(50, '#3fb8c8', G2.x + 1.8, G2.y, 0.2);
  R.p3 = mk(10, '#f08a24', G2.x + 1.8, G2.y, 0.4); R.g4 = mk(40, '#f2c94c', G2.x + 1.8, G2.y + 1.5, 0.4);
  R.stage = [R.p2, R.g3, R.p3, R.g4];
  // little arm on gear 4's shaft (the output)
  R.outArm = new THREE.Group(); R.outArm.position.set(G2.x + 1.8, G2.y + 1.5, 0.55); scene.add(R.outArm);
  const oa = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.06), toon('#c2c7cf')); oa.position.x = 0.65; R.outArm.add(oa);
  // counters + labels (canvas panels updated per frame)
  const panel = (w, h, x, y) => { const P = panelTex(512, 160); const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: P.t, transparent: true, depthWrite: false })); mesh.position.set(x, y, 0.3); scene.add(mesh); P.mesh = mesh; P.last = ''; return P; };
  R.cA = panel(1.3, 0.4, G1.x, G1.y + 0.75); R.cB = panel(1.6, 0.5, G2.x, G2.y + 1.9);
  R.cM = panel(1.5, 0.47, G1.x + 0.75, G1.y - 0.95); R.cO = panel(1.4, 0.44, G2.x + 1.5, G2.y + 3.15);
  R.ratio = panel(2.4, 0.75, G2.x + 0.9, G2.y - 1.9);
  R.tA = ringArrow(0.48, 0.05, new THREE.Color(1.1, 0.55, 0.15)); R.tA.position.set(G1.x, G1.y, 0.2); scene.add(R.tA);
  R.tB = ringArrow(1.72, 0.16, new THREE.Color(1.15, 0.65, 0.15)); R.tB.position.set(G2.x, G2.y, 0.15); scene.add(R.tB);
  R.tLab = panel(1.4, 0.42, G2.x + 1.3, G2.y + 1.55);
  return R;
}
function setPanel(P, key, lines, col = '#f2c94c') {
  if (P.last === key) return; P.last = key; const g = P.g; g.clearRect(0, 0, 512, 160);
  g.fillStyle = 'rgba(8,16,40,0.72)'; g.strokeStyle = 'rgba(160,210,255,0.8)'; g.lineWidth = 6; g.beginPath(); g.roundRect(6, 6, 500, 148, 20); g.fill(); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach(([t, y, sz, c]) => { g.font = `bold ${sz}px sans-serif`; g.fillStyle = c || col; g.fillText(t, 256, y); });
  P.t.needsUpdate = true;
}


// ---------------- square test frame (1x2 tube, one bolt per corner = a pin) + the diagonal ----------------
function tubeBetween(m, a, b, w = 0.05, d = 0.025) {
  const L = a.distanceTo(b); m.scale.set(L, 1, 1); m.position.copy(a).add(b).multiplyScalar(0.5); m.rotation.set(0, 0, Math.atan2(b.y - a.y, b.x - a.x));
}
function buildFrame(scene) {
  const R = {}; const alu = paintMat({ map: brushedTex('#c2c7cf') });
  const unit = new THREE.BoxGeometry(1, 0.05, 0.025);
  R.bars = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(unit, alu); m.castShadow = true; scene.add(m); return m; });
  R.bolts = [0, 1, 2, 3].map(() => { const g = new THREE.Group(); scene.add(g); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.05, 6), toon('#2b2d34')); b.rotation.x = Math.PI / 2; g.add(b); const w2 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 16), toon('#c9ced8')); w2.rotation.x = Math.PI / 2; w2.position.z = 0.02; g.add(w2); return g; });
  R.diag = new THREE.Mesh(unit, paintMat({ map: brushedTex('#f0a050') })); R.diag.castShadow = true; scene.add(R.diag);
  for (const x of [FX - 0.05, FX + FL + 0.05]) box(scene, 0.1, 0.03, 0.3, x, 0.015, FZ, toon('#2b2d34'), 0);   // feet
  box(scene, FL + 0.2, 0.012, 0.06, FX + FL / 2, 0.006, FZ, toon('#3a3e48'), 0);
  // Leo's triangle sandwich (last shot)
  R.sand = new THREE.Group(); scene.add(R.sand);
  const tri = new THREE.Shape(); tri.moveTo(-0.06, 0); tri.lineTo(0.06, 0); tri.lineTo(0, 0.09); tri.closePath();
  const tg = new THREE.ExtrudeGeometry(tri, { depth: 0.03, bevelEnabled: false }); tg.translate(0, 0, -0.015);
  for (let i = 0; i < 2; i++) { const p = new THREE.Mesh(tg, [toon('#f3d6a0'), toon('#d9a35a')]); p.position.set(i * 0.07 - 0.035, 0, 0); p.rotation.z = i ? Math.PI : 0; if (i) p.position.y = 0.09; R.sand.add(p); }
  // triangle gussets Leo taped onto things: the shop vac and the robot
  R.gussets = [];
  for (const [x, y, z, ry] of [[0.42, 0.42, -0.25, 0], [1.0, 0.25, 0.0, -0.5], [-1.05, 0.95, -0.55, 0]]) { const m = new THREE.Mesh(new THREE.ShapeGeometry(tri), toon('#f2c94c', { side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(1.4); m.visible = false; scene.add(m); R.gussets.push(m); }
  return R;
}
function setFrame(R, phi, diag) {
  const P = corners(phi);
  [[0, 1], [1, 2], [2, 3], [3, 0]].forEach(([a, b], i) => tubeBetween(R.bars[i], P[a], P[b]));
  P.forEach((p, i) => R.bolts[i].position.set(p.x, p.y, p.z + 0.02));
  R.diag.visible = diag > 0.01;
  if (R.diag.visible) { const a = P[0].clone(), b = a.clone().lerp(P[2], diag); tubeBetween(R.diag, a, b); R.diag.position.z = FZ + 0.028; }
  return P;
}

// ---------------- blueprint: square vs triangle, compass arcs, montage of trusses ----------------
const BAR = 1.4;
function bpBar(scene, col = '#f08a24') { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.09, 0.08), toon(col)); scene.add(m); return m; }
function bpPin(scene) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 18), toon('#ffffff')); m.rotation.x = Math.PI / 2; scene.add(m); return m; }
function buildBlueprint(scene) {
  const R = {}; const bx = LOC.gears;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y*0.5+0.5; gl_FragColor = vec4(mix(vec3(0.03,0.05,0.16), vec3(0.09,0.16,0.4), h),1.0);} ',
  }));
  dome.position.set(bx + 4, 0, 0); scene.add(dome);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#0f1f4a'; g.fillRect(0, 0, w, h); for (let x = 0; x <= w; x += 32) { g.strokeStyle = x % 128 ? 'rgba(110,180,255,0.14)' : 'rgba(120,200,255,0.35)'; g.lineWidth = x % 128 ? 1 : 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 32) { g.strokeStyle = y % 128 ? 'rgba(110,180,255,0.14)' : 'rgba(120,200,255,0.35)'; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }) }));
  back.position.set(bx + 4, 2.5, -1.2); scene.add(back);
  R.sq = [0, 1, 2, 3].map(() => bpBar(scene)); R.sqPins = [0, 1, 2, 3].map(() => bpPin(scene));
  R.tr = [0, 1, 2].map(() => bpBar(scene, '#3fb8c8')); R.trPins = [0, 1, 2].map(() => bpPin(scene));
  const lab = (txt, w, x, y, col = '#f2c94c') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.15), new THREE.MeshBasicMaterial({ map: textTex(1024, 154, null, [[txt, 77, 96, col]]), transparent: true, depthWrite: false })); m.position.set(x, y, 0.15); scene.add(m); return m; };
  R.lenLabs = [0, 1, 2, 3].map(() => lab('60 cm', 1.1, 0, 0));
  R.angLab = lab('90°', 1.0, 0, 0, '#ffffff');
  R.push = new THREE.Mesh(new THREE.ShapeGeometry((() => { const s2 = new THREE.Shape(); s2.moveTo(0, -0.06); s2.lineTo(0.5, -0.06); s2.lineTo(0.5, -0.14); s2.lineTo(0.75, 0); s2.lineTo(0.5, 0.14); s2.lineTo(0.5, 0.06); s2.lineTo(0, 0.06); s2.closePath(); return s2; })()), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.05, 0.95), side: THREE.DoubleSide }));
  scene.add(R.push);
  R.noLab = lab('NO CHANGE', 2.0, TRI.x + BAR / 2, TRI.y - 0.45, '#9fe8ff');
  // compass arcs: from the two base pins with the two side lengths; they cross at one point only
  R.arcs = [0, 1].map((i) => { const m = new THREE.Mesh(new THREE.RingGeometry(BAR - 0.015, BAR + 0.015, 96, 1, 0, 0.001), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.0, 0.3), side: THREE.DoubleSide })); m.position.set(TRI.x + i * BAR, TRI.y, 0.12); scene.add(m); return m; });
  R.onlyLab = lab('ONLY ONE SHAPE', 2.4, TRI.x + BAR / 2, TRI.y - 0.45, '#f2c94c');
  // montage: Warren truss bridge, crane, robot frame with gussets
  const bar = (a, b, col, wd = 0.07) => { const m = new THREE.Mesh(new THREE.BoxGeometry(a.distanceTo(b), wd, wd), toon(col)); m.position.copy(a).add(b).multiplyScalar(0.5); m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x); scene.add(m); return m; };
  const bridge = [], bx0 = bx + 2.6, by = 0.9;
  for (let i = 0; i < 6; i++) { const x = bx0 + i * 0.4; bridge.push(bar(V(x, by, 0), V(x + 0.4, by, 0), '#f08a24'), bar(V(x, by, 0), V(x + 0.2, by + 0.35, 0), '#f08a24'), bar(V(x + 0.2, by + 0.35, 0), V(x + 0.4, by, 0), '#f08a24')); if (i < 5) bridge.push(bar(V(x + 0.2, by + 0.35, 0), V(x + 0.6, by + 0.35, 0), '#f08a24')); }
  const crane = [], cx = bx + 6.4;
  for (let i = 0; i < 6; i++) { const y = 0.2 + i * 0.4; crane.push(bar(V(cx, y, 0), V(cx, y + 0.4, 0), '#f2c94c', 0.06), bar(V(cx + 0.35, y, 0), V(cx + 0.35, y + 0.4, 0), '#f2c94c', 0.06), bar(V(cx, y, 0), V(cx + 0.35, y + 0.4, 0), '#f2c94c', 0.05), bar(V(cx, y + 0.4, 0), V(cx + 0.35, y + 0.4, 0), '#f2c94c', 0.05)); }
  for (let i = 0; i < 5; i++) { const x = cx + 0.35 + i * 0.35; crane.push(bar(V(x, 2.6, 0), V(x + 0.35, 2.6, 0), '#f2c94c', 0.05), bar(V(x, 2.2, 0), V(x + 0.35, 2.2 + 0.4 * (1 - (i + 1) / 5), 0), '#f2c94c', 0.05)); }
  const robot = [], rx = bx + 9.0;
  for (const [a, b] of [[[0, 0.5], [1, 0.5]], [[0, 1.2], [1, 1.2]], [[0, 0.5], [0, 1.2]], [[1, 0.5], [1, 1.2]], [[0, 0.5], [0.5, 1.2]], [[0.5, 1.2], [1, 0.5]]]) robot.push(bar(V(rx + a[0], a[1], 0), V(rx + b[0], b[1], 0), '#3fb8c8', 0.06));
  R.mont = [bridge, crane, robot];
  R.montLabs = [lab('BRIDGES', 1.8, bx0 + 1.2, 1.75), lab('CRANES', 1.6, cx + 0.9, 3.05), lab('ROBOT FRAMES', 2.2, rx + 0.5, 1.75)];
  return R;
}
function placeBar(m, a, b) { m.scale.set(a.distanceTo(b), 1, 1); m.position.copy(a).add(b).multiplyScalar(0.5); m.rotation.set(0, 0, Math.atan2(b.y - a.y, b.x - a.x)); }


// ---------------- demo ball screw on the bench (1605: 16 mm, 5 mm per turn) ----------------
function threadTex() {
  const t = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#c9ced8'; g.fillRect(0, 0, w, h); g.fillStyle = '#5a606c'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h * 0.45); g.lineTo(w, h * 0.75); g.lineTo(0, h * 0.3); g.closePath(); g.fill(); g.beginPath(); g.moveTo(0, h * 0.7); g.lineTo(w * 0.6, h); g.lineTo(0, h); g.closePath(); g.fill(); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function rulerTex() {
  return canvasTex(1024, 96, (g, w, h) => { g.fillStyle = '#f2e6c4'; g.fillRect(0, 0, w, h); g.fillStyle = '#1e2026'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
    for (let mm = 0; mm <= 160; mm++) { const x = 32 + mm * 6; const L = mm % 10 === 0 ? 44 : mm % 5 === 0 ? 30 : 16; g.fillRect(x - 1, 0, 2, L); if (mm % 10 === 0) g.fillText(String(mm), x, 76); } });
}
function buildDemo(scene) {
  const R = {}; const dark = toon('#2b2d34'), alu = paintMat({ map: brushedTex('#c2c7cf') });
  const mid = (DX0 + DX1) / 2, len = DX1 - DX0;
  box(scene, len + 0.12, 0.015, 0.13, mid, 0.7875, DZ, alu, 0);
  for (const x of [DX0 - 0.015, DX1 + 0.015]) box(scene, 0.035, 0.075, 0.06, x, 0.83, DZ, dark, 0);
  box(scene, len, 0.012, 0.016, mid, 0.805, DZ - 0.04, toon('#9aa0aa'), 0);                         // guide rail
  const screw = new THREE.Group(); screw.position.set(mid, DY, DZ); screw.rotation.z = Math.PI / 2; scene.add(screw);
  const tex = threadTex(); tex.repeat.set(3, len / LEAD / 3);
  R.shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, len + 0.05, 20), new THREE.MeshToonMaterial({ map: tex })); screw.add(R.shaft);
  // handwheel with a white mark (shows exactly one turn)
  R.wheel = new THREE.Group(); R.wheel.position.set(DX0 - 0.05, DY, DZ); scene.add(R.wheel);
  const wd = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 32), toon('#c8323a')); wd.rotation.z = Math.PI / 2; R.wheel.add(wd);
  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.03, 0.01), toon('#ffffff')); mark.position.set(-0.007, 0.03, 0); R.wheel.add(mark);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 10), dark); knob.rotation.z = Math.PI / 2; knob.position.set(-0.02, -0.03, 0); R.wheel.add(knob);
  // nut + flange + return tube + carriage to the rail + pointer
  R.nut = new THREE.Group(); scene.add(R.nut);
  const nb = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.042, 24), toon('#3a3e48')); nb.rotation.z = Math.PI / 2; R.nut.add(nb);
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.008, 24), toon('#3a3e48')); fl.rotation.z = Math.PI / 2; fl.position.x = 0.025; R.nut.add(fl);
  const rt = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.018, 0.012, 0.01), V(-0.01, 0.026, 0.012), V(0.01, 0.026, 0.012), V(0.018, 0.012, 0.01)]), 12, 0.004, 8, false), toon('#c9ced8')); R.nut.add(rt);
  box(scene, 0.03, 0.034, 0.02, 0, -0.03, -0.035, dark, 0, R.nut);
  const ptr = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.016, 3), toon('#f08a24')); ptr.rotation.x = Math.PI; ptr.position.set(0, -0.045, 0.05); R.nut.add(ptr);
  const ruler = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.03), new THREE.MeshBasicMaterial({ map: rulerTex() })); ruler.rotation.x = -Math.PI / 2; ruler.position.set(mid, 0.7955, DZ + 0.05); scene.add(ruler);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.025), new THREE.MeshBasicMaterial({ map: textTex(1024, 160, '#f08a24', [['BALL SCREW 1605  •  5 mm / TURN', 80, 64, '#ffffff']]) })); lab.rotation.x = -Math.PI / 2; lab.position.set(mid, 0.7955, DZ - 0.05); scene.add(lab);
  const pa = new THREE.Mesh(new THREE.ShapeGeometry((() => { const q = new THREE.Shape(); q.moveTo(0, -0.004); q.lineTo(0.03, -0.004); q.lineTo(0.03, -0.01); q.lineTo(0.048, 0); q.lineTo(0.03, 0.01); q.lineTo(0.03, 0.004); q.lineTo(0, 0.004); q.closePath(); return q; })()), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.1, 1.0), side: THREE.DoubleSide }));
  scene.add(pa); R.pushArrow = pa;
  R.turnLab = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.022), new THREE.MeshBasicMaterial({ map: textTex(1024, 240, null, [['1 TURN = 5 mm', 120, 150, '#f2c94c']]), transparent: true, depthWrite: false })); R.turnLab.position.set(DX0 + 0.05, DY + 0.05, DZ + 0.02); scene.add(R.turnLab);
  return R;
}

// ---------------- blueprint cutaways: lead screw (sliding) vs ball screw (rolling, recirculating) ----------------
function helixPts(c, r, x0, x1, pitch, n = 400, phase = 0) { const pts = []; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, a = phase + (x - x0) / pitch * Math.PI * 2; pts.push(V(c.x + x, c.y + r * Math.cos(a), c.z + r * Math.sin(a))); } return pts; }
function ballTex() { return canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#d9dee6'; g.fillRect(0, 0, w, h); g.fillStyle = '#5a606c'; g.fillRect(0, h * 0.42, w, h * 0.16); }); }
function buildScrewBP(scene) {
  const R = {}; const bx = LOC.gears;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y*0.5+0.5; gl_FragColor = vec4(mix(vec3(0.03,0.05,0.16), vec3(0.09,0.16,0.4), h),1.0);} ',
  }));
  dome.position.set(bx, 0, 0); scene.add(dome);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#0f1f4a'; g.fillRect(0, 0, w, h); for (let x = 0; x <= w; x += 32) { g.strokeStyle = x % 128 ? 'rgba(110,180,255,0.14)' : 'rgba(120,200,255,0.35)'; g.lineWidth = x % 128 ? 1 : 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 32) { g.strokeStyle = y % 128 ? 'rgba(110,180,255,0.14)' : 'rgba(120,200,255,0.35)'; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }) }));
  back.position.set(bx, 2.5, -1.5); scene.add(back);
  const lab = (txt, w, x, y, col = '#f2c94c') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.15), new THREE.MeshBasicMaterial({ map: textTex(1024, 154, null, [[txt, 77, 96, col]]), transparent: true, depthWrite: false })); m.position.set(x, y, 0.8); scene.add(m); return m; };
  const mkScrew = (c, groove) => { const g = new THREE.Group(); g.position.copy(c); scene.add(g);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 3.2, 40), toon('#b9c2d0')); sh.rotation.z = Math.PI / 2; g.add(sh);
    const hx = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts(V(0, 0, 0), 0.43, -1.6, 1.6, 0.42, 500)), 900, groove ? 0.075 : 0.05, 8, false), toon(groove ? '#5a6474' : '#e6ebf2')); g.add(hx);
    return g; };
  // lead screw + half nut (back half) with the rubbing band glowing
  R.ls = mkScrew(LS, false);
  const nutMat = new THREE.MeshToonMaterial({ color: '#f08a24', side: THREE.DoubleSide });
  const ln = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.3, 40, 1, true, Math.PI, Math.PI), nutMat); ln.rotation.z = Math.PI / 2; ln.position.copy(LS); scene.add(ln);
  R.heat = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts(LS, 0.47, -0.62, 0.62, 0.42, 200, Math.PI * 0.5)), 300, 0.05, 6, false), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.45, 0.1) })); scene.add(R.heat);
  R.sparks = []; for (let i = 0; i < 14; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color: new THREE.Color(2.2, 1.2, 0.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sp.visible = false; scene.add(sp); R.sparks.push(sp); }
  R.lsLab = lab('SLIDING', 1.6, LS.x, LS.y + 1.05, '#ffb070');
  // ball screw + back-half nut + balls on a closed loop (helix inside the nut + return tube over the top)
  R.bs = mkScrew(BS, true);
  const bn = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 1.3, 40, 1, true, Math.PI, Math.PI), new THREE.MeshToonMaterial({ color: '#3fb8c8', side: THREE.DoubleSide })); bn.rotation.z = Math.PI / 2; bn.position.copy(BS); scene.add(bn);
  const loop = helixPts(BS, 0.52, -0.6, 0.6, 0.42, 160, Math.PI * 0.5);
  const e = loop[loop.length - 1], s0 = loop[0];
  [V(e.x + 0.12, e.y + 0.35, e.z + 0.4), V(e.x - 0.1, BS.y + 1.05, BS.z + 0.65), V(BS.x, BS.y + 1.15, BS.z + 0.7), V(s0.x + 0.1, BS.y + 1.05, BS.z + 0.65), V(s0.x - 0.12, s0.y + 0.35, s0.z + 0.4)].forEach((p) => loop.push(p));
  R.loop = new THREE.CatmullRomCurve3(loop, true);
  const retPts = loop.slice(160); R.ret = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([loop[159], ...retPts, loop[0]]), 60, 0.14, 12, false), new THREE.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })); scene.add(R.ret);
  const bm = new THREE.MeshToonMaterial({ map: ballTex() });
  R.balls = []; for (let i = 0; i < 26; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 10), bm); scene.add(b); R.balls.push(b); }
  R.bsLab = lab('ROLLING', 1.6, BS.x, BS.y + 1.55, '#9fe8ff');
  R.retLab = lab('RETURN TUBE', 2.0, BS.x + 1.4, BS.y + 1.35, '#9fe8ff');
  // efficiency gauges
  const gauge = (x, y, col, txt) => { const c = document.createElement('canvas'); c.width = 768; c.height = 200; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.52), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.position.set(x, y, 0.8); scene.add(m); return { c, g: c.getContext('2d'), t, m, col, txt, last: -1 }; };
  R.gL = gauge(998.75, 3.55, '#e85a3a', 'LEAD SCREW'); R.gB = gauge(1000.85, 3.55, '#4cc070', 'BALL SCREW');
  return R;
}
function drawGauge(G, v, label) {
  const k = Math.round(v * 100); if (G.last === k) return; G.last = k; const g = G.g;
  g.clearRect(0, 0, 768, 200); g.fillStyle = 'rgba(8,16,40,0.75)'; g.strokeStyle = 'rgba(160,210,255,0.8)'; g.lineWidth = 6; g.beginPath(); g.roundRect(6, 6, 756, 188, 22); g.fill(); g.stroke();
  g.fillStyle = '#ffffff'; g.font = 'bold 54px sans-serif'; g.textAlign = 'left'; g.fillText(G.txt, 32, 70);
  g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(32, 110, 560, 50); g.fillStyle = G.col; g.fillRect(32, 110, 560 * v, 50);
  g.fillStyle = '#f2c94c'; g.textAlign = 'right'; g.fillText(label.replace('%', String(k)), 736, 152); G.t.needsUpdate = true;
}


// ---------------- floor run: start line, 2 m line, robot with exposed motor, Leo's tape measure ----------------
function floorLabel(txt, w, x, z, col = '#1e2026', bg = '#f2e6c4') { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.3), new THREE.MeshBasicMaterial({ map: textTex(512, 154, bg, [[txt, 77, 96, col]]) })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.004, z); return m; }
function buildRun(scene) {
  const R = {};
  for (const [x, t] of [[RX0, 'START'], [RX1, '2 m']]) { const tp = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.9), new THREE.MeshBasicMaterial({ color: '#f4f1ea' })); tp.rotation.x = -Math.PI / 2; tp.position.set(x, 0.003, RZ); scene.add(tp); scene.add(floorLabel(t, 0.26, x, RZ + 0.55)); }
  // robot (mecanum chassis from the first video), turned to drive along +x; wheels exposed for spinning
  const r = new THREE.Group(); scene.add(r); R.robot = r;
  const body = new THREE.Group(); body.rotation.y = -Math.PI / 2; r.add(body);
  const alu = toon('#b9bec8'), orange = toon('#f08a24');
  box(scene, 0.36, 0.012, 0.42, 0, 0.075, 0, alu, 0, body);
  for (const sx of [-1, 1]) box(scene, 0.03, 0.05, 0.46, sx * 0.17, 0.065, 0, orange, 0, body);
  box(scene, 0.13, 0.03, 0.1, -0.07, 0.1, 0.13, toon('#3a7a4a'), 0, body); box(scene, 0.1, 0.05, 0.07, 0.08, 0.105, 0.14, toon('#2b2d34'), 0, body);
  R.wheels = [[-0.215, -0.19, 1], [0.215, -0.19, -1], [-0.215, 0.19, -1], [0.215, 0.19, 1]].map(([wx, wz, h]) => { const w = mecWheel(WR, 0.04, h); w.position.set(wx, WR, wz); body.add(w); return w; });
  // the hero motor + gearbox driving the front-right wheel (inside the rail), with a little "42 TICKS / TURN" tag
  R.motor = new THREE.Group(); R.motor.position.set(0.12, 0.075, -0.15); body.add(R.motor);
  const mb = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.058, 24), toon('#2b2d34')); mb.rotation.z = Math.PI / 2; R.motor.add(mb);
  const gb = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.05, 24), toon('#f08a24')); gb.rotation.z = Math.PI / 2; gb.position.x = 0.054; R.motor.add(gb);
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.016), new THREE.MeshBasicMaterial({ map: textTex(512, 160, '#2b2d34', [['42 TICKS/TURN', 80, 70, '#f2c94c']]) })); tag.rotation.x = -Math.PI / 2; tag.position.set(0, 0.031, 0); R.motor.add(tag);
  // big distance readout on the robot's driver station screen (a laptop on a cart near the 2 m line)
  box(scene, 0.4, 0.6, 0.3, RX1 + 0.55, 0.3, RZ - 0.55, toon('#3a3e48'), 0);
  box(scene, 0.3, 0.015, 0.2, RX1 + 0.55, 0.61, RZ - 0.55, toon('#55586a'), 0);
  const scr = document.createElement('canvas'); scr.width = 512; scr.height = 340; R.scrCtx = scr.getContext('2d'); R.scrTex = new THREE.CanvasTexture(scr); R.scrTex.colorSpace = THREE.SRGBColorSpace;
  const lid = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshBasicMaterial({ map: R.scrTex, color: new THREE.Color(1.1, 1.1, 1.1) })); lid.position.set(RX1 + 0.55, 0.72, RZ - 0.66); lid.rotation.x = -0.25; scene.add(lid); R.last = '';
  // Leo's tape measure: yellow case + tape strip unrolling along the floor
  R.tapeCase = new THREE.Group(); scene.add(R.tapeCase);
  box(scene, 0.07, 0.07, 0.035, 0, 0, 0, toon('#f2c94c'), 0, R.tapeCase); box(scene, 0.02, 0.02, 0.036, -0.02, -0.02, 0, toon('#2b2d34'), 0, R.tapeCase);
  const tt = canvasTex(1024, 32, (g, w, h) => { g.fillStyle = '#f2c94c'; g.fillRect(0, 0, w, h); g.fillStyle = '#1e2026'; for (let i = 0; i <= 100; i++) { const x = i * w / 100; g.fillRect(x, 0, 2, i % 10 ? 10 : 22); } });
  R.tape = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.03), new THREE.MeshBasicMaterial({ map: tt })); R.tape.rotation.x = -Math.PI / 2; scene.add(R.tape);
  return R;
}
function robotAt(f) { // x position: drives start -> 2 m in shot 1 (eases to a stop), replays the last stretch in shot 10
  if (f >= CUT[9] && f < CUT[10]) return RX1 - 0.25 + 0.25 * smooth(CUT[9] + 4, W(10, 'stops') + 8, f) - 0.0;
  return RX0 + (RX1 - RX0) * smooth(8, 100, f);
}

// ---------------- encoder blueprint: motor cutaway with magnets + hall sensors, tick scope, counters, wheel math ----------------
function buildEncoderBP(scene) {
  const R = {}; const bx = LOC.gears;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y*0.5+0.5; gl_FragColor = vec4(mix(vec3(0.03,0.05,0.16), vec3(0.09,0.16,0.4), h),1.0);} ',
  }));
  dome.position.set(bx, 0, 0); scene.add(dome);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#0f1f4a'; g.fillRect(0, 0, w, h); for (let x = 0; x <= w; x += 32) { g.strokeStyle = x % 128 ? 'rgba(110,180,255,0.14)' : 'rgba(120,200,255,0.35)'; g.lineWidth = x % 128 ? 1 : 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 32) { g.strokeStyle = y % 128 ? 'rgba(110,180,255,0.14)' : 'rgba(120,200,255,0.35)'; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }) }));
  back.position.set(bx, 2.5, -1.5); scene.add(back);
  // motor cutaway, seen end-on: grey can (back half), rotor with 14 alternating magnets, 3 hall sensors, a white index mark
  const can = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.5, 48, 1, true), new THREE.MeshToonMaterial({ color: '#55586a', side: THREE.DoubleSide })); can.rotation.x = Math.PI / 2; can.position.set(MOT.x, MOT.y, -0.3); scene.add(can);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.0, 1.15, 48), toon('#2b2d34')); ring.position.set(MOT.x, MOT.y, -0.55); scene.add(ring);
  R.rotor = new THREE.Group(); R.rotor.position.copy(MOT); scene.add(R.rotor);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 40), toon('#9aa0aa')); core.rotation.x = Math.PI / 2; R.rotor.add(core);
  for (let i = 0; i < 14; i++) { const a0 = i / 14 * Math.PI * 2, m = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.82, 8, 1, a0 + 0.02, Math.PI * 2 / 14 - 0.04), new THREE.MeshToonMaterial({ color: i % 2 ? '#e0405a' : '#3f8fd8', side: THREE.DoubleSide })); m.position.z = 0.21; R.rotor.add(m); }
  const mk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.02), toon('#ffffff')); mk.position.set(0, 0.4, 0.22); R.rotor.add(mk);
  R.halls = [0, 1, 2].map((i) => { const a = Math.PI / 2 + (i - 1) * 0.42, g = new THREE.Group(); g.position.set(MOT.x + Math.cos(a) * 0.98, MOT.y + Math.sin(a) * 0.98, 0.25); g.rotation.z = a - Math.PI / 2; scene.add(g);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.06), toon('#1e2026')); g.add(b); const led = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), new THREE.MeshBasicMaterial({ color: '#331100' })); led.position.set(0, 0.0, 0.035); g.add(led); g.userData.led = led; return g; });
  const lab = (txt, w, x, y, col = '#f2c94c') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.075), new THREE.MeshBasicMaterial({ map: textTex(2048, 154, null, [[txt, 77, 96, col]]), transparent: true, depthWrite: false })); m.position.set(x, y, 0.6); scene.add(m); return m; };
  R.encLab = lab('ENCODER', 3.6, MOT.x, MOT.y + 1.45, '#f2c94c');
  R.magLab = lab('MAGNETS  →  SENSORS', 3.6, MOT.x, MOT.y - 1.4, '#9fe8ff');
  // tick scope + counters (canvas panels)
  const panel = (w, h, x, y, cw = 768, ch = 240) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.position.set(x, y, 0.6); scene.add(m); return { c, g: c.getContext('2d'), t, m, last: '' }; };
  R.scope = panel(1.6, 0.5, MOT.x + 1.85, MOT.y + 0.6); R.count = panel(1.6, 0.5, MOT.x + 1.85, MOT.y - 0.1);
  R.math = panel(3.0, 0.56, MOT.x + 0.9, MOT.y - 1.55, 1280, 240);
  // gearbox + wheel rolling on a line, with the distance unrolling behind it (shot 9)
  R.wheelG = new THREE.Group(); scene.add(R.wheelG);
  const wd = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.25, 40), toon('#2b2d34')); wd.rotation.x = Math.PI / 2; R.wheelG.add(wd);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.27, 24), toon('#c9ced8')); hub.rotation.x = Math.PI / 2; R.wheelG.add(hub);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.28), toon('#f08a24')); spoke.position.y = 0.25; R.wheelG.add(spoke);
  const ground = new THREE.Mesh(new THREE.BoxGeometry(7, 0.04, 0.6), toon('#3a4a7a')); ground.position.set(WHL.x + 0.5, WHL.y - 0.62, 0); scene.add(ground); R.ground = ground;
  R.trail = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.26), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.85, 0.2) })); scene.add(R.trail);
  R.wLab = lab('30 cm AROUND', 3.4, WHL.x - 1.1, WHL.y + 0.95, '#9fe8ff');
  return R;
}
function drawPanel(P, key, lines) {
  if (P.last === key) return; P.last = key; const g = P.g, W2 = P.c.width, H = P.c.height;
  g.clearRect(0, 0, W2, H); g.fillStyle = 'rgba(8,16,40,0.78)'; g.strokeStyle = 'rgba(160,210,255,0.8)'; g.lineWidth = 6; g.beginPath(); g.roundRect(6, 6, W2 - 12, H - 12, 22); g.fill(); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach(([t, y, sz, c]) => { g.font = `bold ${sz}px sans-serif`; g.fillStyle = c || '#f2c94c'; g.fillText(t, W2 / 2, y); });
  P.t.needsUpdate = true;
}
function drawScope(P, f, rate) {
  const g = P.g, W2 = P.c.width, H = P.c.height; g.clearRect(0, 0, W2, H);
  g.fillStyle = 'rgba(8,16,40,0.78)'; g.strokeStyle = 'rgba(160,210,255,0.8)'; g.lineWidth = 6; g.beginPath(); g.roundRect(6, 6, W2 - 12, H - 12, 22); g.fill(); g.stroke();
  g.strokeStyle = '#4cff9a'; g.lineWidth = 6; g.beginPath();
  for (let x = 30; x < W2 - 30; x += 2) { const ph = ((x / 34) - f * rate) % 2; const hi = (ph + 2) % 2 < 1; const y = hi ? 70 : 170; if (x === 30) g.moveTo(x, y); else g.lineTo(x, y); }
  g.stroke(); g.fillStyle = '#9fe8ff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'left'; g.fillText('TICKS', 34, 46); P.t.needsUpdate = true;
}

// ======================================================================
export function buildWorld() {
  const scene = new THREE.Scene();
  const W0 = { scene, cards: {}, devices: {}, puffs: [] };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, fog: false, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
    fragmentShader: 'varying vec3 vP; void main(){ float h = clamp(vP.y,0.0,1.0); vec3 c = mix(vec3(0.95,0.8,0.68), vec3(0.42,0.52,0.8), pow(h,0.5)); gl_FragColor = vec4(c,1.0);} ',
  }));
  sky.renderOrder = -10; scene.add(sky);
  W0.hemi = new THREE.HemisphereLight('#fff1dc', '#6a5060', 0.9); scene.add(W0.hemi);
  W0.key = new THREE.DirectionalLight('#ffe2b8', 1.6); W0.key.position.set(-4, 7, 5); scene.add(W0.key);

  // ================= WORKSHOP (x 0), same room as the bridging Short =================
  const ox = LOC.shop;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 4.2), paintMat({ map: rep(concreteHD({ base: '#9aa0a8', slab: 0, stains: 14 }), 3, 3) })); floor.rotation.x = -Math.PI / 2; floor.position.set(ox, 0, 1.1); scene.add(floor);
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 0.06), new THREE.MeshBasicMaterial({ color: '#e8c23a' })); stripe.rotation.x = -Math.PI / 2; stripe.position.set(ox, 0.002, 0.55); scene.add(stripe);
  const wm = paintMat({ map: wallTex() });
  box(scene, 4.8, 2.8, 0.2, ox, 1.4, -1.1, wm, 0); box(scene, 0.2, 2.8, 4.2, ox - 2.45, 1.4, 1.1, wm, 0); box(scene, 0.2, 2.8, 4.2, ox + 2.45, 1.4, 1.1, wm, 0);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 4.2), toon('#d9d4c8', { side: THREE.DoubleSide })); ceil.rotation.x = Math.PI / 2; ceil.position.set(ox, 2.8, 1.1); scene.add(ceil);
  for (const z of [-0.2, 1.4]) { box(scene, 1.3, 0.05, 0.22, ox, 2.76, z, toon('#e8e6e0'), 0); const tube = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.14), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.55), side: THREE.DoubleSide })); tube.rotation.x = Math.PI / 2; tube.position.set(ox, 2.73, z); scene.add(tube); }
  const peg = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), paintMat({ map: pegboardTex() })); peg.position.set(ox, 1.42, -0.995); scene.add(peg);
  const toolC = ['#c8323a', '#2f6fd0', '#3a3e48', '#f2c94c', '#3a7a4a'];
  for (let i = 0; i < 11; i++) { const x = ox - 1.05 + i * 0.21, ht = 0.14 + hash(i, 4) * 0.16; box(scene, 0.025, ht, 0.015, x, 1.62 - ht / 2, -0.985, toon(toolC[i % 5]), 0); box(scene, 0.07, 0.02, 0.015, x, 1.62 - ht, -0.985, toon('#8a8f9c'), 0); }
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.42), new THREE.MeshBasicMaterial({ map: textTex(1024, 288, '#d06f12', [['SHEEPS ROBOTICS', 112, 84, '#ffffff'], ['BUILD SPACE', 222, 60, '#ffffff', '600']], { border: '#ffffff', bw: 14 }), color: new THREE.Color(0.95, 0.95, 0.95) }));
  banner.position.set(ox - 0.25, 2.25, -0.99); banner.scale.setScalar(0.85); scene.add(banner);
  const shelfM = paintMat({ map: rep(woodTrimTex('#9a6a3a'), 2, 1) });
  box(scene, 1.6, 0.03, 0.22, ox + 1.4, 1.95, -0.9, shelfM, 0);
  const spoolCols = ['#3f8fd8', '#f08a24', '#e8e2d0', '#3a7a4a', '#c8323a', '#2b2d34', '#f2c94c'];
  for (let i = 0; i < 7; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.065, 24), toon(spoolCols[i])); sp.rotation.z = Math.PI / 2; sp.position.set(ox + 0.82 + i * 0.19, 2.065, -0.9); scene.add(sp); }
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.0), new THREE.MeshBasicMaterial({ map: skyTex(), color: new THREE.Color(1.12, 1.1, 1.08) })); win.position.set(ox - 2.34, 1.65, 0.3); win.rotation.y = Math.PI / 2; scene.add(win);
  const wood = paintMat({ map: rep(woodTrimTex('#b07a45'), 3, 1) });
  box(scene, 1.9, 0.05, 0.72, ox, 0.755, -0.55, wood, 0);
  for (const [x, z] of [[-0.9, -0.85], [0.9, -0.85], [-0.9, -0.25], [0.9, -0.25]]) box(scene, 0.05, 0.73, 0.05, ox + x, 0.365, z, toon('#3a3e48'), 0);
  // desk lamp aimed at the CNC
  box(scene, 0.12, 0.02, 0.12, ox + 0.62, 0.79, -0.82, toon('#2b2d34'), 0);
  const arm = box(scene, 0.015, 0.7, 0.015, ox + 0.56, 1.1, -0.66, toon('#2b2d34'), 0); arm.rotation.x = 0.4;
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.09, 18, 1, true), toon('#2f6a4a', { side: THREE.DoubleSide })); shade.position.set(ox + 0.44, 1.45, -0.44); shade.rotation.z = 0.5; scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.055, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.6, 1.15) })); bulb.position.set(ox + 0.425, 1.41, -0.44); bulb.rotation.set(Math.PI / 2, 0.5, 0); scene.add(bulb);
  // laptop showing the CAD part
  box(scene, 0.3, 0.015, 0.2, ox - 0.62, 0.79, -0.62, toon('#55586a'), 0);
  const lid = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshBasicMaterial({ map: textTex(512, 340, '#2a3442', [['BRACKET.STEP', 60, 40, '#7fd0ff'], ['120 x 46 x 6 mm', 150, 38, '#f2c94c'], ['2 x Ø12 holes', 220, 38, '#f2c94c']]), color: new THREE.Color(1.1, 1.1, 1.1) }));
  lid.position.set(ox - 0.62, 0.89, -0.72); lid.rotation.x = -0.25; scene.add(lid);
  // the CNC from the last Short stays on the bench (parked), with the shop dressing
  W0.cnc = buildCNC(scene);
  dressTools(scene);
  W0.cnc.xLab.visible = W0.cnc.yLab.visible = W0.cnc.zLab.visible = false; W0.cnc.xLab.scale.setScalar(0.001); W0.cnc.yLab.scale.setScalar(0.001); W0.cnc.zLab.scale.setScalar(0.001);
  W0.cnc.gantry.position.z = MZ - 0.06; W0.cnc.car.position.x = MX - 0.05; W0.cnc.zp.position.y = PT + 0.05;
  W0.robot = buildRobot(scene, ox + 1.15, 0.15, -0.5);
  W0.run = buildRun(scene);
  W0.cards.maya = card(0.95, 0.5); W0.cards.maya.mesh.position.set(ox + 0.05, 0, 0.1);
  W0.cards.leo = card(1.0, 0.6);
  W0.enc = buildEncoderBP(scene);
  Object.values(W0.cards).forEach((c) => { scene.add(c.mesh); scene.add(c.shadow); });
  installLights(W0);
  setupShadows(W0);
  return W0;
}

// ---------------- lights wrapper (rig + shadow fit + card rim), as in v2 ----------------
for (const k of Object.keys(LIGHTS)) LIGHTS[k].card = 0;
const CARD_RIM = { shop: ['#dfe8ff', 0.45, [-0.6, 0.5, -1]], gears: ['#6a8cff', 0.7, [0, 0.4, -1]] };
export function applyLight(w, loc) {
  rigLight(w, loc);
  const k = LIGHTS[loc] && LIGHTS[loc].key; if (k) fitShadow(w, loc, k.dir);
  if (CARD_RIM[loc]) setCardEnv(...CARD_RIM[loc]);
}

// bench-bracket tilt (shot 14) and the identical CAD pose (shot 15)
const TILT = 0.5, YAW = 0.3;
function tiltAt(f) { return smooth(CUT[13] + 8, CUT[14] - 6, f); }

// ---------------- per frame ----------------
export function updateWorld(w, f, cam, locName, cam2 = null) {
  const cams = cam2 ? [cam, cam2] : [cam];
  const C = w.cards; updateLights(w, f); applyLight(w, locName);
  const draw = (name, pose, pal) => { drawChar(C[name].ctx, 600, 1000, { light: cardLight(C[name], cam, w.scene), ...pose }, pal); C[name].tex.needsUpdate = true; };
  const near = (name, d = 5) => cams.some((c) => c.position.distanceTo(C[name].mesh.position) < d);

  // ---- robot run ----
  const Rn = w.run, x = robotAt(f); Rn.robot.position.set(x, 0, RZ);
  const ang = (x - RX0) / WR; Rn.wheels.forEach((wh) => { wh.rotation.x = -ang; });
  const dist = Math.max(0, f >= CUT[9] && f < CUT[10] ? x - RX0 : x - RX0);
  const key = (Math.round(dist * 100) / 100).toFixed(2);
  if (Rn.last !== key) { Rn.last = key; const g = Rn.scrCtx; g.fillStyle = '#13202e'; g.fillRect(0, 0, 512, 340); g.fillStyle = '#7fd0ff'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText('DISTANCE', 256, 90); g.fillStyle = '#f2c94c'; g.font = 'bold 110px sans-serif'; g.fillText(key + ' m', 256, 220); g.fillStyle = '#9aa0aa'; g.font = '32px sans-serif'; g.fillText('ticks ' + Math.round(dist / 0.3016 * 10 * 42), 256, 300); Rn.scrTex.needsUpdate = true; }
  // tape measure (shot 2 on): case at Leo's hand end (2 m line), strip from the start line
  const tapeOn = f >= CUT[1]; Rn.tape.visible = Rn.tapeCase.visible = tapeOn;
  const tl = 2.0 * smooth(CUT[1] + 6, CUT[1] + 40, f); Rn.tape.scale.set(Math.max(0.001, tl), 1, 1); Rn.tape.position.set(RX0 + tl / 2, 0.005, RZ + 0.3);
  Rn.tapeCase.position.set(RX0 + tl + 0.03, 0.035, RZ + 0.3);
  // ---- people ----
  C.leo.mesh.position.set(1.38, 0, 1.25); C.maya.mesh.position.set(-0.55, 0, 0.15);
  if (near('leo')) draw('leo', { armR: [-50, 120], armL: [40, 140], expr: f >= CUT[10] ? 'annoyed' : f >= CUT[1] ? 'frown' : 'calm', look: [-14, 12], seed: 61, bob: 0, blink: blinkAt(f, 61) }, PAL.leo);
  if (near('maya')) draw('maya', { armR: [-30, 45], armL: [40, 60], heldR: 'gamepad', expr: 'grin', look: [14, 6], seed: 60, bob: 0, blink: blinkAt(f, 60) }, PAL.maya);

  // ---- blueprint ----
  const E = w.enc;
  {
    // rotor: slow in shots 4-6, exactly one turn over "forty-two ticks", then fast
    const one0 = W(7, 'forty-two') - 4, one1 = W(7, 'turn') + 4;
    const turn = f < one0 ? (f - CUT[3]) * 0.006 : f < one1 ? (one0 - CUT[3]) * 0.006 + smooth(one0, one1, f) : (one0 - CUT[3]) * 0.006 + 1 + (f - one1) * 0.02;
    E.rotor.rotation.z = -turn * Math.PI * 2;
    const poles = turn * 14; E.halls.forEach((h, i) => { const on = Math.floor(poles + i * 0.33) % 2 === 0; h.userData.led.material.color.set(on ? '#ffd040' : '#331100'); });
    E.encLab.visible = f >= W(5, 'encoder') - 4 && f < CUT[6]; E.magLab.visible = f >= W(6, 'magnets') - 4 && f < CUT[6];
    E.scope.m.visible = f >= W(6, 'tick') - 6 && f < CUT[8]; if (E.scope.m.visible) drawScope(E.scope, f, f < one1 ? 0.06 : 0.2);
    const tickN = f < one0 ? 0 : Math.min(42, Math.floor(42 * smooth(one0, one1, f) + 1e-6));
    E.count.m.visible = f >= CUT[6] && f < CUT[8];
    if (E.count.m.visible) drawPanel(E.count, 't' + tickN + (f >= one1), [['TICKS: ' + tickN, 85, 72], [f >= one1 ? '1 TURN' : '', 175, 56, '#9fe8ff']]);
    const m8 = f >= W(8, 'divide') - 4 && f < CUT[9];
    E.math.m.visible = m8 || f >= CUT[8];
    if (f >= CUT[8]) drawPanel(E.math, 'm9' + (f >= W(9, 'robot') ? 2 : f >= W(9, 'wheel') ? 1 : 0), [['2785 ÷ 42 = 66.3 MOTOR TURNS', 70, 62, '#ffffff'], [f >= W(9, 'wheel') ? '÷ 10 = 6.63 WHEEL TURNS' + (f >= W(9, 'robot') ? '  × 30.2 cm = 2.00 m' : '') : '', 165, 56]]);
    else if (m8) drawPanel(E.math, 'm8', [['TICKS ÷ 42 = MOTOR TURNS', 120, 78]]);
    // wheel rolls along the line, leaving its distance behind (shot 9)
    const roll = smooth(W(9, 'wheel') - 6, W(9, 'rolled') + 10, f), wx = WHL.x - 1.8 + 3.4 * roll;
    const s9 = f >= CUT[8] - 4; E.wheelG.visible = E.ground.visible = s9; if (f >= CUT[8]) E.math.m.position.set(1002.0, 2.75, 0.6); else E.math.m.position.set(MOT.x + 0.9, MOT.y - 1.55, 0.6);
    E.wheelG.position.set(wx, WHL.y, 0.1); E.wheelG.rotation.z = -(wx - (WHL.x - 1.8)) / 0.6;
    E.trail.visible = roll > 0.01; E.trail.scale.set(Math.max(0.001, 3.4 * roll), 1, 1); E.trail.position.set(WHL.x - 1.8 + 1.7 * roll, WHL.y - 0.58, 0.1);
    E.wLab.visible = f >= W(9, 'around') - 4 && f < CUT[9];
  }

  // ---- card facing + ground pools ----
  Object.values(C).forEach((c) => {
    const m = c.mesh; const cc = cams.length > 1 && cams[1].position.distanceTo(m.position) < cams[0].position.distanceTo(m.position) ? cams[1] : cams[0];
    const yaw = Math.atan2(cc.position.x - m.position.x, cc.position.z - m.position.z);
    m.rotation.y = Math.max(-c.yawMax, Math.min(c.yawMax, yaw)); c.shadow.position.set(m.position.x + 0.04, 0.012, m.position.z + 0.04); c.shadow.visible = m.visible && m.position.y < 0.05;
  });
}
