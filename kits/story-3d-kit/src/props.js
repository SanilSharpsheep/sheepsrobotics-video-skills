// Shared props and textures for the Diwali video.
import * as THREE from 'three';
import { toon, outlined, edges, hash, dotTex } from './kit.js';

export function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  t.userData.canvas = c; return t;
}

export function concreteTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#93887a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(60,45,50,${0.03 + hash(i, 1) * 0.06})`; g.beginPath(); g.ellipse(hash(i, 2) * w, hash(i, 3) * h, 10 + hash(i, 4) * 50, 6 + hash(i, 5) * 30, hash(i, 6) * 3, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(53,31,34,0.35)'; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); }
  }, [4, 4]);
}

export function plasterTex(base, pattern) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    if (pattern === 'paisley') {
      for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) {
        const cx = x * 90 + (y % 2) * 45 + 20, cy = y * 66 + 30;
        g.fillStyle = 'rgba(255,240,200,0.18)'; g.beginPath(); g.ellipse(cx, cy, 14, 22, 0.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(120,40,40,0.25)'; g.lineWidth = 2; g.stroke();
        g.fillStyle = 'rgba(120,40,40,0.2)'; g.beginPath(); g.arc(cx + 6, cy - 8, 4, 0, Math.PI * 2); g.fill();
      }
    }
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(40,30,40,${0.02 + hash(i, 9) * 0.05})`; g.beginPath(); g.ellipse(hash(i, 1) * w, hash(i, 2) * h, 10 + hash(i, 3) * 40, 6 + hash(i, 4) * 30, 0, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(53,31,34,0.45)'; g.lineWidth = 2;
    for (let i = 0; i < 2; i++) { let x = hash(i, 7) * w, y = hash(i, 8) * h; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (hash(i, j) - 0.5) * 30; y += 12; g.lineTo(x, y); } g.stroke(); }
  });
}

export function woodTex() {
  return canvasTex(512, 512, (g, w, h) => {
    for (let i = 0; i < 8; i++) { const s = 0.85 + hash(i, 2) * 0.25; g.fillStyle = `rgb(${Math.round(150 * s)},${Math.round(96 * s)},${Math.round(60 * s)})`; g.fillRect(0, i * 64, w, 64);
      g.strokeStyle = 'rgba(53,31,34,0.6)'; g.lineWidth = 3; g.strokeRect(0, i * 64, w, 64);
      g.strokeStyle = 'rgba(80,45,30,0.3)'; g.lineWidth = 2; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(0, i * 64 + 12 + k * 12); g.bezierCurveTo(w / 3, i * 64 + 8 + k * 12, w * 2 / 3, i * 64 + 18 + k * 12, w, i * 64 + 12 + k * 12); g.stroke(); } }
  }, [3, 3]);
}

export function rangoliTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); const c = w / 2;
    const ring = (r, n, col, rr) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.fillStyle = col; g.beginPath(); g.ellipse(c + Math.cos(a) * r, c + Math.sin(a) * r, rr, rr * 0.55, a, 0, Math.PI * 2); g.fill(); } };
    g.fillStyle = '#f2e9d8'; g.beginPath(); g.arc(c, c, 240, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#d63a6a'; g.beginPath(); g.arc(c, c, 225, 0, Math.PI * 2); g.fill();
    ring(190, 16, '#f6c23e', 38); ring(130, 12, '#2c9c6e', 32); ring(80, 8, '#3a66c4', 28);
    g.fillStyle = '#f6c23e'; g.beginPath(); g.arc(c, c, 40, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8572f'; g.beginPath(); g.arc(c, c, 22, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(53,31,34,0.7)'; g.lineWidth = 4; g.beginPath(); g.arc(c, c, 240, 0, Math.PI * 2); g.stroke();
  });
}

export function flameTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 88, 2, 32, 80, 40); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.35, 'rgba(255,200,90,1)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(32, 6); g.bezierCurveTo(52, 50, 58, 80, 32, 120); g.bezierCurveTo(6, 80, 12, 50, 32, 6); g.fill();
  return new THREE.CanvasTexture(c);
}

export function heartTex() {
  return canvasTex(128, 128, (g) => {
    g.fillStyle = '#ff3d6e'; g.strokeStyle = '#351f22'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(64, 110); g.bezierCurveTo(10, 70, 8, 30, 36, 22); g.bezierCurveTo(52, 18, 62, 30, 64, 40); g.bezierCurveTo(66, 30, 76, 18, 92, 22); g.bezierCurveTo(120, 30, 118, 70, 64, 110); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(42, 42, 10, 6, -0.6, 0, Math.PI * 2); g.fill();
  });
}

export function zTex() {
  return canvasTex(128, 128, (g) => { g.font = 'bold 96px sans-serif'; g.lineWidth = 8; g.strokeStyle = '#351f22'; g.strokeText('Z', 30, 100); g.fillStyle = '#cfe0ff'; g.fillText('Z', 30, 100); });
}

// clay diya: lathe cup + flame sprite
const diyaGeo = new THREE.LatheGeometry([[0, 0], [0.05, 0.005], [0.075, 0.03], [0.08, 0.045], [0.07, 0.045], [0.06, 0.03], [0, 0.025]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
let _flame;
export function diya(scene, x, y, z, seed, scale = 1) {
  const cup = new THREE.Mesh(diyaGeo, toon('#c0612f')); cup.position.set(x, y, z); cup.scale.setScalar(scale); outlined(cup, 0.008); scene.add(cup);
  _flame = _flame || flameTex();
  const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: _flame, color: new THREE.Color(2.2, 1.5, 0.75), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  f.position.set(x, y + 0.075 * scale, z); f.scale.set(0.045 * scale, 0.09 * scale, 1); f.userData = { seed, base: [0.045 * scale, 0.09 * scale], y: y + 0.075 * scale };
  scene.add(f); return f;
}

// handheld device (phone or tablet) with a canvas screen
export function device(w, h, screenTex) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), toon('#2b2f3e')); outlined(body, 0.004); g.add(body);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.88, h * 0.9), new THREE.MeshBasicMaterial({ map: screenTex, color: new THREE.Color(0.62, 0.62, 0.62) }));
  scr.position.z = 0.007; g.add(scr); g.userData.screen = scr;
  return g;
}

export function room(scene, cx, opt) {
  // floor + back wall + side walls, open toward +z
  const { w = 6, d = 5, h = 3, wallTex, floorTex } = opt;
  const wm = opt.wallMat || toon('#ffffff', { map: wallTex });
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), opt.floorMat || toon('#ffffff', { map: floorTex })); fl.rotation.x = -Math.PI / 2; fl.position.set(cx, 0, -d / 2 + 1); scene.add(fl);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.2), wm); back.position.set(cx, h / 2, -d + 1); scene.add(back);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.2, h, d), wm); left.position.set(cx - w / 2, h / 2, -d / 2 + 1); scene.add(left);
  const right = left.clone(); right.position.x = cx + w / 2; scene.add(right);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), opt.ceilMat || toon('#e9dfcf')); ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, h, -d / 2 + 1); scene.add(ceil);
  // skirting
  const sk = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.05), toon('#6b4a3a')); sk.position.set(cx, 0.06, -d + 1.12); scene.add(sk);
  return { backZ: -d + 1.1 };
}

export function windowFrame(scene, x, y, z, w, h, backdropTex) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const bd = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: backdropTex })); bd.position.z = -0.05; g.add(bd);
  const mk = (bw, bh, px, py) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.1), toon('#e8dcc4')); m.position.set(px, py, 0); edges(m); g.add(m); };
  mk(w + 0.16, 0.08, 0, h / 2); mk(w + 0.16, 0.08, 0, -h / 2); mk(0.08, h, -w / 2, 0); mk(0.08, h, w / 2, 0); mk(0.05, h, 0, 0);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.06, 0.25), toon('#e8dcc4')); sill.position.set(0, -h / 2 - 0.03, 0.08); outlined(sill, 0.01); g.add(sill);
  scene.add(g); return g;
}

export function nightCityBackdrop() {
  return canvasTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a1032'); gr.addColorStop(1, '#3a2b5c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) { const bx = i * 40 - 10, bh = 120 + hash(i, 1) * 200; g.fillStyle = '#141a33'; g.fillRect(bx, h - bh, 44, bh);
      for (let r = 0; r < 10; r++) for (let c = 0; c < 3; c++) if (hash(i, r, c) > 0.55 && h - bh + 12 + r * 22 < h) { g.fillStyle = '#ffc870'; g.fillRect(bx + 6 + c * 13, h - bh + 12 + r * 22, 7, 10); } }
    for (let i = 0; i < 60; i++) { g.fillStyle = ['#ffd27a', '#ff8fb1', '#9fe0ff'][i % 3]; g.beginPath(); g.arc(hash(i, 5) * w, h - hash(i, 6) * 300, 2.5, 0, Math.PI * 2); g.fill(); }
  });
}

export function marigoldString(scene, a, b, sag, n = 22) {
  const geo = new THREE.SphereGeometry(0.045, 8, 6);
  const mats = [toon('#f39a1e'), toon('#f6c23e')];
  for (let i = 0; i <= n; i++) {
    const t = i / n; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag;
    const m = new THREE.Mesh(geo, mats[i % 2]); m.position.copy(p); scene.add(m);
    if (i % 4 === 2) { for (let k = 1; k <= 4; k++) { const d = new THREE.Mesh(geo, mats[(k + i) % 2]); d.position.copy(p); d.position.y -= k * 0.08; scene.add(d); } const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 4), toon('#3f8a3a')); leaf.position.copy(p); leaf.position.y -= 0.4; leaf.rotation.x = Math.PI; scene.add(leaf); }
  }
}

export function fairyLights(scene, a, b, sag, n = 40) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; const p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * sag; pts.push(p); }
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#351f22' })));
  const geo = new THREE.BufferGeometry(); geo.setFromPoints(pts);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pts.length * 3), 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.09, map: dotTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(p); return p;
}
export const FAIRY = [[2.2, 1.7, 1.0], [2.0, 0.6, 1.2], [0.6, 2.0, 0.8], [0.7, 1.4, 2.2]];

// flat roof Indian city block with lit windows and diya dots on the parapet
export function cityBlock(scene, x, z, w, h, d, color, seed, glowPts) {
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(color)); body.position.set(x, h / 2 - 6, z); outlined(body, 0.05); scene.add(body);
  // parapet is a rim of four thin walls, not a solid slab, so people can stand on the roof
  const rimM = toon('#cdbb9e'); const top = h - 6;
  for (const [rw, rd, rx, rz] of [[w + 0.1, 0.15, 0, d / 2], [w + 0.1, 0.15, 0, -d / 2], [0.15, d, -w / 2, 0], [0.15, d, w / 2, 0]]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.6, rd), rimM); r.position.set(x + rx, top + 0.3, z + rz); outlined(r, 0.03); scene.add(r); }
  const floors = Math.floor(h / 3), cols = Math.max(1, Math.floor(w / 2.2));
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    const lit = hash(seed, f, c) > 0.35;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), new THREE.MeshBasicMaterial({ color: lit ? new THREE.Color(1.3, 0.85, 0.45) : new THREE.Color('#1a2140') }));
    win.position.set(x - w / 2 + (c + 0.5) * (w / cols), h - 6 - 1.6 - f * 3, z + d / 2 + 0.02); scene.add(win);
  }
  for (let i = 0; i < Math.floor(w / 0.7); i++) glowPts.push(new THREE.Vector3(x - w / 2 + 0.35 + i * 0.7, h - 6 + 0.68, z + d / 2 + 0.02));
}
