// House-style 2D character v2, drawn on a 600x1000 canvas each frame.
// Construction (numbers from references/reports/characters.md, our own cast and designs):
//  - head: superellipse "bean" (H/W ~0.94, slightly pointed crown n 1.8, fuller jaw n 2.3, chin taper -0.11,
//    7 % bulge toward the facing side, seeded tilt +-2.5 deg), NOT a circle; adult total height ~3.1 head-heights
//  - thick-thin plum ink: w = w0 (1 + 0.45 cos(theta - thick)), heaviest bottom-right (away from the upper-left key light)
//  - painted light: soft radial crescent on heads (shadow x[0.93,0.83,0.86]), broad linear gradient on torsos
//    (lit -> shirtB -> deep cool shadow), a thin cool rim on the shadow edge, head + hair cast shadows
//  - hair follows the skull (no zigzag), shaded, with a sheen; features 0.27-0.30 W apart, lidded eyes with a gradient
//  - tapered ink limbs (0.05 W), ink-dot hands, small outward shoes
// Anchors kept from v1 (props in world.js are attached through cardPoint):
//   shoulders (228,470) / (372,470); hand = shoulder + pose.armL / pose.armR; sit hips (265,640) / (335,640);
//   head centre (300 + 4*facing, 270); torso bottom 662. Pipe moved with the new mouth: use pipeAnchor(pose, pal).
export const INK = '#351f22';
const SHIRT = '#f4efe6';
const MOUTH = '#5a2430';
const TONGUE = '#e06a7a';
const DEF_LIGHT = -125 * Math.PI / 180; // canvas angle the key light comes FROM (upper left)

const rad = (d) => d * Math.PI / 180;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rnd = (seed, k) => { const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const hx2 = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const A = hx2(a), B = hx2(b); return toHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
export const mul = (c, m) => { const A = hx2(c); return toHex(A[0] * m[0], A[1] * m[1], A[2] * m[2]); };
const rgba = (c, a) => { const A = hx2(c); return `rgba(${A[0]},${A[1]},${A[2]},${a})`; };
const SH_SKIN = [0.93, 0.83, 0.86];   // skin crescent: warm-lavender, ~0.86 luma ratio
const SH_HAIR = [0.66, 0.64, 0.74];
const SH_CLOTH = [0.62, 0.64, 0.76];  // torso far side ~0.6 of the lit side, cool

// ---------------- cast styles (our designs) ----------------
// a = head half-width (design units). ta = torso half-width. hair/coat select the construction below.
const STYLES = {
  muzzey: { a: 146, ta: 98, hair: 'bald', coat: 'suit', pens: true, old: true },
  wiley: { a: 142, ta: 94, hair: 'swoop', coat: 'tweed', square: true },
  bossA: { a: 150, ta: 108, hair: 'slick', coat: 'suit', stout: true },
  bossB: { a: 146, ta: 100, hair: 'brush', coat: 'suit', moustache: true, old: true },
  band: { a: 140, ta: 92, hair: 'mop', coat: 'band' },
  crowd: { a: 140, ta: 94, hair: 'mop', coat: 'shirt' },
  kid: { a: 152, ta: 86, hair: 'kid', coat: 'shirt', kid: true },
  maya: { a: 142, ta: 88, hair: 'mop', coat: 'shirt', ponytail: true },
  leo: { a: 144, ta: 90, hair: 'swoop', coat: 'shirt' },
  bengt: { a: 146, ta: 98, hair: 'brush', coat: 'tweed', old: true },
};
const BYSEED = { 4: 'muzzey', 6: 'wiley', 10: 'bossA', 11: 'bossB', 50: 'kid', 60: 'maya', 61: 'leo', 62: 'bengt' };
function styleOf(pose, pal) {
  const seed = pose.seed || 1;
  const key = pal.style || BYSEED[seed] || (pal.hat === 'shako' ? 'band' : 'crowd');
  const s = { ...(STYLES[key] || STYLES.crowd), key };
  if (key === 'crowd') { s.hair = ['mop', 'swoop', 'slick', 'brush', 'mop'][seed % 5]; s.coat = seed % 2 ? 'suit' : 'shirt'; s.a = 136 + 8 * rnd(seed, 30); }
  if (key === 'band') s.a = 136 + 8 * rnd(seed, 30);
  return s;
}

// head geometry shared by drawChar and pipeAnchor
function geom(pose, pal) {
  const seed = pose.seed || 1, S = styleOf(pose, pal), lk = pose.look || [0, 0];
  const facing = clamp((lk[0] || 0) / 10, -1, 1);
  const a = S.a, side0 = rnd(seed, 6) < 0.5 ? -1 : 1;
  const H = {
    a, b: a * (0.94 + 0.06 * (rnd(seed, 1) - 0.5)),
    nTop: 1.8 + 0.24 * (rnd(seed, 2) - 0.5), nBot: 2.3 + 0.24 * (rnd(seed, 3) - 0.5),
    egg: -0.11 + 0.05 * (rnd(seed, 4) - 0.5),
    asym: 0.07 * (Math.abs(facing) > 0.15 ? facing : 0.6 * side0), rot: 0, noise: 0.006, seed,
  };
  const rot = rad(5 * (rnd(seed, 7) - 0.5) + 2.5 * facing);
  return { S, seed, facing, H, a, b: H.b, u: (2 * a) / 100, rot, hx: 300 + 4 * facing, hy: 270, light: pose.light ?? DEF_LIGHT };
}
const mouthPos = (G) => [G.facing * 7 * G.u, 21 * G.u];

// ---------------- geometry helpers ----------------
function blobPts(cx, cy, B, n = 72) {
  const ph = [rnd(B.seed, 11), rnd(B.seed, 12), rnd(B.seed, 13)].map((v) => v * Math.PI * 2);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / (s < 0 ? B.nTop : B.nBot);
    let X = Math.sign(c) * Math.abs(c) ** e;
    const Y = Math.sign(s) * Math.abs(s) ** e;
    X *= (1 + B.egg * Y) * (1 + B.asym * Math.sign(X));
    const r = 1 + B.noise * (Math.cos(2 * t + ph[0]) + 0.7 * Math.cos(3 * t + ph[1]) + 0.5 * Math.cos(4 * t + ph[2]));
    const x = B.a * X * r, y = B.b * Y * r;
    pts.push([cx + x * Math.cos(B.rot) - y * Math.sin(B.rot), cy + x * Math.sin(B.rot) + y * Math.cos(B.rot)]);
  }
  return pts;
}
function trace(g, pts, close = true) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); }
function centroid(pts) { let x = 0, y = 0; for (const p of pts) { x += p[0]; y += p[1]; } return [x / pts.length, y / pts.length]; }
function clipTo(g, pts, fn) { g.save(); trace(g, pts); g.clip(); fn(); g.restore(); }
const thickAngle = (light) => Math.atan2(-Math.sin(light) + 0.8, -Math.cos(light));
/** radial crescent: flat lit colour, soft fall-off into `shadow` on the side away from the light */
function shadeRadial(g, pts, base, shadow, light, R, shift = 0.42, r0 = 0.98, r1 = 1.32) {
  const [cx, cy] = centroid(pts), gx = cx + Math.cos(light) * shift * R, gy = cy + Math.sin(light) * shift * R;
  const gr = g.createRadialGradient(gx, gy, 0, gx, gy, r1 * R);
  gr.addColorStop(0, base); gr.addColorStop(r0 / r1, base); gr.addColorStop(1, shadow);
  trace(g, pts); g.fillStyle = gr; g.fill();
}
/** broad gradient along the light: lit edge -> mid -> far edge */
function shadeLinear(g, pts, stops, light) {
  const dx = Math.cos(light), dy = Math.sin(light);
  let lo = Infinity, hi = -Infinity; for (const [x, y] of pts) { const d = x * dx + y * dy; lo = Math.min(lo, d); hi = Math.max(hi, d); }
  const [cx, cy] = centroid(pts), dc = cx * dx + cy * dy;
  const gr = g.createLinearGradient(cx + dx * (hi - dc), cy + dy * (hi - dc), cx + dx * (lo - dc), cy + dy * (lo - dc));
  for (const [t, c] of stops) gr.addColorStop(t, c);
  trace(g, pts); g.fillStyle = gr; g.fill();
}
/** thick-thin ink ring around a clockwise contour */
function inkRing(g, pts, w0, thick, k = 0.45, col = INK) {
  const n = pts.length, [cx, cy] = centroid(pts), out = [], inn = [];
  pts.forEach((q, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    let nx = b[1] - a[1], ny = a[0] - b[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const h = 0.5 * w0 * (1 + k * Math.cos(Math.atan2(q[1] - cy, q[0] - cx) - thick));
    out.push([q[0] + nx * h, q[1] + ny * h]); inn.push([q[0] - nx * h, q[1] - ny * h]);
  });
  g.beginPath();
  out.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  inn.reverse().forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.fillStyle = col; g.fill('evenodd');
}
/** thin light sliver just inside the shadow-side edge (rim / bounce light) */
function rimLight(g, pts, col, light, w, alpha) {
  const dx = Math.cos(light) * w, dy = Math.sin(light) * w;
  clipTo(g, pts, () => {
    g.beginPath(); g.rect(-3000, -3000, 6000, 6000);
    pts.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy))); g.closePath();
    g.globalAlpha = alpha; g.fillStyle = col; g.fill('evenodd'); g.globalAlpha = 1;
  });
}
/** polyline with width tapering w0 -> w1, round ends */
function strokeTaper(g, pts, w0, w1, col) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const h = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
    L.push([pts[i][0] + nx * h, pts[i][1] + ny * h]); R.push([pts[i][0] - nx * h, pts[i][1] - ny * h]);
  }
  trace(g, [...L, ...R.reverse()]); g.fillStyle = col; g.fill();
  g.beginPath(); g.arc(pts[0][0], pts[0][1], w0 / 2, 0, 7); g.arc(pts[n - 1][0], pts[n - 1][1], w1 / 2, 0, 7); g.fill();
}
/** quadratic passing through k at t=0.5 */
function curve(a, k, b, n = 12) {
  const c = [2 * k[0] - (a[0] + b[0]) / 2, 2 * k[1] - (a[1] + b[1]) / 2], out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, s = 1 - t; out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]); }
  return out;
}
/** Catmull-Rom through points */
function smooth(pts, seg = 6) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < seg; j++) {
      const t = j / seg, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]); return out;
}
function ell(g, cx, cy, rx, ry, rot = 0, a0 = 0, a1 = Math.PI * 2) { g.beginPath(); g.ellipse(cx, cy, rx, ry, rot, a0, a1); }
function taper(g, a, b, wa, wb, col = INK) { strokeTaper(g, [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b], wa, wb, col); }
function arcPts(cx, cy, rx, ry, a0, a1, n = 16) { const p = []; for (let i = 0; i <= n; i++) { const t = rad(a0 + (a1 - a0) * i / n); p.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]); } return p; }

// ---------------- hair ----------------
// hairline curves in head-normalised coords (x / a, y / b); region ABOVE the curve is hair
function hairline(kind, s, seed) {
  const P = [];
  if (kind === 'swoop') {
    for (const [x, y] of [[-1.3, -0.02], [-0.95, -0.2], [-0.6, -0.36], [-0.2, -0.46], [0.15, -0.53], [0.3, -0.68], [0.44, -0.52], [0.72, -0.42], [1.0, -0.28], [1.3, -0.1]]) P.push([x * s, y]);
    if (s < 0) P.reverse();
  } else if (kind === 'slick') {
    for (const [x, y] of [[-1.3, -0.1], [-0.95, -0.32], [-0.55, -0.5], [-0.1, -0.57], [0.35, -0.55], [0.75, -0.44], [1.0, -0.3], [1.3, -0.1]]) P.push([x, y]);
  } else if (kind === 'brush') {
    for (let i = 0; i <= 26; i++) { const x = -1.3 + 2.6 * i / 26, ax = Math.min(1, Math.abs(x)); P.push([x, -0.5 + 0.06 * ax * ax + (ax > 0.92 ? 0.3 * (ax - 0.92) / 0.08 : 0) + 0.035 * Math.abs(Math.sin(i * 1.2))]); }
  } else { // mop / kid: rounded scallops across the fringe
    const n = 40, ph = rnd(seed, 40) * 0.4;
    for (let i = 0; i <= n; i++) {
      const x = -1.3 + 2.6 * i / n, ax = Math.abs(x);
      let y = ax > 0.9 ? -0.3 + 0.45 * Math.min(1, (ax - 0.9) / 0.4) : -0.36 - 0.08 * (1 - (ax / 0.9) ** 2);
      if (ax < 0.9) y += 0.09 * Math.abs(Math.sin(Math.PI * (x + 0.9 + ph) / 0.36)) ** 0.7;
      P.push([x, y]);
    }
  }
  return P;
}
function drawHair(g, G, pal, hp) {
  const { a, b, u, S, light } = G, hair = pal.hair || '#3a2a22', sh = mul(hair, SH_HAIR), thick = thickAngle(light);
  const big = hp.map(([x, y]) => [x * 1.035, y * 1.035 - 1.5 * u]);
  const ow = 4.2 * u;
  if (S.hair === 'bald') { // grey side tufts + two wisps (older)
    for (const s of [-1, 1]) {
      const c = [s * 0.9 * a, -0.1 * b], tuft = [];
      for (let i = 0; i < 40; i++) { const t = (i / 40) * Math.PI * 2, r = 1 + 0.13 * Math.abs(Math.sin(t * 2.5 + s)); tuft.push([c[0] + Math.cos(t) * 0.2 * a * r, c[1] + Math.sin(t) * 0.36 * b * r]); }
      shadeRadial(g, tuft, hair, sh, light, 0.3 * a, 0.5);
      inkRing(g, tuft, ow * 0.8, thick);
      g.strokeStyle = rgba(INK, 0.45); g.lineWidth = 1.3 * u; g.beginPath(); g.moveTo(c[0] - s * 0.05 * a, c[1] - 0.2 * b); g.quadraticCurveTo(c[0] + s * 0.06 * a, c[1], c[0] - s * 0.02 * a, c[1] + 0.2 * b); g.stroke();
    }
    for (const k of [0, 1, 2]) { // thin comb-over strands hugging the crown
      const y = -0.9 * b + k * 0.075 * b, p = curve([-0.42 * a + k * 0.04 * a, y + 0.08 * b], [0.02 * a, y - 0.06 * b], [0.46 * a - k * 0.05 * a, y + 0.1 * b], 12);
      strokeTaper(g, p, 3.4 * u, 1.4 * u, rgba(INK, 0.55)); strokeTaper(g, p, 1.8 * u, 0.5 * u, hair);
    }
    return;
  }
  const side = S.key === 'wiley' ? 1 : (rnd(G.seed, 41) < 0.5 ? -1 : 1);
  const line = smooth(hairline(S.hair, side, G.seed).map(([x, y]) => [x * a, y * b]), 3);
  const region = [...line, [line[line.length - 1][0], -3 * b], [line[0][0], -3 * b]];
  // cast shadow of the hair on the forehead (down-right of the hairline)
  clipTo(g, hp, () => {
    g.save(); g.translate(-Math.cos(light) * 3 * u, -Math.sin(light) * 4 * u); trace(g, region); g.clip();
    trace(g, big); g.fillStyle = rgba(mul(pal.skin || '#f1dac2', [0.8, 0.66, 0.72]), 0.55); g.fill(); g.restore();
  });
  clipTo(g, region, () => {
    shadeRadial(g, big, hair, sh, light, a, 0.5, 0.9, 1.3);
    // sheen: soft light band on the lit side of the crown
    g.save(); trace(g, big); g.clip();
    g.strokeStyle = rgba(mix(hair, '#ffffff', 0.45), 0.42); g.lineWidth = 5 * u; g.lineCap = 'round';
    g.beginPath(); g.ellipse(0, -0.05 * b, 0.78 * a, 0.72 * b, 0, rad(200), rad(250)); g.stroke();
    // strands
    g.strokeStyle = rgba(INK, 0.35); g.lineWidth = 1.2 * u;
    const n = S.hair === 'slick' ? 4 : 3;
    for (let i = 0; i < n; i++) { const x0 = (-0.5 + i / (n - 1)) * 0.8 * a; g.beginPath(); g.moveTo(x0 * 0.6, -1.0 * b); g.quadraticCurveTo(x0 * 0.95 + 0.05 * a, -0.8 * b, x0 * 1.1, -0.58 * b); g.stroke(); }
    g.restore();
    inkRing(g, big, ow, thick);
  });
  clipTo(g, big, () => { g.strokeStyle = INK; g.lineWidth = 2.8 * u; g.lineJoin = 'round'; g.lineCap = 'round'; trace(g, line, false); g.stroke(); });
  if (S.hair === 'kid') { // cowlick
    const p = [[-0.04 * a, -1.0 * b], [0.02 * a, -1.16 * b], [0.14 * a, -1.22 * b], [0.08 * a, -1.08 * b], [0.1 * a, -0.98 * b]];
    trace(g, p); g.fillStyle = hair; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6 * u; g.lineJoin = 'round'; g.stroke();
  }
}

// ---------------- hats ----------------
function drawHat(g, G, pal, hp) {
  const { a, b, u, light } = G, thick = thickAngle(light), ow = 4.2 * u;
  if (pal.hat === 'shako') {
    const A = pal.hatA || '#f4efe6', B = pal.hatB || '#c8323a', yb = -0.32 * b, ht = 0.98 * b, wb = 0.9 * a, wt = 0.98 * a;
    const base = []; for (let i = 0; i <= 14; i++) { const t = i / 14; base.push([wb * (2 * t - 1), yb + 5 * u * (1 - (2 * t - 1) ** 2)]); }
    const body = [...base.reverse(), [-wt, yb - ht], [wt, yb - ht]];
    const sh = mul(A, SH_CLOTH);
    shadeLinear(g, body, [[0, A], [0.3, A], [1, sh]], light);
    clipTo(g, body, () => {
      const by = yb - 0.06 * b; trace(g, [[-1.2 * a, by - 0.22 * b], [1.2 * a, by - 0.22 * b], [1.2 * a, by + 0.3 * b], [-1.2 * a, by + 0.3 * b]]);
      g.fillStyle = B; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6 * u; g.beginPath(); g.moveTo(-1.2 * a, by - 0.22 * b); g.lineTo(1.2 * a, by - 0.22 * b); g.stroke();
      shadeLinear(g, body, [[0, 'rgba(0,0,0,0)'], [0.45, 'rgba(0,0,0,0)'], [1, 'rgba(30,10,40,0.35)']], light);
    });
    rimLight(g, body, '#cfe0ff', light, 2 * u, 0.45);
    inkRing(g, body, ow, thick, 0.4);
    ell(g, 0, yb - ht, wt, 0.13 * b); g.fillStyle = mix(A, '#ffffff', 0.15); g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6 * u; g.stroke();
    // badge + plume
    ell(g, 0, yb - 0.5 * ht, 10 * u, 10 * u); const gb = g.createRadialGradient(-3 * u, yb - 0.5 * ht - 3 * u, 0, 0, yb - 0.5 * ht, 10 * u); gb.addColorStop(0, '#fff1b0'); gb.addColorStop(1, pal.plume || '#f2c94c'); g.fillStyle = gb; g.fill(); g.lineWidth = 2.2 * u; g.stroke();
    const px = 0, py = yb - ht - 0.05 * b;
    g.beginPath(); g.moveTo(px - 6 * u, py); g.quadraticCurveTo(px - 12 * u, py - 22 * u, px + 2 * u, py - 40 * u); g.quadraticCurveTo(px + 12 * u, py - 18 * u, px + 6 * u, py); g.closePath();
    g.fillStyle = pal.plume || '#f2c94c'; g.fill(); g.lineWidth = 2.4 * u; g.stroke();
    // visor (peak): dark, glossy edge
    ell(g, 3 * u * G.facing, yb + 3 * u, 0.98 * a, 0.11 * b, 0, 0, Math.PI); g.closePath(); g.fillStyle = '#231a26'; g.fill(); g.lineWidth = 2.4 * u; g.stroke();
    g.strokeStyle = rgba('#ffffff', 0.35); g.lineWidth = 1.6 * u; g.beginPath(); g.ellipse(3 * u * G.facing, yb + 3 * u, 0.8 * a, 0.06 * b, 0, rad(120), rad(160)); g.stroke();
  } else if (pal.hat === 'cap') {
    const A = pal.hatA || '#3a5a8a', B = pal.hatB || '#2a4470', cut = -0.36 * b;
    const dome = hp.filter(([, y]) => y < cut).map(([x, y]) => [x * 1.05, y * 1.05 - 1.5 * u]);
    // keep the dome contiguous: rotate so it starts after the bottom gap
    let k = 0; for (let i = 1; i < dome.length; i++) if (dome[i][0] < dome[i - 1][0] - 0.3 * a) k = i;
    const d = [...dome.slice(k), ...dome.slice(0, k)];
    shadeRadial(g, d, A, mul(A, SH_CLOTH), light, a, 0.4, 0.85, 1.3);
    g.strokeStyle = rgba(INK, 0.5); g.lineWidth = 1.5 * u;
    clipTo(g, d, () => { for (const s of [-0.35, 0.35]) { g.beginPath(); g.moveTo(s * 0.2 * a, -1.05 * b); g.quadraticCurveTo(s * 1.1 * a, -0.75 * b, s * 1.25 * a, cut); g.stroke(); } });
    inkRing(g, d, ow, thick, 0.4);
    ell(g, 0, -1.07 * b, 6 * u, 3.5 * u); g.fillStyle = B; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.8 * u; g.stroke();
    const s = Math.abs(G.facing) > 0.15 ? Math.sign(G.facing) : (rnd(G.seed, 21) < 0.5 ? -1 : 1);
    ell(g, s * 14 * u, cut + 1 * u, 0.82 * a, 0.12 * b, 0, 0, Math.PI); g.closePath();
    const gb = g.createLinearGradient(0, cut, 0, cut + 0.12 * b); gb.addColorStop(0, B); gb.addColorStop(1, mul(B, [0.7, 0.7, 0.8])); g.fillStyle = gb; g.fill();
    g.strokeStyle = INK; g.lineWidth = 2.8 * u; g.stroke();
  }
}

// ---------------- face ----------------
function eyeShape(g, kind, x, ey, u, lx, ly, blink, side) {
  const lw = 3.6 * u;
  if (kind === 'lid' || kind === 'slit') {
    const ry = (kind === 'slit' ? 3.4 : 6.6) * u * (1 - blink);
    if (ry > 0.6) {
      const cx = x + clamp(lx, -2.5 * u, 2.5 * u);
      ell(g, cx, ey - u, 6.8 * u, ry, 0, 0, Math.PI); g.closePath();
      const gr = g.createLinearGradient(0, ey - u, 0, ey - u + ry); gr.addColorStop(0, INK); gr.addColorStop(1, '#5d4652'); g.fillStyle = gr; g.fill();
    }
    const yl = ey - u + blink * 3 * u;
    strokeTaper(g, [[x - 9.5 * u, yl + 0.6 * u], [x, yl - 0.4 * u * (1 - blink)], [x + 9.5 * u, yl + 0.6 * u]], lw * 0.7, lw * 0.7, INK);
    if (blink < 0.9) strokeTaper(g, [[x - 9.5 * u * side, yl + 0.6 * u], [x, yl]], lw * 1.1, lw * 0.6, INK);
  } else if (kind === 'dot') {
    if (blink > 0.6) { strokeTaper(g, [[x - 7 * u, ey], [x + 7 * u, ey]], lw, lw, INK); return; }
    ell(g, x + lx * 0.6, ey + ly * 0.4, 4.2 * u, 6 * u * (1 - blink)); const gr = g.createLinearGradient(0, ey - 6 * u, 0, ey + 6 * u); gr.addColorStop(0, INK); gr.addColorStop(1, '#5d4652'); g.fillStyle = gr; g.fill();
  } else if (kind === 'wide') {
    ell(g, x, ey, 11 * u, 11.5 * u); g.fillStyle = '#fbf7ef'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6 * u; g.stroke();
    ell(g, x + clamp(lx * 0.8, -5 * u, 5 * u) - side * 1.2 * u, ey + clamp(ly * 0.6, -5 * u, 5 * u) + 1.2 * u, 3.4 * u, 3.6 * u); g.fillStyle = INK; g.fill();
  } else if (kind === 'happy') {
    strokeTaper(g, arcPts(x, ey + 3 * u, 8 * u, 6.5 * u, 198, 342), lw, lw * 0.8, INK);
  } else if (kind === 'sleep') {
    strokeTaper(g, arcPts(x, ey - 2 * u, 7.5 * u, 4.5 * u, 20, 160), lw * 0.9, lw * 0.9, INK);
  }
}
function drawFace(g, G, pose, pal, under) {
  const { u, facing } = G, e = pose.expr || 'calm', lk = pose.look || [0, 0], lx = lk[0] * 0.5, ly = lk[1] * 0.3;
  const blink = e === 'calm' || e === 'frown' || e === 'annoyed' || e === 'grin' ? clamp(pose.blink || 0, 0, 1) : 0;
  const fx = facing * 6 * u, es = (pose.glasses ? 15 : 13.5) * u, brim = pal.hat === 'shako' || pal.hat === 'cap';
  const browCol = G.S.old ? mix(pal.hair || '#c9c9cf', INK, 0.55) : INK, bw = G.S.old ? 6 * u : 5 * u;
  const EYE = { calm: 'lid', frown: 'lid', annoyed: 'slit', wide: 'wide', joy: 'happy', braces: 'happy', grin: 'dot', sleep: 'sleep' }[e] || 'lid';
  const BROW = { calm: [0, -1.5], frown: [4.5, -2.5], annoyed: [2, 1], joy: [-3, -3], braces: [-3, -3], grin: [-2.5, -3.5], sleep: [1.5, 1.5] }[e] || [0, -1];
  for (const side of [-1, 1]) {
    const x = fx + side * es;
    eyeShape(g, EYE, x, 0, u, lx, ly, blink, side);
    const by = -(brim ? 17 : 19.5) * u + (side === Math.sign(facing || 1) && e === 'calm' ? -1.5 * u : 0);
    if (EYE === 'wide') strokeTaper(g, arcPts(x, by - 6 * u, 9 * u, 3.6 * u, 200, 340), bw * 0.8, bw * 0.8, browCol);
    else taper(g, [x - side * 8.5 * u, by + BROW[0] * u], [x + side * 9 * u, by + BROW[1] * u], bw, bw * 0.45, browCol);
    if (G.S.old && EYE !== 'wide') { // eye bags
      g.strokeStyle = rgba(INK, 0.28); g.lineWidth = 1.2 * u; g.beginPath(); g.ellipse(x, 6.5 * u, 6 * u, 2.6 * u, 0, rad(25), rad(155)); g.stroke();
    }
  }
  if (G.S.old) { g.strokeStyle = rgba(INK, 0.3); g.lineWidth = 1.4 * u; for (const y of [-31, -36.5]) { g.beginPath(); g.ellipse(fx, (y + 40) * u, 13 * u, 40 * u, 0, rad(250), rad(290)); g.stroke(); } }
  const [mx, my] = mouthPos(G), mw = 3.6 * u;
  const dmouth = (rx, ry, y0, tongue, teeth = 3.2) => {
    ell(g, mx, y0, rx, ry, 0, 0, Math.PI); g.closePath(); g.fillStyle = MOUTH; g.fill();
    g.save(); g.clip(); g.fillStyle = '#fbf7ef'; g.fillRect(mx - rx, y0, 2 * rx, teeth * u);
    if (tongue) { ell(g, mx + 2 * u, y0 + ry * 0.85, rx * 0.45, ry * 0.4); g.fillStyle = TONGUE; g.fill(); }
    g.restore(); ell(g, mx, y0, rx, ry, 0, 0, Math.PI); g.closePath(); g.strokeStyle = INK; g.lineWidth = 3 * u; g.lineJoin = 'round'; g.stroke();
  };
  if (e === 'joy') dmouth(14 * u, 11 * u, my - 2 * u, true);
  else if (e === 'grin') dmouth(15 * u, 8 * u, my - 2 * u, false, 4.5);
  else if (e === 'wide') { ell(g, mx, my + 2 * u, 6 * u, 8.5 * u); g.fillStyle = MOUTH; g.fill(); g.strokeStyle = INK; g.lineWidth = 3 * u; g.stroke(); }
  else if (e === 'sleep') { ell(g, mx, my + u, 3 * u, 2.6 * u); g.fillStyle = MOUTH; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.2 * u; g.stroke(); }
  else if (e === 'frown') strokeTaper(g, arcPts(mx, my + 4 * u, 7 * u, 3.5 * u, 205, 335), mw, mw * 0.8, INK);
  else if (e === 'annoyed') strokeTaper(g, [[mx - 7 * u, my + 0.5 * u], [mx - 2 * u, my - 0.8 * u], [mx + 3 * u, my + 0.8 * u], [mx + 7 * u, my - 0.6 * u]], mw * 0.9, mw * 0.7, INK);
  else if (e === 'braces') {
    const rx = 21 * u, ry = 13 * u, y0 = my - 4 * u;
    ell(g, mx, y0, rx, ry, 0, 0, Math.PI); g.closePath(); g.fillStyle = MOUTH; g.fill();
    g.save(); g.clip(); g.fillStyle = '#fbf7ef'; g.fillRect(mx - rx, y0, 2 * rx, 9 * u);
    g.strokeStyle = rgba(INK, 0.45); g.lineWidth = 0.8 * u; for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(mx + k * 6 * u, y0); g.lineTo(mx + k * 6 * u, y0 + 9 * u); g.stroke(); }
    g.strokeStyle = '#8f9aab'; g.lineWidth = 1.6 * u; g.beginPath(); g.moveTo(mx - rx, y0 + 4.2 * u); g.quadraticCurveTo(mx, y0 + 6 * u, mx + rx, y0 + 4.2 * u); g.stroke();
    for (let k = -3; k <= 3; k++) { const yy = y0 + 4.5 * u + (1 - k * k / 9) * 1.4 * u; g.fillStyle = '#d4dae4'; g.fillRect(mx + k * 6 * u - 1.9 * u, yy - 1.9 * u, 3.8 * u, 3.8 * u); g.strokeStyle = INK; g.lineWidth = 0.8 * u; g.strokeRect(mx + k * 6 * u - 1.9 * u, yy - 1.9 * u, 3.8 * u, 3.8 * u); }
    g.restore(); ell(g, mx, y0, rx, ry, 0, 0, Math.PI); g.closePath(); g.strokeStyle = INK; g.lineWidth = 3 * u; g.stroke();
  } else { // calm: short smirk (shorter with the pipe in)
    const k = pose.pipe ? 0.7 : 1;
    strokeTaper(g, [[mx - 6.5 * u * k, my - 0.5 * u], [mx, my + 1.2 * u], [mx + 6.5 * u * k, my - 1.2 * u]], mw * 0.8, mw, INK);
  }
  if (G.S.moustache) for (const s of [-1, 1]) {
    const a = [mx + s * 1 * u, my - 6 * u], b = [mx + s * 17 * u, my - 1.5 * u];
    taper(g, a, b, 8.5 * u, 3.4 * u, INK); taper(g, a, b, 6 * u, 1.4 * u, pal.hair || '#e2e2e6');
  }
}
function drawGlasses(g, G) {
  const { u, facing, a } = G, fx = facing * 6 * u, es = 15 * u, r = 12.5 * u;
  for (const s of [-1, 1]) {
    const x = fx + s * es;
    ell(g, x, 0, r, r); g.fillStyle = 'rgba(235,245,255,0.16)'; g.fill();
    g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 2.6 * u; g.beginPath(); g.moveTo(x - r, -0.2 * r); g.lineTo(x - 0.2 * r, -r); g.stroke(); g.lineWidth = 1.2 * u; g.beginPath(); g.moveTo(x - r * 0.6, 0.35 * r); g.lineTo(x + 0.35 * r, -0.6 * r); g.stroke(); g.restore();
    ell(g, x, 0, r, r); g.strokeStyle = INK; g.lineWidth = 3 * u; g.stroke();
    g.lineWidth = 2.4 * u; g.beginPath(); g.moveTo(x + s * r, -2 * u); g.lineTo(s * 0.97 * a + fx * 0.3, -4 * u); g.stroke();
  }
  g.lineWidth = 2.8 * u; g.beginPath(); g.moveTo(fx - es + r, -u); g.quadraticCurveTo(fx, -6 * u, fx + es - r, -u); g.stroke();
}
// pipe in head-local coordinates (origin at the mouth's right corner)
const pipeOrigin = (G) => { const [mx, my] = mouthPos(G); return [mx + 6 * G.u, my + 0.5 * G.u]; };
function drawPipe(g, G, pose) {
  const [ox, oy] = pipeOrigin(G);
  g.save(); g.translate(ox, oy); g.rotate(pose.pipeRot || 0.12);
  g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-4, -5); g.lineTo(70, -6); g.lineTo(72, 7); g.lineTo(-4, 5); g.closePath(); g.fillStyle = '#2e221c'; g.fill(); g.strokeStyle = INK; g.lineWidth = 4.5; g.stroke();
  g.beginPath(); g.moveTo(64, 6); g.lineTo(66, -48); g.lineTo(104, -48); g.lineTo(101, 8); g.quadraticCurveTo(84, 24, 64, 6); g.closePath();
  const gr = g.createLinearGradient(64, 0, 104, 0); gr.addColorStop(0, '#a4683a'); gr.addColorStop(0.45, '#7a4a2a'); gr.addColorStop(1, '#4a2a1a'); g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(255,230,190,0.45)'; g.lineWidth = 3; g.beginPath(); g.moveTo(71, -40); g.lineTo(70, 2); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 5.5; g.beginPath(); g.moveTo(64, 6); g.lineTo(66, -48); g.lineTo(104, -48); g.lineTo(101, 8); g.quadraticCurveTo(84, 24, 64, 6); g.closePath(); g.stroke();
  ell(g, 85, -48, 19, 5); g.fillStyle = '#1e1410'; g.fill(); g.lineWidth = 3; g.stroke();
  if (pose.ember) { ell(g, 85, -49, 13, 3); g.fillStyle = '#ff8a3a'; g.fill(); ell(g, 83, -49.5, 6, 1.6); g.fillStyle = '#ffd27a'; g.fill(); }
  g.restore();
}
/** design-space (600x1000 canvas) points of the pipe: bowl top (smoke) and stem middle (where a dropped pipe starts) */
export function pipeAnchor(pose, pal = {}) {
  const G = geom(pose, pal), [ox, oy] = pipeOrigin(G), pr = pose.pipeRot || 0.12;
  const P = (lx, ly) => {
    const x1 = ox + lx * Math.cos(pr) - ly * Math.sin(pr), y1 = oy + lx * Math.sin(pr) + ly * Math.cos(pr);
    const x2 = G.hx + x1 * Math.cos(G.rot) - y1 * Math.sin(G.rot), y2 = G.hy + x1 * Math.sin(G.rot) + y1 * Math.cos(G.rot);
    const sq = pose.squash || 0;
    return [300 + (x2 - 300) * (1 + sq * 0.6), 975 + (y2 - 975 + (pose.bob || 0)) * (1 - sq)];
  };
  return { bowl: P(85, -52), mid: P(40, 0), mouth: P(-6 * G.u, 0) };
}

// ---------------- body ----------------
function drawTorso(g, G, pose, pal) {
  const { S, light, facing } = G, thick = thickAngle(light), u = G.u;
  const T = { a: S.ta, b: (662 - 385) / 2, nTop: 2.2, nBot: 2.6, egg: S.stout ? 0.17 : 0.12, asym: 0.03 * facing, rot: 0, noise: 0.005, seed: G.seed + 7 };
  const c = 300 + 3 * facing, tp = blobPts(c, 662 - T.b, T);
  const A = pal.shirtA, B = pal.shirtB || mul(A, [0.8, 0.8, 0.85]), deep = mix(mul(B, SH_CLOTH), '#1c1830', 0.1);
  shadeLinear(g, tp, [[0, mix(A, '#fff6e8', 0.08)], [0.22, A], [0.62, B], [1, deep]], light);
  clipTo(g, tp, () => {
    if (S.coat === 'tweed') { // herringbone weave + flecks
      g.strokeStyle = rgba(mix(B, INK, 0.5), 0.22); g.lineWidth = 1.5; g.beginPath();
      for (let col = 0; col < 26; col++) for (let row = 0; row < 30; row++) { const x = c - 130 + col * 10, y = 378 + row * 10, s = col % 2 ? 1 : -1; g.moveTo(x, y); g.lineTo(x + 6, y + 6 * s); }
      g.stroke(); g.fillStyle = rgba(mix(A, '#ffffff', 0.4), 0.35);
      for (let i = 0; i < 60; i++) g.fillRect(c - 120 + rnd(G.seed, 100 + i) * 240, 380 + rnd(G.seed, 200 + i) * 290, 2.5, 2.5);
    }
    const line = (pts, w, col = INK, al = 1) => { g.strokeStyle = rgba(col, al); g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; trace(g, pts, false); g.stroke(); };
    const tie = (tip) => {
      const knot = [[c - 10, 404], [c + 10, 404], [c + 6, 428], [c - 6, 428]], blade = [[c - 6, 428], [c + 6, 428], [c + 14, tip - 18], [c, tip], [c - 14, tip - 18]];
      for (const p of [blade, knot]) { shadeLinear(g, p, [[0, mix(pal.tie, '#ffffff', 0.15)], [0.5, pal.tie], [1, mul(pal.tie, SH_CLOTH)]], light); trace(g, p); g.strokeStyle = INK; g.lineWidth = 1.8 * u; g.lineJoin = 'round'; g.stroke(); }
    };
    if (S.coat === 'suit' || S.coat === 'tweed') {
      const V = [[c - 42, 380], [c + 42, 380], [c + 3, 540], [c - 3, 540]];
      shadeLinear(g, V, [[0, SHIRT], [1, '#cfc4c2']], light);
      tie(530);
      for (const s of [-1, 1]) { // shirt collar points
        const p = [[c + s * 6, 404], [c + s * 40, 390], [c + s * 30, 440]]; trace(g, p); g.fillStyle = s < 0 ? SHIRT : '#ddd4d0'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6 * u; g.stroke();
      }
      for (const s of [-1, 1]) { // lapels
        const p = [[c + s * 42, 380], [c + s * 3, 540], [c + s * 26, 482], [c + s * 62, 440], [c + s * 50, 424], [c + s * 58, 400]];
        trace(g, p); g.fillStyle = s * Math.cos(light) > 0 ? mix(A, '#ffffff', 0.08) : B; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.7 * u; g.lineJoin = 'round'; g.stroke();
      }
      line([[c + 1, 540], [c - 2, 600], [c + 4, 664]], 1.6 * u, INK, 0.8);
      for (const y of [560, 606]) { ell(g, c + 8, y, 5.5, 5.5); g.fillStyle = mix(B, INK, 0.35); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.4 * u; g.stroke(); }
      line([[c - 80, 490], [c - 46, 486]], 1.6 * u, INK, 0.7);
      line([[c - 82, 610], [c - 44, 613]], 1.6 * u, INK, 0.6); line([[c + 44, 613], [c + 82, 610]], 1.6 * u, INK, 0.6);
      if (S.pens) for (const [dx, col] of [[-72, '#c8323a'], [-62, '#2f5a8a']]) { g.fillStyle = col; g.fillRect(c + dx, 466, 6, 22); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(c + dx, 466, 6, 22); g.fillStyle = '#d8d8d8'; g.fillRect(c + dx + 1, 466, 4, 4); }
      if (S.square) { trace(g, [[c - 78, 489], [c - 70, 470], [c - 62, 480], [c - 54, 472], [c - 50, 488]]); g.fillStyle = pal.tie; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.8; g.stroke(); }
    } else if (S.coat === 'shirt') {
      tie(565);
      line([[c + 15, 450], [c + 13, 660]], 1.4 * u, INK, 0.45);
      for (const s of [-1, 1]) {
        const p = [[c + s * 5, 408], [c + s * 46, 396], [c + s * 34, 446]]; trace(g, p); g.fillStyle = s < 0 ? mix(A, '#ffffff', 0.55) : mix(B, '#ffffff', 0.4); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.8 * u; g.lineJoin = 'round'; g.stroke();
      }
      const pk = [[c - 76, 512], [c - 40, 510], [c - 41, 546], [c - 58, 552], [c - 75, 546]]; trace(g, pk); g.fillStyle = B; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5 * u; g.stroke();
      g.setLineDash([4, 4]); line([[c - 72, 518], [c - 44, 516]], 1.5, mix(A, '#ffffff', 0.5), 0.9); g.setLineDash([]);
    } else if (S.coat === 'band') {
      const gold = pal.tie || '#f2c94c';
      trace(g, [[c - 70, 384], [c + 70, 384], [c + 70, 418], [c - 70, 418]]); g.fillStyle = gold; g.fill(); line([[c - 70, 418], [c + 70, 418]], 1.6 * u);
      for (const y of [455, 495, 535, 575]) { // frogging bars + buttons
        const w = 46 - (y - 455) * 0.08; line([[c - w, y], [c + w, y]], 6, INK, 1); line([[c - w, y], [c + w, y]], 3.5, gold, 1);
        for (const s of [-1, 1]) { ell(g, c + s * (w + 4), y, 5.5, 5.5); g.fillStyle = gold; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(); }
      }
      line([[c, 420], [c, 660]], 1.4 * u, INK, 0.5);
      trace(g, [[c - 130, 640], [c + 130, 640], [c + 130, 662], [c - 130, 662]]); g.fillStyle = '#f4efe6'; g.fill(); line([[c - 130, 640], [c + 130, 640]], 1.6 * u);
    }
    // cast shadow of the head on the chest
    ell(g, G.hx - Math.cos(light) * 10, 412 - Math.sin(light) * 4, G.a * 0.62, 30); g.fillStyle = 'rgba(28,14,34,0.3)'; g.fill();
  });
  if (S.coat === 'band') for (const s of [-1, 1]) { // epaulettes
    const ex = c + s * 80; ell(g, ex, 420, 24, 10, s * 0.25); g.fillStyle = pal.tie || '#f2c94c'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.2 * u * 0.8; g.stroke();
    g.lineWidth = 2; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(ex + k * 8, 428); g.lineTo(ex + k * 8 + s * 2, 440); g.stroke(); }
  }
  rimLight(g, tp, mix(A, '#d8e6ff', 0.55), light, 2.4 * u, 0.5);
  inkRing(g, tp, 4.6 * u, thick);
}

function drawLegs(g, pose, pal) {
  const legCol = mix(INK, pal.shirtB || '#333', 0.12), legs = pose.legs || [0, 0];
  const shoe = (x, y, s) => {
    ell(g, x, y, 29, 12.5, -s * 0.1); g.fillStyle = '#2a1a1f'; g.fill();
    g.strokeStyle = 'rgba(255,240,230,0.35)'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, 21, 7, -s * 0.1, rad(200), rad(260)); g.stroke();
  };
  if (pose.sit) {
    for (const s of [-1, 1]) { strokeTaper(g, curve([300 + s * 35, 640], [300 + s * 60, 700], [300 + s * 55, 950]), 16, 11, legCol); shoe(300 + s * 64, 958, s); }
  } else {
    strokeTaper(g, curve([265, 640], [258 + legs[0] * 0.5 - 3, 800], [255 + legs[0], 958]), 16, 11, legCol);
    strokeTaper(g, curve([335, 640], [342 + legs[1] * 0.5 + 3, 800], [345 + legs[1], 958]), 16, 11, legCol);
    shoe(246 + legs[0], 964, -1); shoe(354 + legs[1], 964, 1);
  }
}

function drawHeld(g, h, kind, pose) {
  g.save(); g.lineJoin = 'round'; g.strokeStyle = INK;
  if (kind === 'phone' || kind === 'tablet') {
    const big = kind === 'tablet', w = big ? 120 : 52, hh = big ? 160 : 92, m = big ? 10 : 6;
    g.translate(h[0], h[1] - (big ? 40 : 30)); g.rotate(big ? -0.1 : -0.15);
    g.beginPath(); g.roundRect(-w / 2, -hh / 2, w, hh, big ? 12 : 9); g.fillStyle = '#2b2f3e'; g.fill(); g.lineWidth = big ? 6 : 5; g.stroke();
    const scr = pose.screen || '#7fb4ff', gr = g.createLinearGradient(-w / 2, -hh / 2, w / 2, hh / 2); gr.addColorStop(0, mix(scr, '#ffffff', 0.35)); gr.addColorStop(1, scr);
    g.fillStyle = gr; g.fillRect(-w / 2 + m, -hh / 2 + m * 1.3, w - 2 * m, hh - 2.6 * m);
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(-w / 2 + m, -hh / 2 + m * 1.3); g.lineTo(-w / 2 + m + w * 0.4, -hh / 2 + m * 1.3); g.lineTo(-w / 2 + m, -hh / 2 + m * 1.3 + hh * 0.35); g.fill();
  } else if (kind === 'gamepad') {
    g.save(); g.translate(h[0] - 34, h[1] - 6); g.rotate(-0.08);
    g.beginPath(); g.moveTo(-58, -14); g.quadraticCurveTo(-62, 34, -40, 34); g.quadraticCurveTo(-24, 34, -18, 14); g.lineTo(18, 14); g.quadraticCurveTo(24, 34, 40, 34); g.quadraticCurveTo(62, 34, 58, -14); g.quadraticCurveTo(54, -26, 36, -26); g.lineTo(-36, -26); g.quadraticCurveTo(-54, -26, -58, -14); g.closePath();
    g.fillStyle = '#2e3038'; g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
    for (const [x, y, c] of [[30, -12, '#e8484a'], [42, -2, '#3fa0f0'], [18, -2, '#f2c94c'], [30, 8, '#4cc070']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    g.fillStyle = '#55586a'; g.beginPath(); g.arc(-32, -4, 10, 0, 7); g.fill(); g.lineWidth = 3; g.stroke();
    g.restore();
  } else if (kind === 'trumpet') {
    g.translate(h[0], h[1]); g.rotate(-0.35);
    const brass = g.createLinearGradient(0, -12, 0, 12); brass.addColorStop(0, '#fff0a8'); brass.addColorStop(0.4, '#f2c94c'); brass.addColorStop(1, '#b8861e');
    g.beginPath(); g.moveTo(-70, -8); g.lineTo(-112, -32); g.quadraticCurveTo(-118, 0, -112, 32); g.lineTo(-70, 8); g.closePath(); g.fillStyle = brass; g.fill(); g.lineWidth = 5; g.stroke();
    g.beginPath(); g.roundRect(-72, -8, 94, 16, 6); g.fillStyle = brass; g.fill(); g.stroke();
    g.beginPath(); g.ellipse(-113, 0, 7, 31, 0, 0, 7); g.fillStyle = '#6b4a12'; g.fill(); g.lineWidth = 4; g.stroke();
    for (const x of [-40, -24, -8]) { g.beginPath(); g.roundRect(x, -24, 9, 16, 3); g.fillStyle = '#d9a92a'; g.fill(); g.lineWidth = 3; g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-66, -4); g.lineTo(16, -4); g.stroke();
  } else if (kind === 'mallet') {
    g.translate(h[0], h[1]); g.rotate(pose.malletRot || -0.6);
    g.beginPath(); g.roundRect(-5, -92, 10, 96, 4); const wd = g.createLinearGradient(-5, 0, 5, 0); wd.addColorStop(0, '#a87448'); wd.addColorStop(1, '#5e3c22'); g.fillStyle = wd; g.fill(); g.lineWidth = 4; g.stroke();
    const hd = g.createRadialGradient(-7, -107, 2, 0, -100, 22); hd.addColorStop(0, '#ffffff'); hd.addColorStop(0.6, '#f1eadc'); hd.addColorStop(1, '#bfb3a4');
    g.beginPath(); g.arc(0, -100, 20, 0, 7); g.fillStyle = hd; g.fill(); g.lineWidth = 5; g.stroke();
  } else if (kind === 'pencil') {
    g.translate(h[0], h[1]); g.rotate(-0.8);
    g.fillStyle = '#f0c04a'; g.fillRect(-6, -70, 12, 70); g.fillStyle = '#c99a2a'; g.fillRect(2, -70, 4, 70);
    g.beginPath(); g.moveTo(-6, -70); g.lineTo(6, -70); g.lineTo(0, -88); g.closePath(); g.fillStyle = '#e8b48a'; g.fill(); g.lineWidth = 3; g.stroke();
    g.lineWidth = 4; g.strokeRect(-6, -70, 12, 70);
  }
  g.restore();
}

// pose: {armL:[dx,dy], armR:[dx,dy] (hand offset from shoulder, px), expr, look:[px,py], bob, squash, sweat, blink, glasses,
//        sit, heldR/heldL, pipe, ember, pipeRot, malletRot, legs:[dxL,dxR], screen, seed, light? (canvas angle, optional)}
// palette: {skin, hair, shirtA, shirtB, tie, hat ('shako'|'cap'), hatA, hatB, plume, style? (muzzey|wiley|bossA|bossB|band|crowd|kid)}
export function drawChar(g, W, H, pose, pal) {
  g.clearRect(0, 0, W, H);
  g.save();
  g.scale(W / 600, H / 1000);
  const sq = pose.squash || 0;
  g.translate(300, 975); g.scale(1 + sq * 0.6, 1 - sq); g.translate(-300, -975 + (pose.bob || 0));
  g.lineJoin = 'round'; g.lineCap = 'round';
  const G = geom(pose, pal), { u, light } = G, thick = thickAngle(light), skin = pal.skin || '#f1dac2';

  drawLegs(g, pose, pal);
  drawTorso(g, G, pose, pal);

  // arms: tapered strokes in a jacket-tinted ink, elbow pushed outward; hands are ink dots
  const shL = [228, 470], shR = [372, 470], aL = pose.armL || [-30, 150], aR = pose.armR || [30, 150];
  const hL = [shL[0] + aL[0], shL[1] + aL[1]], hR = [shR[0] + aR[0], shR[1] + aR[1]];
  const armCol = mix(INK, pal.shirtA, 0.2);
  const arm = (s, h, out) => strokeTaper(g, curve(s, [(s[0] + h[0]) / 2 + out, (s[1] + h[1]) / 2 + 12], h), 15, 10, armCol);
  arm(shL, hL, -22); arm(shR, hR, 22);
  if (pose.heldR) drawHeld(g, hR, pose.heldR, pose);
  if (pose.heldL) drawHeld(g, hL, pose.heldL, pose);
  for (const [h, s] of [[hL, shL], [hR, shR]]) {
    const ang = Math.atan2(h[1] - s[1], h[0] - s[0]);
    ell(g, h[0], h[1], 16, 14, ang); g.fillStyle = INK; g.fill();
    g.strokeStyle = 'rgba(255,235,225,0.28)'; g.lineWidth = 2.5; g.beginPath(); g.arc(h[0], h[1], 9, rad(200), rad(265)); g.stroke();
  }

  // head (local coords, tilted)
  g.save(); g.translate(G.hx, G.hy); g.rotate(G.rot);
  const hp = blobPts(0, 0, G.H);
  if (G.S.ponytail) { // tied-back ponytail behind the head, swinging away from the facing side
    const sd = G.facing >= 0 ? -1 : 1, sw = Math.sin((pose.seed || 0) + (pose.bob || 0) * 0.3) * 6;
    g.beginPath(); g.moveTo(sd * 0.55 * G.a, -0.55 * G.b);
    g.bezierCurveTo(sd * 1.35 * G.a, -0.5 * G.b, sd * (1.25 * G.a + sw), 0.35 * G.b, sd * (0.95 * G.a + sw), 0.85 * G.b);
    g.bezierCurveTo(sd * 0.9 * G.a, 0.3 * G.b, sd * 0.75 * G.a, -0.1 * G.b, sd * 0.45 * G.a, -0.3 * G.b); g.closePath();
    const hg = g.createLinearGradient(0, -0.6 * G.b, 0, 0.9 * G.b); hg.addColorStop(0, pal.hair || '#3a2a22'); hg.addColorStop(1, mul(pal.hair || '#3a2a22', [0.7, 0.7, 0.75]));
    g.fillStyle = hg; g.fill(); g.strokeStyle = INK; g.lineWidth = 5 * u; g.stroke();
    g.fillStyle = pal.tie || '#e0405a'; g.beginPath(); g.ellipse(sd * 0.62 * G.a, -0.46 * G.b, 12 * u, 8 * u, sd * 0.6, 0, 7); g.fill(); g.lineWidth = 3 * u; g.stroke();
  }
  shadeRadial(g, hp, skin, mul(skin, SH_SKIN), light, G.a);
  clipTo(g, hp, () => { // soft forehead light
    const hl = g.createRadialGradient(-0.35 * G.a, -0.45 * G.b, 0, -0.35 * G.a, -0.45 * G.b, 0.55 * G.a);
    hl.addColorStop(0, 'rgba(255,252,245,0.35)'); hl.addColorStop(1, 'rgba(255,252,245,0)'); g.fillStyle = hl; g.fillRect(-2 * G.a, -2 * G.b, 4 * G.a, 4 * G.b);
  });
  rimLight(g, hp, mix(skin, '#e4ecff', 0.6), light, 2.2 * u, 0.55);
  inkRing(g, hp, 5 * u, thick);
  drawHair(g, G, pal, hp);
  drawHat(g, G, pal, hp);
  drawFace(g, G, pose, pal);
  if (pose.glasses) drawGlasses(g, G);
  if (pose.pipe) drawPipe(g, G, pose);
  if (pose.sweat) {
    const s = G.facing >= 0 ? 1 : -1, x = s * 0.92 * G.a, y = -0.42 * G.b;
    g.globalAlpha = clamp(pose.sweat, 0, 1);
    g.beginPath(); g.moveTo(x, y - 30); g.quadraticCurveTo(x + s * 22, y + 12, x + s * 6, y + 22); g.quadraticCurveTo(x - s * 14, y + 16, x, y - 30); g.closePath();
    const sg = g.createLinearGradient(x, y - 30, x, y + 22); sg.addColorStop(0, '#d8f0ff'); sg.addColorStop(1, '#7fc4f4'); g.fillStyle = sg; g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
    g.globalAlpha = 1;
  }
  g.restore();
  g.restore();
}
