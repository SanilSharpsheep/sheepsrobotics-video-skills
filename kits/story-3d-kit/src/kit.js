import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { smoothGradMap } from './shade.js';

export const INK = new THREE.Color('#351f22');

export function hash(a, b = 0, c = 0) {
  let x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return x - Math.floor(x);
}

let _grad;
export function gradMap() {
  // 3-band toon ramp, subtle steps
  return smoothGradMap(); // PAINT pass: smooth ramp, no 3 hard bands
  if (_grad) return _grad;
  const d = new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
  _grad = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  _grad.minFilter = _grad.magFilter = THREE.NearestFilter;
  _grad.needsUpdate = true;
  return _grad;
}

export function toon(color, opts = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: gradMap(), ...opts });
}

const outlineMat = new THREE.ShaderMaterial({
  uniforms: { t: { value: 0.035 }, col: { value: INK }, fogColor: { value: new THREE.Color('#1b2340') }, fogNear: { value: 18 }, fogFar: { value: 70 } },
  vertexShader: `uniform float t; varying float vD;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0);
      vec3 n = normalize(normalMatrix * normal); float d = -mv.z;
      mv.xyz += n * t * clamp(d*0.12, 0.6, 2.2);
      vD = d; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 col; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying float vD;
    void main(){ float f = smoothstep(fogNear, fogFar, vD)*0.3; gl_FragColor = vec4(mix(col, fogColor, f),1.0); }`,
  side: THREE.BackSide,
});

// inverted hull outline with smoothed normals so box corners stay closed
// The screen-space InkPass (ink.js) now draws silhouettes, creases and contacts at a constant screen width, so hulls
// are off by default. HULLS.max > 0 keeps a hull on props whose thickness t <= max (e.g. 0.003 for the lighter).
export const HULLS = { max: 0, scale: 0.5 };
export function outlined(mesh, t = 0.035) {
  if (t > HULLS.max) return mesh;
  t *= HULLS.scale;
  const g = mesh.geometry.clone();
  g.deleteAttribute('normal'); if (g.attributes.uv) g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-4); m.computeVertexNormals();
  const mat = outlineMat.clone(); mat.uniforms.t.value = t;
  const o = new THREE.Mesh(m, mat);
  o.raycast = () => {};
  mesh.add(o);
  return mesh;
}

export function edges(mesh, angle = 35) {
  if (HULLS.max <= 0) return mesh; // creases come from the InkPass
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, angle), new THREE.LineBasicMaterial({ color: INK }));
  mesh.add(l);
  return mesh;
}

function canvasTex(w, h, draw, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function cobbleTex() {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#4b4f63'; g.fillRect(0, 0, w, h);
    let k = 0;
    for (let row = 0; row < 16; row++) for (let col = 0; col < 12; col++) {
      const x = col * 88 + (row % 2) * 44 + (hash(k) - 0.5) * 10, y = row * 64 + (hash(k, 2) - 0.5) * 8;
      const sh = 0.85 + hash(k, 3) * 0.3;
      g.fillStyle = `rgb(${Math.round(118 * sh)},${Math.round(116 * sh)},${Math.round(128 * sh)})`;
      g.beginPath(); g.ellipse(x + 44, y + 32, 38, 26, (hash(k, 4) - 0.5) * 0.3, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#2e2530'; g.lineWidth = 5; g.stroke();
      if (hash(k, 5) > 0.7) { g.strokeStyle = 'rgba(40,30,40,0.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 30, y + 20); g.lineTo(x + 50, y + 34); g.stroke(); }
      k++;
    }
  }, [40, 40]);
}

export function wallTex(base, kind) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    if (kind === 'brick') {
      for (let r = 0; r < 24; r++) for (let c = 0; c < 9; c++) {
        const x = c * 60 + (r % 2) * 30, y = r * 22, s = 0.9 + hash(r, c) * 0.2;
        g.fillStyle = `rgba(0,0,0,${0.04 + hash(r, c, 1) * 0.08})`; g.fillRect(x + 2, y + 2, 56, 18);
        g.strokeStyle = 'rgba(53,31,34,0.35)'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, 58, 20);
        if (s > 1.08) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x + 4, y + 4, 50, 6); }
      }
    }
    // wear: stains, chips, cracks
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(40,30,40,${0.03 + hash(i, 9) * 0.06})`;
      g.beginPath(); g.ellipse(hash(i, 1) * w, hash(i, 2) * h, 10 + hash(i, 3) * 40, 6 + hash(i, 4) * 30, 0, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(53,31,34,0.5)'; g.lineWidth = 2;
    for (let i = 0; i < 3; i++) { let x = hash(i, 7) * w, y = hash(i, 8) * h; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (hash(i, j) - 0.5) * 30; y += 12; g.lineTo(x, y); } g.stroke(); }
  });
}

export function roofTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6d3b3e'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      g.fillStyle = `rgba(0,0,0,${0.05 + hash(r, c) * 0.1})`;
      g.beginPath(); g.arc(c * 32 + (r % 2) * 16 + 16, r * 32 + 26, 15, 0, Math.PI); g.fill();
      g.strokeStyle = 'rgba(53,31,34,0.6)'; g.lineWidth = 2; g.beginPath(); g.arc(c * 32 + (r % 2) * 16 + 16, r * 32 + 26, 15, 0, Math.PI); g.stroke();
    }
  }, [2, 2]);
}

export function dotTex() {
  // soft glow dot for sparks
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); return t;
}

export function puffTex() {
  // flat toon smoke puff with ink rim
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#c9cde0'; g.strokeStyle = '#351f22'; g.lineWidth = 6;
  g.beginPath();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = 52 + Math.sin(a * 5) * 5; const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r; i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(50, 48, 22, 14, -0.5, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function moonTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 40, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,240,200,0.55)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff3d0'; g.beginPath(); g.arc(128, 128, 46, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(200,185,150,0.5)';
  [[112, 118, 9], [140, 140, 6], [130, 106, 5]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); });
  g.strokeStyle = '#351f22'; g.lineWidth = 4; g.beginPath(); g.arc(128, 128, 46, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// monotone cubic time warp (from the house skill): beat times -> path position 0..1
export function warpU(T, t) {
  const n = T.length; if (t <= T[0]) return 0; if (t >= T[n - 1]) return 1;
  const sec = []; for (let i = 0; i < n - 1; i++) sec.push((1 / (n - 1)) / (T[i + 1] - T[i]));
  const m = [0]; for (let i = 1; i < n - 1; i++) m.push(2 * sec[i - 1] * sec[i] / (sec[i - 1] + sec[i])); m.push(0);
  let i = 0; while (t > T[i + 1]) i++;
  const h = T[i + 1] - T[i], x = (t - T[i]) / h, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * (i / (n - 1)) + (x3 - 2 * x2 + x) * h * m[i] + (-2 * x3 + 3 * x2) * ((i + 1) / (n - 1)) + (x3 - x2) * h * m[i + 1];
}

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
