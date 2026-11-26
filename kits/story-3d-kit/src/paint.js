// PAINT pass: hand-painted canvas textures for every surface of the Nitinol short (cached, seeded, <= 2048 px).
// Rules (references/reports/textures.md + our own measurements, see paint/REPORT.md):
//  - flat colour FIELDS with broad soft drift (blotches 0.3-1.5 m), not photographic grain;
//  - painted lines (plank gaps, mortar, grout, seams) thin and mid-dark: ~0.7x ink width, about half ink contrast;
//  - per-element tone jitter (+-6-12 % L) so tiles / bricks / planks never read as a print;
//  - wear where it happens: grime at bases and corners, scuffs at traffic height, stains, chips, cracks;
//  - pattern period on screen about 15-30 px at 540 px width (reference median 22 px).
// Every painter returns a THREE.CanvasTexture (sRGB, RepeatWrapping, anisotropy 8), cached by key; rep() clones
// with its own repeat while sharing the image (three uploads a shared Source once).
import * as THREE from 'three';

// ---------------------------------------------------------------- helpers
const cache = new Map();
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const seedOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const canvases = new Map();
/** cached canvas (for painters that need the raw canvas, e.g. the chalkboard slate) */
export function pcanvas(key, w, h, draw) {
  let c = canvases.get(key);
  if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), rng(seedOf(key)), w, h); canvases.set(key, c); }
  return c;
}
export function ptex(key, w, h, draw) {
  let t = cache.get(key);
  if (!t) {
    t = new THREE.CanvasTexture(pcanvas(key, w, h, draw));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    cache.set(key, t);
  }
  return t;
}
/** texture clone with its own repeat (shares the canvas / GPU upload) */
export function rep(t, x, y) { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; }

const U = (r, a, b) => a + (b - a) * r();
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const _c = new THREE.Color(), _hsl = { h: 0, s: 0, l: 0 }, S = THREE.SRGBColorSpace;
/** hex jitter in HSL: lightness x(1 +- dv), hue +- dh deg, saturation x(1 +- ds) */
export function jit(r, hex, dv = 0.08, dh = 4, ds = 0.1) {
  _c.set(hex).getHSL(_hsl, S); const k = (a) => 1 + (r() * 2 - 1) * a;
  _c.setHSL((_hsl.h + ((r() * 2 - 1) * dh) / 360 + 1) % 1, Math.min(1, _hsl.s * k(ds)), Math.min(0.97, _hsl.l * k(dv)), S);
  return '#' + _c.getHexString(S);
}
/** scale HSL lightness (k) and saturation (s) */
export function tone(hex, k, s = 1) { _c.set(hex).getHSL(_hsl, S); _c.setHSL(_hsl.h, Math.min(1, _hsl.s * s), Math.min(0.97, _hsl.l * k), S); return '#' + _c.getHexString(S); }
export function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }
/** call fn at (x, y) and at the wrapped copies that overlap the canvas (seamless tiling) */
function wrap(W, H, x, y, rad, fn, wy = true) {
  for (const ox of [-W, 0, W]) for (const oy of wy ? [-H, 0, H] : [0]) {
    const X = x + ox, Y = y + oy; if (X + rad < 0 || X - rad > W || Y + rad < 0 || Y - rad > H) continue; fn(X, Y);
  }
}
/** soft elliptical colour field */
function blotch(g, x, y, rx, ry, col, a, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(0.55, rgba(col, a * 0.6)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(-rx, -rx, 2 * rx, 2 * rx); g.restore();
}
function blotches(g, r, W, H, n, cols, r0, r1, a0, a1, stretch = 1, wy = true) {
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = r() * H, rx = U(r, r0, r1), ry = rx * U(r, 0.5, 1) / stretch, c = pick(r, cols), a = U(r, a0, a1), rot = stretch > 1 ? 0 : r() * 3;
    wrap(W, H, x, y, rx, (X, Y) => blotch(g, X, Y, rx, ry, c, a, rot), wy);
  }
}
function speckle(g, r, W, H, n, cols, s0, s1, a = 1) {
  g.globalAlpha = a;
  for (let i = 0; i < n; i++) { g.fillStyle = pick(r, cols); const s = U(r, s0, s1); g.fillRect(r() * W, r() * H, s, s * U(r, 0.6, 1.2)); }
  g.globalAlpha = 1;
}
/** wavy line along x from x0 to x1 around y (grain, streaks) */
function wavy(g, r, x0, x1, y, amp, lw, col, step = 40) {
  g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); const ph = r() * 6, f = U(r, 0.004, 0.012);
  for (let x = x0; x <= x1 + step; x += step) { const yy = y + Math.sin(x * f + ph) * amp + Math.sin(x * f * 2.7 + ph * 2) * amp * 0.35; x === x0 ? g.moveTo(x, yy) : g.lineTo(x, yy); }
  g.stroke();
}
/** branching hairline crack */
function crack(g, r, x, y, len, col, lw, ang = U(r, 0, 6.28)) {
  g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y);
  let a = ang; const n = 6 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) { a += U(r, -0.6, 0.6); x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; g.lineTo(x, y);
    if (r() < 0.25) { const sx = x, sy = y; g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a + 1) * len * 0.15, sy + Math.sin(a + 1) * len * 0.15); g.moveTo(x, y); } }
  g.stroke();
}
/** vertical darkening at the left/right ends (room corners) and a bottom band (floor grime) */
function edgeShade(g, W, H, side = 90, sideA = 0.2, bottom = 0, bottomA = 0, top = 0, topA = 0) {
  const sh = (x0, x1, y0, y1, a) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(45,28,22,${a})`); gr.addColorStop(1, 'rgba(45,28,22,0)'); g.fillStyle = gr; g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || W, Math.abs(y1 - y0) || H); };
  if (side) { sh(0, side, 0, 0, sideA); sh(W, W - side, 0, 0, sideA); }
  if (bottom) sh(0, 0, H, H - bottom, bottomA);
  if (top) sh(0, 0, 0, top, topA);
}
/** dark round rivet / nail head with a light glint */
function rivet(g, x, y, rr, dark = '#2c2a30', glint = 'rgba(255,248,230,.75)') {
  g.fillStyle = 'rgba(20,16,20,.25)'; g.beginPath(); g.arc(x + rr * 0.35, y + rr * 0.45, rr * 1.15, 0, 7); g.fill();
  g.fillStyle = dark; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
  g.fillStyle = glint; g.beginPath(); g.arc(x - rr * 0.35, y - rr * 0.35, rr * 0.38, 0, 7); g.fill();
}

// ================================================================ CONFERENCE ROOM
/** walls of the 1961 conference room: patterned wallpaper (top 58 %), chair rail, raised walnut wainscot panels,
 *  baseboard; corner and floor grime. Same 0.58 split as the old wallPanelTex (room box UVs, one image per face). */
export function confWallTex(o = {}) {
  const P = { paper: '#5f9e95', paper2: '#6dab9f', motif: '#f3e4bb', accent: '#d0694c', line: '#d1ad62', wood: '#8f5a33', ...o };
  return ptex('confWall' + JSON.stringify(o), 2048, 1024, (g, r, W, H) => {
    const split = Math.round(H * 0.58);
    // ---- wallpaper: stripes + small flower motif (period W/28 = 0.25 m on the 7 m back wall)
    g.fillStyle = P.paper; g.fillRect(0, 0, W, split);
    const n = 28, p = W / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = P.paper2; g.fillRect(i * p + p * 0.25, 0, p * 0.5, split);
      g.fillStyle = rgba(P.line, 0.55); g.fillRect(i * p + p * 0.25 - 1, 0, 2, split); g.fillRect(i * p + p * 0.75 - 1, 0, 2, split);
      g.fillStyle = rgba(P.line, 0.35); g.fillRect(i * p - 0.75, 0, 1.5, split);
    }
    const flower = (x, y, s) => {
      g.fillStyle = rgba('#2f5e52', 0.55); for (const a of [0.7, 2.4]) { g.beginPath(); g.ellipse(x + Math.cos(a) * s * 1.2, y + Math.sin(a) * s * 1.2, s * 0.9, s * 0.4, a, 0, 7); g.fill(); }
      g.fillStyle = P.motif; for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.57; g.beginPath(); g.ellipse(x + Math.cos(a) * s * 0.62, y + Math.sin(a) * s * 0.62, s * 0.55, s * 0.36, a, 0, 7); g.fill(); }
      g.fillStyle = P.accent; g.beginPath(); g.arc(x, y, s * 0.32, 0, 7); g.fill();
    };
    for (let i = 0; i < n; i++) for (let j = -1; j < split / p + 1; j++) {
      flower(i * p + p * 0.5, j * p + (i % 2) * p * 0.5 + p * 0.5, p * 0.17);
      g.fillStyle = rgba(P.motif, 0.7); g.beginPath(); g.arc(i * p, j * p + ((i + 1) % 2) * p * 0.5 + p * 0.5, 2.5, 0, 7); g.fill();
    }
    // paper drift, sun fade, seams between paper widths (0.53 m), small tears
    g.save(); g.beginPath(); g.rect(0, 0, W, split); g.clip();
    blotches(g, r, W, split, 26, ['#f6e7c4', '#3d6d65', '#c9b27a'], 80, 260, 0.05, 0.1, 1, false);
    for (let i = 0; i < 13; i++) { const x = i * W / 13 + 3; g.fillStyle = 'rgba(255,245,220,.22)'; g.fillRect(x, 0, 1.5, split); g.fillStyle = 'rgba(30,50,45,.18)'; g.fillRect(x + 1.5, 0, 1.5, split); }
    for (let i = 0; i < 5; i++) { const x = r() * W, y = U(r, 60, split - 40); g.fillStyle = 'rgba(240,226,190,.55)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + U(r, 6, 14), y + U(r, 10, 20)); g.lineTo(x - U(r, 2, 8), y + U(r, 16, 26)); g.closePath(); g.fill(); }
    g.restore();
    // ---- chair rail
    const rail = 24, y0 = split;
    g.fillStyle = tone(P.wood, 0.9); g.fillRect(0, y0, W, rail);
    g.fillStyle = 'rgba(255,214,160,.45)'; g.fillRect(0, y0 + 2, W, 3);
    g.fillStyle = 'rgba(40,18,8,.45)'; g.fillRect(0, y0 + rail - 5, W, 5);
    g.fillStyle = 'rgba(30,20,20,.28)'; g.fillRect(0, y0 - 6, W, 6); // shadow of the rail lip on the paper
    // ---- wainscot: 12 raised panels per wall width
    const top = y0 + rail, base = 40, bot = H - base, m = 12, mw = W / m, st = 26, rt = 26, rb = 44;
    g.fillStyle = P.wood; g.fillRect(0, top, W, bot - top);
    for (let k = 0; k < 40; k++) wavy(g, r, 0, W, U(r, top, bot), U(r, 1, 3), U(r, 1, 2.5), pick(r, ['rgba(60,28,10,.16)', 'rgba(255,210,160,.1)']));
    g.fillStyle = 'rgba(40,18,8,.35)'; g.fillRect(0, top + rt - 2, W, 2); g.fillRect(0, bot - rb, W, 2);
    for (let i = 0; i < m; i++) {
      const x0 = i * mw + st / 2, x1 = (i + 1) * mw - st / 2, py0 = top + rt, py1 = bot - rb, bev = 11;
      g.fillStyle = 'rgba(40,18,8,.4)'; g.fillRect(i * mw - 1, top, 2, bot - top); // stile joints
      const c = jit(r, P.wood, 0.07, 3, 0.08); g.fillStyle = c; g.fillRect(x0, py0, x1 - x0, py1 - py0);
      g.save(); g.beginPath(); g.rect(x0, py0, x1 - x0, py1 - py0); g.clip();
      for (let k = 0; k < 11; k++) { // vertical grain, with a cathedral arch in the middle
        const x = x0 + (k + 0.5) * (x1 - x0) / 11 + U(r, -3, 3); g.strokeStyle = pick(r, ['rgba(55,25,10,.22)', 'rgba(70,32,12,.18)', 'rgba(255,215,170,.12)']); g.lineWidth = U(r, 1, 2.6);
        g.beginPath(); g.moveTo(x, py1); g.bezierCurveTo(x + U(r, -5, 5), py1 - 120, x + (x - (x0 + x1) / 2) * 0.25, py0 + 60, (x0 + x1) / 2 + (x - (x0 + x1) / 2) * 0.35, py0 + U(r, 20, 60)); g.stroke();
      }
      blotch(g, (x0 + x1) / 2, (py0 + py1) * 0.5, (x1 - x0) * 0.6, (py1 - py0) * 0.5, '#ffd9a0', 0.1);
      g.restore();
      // bevel: lit top / left, shaded bottom / right (room light from above)
      g.fillStyle = 'rgba(255,220,170,.32)'; g.beginPath(); g.moveTo(x0, py0); g.lineTo(x1, py0); g.lineTo(x1 - bev, py0 + bev); g.lineTo(x0 + bev, py0 + bev); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,220,170,.16)'; g.beginPath(); g.moveTo(x0, py0); g.lineTo(x0 + bev, py0 + bev); g.lineTo(x0 + bev, py1 - bev); g.lineTo(x0, py1); g.closePath(); g.fill();
      g.fillStyle = 'rgba(35,15,6,.38)'; g.beginPath(); g.moveTo(x0, py1); g.lineTo(x1, py1); g.lineTo(x1 - bev, py1 - bev); g.lineTo(x0 + bev, py1 - bev); g.closePath(); g.fill();
      g.fillStyle = 'rgba(35,15,6,.24)'; g.beginPath(); g.moveTo(x1, py0); g.lineTo(x1, py1); g.lineTo(x1 - bev, py1 - bev); g.lineTo(x1 - bev, py0 + bev); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(35,15,6,.5)'; g.lineWidth = 1.5; g.strokeRect(x0, py0, x1 - x0, py1 - py0);
    }
    // scuffs at chair height, baseboard
    for (let i = 0; i < 26; i++) { const x = r() * W, y = U(r, bot - 140, bot - 60); g.strokeStyle = pick(r, ['rgba(255,225,190,.25)', 'rgba(30,15,8,.25)']); g.lineWidth = U(r, 1, 2.5); g.beginPath(); g.moveTo(x, y); g.lineTo(x + U(r, 10, 40), y + U(r, -3, 3)); g.stroke(); }
    g.fillStyle = tone(P.wood, 0.62); g.fillRect(0, bot, W, base);
    g.fillStyle = 'rgba(255,214,160,.3)'; g.fillRect(0, bot, W, 3);
    edgeShade(g, W, H, 110, 0.24, 120, 0.22, 70, 0.16);
  });
}

/** basket-weave oak parquet: 0.3 m modules of 4 strips, 2048 px = 2.4 m. Room floor 7 x 6 m -> rep(t, 2.9, 2.5). */
export function parquetTex(o = {}) {
  const cols = o.cols || ['#c88d50', '#bb7f45', '#d29a5c', '#c18649', '#b87a42'];
  return ptex('parquet' + JSON.stringify(o), 2048, 2048, (g, r, W, H) => {
    const M = 256, s = M / 4;
    g.fillStyle = '#5a3418'; g.fillRect(0, 0, W, H);
    for (let j = 0; j < H / M; j++) for (let i = 0; i < W / M; i++) {
      const hor = (i + j) % 2 === 0;
      for (let k = 0; k < 4; k++) {
        const x = i * M + (hor ? 0 : k * s), y = j * M + (hor ? k * s : 0), w = hor ? M : s, h = hor ? s : M;
        g.fillStyle = jit(r, pick(r, cols), 0.07, 3, 0.08); g.fillRect(x + 1.2, y + 1.2, w - 2.4, h - 2.4);
        g.save(); g.beginPath(); g.rect(x + 1.2, y + 1.2, w - 2.4, h - 2.4); g.clip();
        for (let q = 0; q < 5; q++) {
          const c = pick(r, ['rgba(95,50,20,.2)', 'rgba(110,60,25,.16)', 'rgba(255,225,180,.12)']), lw = U(r, 1, 2.4);
          if (hor) wavy(g, r, x, x + w, y + U(r, 6, s - 6), U(r, 1, 3), lw, c, 24);
          else { g.save(); g.translate(x + w, y); g.rotate(Math.PI / 2); wavy(g, r, 0, h, U(r, 6, s - 6), U(r, 1, 3), lw, c, 24); g.restore(); }
        }
        if (r() < 0.12) blotch(g, x + U(r, 0, w), y + U(r, 0, h), 10, 6, '#5a2e12', 0.35, hor ? 0 : 1.57); // knot
        g.fillStyle = 'rgba(255,230,190,.18)'; hor ? g.fillRect(x, y + 1, w, 2) : g.fillRect(x + 1, y, 2, h); // lit lip
        g.restore();
      }
    }
    blotches(g, r, W, H, 18, ['#f0c890', '#6a3a18'], 140, 420, 0.05, 0.09);
    speckle(g, r, W, H, 2500, ['#5a3010', '#f2d2a0'], 1, 2.2, 0.18);
  });
}

/** patterned wool rug (not tiled): red field, diamond lattice, navy / gold border, central medallion, fringe. */
export function rugTex(o = {}) {
  const P = { field: '#9c3036', field2: '#8a282f', navy: '#253863', gold: '#e0ae4e', cream: '#f2e5c8', ...o };
  return ptex('rug' + JSON.stringify(o), 2048, 1280, (g, r, W, H) => {
    const fr = 34; // fringe
    g.fillStyle = P.cream; g.fillRect(0, 0, W, H);
    for (let y = 4; y < H; y += 7) { g.strokeStyle = rgba('#d9c9a4', 0.9); g.lineWidth = 3; for (const x0 of [0, W - fr]) { g.beginPath(); g.moveTo(x0 + U(r, 0, 4), y); g.lineTo(x0 + fr - U(r, 0, 4), y + U(r, -2, 2)); g.stroke(); } }
    const X0 = fr, X1 = W - fr, bw = 120;
    g.fillStyle = P.navy; g.fillRect(X0, 0, X1 - X0, H);
    g.fillStyle = P.gold; g.fillRect(X0 + 18, 18, X1 - X0 - 36, H - 36);
    g.fillStyle = P.navy; g.fillRect(X0 + 30, 30, X1 - X0 - 60, H - 60);
    // border motif: small cream / red diamonds in the navy band
    for (let x = X0 + 60; x < X1 - 40; x += 56) for (const y of [75, H - 75]) { g.fillStyle = (x / 56) % 2 < 1 ? P.cream : P.field; g.beginPath(); g.moveTo(x, y - 22); g.lineTo(x + 16, y); g.lineTo(x, y + 22); g.lineTo(x - 16, y); g.closePath(); g.fill(); }
    for (let y = 130; y < H - 120; y += 56) for (const x of [X0 + 75, X1 - 75]) { g.fillStyle = (y / 56) % 2 < 1 ? P.cream : P.field; g.beginPath(); g.moveTo(x, y - 22); g.lineTo(x + 16, y); g.lineTo(x, y + 22); g.lineTo(x - 16, y); g.closePath(); g.fill(); }
    g.fillStyle = P.gold; g.fillRect(X0 + bw, bw, X1 - X0 - 2 * bw, H - 2 * bw);
    const fx0 = X0 + bw + 10, fy0 = bw + 10, fw = X1 - X0 - 2 * bw - 20, fh = H - 2 * bw - 20;
    g.fillStyle = P.field; g.fillRect(fx0, fy0, fw, fh);
    g.save(); g.beginPath(); g.rect(fx0, fy0, fw, fh); g.clip();
    for (let y = fy0; y < fy0 + fh; y += 24) { g.fillStyle = rgba(P.field2, U(r, 0.2, 0.6)); g.fillRect(fx0, y, fw, 24); } // abrash bands
    const d = 120; g.strokeStyle = rgba(P.gold, 0.75); g.lineWidth = 5;
    for (let k = -fh; k < fw + fh; k += d) { g.beginPath(); g.moveTo(fx0 + k, fy0); g.lineTo(fx0 + k + fh, fy0 + fh); g.stroke(); g.beginPath(); g.moveTo(fx0 + k, fy0 + fh); g.lineTo(fx0 + k + fh, fy0); g.stroke(); }
    for (let y = fy0 + d / 2; y < fy0 + fh; y += d / 2) for (let x = fx0 + ((Math.round((y - fy0) / (d / 2))) % 2 ? 0 : d / 2); x < fx0 + fw + d; x += d) {
      g.fillStyle = P.navy; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.fillStyle = P.cream; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
    }
    // central medallion
    const cx = W / 2, cy = H / 2;
    const star = (R, rr, n, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n, q = i % 2 ? rr : R; g.lineTo(cx + Math.cos(a) * q * 1.45, cy + Math.sin(a) * q); } g.closePath(); g.fill(); };
    star(300, 240, 12, P.gold); star(285, 228, 12, P.navy); star(200, 160, 8, P.cream); star(185, 148, 8, P.field); star(110, 70, 8, P.gold); star(60, 40, 6, P.navy);
    g.restore();
    // wool: speckle, wear in the middle (traffic), slight edge soil
    speckle(g, r, W, H, 14000, ['#2a1416', '#fff2d8', '#6a1c22'], 1.2, 2.6, 0.14);
    blotch(g, W * 0.45, H * 0.55, 620, 380, '#f4d9b0', 0.12);
    blotches(g, r, W, H, 10, ['#3a1a1a'], 100, 250, 0.05, 0.09);
  });
}

/** book-matched walnut veneer for the table top (2.7 x 1.05 m box: one image per face, rep 1 x 1). */
export function walnutTex(o = {}) {
  const base = o.base || '#7a4426';
  return ptex('walnut' + base, 2048, 1024, (g, r, W, H) => {
    const leaves = 4, lh = H / leaves;
    for (let l = 0; l < leaves; l++) {
      const y0 = l * lh; g.fillStyle = jit(r, base, 0.05, 3, 0.06); g.fillRect(0, y0, W, lh);
      g.save(); g.beginPath(); g.rect(0, y0, W, lh); g.clip();
      const xa = U(r, W * 0.3, W * 0.7), wa = U(r, 380, 640), flip = l % 2 ? -1 : 1; // cathedral apex, mirrored per leaf
      for (let k = 0; k < 26; k++) {
        const off = (k / 26) * lh * 1.4 - lh * 0.2, amp = U(r, 2, 6);
        g.strokeStyle = pick(r, ['rgba(50,22,8,.38)', 'rgba(60,28,10,.28)', 'rgba(40,16,6,.45)', 'rgba(190,120,70,.22)']); g.lineWidth = U(r, 1.2, 3.4);
        g.beginPath();
        for (let x = -20; x <= W + 20; x += 16) {
          const bump = Math.pow(Math.max(0, 1 - Math.abs(x - xa) / (wa * (1 - k / 40))), 1.6) * lh * 0.55;
          const y = flip > 0 ? y0 + lh - off + bump - lh * 0.1 + Math.sin(x * 0.006 + k) * amp : y0 + off - bump + lh * 0.1 + Math.sin(x * 0.006 + k) * amp;
          x === -20 ? g.moveTo(x, y) : g.lineTo(x, y);
        }
        g.stroke();
      }
      for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(30,12,4,.35)'; g.fillRect(r() * W, y0 + r() * lh, U(r, 6, 22), 1.2); } // pores
      g.restore();
      g.fillStyle = 'rgba(30,12,4,.55)'; g.fillRect(0, y0, W, 1.5); // leaf seam
    }
    // polish: soft long reflections + darker worn edge, two faint cup rings
    blotch(g, W * 0.4, H * 0.35, 900, 120, '#ffe0b8', 0.16, -0.08);
    blotch(g, W * 0.75, H * 0.7, 600, 90, '#ffe0b8', 0.1, -0.05);
    edgeShade(g, W, H, 50, 0.3, 40, 0.3, 40, 0.3);
    for (let i = 0; i < 3; i++) { g.strokeStyle = 'rgba(235,205,170,.2)'; g.lineWidth = 4; g.beginPath(); g.arc(U(r, 300, W - 300), U(r, 200, H - 200), U(r, 34, 44), 0, U(r, 4, 6.28)); g.stroke(); }
  });
}

/** chalkboard slate (a CANVAS: world.js drawBoard() draws its text on top every frame via g.drawImage). */
export function chalkSlate(w = 1024, h = 576) {
  return pcanvas('slate' + w, w, h, (g, r, W, H) => {
    g.fillStyle = '#2d4a3b'; g.fillRect(0, 0, W, H);
    blotches(g, r, W, H, 14, ['#3d6050', '#24392f'], 80, 260, 0.25, 0.45, 1, false);
    g.lineCap = 'round';
    for (let i = 0; i < 14; i++) { // eraser sweeps
      const y = r() * H, x = r() * W * 0.6; g.strokeStyle = `rgba(225,235,225,${U(r, 0.025, 0.05)})`; g.lineWidth = U(r, 30, 60);
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 150, y + U(r, -30, 30), x + 300, y + U(r, -30, 30), x + U(r, 300, 600), y + U(r, -20, 20)); g.stroke();
    }
    for (let i = 0; i < 5; i++) { const x = U(r, 100, W - 100), y = U(r, 80, H - 80); g.strokeStyle = 'rgba(225,235,225,.03)'; g.lineWidth = 40; g.beginPath(); g.arc(x, y, U(r, 40, 90), 0, 6); g.stroke(); }
    g.fillStyle = 'rgba(230,238,230,.08)'; g.font = 'italic 34px serif';
    const ghost = ['E = 83 GPa', 'Ni 55%  Ti 45%', 'T > 70 C', '1961', 'σ = E ε', 'B2 → B19\'', 'NOL'];
    for (let i = 0; i < 9; i++) { g.save(); g.translate(U(r, 40, W - 300), U(r, 160, H - 30)); g.rotate(U(r, -0.06, 0.06)); g.fillText(pick(r, ghost), 0, 0); g.restore(); }
    speckle(g, r, W, H, 2500, ['#e6eee6', '#1a2a22'], 1, 2, 0.12);
    const gr = g.createLinearGradient(0, H, 0, H - 50); gr.addColorStop(0, 'rgba(230,236,226,.28)'); gr.addColorStop(1, 'rgba(230,236,226,0)'); g.fillStyle = gr; g.fillRect(0, H - 50, W, 50);
  });
}

/** button-tufted leather (chairs). One image per box face; buttons in a diamond grid. */
export function leatherTex(base = '#3f6a52') {
  return ptex('leather' + base, 1024, 1024, (g, r, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    blotches(g, r, W, H, 30, [tone(base, 1.35), tone(base, 0.65)], 60, 200, 0.12, 0.22);
    const nx = 4, ny = 4, dx = W / nx, dy = H / ny, B = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { if ((i + j) % 2) continue; B.push([i * dx, j * dy]); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) blotch(g, (i + 0.5) * dx, (j + 0.5) * dy - dy * 0.12, dx * 0.55, dy * 0.42, tone(base, 1.6, 0.9), 0.28); // pillows
    g.lineCap = 'round';
    for (const [x, y] of B) for (const [ox, oy] of [[dx, dy], [-dx, dy], [dx, -dy], [-dx, -dy]]) { // pleats between buttons
      g.strokeStyle = rgba(tone(base, 0.35), 0.55); g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + ox * 0.5, y + oy * 0.5); g.stroke();
      g.strokeStyle = rgba(tone(base, 1.7), 0.25); g.lineWidth = 2; g.beginPath(); g.moveTo(x + 4, y - 3); g.lineTo(x + ox * 0.5 + 4, y + oy * 0.5 - 3); g.stroke();
    }
    for (const [x, y] of B) wrap(W, H, x, y, 20, (X, Y) => rivet(g, X, Y, 11, tone(base, 0.4), rgba(tone(base, 1.9), 0.7)));
    speckle(g, r, W, H, 9000, [tone(base, 0.55), tone(base, 1.4)], 1, 2.4, 0.16);
    for (let i = 0; i < 18; i++) { const x = r() * W, y = r() * H; g.strokeStyle = rgba(tone(base, 1.8), 0.22); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20, y + U(r, -10, 10), x + U(r, 30, 60), y + U(r, -6, 6)); g.stroke(); } // wear creases
    g.strokeStyle = rgba(tone(base, 0.45), 0.8); g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14); // piping
    g.strokeStyle = rgba(tone(base, 1.7), 0.35); g.lineWidth = 3; g.strokeRect(12, 12, W - 24, H - 24);
  });
}

/** generic dark wood for trims, legs, frames, skirting (long grain along u). */
export function woodTrimTex(base = '#6b4426') {
  return ptex('trim' + base, 512, 512, (g, r, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 34; k++) wavy(g, r, 0, W, r() * H, U(r, 1, 4), U(r, 1, 2.5), pick(r, ['rgba(40,18,6,.28)', 'rgba(40,18,6,.2)', 'rgba(255,215,165,.14)']), 24);
    blotches(g, r, W, H, 8, [tone(base, 1.3), tone(base, 0.7)], 40, 120, 0.12, 0.2, 2.5);
  });
}

// ================================================================ EXTERIOR (NOL)
/** running-bond brick, 16 bricks x 32 courses per tile. Building 30 x 7.2 m: rep(t, 8, 3) -> 0.23 x 0.075 m bricks. */
export function brickHD(base = '#a5523e', mortar = '#d2c3aa') {
  return ptex('brickHD' + base + mortar, 1024, 1024, (g, r, W, H) => {
    g.fillStyle = mortar; g.fillRect(0, 0, W, H); speckle(g, r, W, H, 6000, [tone(mortar, 0.8), tone(mortar, 1.1)], 1, 2, 0.5);
    const nx = 16, ny = 32, bw = W / nx, bh = H / ny, j = 2;
    const fams = [base, jit(r, base, 0.05, 6, 0.1), tone(base, 1.08, 1.05), tone(base, 0.92, 0.95)];
    for (let row = 0; row < ny; row++) for (let i = 0; i < nx; i++) {
      let c = jit(r, pick(r, fams), 0.14, 5, 0.14); const u = r(); if (u < 0.1) c = tone(c, 0.66); else if (u > 0.93) c = tone(c, 1.22, 0.8);
      const x = i * bw + (row % 2) * bw / 2, y = row * bh;
      wrap(W, H, x + bw / 2, y + bh / 2, bw, (X) => {
        const x0 = X - bw / 2 + j, y0 = y + j, w = bw - 2 * j, h = bh - 2 * j;
        g.fillStyle = c; g.fillRect(x0, y0, w, h);
        g.fillStyle = 'rgba(255,232,205,.2)'; g.fillRect(x0, y0, w, 2.5);
        g.fillStyle = 'rgba(60,24,16,.24)'; g.fillRect(x0, y0 + h - 3, w, 3);
        g.fillStyle = 'rgba(40,16,10,.25)'; for (let k = 0; k < 4; k++) g.fillRect(x0 + 3 + ((k * 37 + row * 11 + i * 7) % (w - 6)), y0 + 3 + ((k * 13 + i * 5) % (h - 6)), 2, 2);
        if ((row * 31 + i * 17) % 23 === 0) { g.fillStyle = mortar; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + 9, y0); g.lineTo(x0, y0 + 8); g.closePath(); g.fill(); } // chipped corner
      }, false);
    }
    blotches(g, r, W, H, 12, ['#2e2220', '#f2e8d8', '#5a5040'], 60, 200, 0.06, 0.12);
    for (let i = 0; i < 4; i++) crack(g, r, r() * W, r() * H, U(r, 50, 120), 'rgba(50,30,25,.45)', 1.2, U(r, 1.2, 1.9));
  });
}

/** lawn, 1024 px = 4 m (plane 80 x 220 -> rep(t, 20, 55)): broad patches, faint mowing stripes, tufts, clover, flowers. */
export function lawnTex(base = '#6fa046') {
  return ptex('lawn' + base, 1024, 1024, (g, r, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,200,.06)' : 'rgba(20,60,10,.05)'; g.fillRect(0, i * H / 8, W, H / 8); }
    blotches(g, r, W, H, 22, ['#8cbd57', '#4f8432', '#a3ad4c', '#5f9a3c'], 100, 300, 0.22, 0.38);
    g.lineCap = 'round';
    for (let i = 0; i < 3200; i++) {
      const x = r() * W, y = r() * H, l = U(r, 6, 14); g.strokeStyle = pick(r, ['#5a8e36', '#8cc458', '#4c7c2c', '#9dcf66', '#6aa443']); g.lineWidth = U(r, 1.5, 2.5);
      g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x - 4 + U(r, -2, 2), y - l); g.moveTo(x + 2, y); g.lineTo(x + 4 + U(r, -2, 2), y - l * 0.8); g.stroke();
    }
    for (let i = 0; i < 60; i++) { const x = r() * W, y = r() * H; g.fillStyle = '#4e8a36'; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + Math.cos(k * 2.1) * 4, y + Math.sin(k * 2.1) * 4, 3.4, 0, 7); g.fill(); } }
    for (let i = 0; i < 24; i++) { const x = r() * W, y = r() * H, c = pick(r, ['#fbf6e8', '#f4d84a', '#fbf6e8']), fr = U(r, 2.5, 3.8); wrap(W, H, x, y, 6, (X, Y) => { g.fillStyle = c; g.beginPath(); g.arc(X, Y, fr, 0, 7); g.fill(); g.fillStyle = '#e8b43a'; g.beginPath(); g.arc(X, Y, 1.2, 0, 7); g.fill(); }); }
    blotches(g, r, W, H, 4, ['#9a8450'], 20, 50, 0.25, 0.4);
  });
}

/** asphalt lot, 1024 px = 4 m (lot 16 x 7 -> rep(t, 4, 1.75)): aggregate, cracks + tar seal, oil drips, fading. */
export function asphaltHD(base = '#5f6068') {
  return ptex('asphalt' + base, 1024, 1024, (g, r, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    blotches(g, r, W, H, 18, [tone(base, 1.25), tone(base, 0.75), '#6e6658'], 90, 300, 0.12, 0.22);
    speckle(g, r, W, H, 14000, ['#9b9ba3', '#3a3a42', '#7a7670', '#2e2e34'], 1, 2.6, 0.45);
    for (let i = 0; i < 6; i++) { const x = r() * W, y = r() * H, l = U(r, 120, 300); crack(g, r, x, y, l, 'rgba(40,40,46,.55)', 5, U(r, 0, 6.28)); }
    for (let i = 0; i < 9; i++) crack(g, r, r() * W, r() * H, U(r, 40, 120), 'rgba(30,30,36,.7)', 1.5);
    for (let i = 0; i < 7; i++) { const x = r() * W, y = r() * H, a = U(r, 30, 70), b = U(r, 18, 40), t = r() * 3; wrap(W, H, x, y, 80, (X, Y) => { blotch(g, X, Y, a, b, '#26262c', 0.4, t); }); }
  });
}

/** concrete slabs (walks, steps, portico, hangar floor). o: { base, slab (px between joints), oil, tyre, size }
 *  1024 px = 4 m by default: walk 2.2 x 12 -> rep(t, .55, 3); hangar floor 26 x 30 -> rep(t, 6.5, 7.5). */
export function concreteHD(o = {}) {
  const P = { base: '#c3bcae', slab: 512, oil: false, tyre: false, size: 1024, stains: 10, stainA: 0.18, oilA: 0.45, oils: 9, broad: 0, lanes: false, ...o };
  return ptex('concrete' + JSON.stringify(P), P.size, P.size, (g, r, W, H) => {
    g.fillStyle = P.base; g.fillRect(0, 0, W, H);
    if (P.slab) for (let y = 0; y < H; y += P.slab) for (let x = 0; x < W; x += P.slab) { g.fillStyle = rgba(jit(r, P.base, 0.06, 3, 0.1), 0.7); g.fillRect(x, y, P.slab, P.slab); }
    blotches(g, r, W, H, 22, [tone(P.base, 1.12), tone(P.base, 0.84), '#b8a888'], 60, 240, 0.1, 0.2);
    for (let i = 0; i < 30; i++) { const x = r() * W, y = r() * H; g.strokeStyle = 'rgba(255,250,240,.035)'; g.lineWidth = U(r, 8, 18); g.beginPath(); g.arc(x, y, U(r, 40, 110), U(r, 0, 3), U(r, 3, 5)); g.stroke(); } // float marks
    speckle(g, r, W, H, Math.round(W * H / 120), [tone(P.base, 0.6), tone(P.base, 1.2), '#8a8478'], 1, 2.2, 0.3);
    for (let i = 0; i < P.stains; i++) { const x = r() * W, y = r() * H, rr = U(r, 30, 90), e = U(r, 0.5, 1), t = r() * 3; wrap(W, H, x, y, rr, (X, Y) => blotch(g, X, Y, rr, rr * e, '#6e6252', P.stainA, t)); }
    if (P.oil) for (let i = 0; i < P.oils; i++) { const x = r() * W, y = r() * H, rr = U(r, 25, 70), t = r() * 3; wrap(W, H, x, y, rr * 1.3, (X, Y) => { blotch(g, X, Y, rr, rr * 0.7, '#2c2620', P.oilA, t); blotch(g, X + rr * 0.3, Y, rr * 1.3, rr * 0.9, '#4a3e30', 0.15, t + 1); }); }
    if (P.tyre) for (let i = 0; i < 6; i++) { const y = r() * H, c = r() * 0.5; g.strokeStyle = 'rgba(40,36,34,.08)'; g.lineWidth = U(r, 14, 26); g.beginPath(); g.moveTo(-20, y); g.bezierCurveTo(W * 0.3, y + c * 200, W * 0.6, y - c * 200, W + 20, y + U(r, -40, 40)); g.stroke(); }
    for (let i = 0; i < 5; i++) crack(g, r, r() * W, r() * H, U(r, 60, 180), 'rgba(70,62,54,.5)', 1.3);
    if (P.broad) blotches(g, r, W, H, 16, [tone(P.base, 1.25), tone(P.base, 0.7)], W * 0.08, W * 0.2, P.broad * 0.6, P.broad);
    if (P.lanes) for (const lx of [0.18, 0.86]) { // worn painted safety lanes (vertical in canvas = along the hangar depth)
      const x = lx * W, lw = W * 0.0125; g.fillStyle = '#e6b632'; g.fillRect(x, 0, lw, H);
      for (let k = 0; k < 160; k++) { g.fillStyle = rgba(P.base, U(r, 0.5, 0.95)); g.beginPath(); g.ellipse(x + U(r, 0, lw), r() * H, U(r, 2, 8), U(r, 4, 26), 0, 0, 7); g.fill(); }
    }
    if (P.slab) { // saw-cut joints: thin dark line + light lip
      for (let k = 0; k <= W; k += P.slab) { g.fillStyle = 'rgba(70,62,54,.6)'; g.fillRect(k - 1.5, 0, 3, H); g.fillRect(0, k - 1.5, W, 3); g.fillStyle = 'rgba(255,250,240,.25)'; g.fillRect(k + 1.5, 0, 1.5, H); g.fillRect(0, k + 1.5, W, 1.5); }
    }
  });
}

/** leafy dabs for tree / hedge icosahedra (their sphere-like UVs: v = 1 at the top -> canvas top is lit). */
export function foliageTex(base = '#4f8a3c') {
  return ptex('foliage' + base, 512, 512, (g, r, W, H) => {
    g.fillStyle = tone(base, 0.8); g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) {
      const x = r() * W, y = r() * H, lit = 1 - y / H, c = tone(jit(r, base, 0.1, 6, 0.1), 0.7 + lit * 0.6 + U(r, -0.1, 0.15));
      wrap(W, H, x, y, 14, (X, Y) => { g.fillStyle = c; g.beginPath(); g.ellipse(X, Y, U(r, 5, 12), U(r, 3, 7), r() * 3, 0, 7); g.fill(); }, false);
    }
    for (let i = 0; i < 120; i++) { g.fillStyle = rgba(tone(base, 0.4), 0.55); g.beginPath(); g.arc(r() * W, r() * H, U(r, 2, 5), 0, 7); g.fill(); } // gaps
    for (let i = 0; i < 70; i++) { g.fillStyle = rgba(tone(base, 1.6, 0.8), 0.6); g.beginPath(); g.ellipse(r() * W, r() * H * 0.5, U(r, 3, 7), U(r, 2, 4), r() * 3, 0, 7); g.fill(); } // sun dabs
  });
}

// ================================================================ PARADE SQUARE
/** flagstone paving, 8 x 8 slabs per 1024 tile (plane 60 x 60 -> rep(t, 10, 10): 0.75 m slabs). */
export function pavingHD(base = '#d9bf9a', joint = '#8e7a62') {
  return ptex('paving' + base, 1024, 1024, (g, r, W, H) => {
    g.fillStyle = joint; g.fillRect(0, 0, W, H);
    const n = 8, s = W / n, j = 1.6;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const x0 = x * s + j, y0 = y * s + j, w = s - 2 * j, c = jit(r, base, 0.08, 4, 0.14);
      g.fillStyle = c; g.fillRect(x0, y0, w, w);
      g.save(); g.beginPath(); g.rect(x0, y0, w, w); g.clip();
      blotch(g, x0 + U(r, 0, w), y0 + U(r, 0, w), w * 0.7, w * 0.5, pick(r, [tone(c, 1.12), tone(c, 0.88)]), 0.35);
      g.fillStyle = 'rgba(255,245,225,.25)'; g.fillRect(x0, y0, w, 3); g.fillRect(x0, y0, 3, w);
      g.fillStyle = 'rgba(80,55,40,.18)'; g.fillRect(x0, y0 + w - 4, w, 4); g.fillRect(x0 + w - 4, y0, 4, w);
      if (r() < 0.18) crack(g, r, x0 + U(r, 0, w), y0 + U(r, 0, w), U(r, 40, 100), 'rgba(90,64,48,.5)', 1.2);
      if (r() < 0.12) { g.fillStyle = tone(c, 0.82); g.beginPath(); g.moveTo(x0 + w, y0 + w); g.lineTo(x0 + w - U(r, 20, 40), y0 + w); g.lineTo(x0 + w, y0 + w - U(r, 20, 40)); g.closePath(); g.fill(); }
      g.restore();
    }
    speckle(g, r, W, H, 7000, ['#7a6450', '#f2e2c8'], 1, 2.2, 0.22);
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(70,60,60,.3)'; g.beginPath(); g.arc(r() * W, r() * H, U(r, 2, 4), 0, 7); g.fill(); } // gum
    blotches(g, r, W, H, 10, ['#6a5040', '#fff4dc'], 80, 220, 0.06, 0.1);
  });
}

/** plaster facade, 1024 x 2048 = 4 m x 7 m (box 22 x 7 -> rep(t, 5.5, 1)): mottling, plinth, rain streaks, cracks,
 *  flaked patches showing brick. */
export function plasterHD(base = '#e8c595', flakes = 1) {
  return ptex('plaster' + base + flakes, 1024, 2048, (g, r, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    blotches(g, r, W, H, 40, [tone(base, 1.1), tone(base, 0.86), tone(base, 0.95, 1.3)], 60, 260, 0.1, 0.2, 1, false);
    for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * H; g.strokeStyle = rgba(tone(base, 1.12), 0.12); g.lineWidth = U(r, 10, 22); g.beginPath(); g.arc(x, y, U(r, 40, 90), U(r, 0, 3), U(r, 3, 4.5)); g.stroke(); }
    speckle(g, r, W, H, 9000, [tone(base, 0.75), tone(base, 1.15)], 1, 2, 0.2);
    for (let i = 0; i < 22; i++) { // rain streaks from the cornice
      const x = r() * W, l = U(r, 120, 700), w = U(r, 6, 22);
      wrap(W, H, x, 0, w, (X) => { const gr = g.createLinearGradient(0, 0, 0, l); gr.addColorStop(0, 'rgba(90,70,55,.22)'); gr.addColorStop(1, 'rgba(90,70,55,0)'); g.fillStyle = gr; g.fillRect(X - w / 2, 0, w, l); }, false);
    }
    for (let i = 0; i < flakes; i++) { // flaked plaster showing brick
      const cx = r() * (W - 200) + 100, cy = U(r, H * 0.55, H - 400), pts = []; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28, q = U(r, 30, 70); pts.push([cx + Math.cos(a) * q * 1.4, cy + Math.sin(a) * q]); }
      g.save(); g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = '#d8c6aa'; g.fill(); g.clip();
      for (let yy = cy - 90; yy < cy + 90; yy += 22) for (let xx = cx - 130 + ((yy / 22) % 2) * 30; xx < cx + 130; xx += 60) { g.fillStyle = jit(r, '#b45e44', 0.1); g.fillRect(xx + 2, yy + 2, 56, 18); }
      g.restore(); g.strokeStyle = rgba(tone(base, 0.55), 0.7); g.lineWidth = 2.5; g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
      g.strokeStyle = 'rgba(255,248,230,.5)'; g.lineWidth = 2; g.beginPath(); pts.slice(0, 5).forEach(([x, y], k) => (k ? g.lineTo(x, y - 3) : g.moveTo(x, y - 3))); g.stroke();
    }
    for (let i = 0; i < 7; i++) crack(g, r, r() * W, U(r, 100, H - 300), U(r, 80, 220), rgba(tone(base, 0.5), 0.6), 1.4, U(r, 1.2, 2.0));
    const ph = Math.round(H * 0.1); // plinth 0.7 m
    g.fillStyle = tone(base, 0.72, 0.7); g.fillRect(0, H - ph, W, ph);
    g.save(); g.translate(0, H - ph); blotches(g, r, W, ph, 10, [tone(base, 0.6)], 40, 120, 0.15, 0.25, 1, false); g.restore();
    g.fillStyle = 'rgba(255,245,225,.45)'; g.fillRect(0, H - ph, W, 4); g.fillStyle = 'rgba(60,40,30,.35)'; g.fillRect(0, H - ph + 4, W, 4);
    const gr = g.createLinearGradient(0, H - ph, 0, H - ph - 160); gr.addColorStop(0, 'rgba(90,70,55,.22)'); gr.addColorStop(1, 'rgba(90,70,55,0)'); g.fillStyle = gr; g.fillRect(0, H - ph - 160, W, 160); // splash
    const gt = g.createLinearGradient(0, 0, 0, 60); gt.addColorStop(0, 'rgba(60,40,30,.3)'); gt.addColorStop(1, 'rgba(60,40,30,0)'); g.fillStyle = gt; g.fillRect(0, 0, W, 60); // under the cornice
  });
}

// ================================================================ HANGAR
/** corrugated sheet for the Quonset arch (cylinder: u around the arc, v along the hangar). 1024 px = 4 x 4 m:
 *  ridges along u every 19 px (0.075 m), sheet laps every 1/3 tile with rivets, rust and dirt runs along the ribs.
 *  Arch (arc ~28 m, length 26 m) -> rep(t, 7, 6.5). */
export function corrugatedTex(base = '#7b8396') {
  return ptex('corr' + base, 1024, 1024, (g, r, W, H) => {
    const p = H / 54;
    for (let i = 0; i < 54; i++) {
      const y = i * p, gr = g.createLinearGradient(0, y, 0, y + p);
      gr.addColorStop(0, tone(base, 0.78)); gr.addColorStop(0.35, tone(base, 1.18)); gr.addColorStop(0.55, tone(base, 1.05)); gr.addColorStop(1, tone(base, 0.72));
      g.fillStyle = gr; g.fillRect(0, y, W, p + 0.5);
    }
    const sw = W / 3;
    for (let s = 0; s < 3; s++) for (let q = 0; q < 3; q++) { g.fillStyle = rgba(pick(r, [tone(base, 1.2), tone(base, 0.8), tone(base, 1, 1.4)]), 0.12); g.fillRect(s * sw, q * H / 3, sw, H / 3); }
    for (let i = 0; i < 26; i++) { // runs along the ribs
      const y = r() * H, x = r() * W, l = U(r, 80, 420), c = pick(r, ['#8a5a3a', '#3a3a40', '#9a6a40']);
      wrap(W, H, x + l / 2, y, l, (X, Y) => { const gr = g.createLinearGradient(X - l / 2, 0, X + l / 2, 0); gr.addColorStop(0, rgba(c, 0.3)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.fillRect(X - l / 2, Y, l, U(r, 3, 8)); });
    }
    blotches(g, r, W, H, 12, ['#2e3038', '#a87048'], 40, 160, 0.06, 0.12);
    for (let s = 0; s <= 3; s++) {
      const x = s * sw; g.fillStyle = 'rgba(25,25,32,.5)'; g.fillRect(x - 2, 0, 4, H); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 2, 0, 2, H);
      for (let i = 0; i < 27; i++) rivet(g, x + 7, (i * 2 + 0.5) * p, 3, '#3a3c46');
    }
    for (let q = 1; q <= 3; q++) { const y = q * H / 3; g.fillStyle = 'rgba(25,25,32,.35)'; g.fillRect(0, y - 1.5, W, 3); }
  });
}

/** painted steel plates with rivets, chipped paint (red-oxide primer), drips, scuffs, bottom grime.
 *  key: cache key; w x h canvas px for nx x ny plates. Back wall 18 x 9 (3 x 3 m plates): steelTex('#59617a') ->
 *  rep(t, 6, 3). Door panels 2.6 x 6.5: steelTex('#7c86a0', 512, 1280, 1, 3) rep 1 x 1. */
export function steelTex(base = '#59617a', w = 1024, h = 1024, nx = 1, ny = 1) {
  return ptex(`steel${base}_${w}_${h}_${nx}_${ny}`, w, h, (g, r, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    const pw = W / nx, ph = H / ny;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { g.fillStyle = rgba(jit(r, base, 0.08, 4, 0.1), 0.8); g.fillRect(i * pw, j * ph, pw, ph); }
    blotches(g, r, W, H, 20, [tone(base, 1.25), tone(base, 0.72)], 50, 200, 0.1, 0.2);
    for (let i = 0; i < 60; i++) { const x = r() * W, y = r() * H; g.strokeStyle = pick(r, ['rgba(255,255,255,.16)', 'rgba(20,20,25,.18)']); g.lineWidth = U(r, 1, 2); g.beginPath(); g.moveTo(x, y); g.lineTo(x + U(r, -40, 40), y + U(r, -8, 8)); g.stroke(); } // scratches
    for (let i = 0; i < 16; i++) { // chips to primer
      const x = r() * W, y = r() * H, s = U(r, 4, 14); g.fillStyle = tone(base, 1.35); g.beginPath(); g.ellipse(x, y, s + 2, s * 0.7 + 2, r() * 3, 0, 7); g.fill();
      g.fillStyle = pick(r, ['#9a4a32', '#7a3a2a', '#5a5450']); g.beginPath(); g.ellipse(x, y, s, s * 0.7, r() * 3, 0, 7); g.fill();
    }
    for (let j = 0; j <= ny; j++) { const y = j * ph; g.fillStyle = 'rgba(20,20,28,.5)'; g.fillRect(0, y - 2, W, 4); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, y + 2, W, 2); for (let x = 14; x < W; x += 28) { rivet(g, x, y + 10, 3.6, tone(base, 0.5)); rivet(g, x, y - 10, 3.6, tone(base, 0.5)); } }
    for (let i = 0; i <= nx; i++) { const x = i * pw; g.fillStyle = 'rgba(20,20,28,.5)'; g.fillRect(x - 2, 0, 4, H); for (let y = 14; y < H; y += 28) { rivet(g, x + 10, y, 3.6, tone(base, 0.5)); rivet(g, x - 10, y, 3.6, tone(base, 0.5)); } }
    for (let i = 0; i < 18; i++) { const x = r() * W, y = r() * H, l = U(r, 30, 140); const gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(120,70,40,.3)'); gr.addColorStop(1, 'rgba(120,70,40,0)'); g.fillStyle = gr; g.fillRect(x, y, U(r, 2, 5), l); } // rust drips
    edgeShade(g, W, H, 0, 0, Math.round(H * 0.12), 0.3);
  });
}

/** wooden crate: plank face with a darker frame, diagonal brace, nails. One image per box face. */
export function crateTex(base = '#c9a067') {
  return ptex('crate' + base, 1024, 1024, (g, r, W, H) => {
    const n = 6, ph = H / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = jit(r, base, 0.07, 3, 0.1); g.fillRect(0, i * ph, W, ph);
      for (let k = 0; k < 7; k++) wavy(g, r, 0, W, i * ph + U(r, 8, ph - 8), U(r, 1, 3), U(r, 1, 2.4), pick(r, ['rgba(110,70,30,.25)', 'rgba(255,230,180,.15)']), 30);
      if (r() < 0.5) blotch(g, U(r, 100, W - 100), i * ph + ph / 2, 12, 8, '#6a4220', 0.5);
      g.fillStyle = 'rgba(60,35,15,.75)'; g.fillRect(0, i * ph - 2, W, 4);
    }
    const fw = 90, fc = tone(base, 0.82);
    const board = (x, y, w, h) => { g.fillStyle = fc; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,230,180,.25)'; g.fillRect(x, y, w, 3); g.fillStyle = 'rgba(50,25,10,.4)'; g.fillRect(x, y + h - 4, w, 4); };
    g.save(); g.translate(W / 2, H / 2); g.rotate(Math.atan2(H - 2 * fw, W - 2 * fw)); g.fillStyle = 'rgba(30,15,5,.3)'; g.fillRect(-W * 0.7, -fw / 2 + 6, W * 1.4, fw); g.fillStyle = fc; g.fillRect(-W * 0.7, -fw / 2, W * 1.4, fw); g.restore();
    board(0, 0, W, fw); board(0, H - fw, W, fw); board(0, 0, fw, H); board(W - fw, 0, fw, H);
    for (const [x, y] of [[fw / 2, fw / 2], [W - fw / 2, fw / 2], [fw / 2, H - fw / 2], [W - fw / 2, H - fw / 2]]) for (const d of [-20, 20]) rivet(g, x + d, y, 5, '#3a3436');
    blotches(g, r, W, H, 10, ['#5a4030', '#f0d8a8'], 60, 200, 0.08, 0.14);
    edgeShade(g, W, H, 40, 0.25, 60, 0.3, 30, 0.15);
  });
}

/** painted metal (missile body, cradles, lamp shades): faint brushed streaks, scuffs, chips; optional seam rings
 *  with rivets (cylinder UV: v along the axis -> horizontal canvas lines). */
export function paintedMetalTex(base = '#eeeae0', seams = 0) {
  return ptex('pmetal' + base + seams, 512, 512, (g, r, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 80; i++) { g.fillStyle = rgba(pick(r, [tone(base, 1.08), tone(base, 0.92)]), 0.25); g.fillRect(0, r() * H, W, U(r, 1, 3)); }
    blotches(g, r, W, H, 12, [tone(base, 0.8), '#8a7a6a'], 30, 120, 0.08, 0.14);
    for (let i = 0; i < 20; i++) { const x = r() * W, y = r() * H; g.strokeStyle = 'rgba(40,36,40,.18)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + U(r, -30, 30), y + U(r, -5, 5)); g.stroke(); }
    for (let k = 1; k <= seams; k++) { const y = (k * H) / (seams + 1); g.fillStyle = 'rgba(40,36,44,.45)'; g.fillRect(0, y - 1.5, W, 3); for (let x = 8; x < W; x += 22) rivet(g, x, y + 8, 2.6, tone(base, 0.55)); }
  });
}

// ================================================================ DENTIST
/** dentist walls, 2048 x 1024 (5 x 2.8 m walls): mint paint with roller stipple (top 55 %), teal cap strip,
 *  glazed white tiles with soft glaze gradient, glints, grout, a teal accent row, cove base; grime at corners. */
export function dentWallTex(o = {}) {
  const P = { paint: '#aedfcf', tile: '#f4f1e8', accent: '#36a6a0', grout: '#b9b4a8', ...o };
  return ptex('dentWall' + JSON.stringify(o), 2048, 1024, (g, r, W, H) => {
    const split = Math.round(H * 0.55);
    g.fillStyle = P.paint; g.fillRect(0, 0, W, split);
    blotches(g, r, W, split, 20, [tone(P.paint, 1.08), tone(P.paint, 0.9)], 100, 300, 0.12, 0.22, 1, false);
    speckle(g, r, W, split, 22000, [tone(P.paint, 0.88), tone(P.paint, 1.08)], 1, 2.2, 0.35);
    g.fillStyle = P.grout; g.fillRect(0, split, W, H - split);
    const tw = 64, th = 57, cap = 16;
    for (let row = 0; row * th + cap < H - split; row++) for (let i = 0; i < W / tw; i++) {
      const x0 = i * tw + 1.5, y0 = split + cap + row * th + 1.5, w = tw - 3, h = th - 3;
      const c = row === 1 ? jit(r, P.accent, 0.05, 2, 0.05) : jit(r, P.tile, 0.025, 6, 0.3);
      const gr = g.createLinearGradient(x0, y0, x0 + w, y0 + h); gr.addColorStop(0, tone(c, 1.04)); gr.addColorStop(1, tone(c, 0.93));
      g.fillStyle = gr; g.fillRect(x0, y0, w, h);
      g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(x0 + 2, y0 + 2, w - 4, 2);
      if (r() < 0.35) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 + w * 0.2, y0 + h * 0.45); g.lineTo(x0 + w * 0.42, y0 + h * 0.2); g.stroke(); }
      if (r() < 0.015) crack(g, r, x0 + w / 2, y0 + h / 2, 40, 'rgba(90,90,90,.5)', 1);
    }
    g.fillStyle = P.accent; g.fillRect(0, split, W, cap); g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(0, split + 2, W, 3); g.fillStyle = 'rgba(20,60,60,.4)'; g.fillRect(0, split + cap - 3, W, 3);
    g.fillStyle = 'rgba(30,40,40,.18)'; g.fillRect(0, split - 5, W, 5);
    g.fillStyle = tone(P.accent, 0.72); g.fillRect(0, H - 30, W, 30); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, H - 30, W, 3);
    edgeShade(g, W, H, 100, 0.2, 110, 0.18, 50, 0.12);
  });
}

/** linoleum checker floor, 4 x 4 tiles per tile (room floor 5 x 5 -> rep(t, 5, 5): 0.25 m tiles). */
export function checkerFloorTex(a = '#2ea0a6', b = '#efe8da') {
  return ptex('checker' + a + b, 1024, 1024, (g, r, W, H) => {
    const s = W / 4;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const c = jit(r, (x + y) % 2 ? a : b, 0.04, 3, 0.08); g.fillStyle = c; g.fillRect(x * s, y * s, s, s);
      g.save(); g.beginPath(); g.rect(x * s, y * s, s, s); g.clip();
      for (let k = 0; k < 500; k++) { g.fillStyle = rgba(pick(r, [tone(c, 0.85), tone(c, 1.1)]), 0.35); g.fillRect(x * s + r() * s, y * s + r() * s, U(r, 1, 3), U(r, 1, 3)); }
      blotch(g, x * s + U(r, 0, s), y * s + U(r, 0, s), s * 0.6, s * 0.3, tone(c, 1.1), 0.3, r() * 3);
      g.restore();
    }
    for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * H; g.strokeStyle = 'rgba(40,40,45,.22)'; g.lineWidth = U(r, 1.5, 3); g.beginPath(); g.arc(x, y, U(r, 10, 40), U(r, 0, 3), U(r, 3.2, 4.2)); g.stroke(); } // heel scuffs
    blotches(g, r, W, H, 8, ['#ffffff'], 120, 300, 0.06, 0.1, 3); // wax gloss streaks
    g.fillStyle = 'rgba(60,70,70,.45)'; for (let k = 0; k <= 4; k++) { g.fillRect(k * s - 1, 0, 2, H); g.fillRect(0, k * s - 1, W, 2); }
  });
}

/** channel-tufted vinyl upholstery (dental chair): vertical channels with cylindrical painted shading, stitching. */
export function vinylTex(base = '#3a9a9a') {
  return ptex('vinyl' + base, 1024, 1024, (g, r, W, H) => {
    const n = 6, cw = W / n;
    for (let i = 0; i < n; i++) {
      const gr = g.createLinearGradient(i * cw, 0, (i + 1) * cw, 0);
      gr.addColorStop(0, tone(base, 0.68)); gr.addColorStop(0.3, tone(base, 1.18)); gr.addColorStop(0.45, tone(base, 1.32, 0.85)); gr.addColorStop(0.7, tone(base, 1.0)); gr.addColorStop(1, tone(base, 0.66));
      g.fillStyle = gr; g.fillRect(i * cw, 0, cw, H);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(i * cw + 10, 0); g.lineTo(i * cw + 10, H); g.stroke(); g.setLineDash([]);
      g.fillStyle = rgba(tone(base, 0.4), 0.7); g.fillRect(i * cw - 2, 0, 4, H);
    }
    blotches(g, r, W, H, 14, [tone(base, 1.4), tone(base, 0.6)], 60, 180, 0.08, 0.16);
    for (let i = 0; i < 30; i++) { const x = r() * W, y = r() * H; g.strokeStyle = rgba(tone(base, 0.5), 0.35); g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 15, y + 10, x + U(r, 20, 50), y + U(r, -4, 12)); g.stroke(); } // creases
    speckle(g, r, W, H, 6000, [tone(base, 0.6), tone(base, 1.4)], 1, 2, 0.12);
    g.strokeStyle = rgba(tone(base, 0.45), 0.8); g.lineWidth = 12; g.strokeRect(6, 6, W - 12, H - 12);
  });
}

/** acoustic ceiling tiles in a white T-bar grid, 1024 px = 1.2 m (2 x 2 tiles of 0.6 m). Ceiling 7 x 6 -> rep(t, 5.83, 5). */
export function ceilTileTex(base = '#ede7d8') {
  return ptex('ceil' + base, 1024, 1024, (g, r, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    const s = W / 2;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      g.fillStyle = rgba(jit(r, base, 0.03, 4, 0.2), 0.8); g.fillRect(i * s, j * s, s, s);
      for (let k = 0; k < 900; k++) { g.fillStyle = 'rgba(120,110,95,.45)'; g.fillRect(i * s + U(r, 10, s - 10), j * s + U(r, 10, s - 10), 2, 2); } // pinholes
      for (let k = 0; k < 10; k++) { const x = i * s + U(r, 20, s - 60), y = j * s + U(r, 20, s - 20); g.strokeStyle = 'rgba(140,128,110,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 15, y + U(r, -8, 8), x + U(r, 25, 50), y + U(r, -5, 5)); g.stroke(); } // fissures
    }
    const x = U(r, 120, s - 120), y = U(r, 120, s - 120); blotch(g, x, y, 70, 55, '#b89a6a', 0.35); g.strokeStyle = 'rgba(150,115,70,.45)'; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, 66, 52, 0.3, 0, 7); g.stroke(); // water stain
    for (let k = 0; k <= 2; k++) { // T-bar grid with a soft shadow on the tiles
      g.fillStyle = 'rgba(80,70,60,.25)'; g.fillRect(k * s - 10, 0, 20, H); g.fillRect(0, k * s - 10, W, 20);
      g.fillStyle = '#f7f5ef'; g.fillRect(k * s - 6, 0, 12, H); g.fillRect(0, k * s - 6, W, 12);
      g.fillStyle = 'rgba(90,80,70,.35)'; g.fillRect(k * s + 4, 0, 2, H); g.fillRect(0, k * s + 4, W, 2);
    }
  });
}
