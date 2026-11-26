// Desert canyon road at sunset: red mesas with stratified cliffs, scree, scrub and rocks, a two-lane road through a left bend
// with yellow centre lines, a guard rail and chevron signs; the glossy sport bike; glowing tyre tracks for the explainer.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildMoto, updateMoto, FRONT, REAR, WR } from './moto.js';
import { skyEnv, skyDome } from './env2.js';
import { lane, leftN, fwd, bikeAt, S_EXIT } from './path.js';

const hash = (a, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export const SUN = new THREE.Vector3(0.32, 0.075, -0.945).normalize();
export const SUNSET = { zen: [0.05, 0.09, 0.24], high: [0.13, 0.2, 0.42], mid: [0.45, 0.4, 0.5], low: [1.05, 0.6, 0.38], hor: [1.4, 0.76, 0.42], gnd: [0.32, 0.19, 0.12], gndHor: [0.95, 0.6, 0.4],
  sun: SUN, disc: 1, glow: [0.9, 3.2], glowCol: [1.0, 0.58, 0.28] };
const FOGC = new THREE.Color(0.95, 0.62, 0.42);

function roadRibbon(s0, s1, off, width, mat, y = 0.0, step = 1) {
  const pos = [], uv = [], idx = []; let n = 0;
  for (let s = s0; s <= s1; s += step) { const L = lane(s), nn = leftN(L.th), c = new THREE.Vector3(L.x, y, L.z).addScaledVector(nn, off);
    const a = c.clone().addScaledVector(nn, width / 2), b = c.clone().addScaledVector(nn, -width / 2); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); uv.push(0, (s - s0) / 8, 1, (s - s0) / 8);
    if (n) { const i = (n - 1) * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } n++; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}
// distance from a world point to the road (coarse lookup) so scenery keeps off it
const ROADPTS = []; for (let s = -600; s <= 900; s += 4) { const L = lane(s), n = leftN(L.th); ROADPTS.push([L.x + n.x * 1.9, L.z + n.z * 1.9]); }
const roadDist = (x, z) => { let d = 1e9; for (const [a, b] of ROADPTS) { const q = (a - x) ** 2 + (b - z) ** 2; if (q < d) d = q; } return Math.sqrt(d); };

function mesa(seed, r0, h) {
  const sh = new THREE.Shape(), n = 26; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, r = r0 * (0.75 + 0.35 * hash(seed, i) + 0.12 * Math.sin(a * 3 + seed)); const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: 6, bevelSize: 4, bevelSegments: 2, steps: 6 }); g.rotateX(-Math.PI / 2);
  // jitter the cliff walls a little so they are not perfectly flat
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + 0.03 * Math.sin(y * 0.21 + x * 0.05) + 0.02 * Math.sin(y * 0.7 + z * 0.09); p.setX(i, x * k); p.setZ(i, z * k); }
  g.computeVertexNormals(); return g;
}

export function buildWorld(gl) {
  const scene = new THREE.Scene(); const W = { scene };
  const pm = new THREE.PMREMGenerator(gl); W.env = pm.fromEquirectangular(skyEnv({ ...SUNSET, disc: 0 })).texture; // no sun disc in reflections: chrome bloomed into a halo pm.dispose();
  scene.environment = W.env; scene.environmentIntensity = 0.75; scene.fog = new THREE.FogExp2(FOGC, 0.00042);
  scene.add(skyDome(SUNSET));
  // ---- desert floor ----
  const sandT = canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#b8714a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) { const v = hash(i, 1); g.fillStyle = v > 0.6 ? 'rgba(220,150,105,0.35)' : v > 0.3 ? 'rgba(120,64,40,0.3)' : 'rgba(170,98,62,0.35)'; const s = 1 + hash(i, 4) * 3; g.fillRect(hash(i, 2) * w, hash(i, 3) * h, s, s); }
    for (let i = 0; i < 60; i++) { const gr = g.createRadialGradient(hash(i, 5) * w, hash(i, 6) * h, 0, hash(i, 5) * w, hash(i, 6) * h, 40 + hash(i, 7) * 90); gr.addColorStop(0, 'rgba(90,50,32,0.18)'); gr.addColorStop(1, 'rgba(90,50,32,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); } });
  sandT.wrapS = sandT.wrapT = THREE.RepeatWrapping; sandT.repeat.set(220, 220);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ map: sandT, roughness: 0.96, envMapIntensity: 0.4 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; scene.add(ground);
  // ---- road: asphalt with a yellow double centre line and white edge lines; gravel shoulders ----
  const rT = canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#34322f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 40 + hash(i, 9) * 40; g.fillStyle = `rgba(${v},${v - 2},${v - 5},0.6)`; g.fillRect(hash(i, 1) * w, hash(i, 2) * h, 1.5, 1.5); }
    g.fillStyle = 'rgba(20,20,20,0.25)'; g.fillRect(w * 0.18, 0, w * 0.1, h); g.fillRect(w * 0.7, 0, w * 0.1, h); // tyre-worn lines
    g.fillStyle = '#e8b730'; g.fillRect(w / 2 - 7, 0, 4, h); g.fillRect(w / 2 + 3, 0, 4, h); g.fillStyle = '#e9e7e0'; g.fillRect(6, 0, 5, h); g.fillRect(w - 11, 0, 5, h); });
  rT.wrapS = rT.wrapT = THREE.RepeatWrapping;
  const roadM = new THREE.MeshPhysicalMaterial({ map: rT, roughness: 0.72, clearcoat: 0.15, clearcoatRoughness: 0.6, envMapIntensity: 0.5, side: THREE.DoubleSide });
  scene.add(roadRibbon(-600, 900, 1.9, 7.6, roadM, 0.0));
  const shM = new THREE.MeshStandardMaterial({ color: '#8b6247', roughness: 1, side: THREE.DoubleSide }); for (const o of [1.9 + 4.6, 1.9 - 4.6]) scene.add(roadRibbon(-600, 900, o, 1.6, shM, -0.012));
  // guard rail on the outside (right) of the bend + chevrons
  const railM = new THREE.MeshStandardMaterial({ color: '#8f959c', metalness: 0.7, roughness: 0.55 }), postM = new THREE.MeshStandardMaterial({ color: '#7d756c', roughness: 0.8 });
  const rail = roadRibbon(-30, S_EXIT + 160, -2.9, 0.32, railM, 0.62); rail.geometry.rotateX(0); scene.add(rail);
  // the ribbon is horizontal; build the rail as a vertical strip instead
  scene.remove(rail);
  { const pos = [], idx = []; let n = 0; for (let s = -30; s <= S_EXIT + 160; s += 1) { const L = lane(s), nn = leftN(L.th), c = new THREE.Vector3(L.x, 0, L.z).addScaledVector(nn, -2.9); pos.push(c.x, 0.48, c.z, c.x, 0.8, c.z); if (n) { const i = (n - 1) * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); } n++;
      if (Math.round(s) % 4 === 0) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.78, 0.12), postM); p.position.set(c.x, 0.39, c.z).addScaledVector(nn, -0.1); p.rotation.y = L.th; p.castShadow = true; scene.add(p); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, railM); m.material.side = THREE.DoubleSide; m.castShadow = m.receiveShadow = true; scene.add(m); }
  const chevT = canvasTex(128, 160, (g, w, h) => { g.fillStyle = '#f2c21b'; g.fillRect(0, 0, w, h); g.fillStyle = '#141414'; g.beginPath(); g.moveTo(86, 24); g.lineTo(46, 80); g.lineTo(86, 136); g.lineTo(62, 136); g.lineTo(22, 80); g.lineTo(62, 24); g.closePath(); g.fill(); g.strokeStyle = '#141414'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); });
  const chevM = new THREE.MeshStandardMaterial({ map: chevT, roughness: 0.5 });
  for (let s = 0; s < S_EXIT; s += 26) { const L = lane(s), nn = leftN(L.th), c = new THREE.Vector3(L.x, 0, L.z).addScaledVector(nn, -3.6);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.7, 8), postM); post.position.set(c.x, 0.85, c.z); scene.add(post);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.75), chevM); sg.position.set(c.x, 1.65, c.z); sg.rotation.y = L.th - Math.PI / 2; sg.castShadow = true; scene.add(sg); }
  { const L = lane(-95), nn = leftN(L.th), c = new THREE.Vector3(L.x, 0, L.z).addScaledVector(nn, -3.4); const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 8), postM); post.position.set(c.x, 1.05, c.z); scene.add(post);
    const dT = canvasTex(256, 256, (g, w, h) => { g.translate(w / 2, h / 2); g.rotate(Math.PI / 4); g.fillStyle = '#141414'; g.fillRect(-88, -88, 176, 176); g.fillStyle = '#f2c21b'; g.fillRect(-80, -80, 160, 160); g.rotate(-Math.PI / 4);
      g.strokeStyle = '#141414'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(14, 70); g.lineTo(14, 0); g.quadraticCurveTo(14, -34, -24, -34); g.stroke(); g.fillStyle = '#141414'; g.beginPath(); g.moveTo(-52, -34); g.lineTo(-20, -60); g.lineTo(-20, -8); g.closePath(); g.fill(); });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshStandardMaterial({ map: dT, transparent: true, roughness: 0.5 })); sg.position.set(c.x, 2.1, c.z); sg.rotation.y = L.th - Math.PI / 2; scene.add(sg); }
  // ---- mesas + scree ----
  const bandT = canvasTex(64, 512, (g, w, h) => { const cols = ['#9c4a2c', '#b8603a', '#c9774a', '#8a3f27', '#d08a5a', '#a3532f', '#7d3a24', '#c06a3f'];
    let y = 0; let i = 0; while (y < h) { const bh = 8 + hash(i, 3) * 40; g.fillStyle = cols[Math.floor(hash(i, 5) * cols.length)]; g.fillRect(0, y, w, bh); y += bh; i++; }
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(40,18,10,${0.08 + hash(k, 2) * 0.12})`; g.fillRect(hash(k, 7) * w, hash(k, 8) * h, 1, 3 + hash(k, 9) * 30); } });
  bandT.wrapS = bandT.wrapT = THREE.RepeatWrapping;
  const mesaM = new THREE.MeshStandardMaterial({ map: bandT, roughness: 0.92, envMapIntensity: 0.5 });
  mesaM.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix*vec4(transformed,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <map_fragment>', 'vec4 sampledDiffuseColor = texture2D(map, vec2(vWp.x*0.004 + vWp.z*0.003, vWp.y/140.0)); diffuseColor *= sampledDiffuseColor;'); };
  const screeM = new THREE.MeshStandardMaterial({ color: '#a45a36', roughness: 1 });
  const spots = [[-300, -700, 160, 120], [250, -1100, 220, 170], [700, -650, 140, 95], [-900, -300, 260, 150], [1200, -1400, 300, 190], [-200, 650, 180, 110], [500, 800, 240, 140], [1400, 200, 200, 130],
    [-1300, 900, 300, 170], [-700, -1500, 280, 200], [1700, -800, 260, 150], [300, 1500, 300, 160], [-1600, -900, 300, 180], [950, -250, 110, 70], [-550, 250, 120, 80], [2000, 900, 320, 200], [-2100, 100, 340, 190]];
  W.mesas = [];
  spots.forEach(([x, z, r, h], i) => { if (roadDist(x, z) < r + 60) return; const m = new THREE.Mesh(mesa(i + 1, r, h), mesaM); m.position.set(x, 0, z); m.castShadow = false; m.receiveShadow = true; // mesa shadows got clipped by the bike-sized shadow box into hard rectangles scene.add(m); W.mesas.push(m);
    const sc = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 1.55, h * 0.3, 28, 1), screeM); sc.position.set(x, h * 0.15, z); scene.add(sc); });
  // ---- scrub + rocks (instanced), off the road ----
  const bushG = new THREE.IcosahedronGeometry(0.5, 1), bushM = new THREE.MeshStandardMaterial({ color: '#5c6338', roughness: 0.95 });
  const rockG = new THREE.DodecahedronGeometry(0.5, 0), rockM = new THREE.MeshStandardMaterial({ color: '#8e4a2e', roughness: 0.9 });
  const bush = new THREE.InstancedMesh(bushG, bushM, 1400), rock = new THREE.InstancedMesh(rockG, rockM, 900); bush.castShadow = rock.castShadow = true; bush.receiveShadow = rock.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let nb = 0, nr = 0;
  for (let i = 0; nb < 1400 && i < 12000; i++) { const L = lane(-300 + hash(i, 1) * 700), nn = leftN(L.th), side = hash(i, 2) > 0.5 ? 1 : -1, d = 7.5 + Math.pow(hash(i, 3), 1.6) * 260;
    const x = L.x + nn.x * (1.9 + side * d) + (hash(i, 4) - 0.5) * 20, z = L.z + nn.z * (1.9 + side * d) + (hash(i, 5) - 0.5) * 20; if (roadDist(x, z) < 7) continue;
    const s = 0.35 + hash(i, 6) * 0.9; m4.compose(new THREE.Vector3(x, s * 0.25, z), q.setFromEuler(e.set(0, hash(i, 7) * 6, 0)), new THREE.Vector3(s * 1.3, s * 0.75, s * 1.2)); bush.setMatrixAt(nb++, m4); }
  for (let i = 0; nr < 900 && i < 9000; i++) { const L = lane(-300 + hash(i, 11) * 700), nn = leftN(L.th), side = hash(i, 12) > 0.5 ? 1 : -1, d = 6.5 + Math.pow(hash(i, 13), 1.4) * 200;
    const x = L.x + nn.x * (1.9 + side * d) + (hash(i, 14) - 0.5) * 16, z = L.z + nn.z * (1.9 + side * d) + (hash(i, 15) - 0.5) * 16; if (roadDist(x, z) < 6.5) continue;
    const s = 0.2 + Math.pow(hash(i, 16), 3) * 1.6; m4.compose(new THREE.Vector3(x, s * 0.2, z), q.setFromEuler(e.set(hash(i, 17) * 3, hash(i, 18) * 6, 0)), new THREE.Vector3(s, s * 0.7, s * 0.9)); rock.setMatrixAt(nr++, m4); }
  bush.count = nb; rock.count = nr; scene.add(bush); scene.add(rock);
  // ---- lights ----
  W.sun = new THREE.DirectionalLight('#ffb27a', 2.6); scene.add(W.sun); scene.add(W.sun.target); W.sun.castShadow = true; W.sun.shadow.mapSize.set(4096, 4096);
  Object.assign(W.sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 }); W.sun.shadow.bias = -0.0004; W.sun.shadow.normalBias = 0.02;
  W.hemi = new THREE.HemisphereLight('#8ea2d6', '#9a5a38', 0.75); scene.add(W.hemi);
  W.fill = new THREE.DirectionalLight('#9fb4ff', 0.5); scene.add(W.fill); scene.add(W.fill.target);
  // ---- bike ----
  W.B = buildMoto(); scene.add(W.B.root);
  W.hlight = new THREE.SpotLight('#fff2dc', 6, 40, 0.38, 0.6, 1.5); W.hlight.position.set(0.95, 0.72, 0); W.B.body.add(W.hlight); W.hlT = new THREE.Object3D(); W.hlT.position.set(12, 0, 0); W.B.body.add(W.hlT); W.hlight.target = W.hlT;
  // ---- tyre tracks for the explainer (front = orange, rear = white), revealed up to the bike ----
  const track = (wx, col) => { const pos = []; const N = 520; for (let i = 0; i < N; i++) { const s = -40 + i * 0.15; const b = bikeAt(s), f = fwd(b.th); const p = b.pos.clone().addScaledVector(f, wx); pos.push(p.x, 0.02, p.z); }
    const g = new THREE.BufferGeometry(); const P = []; const idx = []; const w = 0.07;
    for (let i = 0; i < N; i++) { const a = new THREE.Vector3(pos[i * 3], 0.025, pos[i * 3 + 2]), b2 = new THREE.Vector3(pos[Math.min(N - 1, i + 1) * 3], 0.025, pos[Math.min(N - 1, i + 1) * 3 + 2]); const d = b2.clone().sub(a); if (d.lengthSq() < 1e-8) d.set(1, 0, 0); d.normalize(); const nrm = new THREE.Vector3(-d.z, 0, d.x);
      P.push(a.x + nrm.x * w, a.y, a.z + nrm.z * w, a.x - nrm.x * w, a.y, a.z - nrm.z * w); if (i) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 3; m.userData.N = N; m.material.side = THREE.DoubleSide; scene.add(m); return m; };
  W.trackF = track(FRONT.x, new THREE.Color(1.8, 0.7, 0.2)); W.trackR = W.trackF; // front tyre only: that's where the step right shows
  return W;
}

// s: { s (path distance), spin, tracks (0..1 opacity), steerX (exaggeration already in path), hl }
export function updateWorld(W, f, st) {
  const b = bikeAt(st.s), B = W.B; B.root.position.copy(b.pos); B.root.rotation.set(0, b.th, 0); B.lean.rotation.set(-b.lean, 0, 0);
  updateMoto(B, { steer: b.steer, spin: st.s / WR, hl: st.hl || 0 });
  W.scene.updateMatrixWorld(true);
  W.sun.position.copy(b.pos).addScaledVector(SUN, 80); W.sun.target.position.copy(b.pos); W.sun.target.updateMatrixWorld();
  W.fill.position.copy(b.pos).add(new THREE.Vector3(-30, 25, 30)); W.fill.target.position.copy(b.pos); W.fill.target.updateMatrixWorld();
  for (const T of [W.trackF]) { T.material.opacity = st.tracks || 0; T.visible = (st.tracks || 0) > 0.01; const n = Math.max(0, Math.min(T.userData.N - 1, Math.floor((st.s + 40) / 0.15))); T.geometry.setDrawRange(0, Math.max(0, (n - 1) * 6)); }
}
export { bikeAt };
