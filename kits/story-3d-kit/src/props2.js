// Props for the Nitinol video: 1961 lab, cars, trees, the accordion strip, lighter, lattice helpers.
import * as THREE from 'three';
import { toon, outlined, edges, hash, INK } from './kit.js';
import { canvasTex } from './props.js';
import { paintMat } from './shade.js';
import { foliageTex } from './paint.js';

export const inkBack = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

export function brickTex(base = '#a5523e') {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#d8c6b0'; g.fillRect(0, 0, w, h);
    const bw = 64, bh = 24;
    for (let r = 0; r < h / bh; r++) for (let c = -1; c < w / bw + 1; c++) {
      const x = c * bw + (r % 2) * bw / 2, y = r * bh; const s = 0.86 + hash(r, c) * 0.22;
      const col = new THREE.Color(base).multiplyScalar(s); g.fillStyle = '#' + col.getHexString(); g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
    for (let i = 0; i < 25; i++) { g.fillStyle = `rgba(40,25,30,${0.03 + hash(i, 4) * 0.06})`; g.beginPath(); g.ellipse(hash(i, 1) * w, hash(i, 2) * h, 20 + hash(i, 3) * 60, 10 + hash(i, 5) * 30, 0, 0, 7); g.fill(); }
  }, [1, 1]);
}
export function grassTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#7fa24e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = hash(i, 1) > 0.5 ? 'rgba(60,100,40,0.25)' : 'rgba(170,200,100,0.22)'; g.fillRect(hash(i, 2) * w, hash(i, 3) * h, 3, 6 + hash(i, 4) * 6); }
    for (let i = 0; i < 20; i++) { g.fillStyle = 'rgba(70,110,50,0.15)'; g.beginPath(); g.ellipse(hash(i, 5) * w, hash(i, 6) * h, 30 + hash(i, 7) * 50, 15 + hash(i, 8) * 30, 0, 0, 7); g.fill(); }
  }, [40, 40]);
}
export function asphaltTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6b6a70'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${hash(i, 1) > 0.5 ? '30,30,40' : '160,160,170'},0.18)`; g.fillRect(hash(i, 2) * w, hash(i, 3) * h, 2, 2); }
  }, [8, 4]);
}
export function pavingTex() {
  return canvasTex(512, 512, (g, w, h) => {
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const s = 0.9 + hash(r, c, 3) * 0.16; g.fillStyle = `rgb(${Math.round(214 * s)},${Math.round(186 * s)},${Math.round(150 * s)})`; g.fillRect(c * 64, r * 64, 64, 64); }
    g.strokeStyle = 'rgba(53,31,34,0.35)'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(90,60,50,${0.04 + hash(i, 9) * 0.06})`; g.beginPath(); g.arc(hash(i, 1) * w, hash(i, 2) * h, 6 + hash(i, 3) * 20, 0, 7); g.fill(); }
  }, [10, 10]);
}
export function textTex(w, h, bg, lines, opt = {}) {
  return canvasTex(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    if (opt.border) { g.strokeStyle = opt.border; g.lineWidth = opt.bw || 10; g.strokeRect(opt.bw / 2 || 5, opt.bw / 2 || 5, w - (opt.bw || 10), h - (opt.bw || 10)); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach(([txt, y, size, col, font]) => { g.fillStyle = col; g.font = `${font || 'bold'} ${size}px sans-serif`; g.fillText(txt, w / 2, y); });
  });
}
export function box(scene, w, h, d, x, y, z, mat, ol = 0.012, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof mat === 'string' ? toon(mat) : mat); m.position.set(x, y, z);
  if (ol) outlined(m, ol); (parent || scene).add(m); return m;
}
export function cyl(scene, rt, rb, h, x, y, z, mat, seg = 14, ol = 0.01, parent) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof mat === 'string' ? toon(mat) : mat); m.position.set(x, y, z);
  if (ol) outlined(m, ol); (parent || scene).add(m); return m;
}
export function tree(scene, x, z, s = 1, seed = 1) {
  cyl(scene, 0.12 * s, 0.17 * s, 1.6 * s, x, 0.8 * s, z, '#6b4a34', 8, 0.015);
  const cols = ['#4f8a3c', '#5f9a44', '#457a36'];
  for (let k = 0; k < 4; k++) { const r = (0.75 + hash(seed, k) * 0.4) * s; const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), paintMat({ map: foliageTex(cols[k % 3]), flatShading: true, key: 'fol' + cols[k % 3] }));
    m.position.set(x + (hash(seed, k, 1) - 0.5) * 1.1 * s, (1.9 + hash(seed, k, 2) * 0.9) * s, z + (hash(seed, k, 3) - 0.5) * 1.0 * s); outlined(m, 0.03); scene.add(m); }
}
// a 1961 sedan built from parts: two-tone body, cabin, fins, chrome, whitewall wheels
export function car(scene, x, z, rot, col, roof = '#f4efe2', plate = 'MD 61') {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
  box(scene, 4.8, 0.5, 1.85, 0, 0.55, 0, col, 0.02, g);
  box(scene, 4.9, 0.12, 1.9, 0, 0.36, 0, '#d9dde4', 0.012, g); // chrome sill
  const cab = box(scene, 2.3, 0.5, 1.62, -0.2, 1.05, 0, roof, 0.02, g);
  const glass = toon('#9cc7e6'); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.36), glass); p.position.set(-0.2, 1.06, s * 0.815); if (s < 0) p.rotation.y = Math.PI; g.add(p); }
  const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.4), glass); ws.position.set(0.96, 1.06, 0); ws.rotation.y = Math.PI / 2; g.add(ws);
  for (const s of [-1, 1]) { const fin = box(scene, 1.2, 0.18, 0.12, -1.85, 0.86, s * 0.85, col, 0.012, g); fin.rotation.z = 0.12; }
  box(scene, 0.12, 0.22, 1.95, 2.44, 0.5, 0, '#e8ecf2', 0.012, g); box(scene, 0.12, 0.22, 1.95, -2.44, 0.5, 0, '#e8ecf2', 0.012, g);
  for (const s of [-0.62, 0.62]) { const hl = new THREE.Mesh(new THREE.CircleGeometry(0.11, 14), new THREE.MeshBasicMaterial({ color: '#fff6d8' })); hl.position.set(2.505, 0.6, s); hl.rotation.y = Math.PI / 2; g.add(hl); }
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.18), new THREE.MeshBasicMaterial({ map: textTex(256, 96, '#f2d24a', [[plate, 50, 58, '#1a2a5a']], { border: '#1a2a5a', bw: 8 }) }));
  pl.position.set(-2.505, 0.5, 0); pl.rotation.y = -Math.PI / 2; g.add(pl);
  for (const [wx, wz] of [[1.5, 0.82], [-1.5, 0.82], [1.5, -0.82], [-1.5, -0.82]]) {
    const wh = cyl(scene, 0.34, 0.34, 0.24, wx, 0.34, wz, '#26242c', 18, 0.012, g); wh.rotation.x = Math.PI / 2;
    const ww = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.27, 20), toon('#f4f4f0')); ww.position.set(wx, 0.34, wz + Math.sign(wz) * 0.125); if (wz < 0) ww.rotation.y = Math.PI; g.add(ww);
  }
  return g;
}

// ---------- the accordion strip: a length-preserving zig-zag that straightens ----------
// local frame: starts at the holding hand (origin) and runs toward -x; folds go up/down in y; width along z
export function makeStrip(L = 0.22, n = 10, w = 0.011, t = 0.0028) {
  const N = n + 1;
  const build = (ww, tt) => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 4 * 3); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const idx = [];
    for (let i = 0; i < n; i++) { const a = i * 4, b = (i + 1) * 4;
      for (let s = 0; s < 4; s++) { const s2 = (s + 1) % 4; idx.push(a + s, b + s, b + s2, a + s, b + s2, a + s2); } }
    idx.push(0, 1, 2, 0, 2, 3); const e = n * 4; idx.push(e, e + 2, e + 1, e, e + 3, e + 2);
    geo.setIndex(idx); geo.userData = { ww, tt }; return geo;
  };
  const geo = build(w, t), hullGeo = build(w + 0.0034, t + 0.0034);
  const mesh = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: '#aeb3be', specular: '#e8eef8', shininess: 70 })); const hull = new THREE.Mesh(hullGeo, inkBack);
  mesh.add(hull);
  const pts = []; for (let i = 0; i < N; i++) pts.push(new THREE.Vector2());
  mesh.userData.set = (theta) => {
    const l = L / n; const h = l * Math.sin(theta), dx = l * Math.cos(theta);
    for (let i = 0; i < N; i++) pts[i].set(-i * dx, (i % 2) * h - h / 2);
    for (const G of [geo, hullGeo]) {
      const p = G.attributes.position.array; const { ww, tt } = G.userData;
      for (let i = 0; i < N; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)];
        let nx = -(b.y - a.y), ny = b.x - a.x; const ln = Math.hypot(nx, ny) || 1; nx /= ln; ny /= ln;
        // keep thickness constant at the corners (miter, clamped)
        let mk = 1; if (i > 0 && i < N - 1) { const c = Math.cos(theta); mk = Math.min(3, 1 / Math.max(0.33, c)); }
        const ox = nx * tt / 2 * mk, oy = ny * tt / 2 * mk;
        const c4 = [[ox, oy, ww / 2], [ox, oy, -ww / 2], [-ox, -oy, -ww / 2], [-ox, -oy, ww / 2]];
        for (let s = 0; s < 4; s++) { const k = (i * 4 + s) * 3; p[k] = pts[i].x + c4[s][0]; p[k + 1] = pts[i].y + c4[s][1]; p[k + 2] = c4[s][2]; }
      }
      G.attributes.position.needsUpdate = true; G.computeVertexNormals(); G.computeBoundingSphere();
    }
  };
  mesh.userData.set(1.3);
  return mesh;
}
// pipe lighter (flip-top, chrome) with a flame sprite; origin at the bottom of the case
export function lighter(flameTex) {
  const g = new THREE.Group();
  const chrome = toon('#8e929c');
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.05, 0.014), toon('#2a2a33')); body.position.y = 0.025; outlined(body, 0.0025); g.add(body);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.018, 0.014), chrome); lid.position.set(0.026, 0.06, 0); lid.rotation.z = -1.25; outlined(lid, 0.0025); g.add(lid);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.037, 0.008, 0.015), chrome); band.position.y = 0.046; g.add(band);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.014, 0.012), toon('#a9adb6')); chim.position.y = 0.057; outlined(chim, 0.002); g.add(chim);
  const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: new THREE.Color(2.0, 1.3, 0.55), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  f.position.y = 0.092; f.scale.set(0.03, 0.075, 1); g.add(f); g.userData.flame = f;
  const L = new THREE.PointLight('#ffae55', 0, 0.6, 1.5); L.position.set(0, 0.11, 0.03); g.add(L); g.userData.light = L;
  return g;
}
