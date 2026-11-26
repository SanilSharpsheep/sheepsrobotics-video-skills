// Stormy night sea: Gerstner-style swell with foam + downwash ring, a pitching trawler, rain streaks (bullet-time aware),
// lightning bolts, searchlight cone, rotor spray, and the hoist (rescuer + survivor) for the last shot.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildHeli, updateHeli } from './heli.js';
import { skyEnv, skyDome } from './env2.js';
import { loft, mcurve, stations } from './geo.js';

const hash = (a, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

export const STORM = { zen: [0.008, 0.01, 0.018], high: [0.016, 0.02, 0.034], mid: [0.035, 0.042, 0.062], low: [0.06, 0.07, 0.09], hor: [0.075, 0.085, 0.1], gnd: [0.075, 0.085, 0.1], gndHor: [0.075, 0.085, 0.1],
  sun: new THREE.Vector3(-0.35, 0.22, -0.91).normalize(), disc: 0, glow: [0.22, 0.5], glowCol: [0.45, 0.55, 0.75] };
const ENVP = { ...STORM, zen: [0.05, 0.06, 0.09], high: [0.08, 0.09, 0.13], mid: [0.14, 0.16, 0.21], low: [0.2, 0.22, 0.27], hor: [0.24, 0.26, 0.3], gndHor: [0.08, 0.09, 0.11], gnd: [0.02, 0.025, 0.03], glow: [0.9, 2.0] };
export const FOG = new THREE.Color(0.075, 0.085, 0.1);

// ---- swell: the same sum of travelling sines in JS (ship motion) and GLSL (surface) ----
const WAVES = [[0.25, 58, 0.7, 0.0], [-0.35, 37, 0.42, 1.3], [0.7, 23, 0.26, 2.1], [-0.9, 14, 0.14, 4.0], [0.1, 8.5, 0.08, 0.7], [1.3, 5.2, 0.045, 3.3]]
  .map(([a, L, A, p]) => { const k = (2 * Math.PI) / L; return { dx: Math.cos(a), dz: Math.sin(a), k, w: Math.sqrt(9.81 * k), A, p }; });
export function waveH(x, z, t) { let h = 0; for (const W of WAVES) h += W.A * Math.sin(W.k * (W.dx * x + W.dz * z) - W.w * t + W.p); return h; }
const glslWaves = (fine) => {
  const all = fine ? WAVES.concat([[0.4, 2.6, 0.03, 1.0], [-1.1, 1.7, 0.018, 2.2], [2.2, 1.1, 0.01, 0.5]].map(([a, L, A, p]) => { const k = (2 * Math.PI) / L; return { dx: Math.cos(a), dz: Math.sin(a), k, w: Math.sqrt(9.81 * k), A, p }; })) : WAVES;
  return all.map((W) => `{ float ph = ${W.k.toFixed(5)}*dot(p, vec2(${W.dx.toFixed(5)}, ${W.dz.toFixed(5)})) - ${W.w.toFixed(5)}*t + ${W.p.toFixed(3)}; h += ${W.A.toFixed(4)}*sin(ph); g += ${(W.A * W.k).toFixed(5)}*cos(ph)*vec2(${W.dx.toFixed(5)}, ${W.dz.toFixed(5)}); }`).join('\n');
};
const NOISE = `float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x), mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vn(p); p*=2.07; a*=0.5; } return s; }
  float rdg(vec2 p){ float a=0.6, s=0.0; for(int i=0;i<3;i++){ s+=a*(1.0-abs(2.0*vn(p)-1.0)); p=p*2.13+vec2(1.7,9.2); a*=0.45; } return s; }`;

function oceanMat(disp) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#0a1620', roughness: 0.14, metalness: 0, envMapIntensity: 1.0, clearcoat: 0.0, specularIntensity: 1 });
  m.userData.u = { uT: { value: 0 }, uHeli: { value: new THREE.Vector3() }, uWash: { value: 0 }, uShip: { value: new THREE.Vector4(0, 0, 0, 0) }, uPool: { value: new THREE.Vector3() } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uT; varying vec3 vWP;
      float waveH(vec2 p, float t){ float h = 0.0; vec2 g = vec2(0.0); ${glslWaves(false)} return h; }`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position); ${disp ? 'transformed.y += waveH(position.xz, uT);' : ''} vWP = (modelMatrix*vec4(transformed,1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uT; uniform vec3 uHeli; uniform float uWash; uniform vec4 uShip; uniform vec3 uPool; varying vec3 vWP; float gFoam;
      ${NOISE}
      vec3 waveN(vec2 p, float t, out float hgt){ float h = 0.0; vec2 g = vec2(0.0); ${glslWaves(true)} hgt = h; return normalize(vec3(-g.x, 1.0, -g.y)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float hgt; vec3 nW = waveN(vWP.xz, uT, hgt);
        float n1 = fbm(vWP.xz*0.15 + vec2(uT*0.04, 0.0));
        vec2 q = vWP.xz + vec2(uT*0.6, uT*0.15);
        float lace = smoothstep(0.86, 1.02, rdg(q*vec2(0.42, 0.18))) + 0.7*smoothstep(0.9, 1.04, rdg(q*0.9 + 5.0));
        float cm = smoothstep(0.45, 1.05, hgt + 0.5*(n1 - 0.5));
        float crest = cm*(0.12 + 0.75*lace);
        float streak = 0.14*smoothstep(0.9, 1.02, rdg(vec2(dot(vWP.xz, vec2(0.97,0.24))*0.06, dot(vWP.xz, vec2(-0.24,0.97))*0.7)));
        vec2 dh = vWP.xz - uHeli.xz; float r = length(dh), an = atan(dh.y, dh.x);
        float ring = exp(-pow((r - 9.0)/6.5, 2.0)) + 0.5*exp(-pow(r/6.0, 2.0));
        float rs = rdg(vec2(an*7.0, r*0.22 - uT*2.6));
        float wash = uWash * ring * (0.1 + 0.7*smoothstep(0.88, 1.05, rs));
        vec2 sp = vWP.xz - uShip.xy; vec2 sl = vec2(dot(sp, vec2(cos(uShip.z), sin(uShip.z))), dot(sp, vec2(-sin(uShip.z), cos(uShip.z))));
        float hull = length(vec2(sl.x/13.0, sl.y/4.3)); float sfoam = smoothstep(1.2, 0.98, hull) * (0.2 + 0.6*smoothstep(0.85, 1.0, rdg(vWP.xz*0.7 + uT*0.5))) * uShip.w;
        gFoam = clamp(crest + streak + wash + sfoam, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.75 + 0.5*smoothstep(-1.0, 1.2, hgt)), vec3(0.5, 0.55, 0.6), gFoam); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.85, gFoam);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float hgt; vec3 nW = waveN(vWP.xz, uT, hgt); nW = normalize(mix(nW, vec3(0.0,1.0,0.0), 0.65*gFoam)); normal = normalize((viewMatrix*vec4(nW, 0.0)).xyz); }`);
  };
  return m;
}

// ---- trawler (x forward, y up, z left); waterline y = 0 ----
function person(col, hood) {
  const g = new THREE.Group(), suit = new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }), dk = new THREE.MeshStandardMaterial({ color: '#202226', roughness: 0.7 }), skin = new THREE.MeshStandardMaterial({ color: '#d9a98a', roughness: 0.6 });
  const m = (geo, mat, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; g.add(o); return o; };
  m(new THREE.CapsuleGeometry(0.2, 0.5, 6, 12), suit, 0, 1.15, 0);
  m(new THREE.CapsuleGeometry(0.085, 0.72, 4, 8), dk, 0, 0.46, 0.1); m(new THREE.CapsuleGeometry(0.085, 0.72, 4, 8), dk, 0, 0.46, -0.1);
  g.armL = m(new THREE.CapsuleGeometry(0.07, 0.55, 4, 8), suit, 0, 1.18, 0.27, 0.25); g.armR = m(new THREE.CapsuleGeometry(0.07, 0.55, 4, 8), suit, 0, 1.18, -0.27, -0.25);
  m(new THREE.SphereGeometry(0.12, 16, 12), skin, 0.03, 1.66, 0);
  const h = m(new THREE.SphereGeometry(0.14, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), hood ? suit : new THREE.MeshPhysicalMaterial({ color: '#f2f2f0', roughness: 0.25, clearcoat: 1 }), 0, 1.69, 0); h.rotation.z = 0.2;
  return g;
}
function buildShip() {
  const S = { root: new THREE.Group() }; const R = S.root;
  const navy = new THREE.MeshPhysicalMaterial({ color: '#1c2b3d', roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2 }), deckM = new THREE.MeshStandardMaterial({ color: '#4b5a52', roughness: 0.8 });
  const whiteM = new THREE.MeshPhysicalMaterial({ color: '#d8dade', roughness: 0.4, clearcoat: 0.5 }), orange = new THREE.MeshPhysicalMaterial({ color: '#e0621c', roughness: 0.4, clearcoat: 0.6 }), steel = new THREE.MeshStandardMaterial({ color: '#8a9098', metalness: 0.8, roughness: 0.4 });
  const add = (geo, mat, x, y, z, p = R) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const B = mcurve([[-12, 3.0], [-9, 3.4], [-2, 3.6], [5, 3.3], [9, 2.2], [11.3, 0.9], [12.2, 0.08]]), D = mcurve([[-12, 1.4], [-6, 2.1], [4, 2.2], [10, 1.6], [12.2, 0.4]]), F = mcurve([[-12, 2.4], [-4, 2.45], [4, 2.7], [9, 3.4], [12.2, 4.0]]);
  const xs = stations(-12, 12.2, 70), N = 40; S.F = F;
  const rings = xs.map((x) => { const b = B(x), d = D(x), f = F(x), r = [];
    for (let j = 0; j < N; j++) { const t = j / N; let y, z;
      if (t < 0.7) { const a = (t / 0.7) * Math.PI; const c = Math.cos(a), s = Math.sin(a); z = b * c; y = f - (f + d) * Math.pow(s, 0.55); }
      else { const u = (t - 0.7) / 0.3; z = -b + 2 * b * u; y = f + 0.05 * Math.sin(u * Math.PI); }
      r.push([x, y, z]); } return r; });
  add(loft(rings, (p, i) => (p[1] > F(p[0]) - 0.02 && Math.abs(p[2]) < B(p[0]) * 0.98 ? 1 : 0)), [navy, deckM], 0, 0, 0);
  { const r = rings[0], sh = new THREE.Shape(); r.forEach((p, j) => (j ? sh.lineTo(-p[2], p[1]) : sh.moveTo(-p[2], p[1]))); const cap = add(new THREE.ShapeGeometry(sh), navy, -12, 0, 0); cap.rotation.y = -Math.PI / 2; cap.material = navy.clone(); cap.material.side = THREE.DoubleSide; }
  // white sheer stripe + bulwark rails
  const railPts = (sg) => xs.filter((x) => x < 12).map((x) => new THREE.Vector3(x, F(x) + 0.95, sg * B(x) * 0.98));
  for (const sg of [1, -1]) { add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts(sg)), 120, 0.04, 6), whiteM, 0, 0, 0);
    for (let x = -11.5; x < 11; x += 1.4) add(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6), whiteM, x, F(x) + 0.47, sg * B(x) * 0.98); }
  // wheelhouse forward of midships
  const wh = add(new RoundedBoxGeometry(4.2, 2.5, 5.0, 3, 0.12), whiteM, 4.6, F(4.6) + 1.25, 0);
  const winT = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#e8e9ec'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { const gr = g.createLinearGradient(0, 20, 0, 100); gr.addColorStop(0, '#ffd89a'); gr.addColorStop(1, '#c78a45'); g.fillStyle = '#1a1d22'; g.fillRect(14 + i * 100, 18, 84, 78); g.fillStyle = gr; g.fillRect(18 + i * 100, 22, 76, 70); } });
  const winM = new THREE.MeshStandardMaterial({ map: winT, emissive: '#ffffff', emissiveMap: winT, emissiveIntensity: 0.9, roughness: 0.3 });
  const wf = add(new THREE.PlaneGeometry(4.6, 1.1), winM, 6.72, F(4.6) + 1.85, 0); wf.rotation.y = Math.PI / 2;
  for (const sg of [1, -1]) { const ws = add(new THREE.PlaneGeometry(3.6, 0.9), winM, 4.6, F(4.6) + 1.9, sg * 2.51); ws.rotation.y = sg > 0 ? 0 : Math.PI; }
  add(new RoundedBoxGeometry(4.8, 0.18, 5.4, 2, 0.06), whiteM, 4.6, F(4.6) + 2.6, 0);
  // mast + lights, A-frame gantry at the stern, winch drums
  add(new THREE.CylinderGeometry(0.1, 0.14, 6, 10), steel, 5.2, F(4.6) + 5.6, 0); add(new THREE.BoxGeometry(0.1, 0.1, 2.6), steel, 5.2, F(4.6) + 7.2, 0);
  for (const sg of [1, -1]) { const p = add(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 10), orange, -10.6, F(-10.6) + 3.1, sg * 2.4); p.rotation.x = sg * 0.06; }
  add(new THREE.CylinderGeometry(0.16, 0.16, 5.0, 10), orange, -10.6, F(-10.6) + 6.1, 0).rotation.x = Math.PI / 2;
  for (const z of [1.2, -1.2]) { const d = add(new THREE.CylinderGeometry(0.55, 0.55, 1.2, 20), steel, -1.5, F(-1.5) + 0.7, z); d.rotation.x = Math.PI / 2; }
  add(new RoundedBoxGeometry(1.4, 0.7, 3.6, 2, 0.08), orange, -1.5, F(-1.5) + 0.35, 0);
  // net pile + floats, life rings
  const net = add(new THREE.SphereGeometry(1.0, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2f5a46', roughness: 0.95 }), -7.8, F(-7.8), 1.6); net.scale.set(1.6, 0.55, 1.0);
  for (let i = 0; i < 9; i++) add(new THREE.SphereGeometry(0.16, 10, 8), orange, -8.8 + hash(i, 1) * 2.2, F(-8) + 0.35 + hash(i, 2) * 0.25, 1.0 + hash(i, 3) * 1.4);
  for (const sg of [1, -1]) { const lr = add(new THREE.TorusGeometry(0.32, 0.08, 10, 24), orange, 3.0, F(4.6) + 1.3, sg * 2.53); lr.rotation.y = 0; }
  // deck lamps (emissive) + nav lights
  const lamp = (x, y, z, c, s = 0.12) => { const o = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) })); o.position.set(x, y, z); R.add(o); return o; };
  lamp(-10.6, F(-10.6) + 5.9, 0.0, [5, 4.2, 3.0], 0.18); lamp(5.2, F(4.6) + 7.3, 0, [5, 5, 4.6]); lamp(6.9, F(4.6) + 2.65, 2.4, [4, 0.2, 0.15]); lamp(6.9, F(4.6) + 2.65, -2.4, [0.2, 4, 0.6]);
  S.deckLight = new THREE.PointLight('#ffcf94', 25, 22, 1.8); S.deckLight.position.set(-9.8, F(-10) + 5.0, 0); R.add(S.deckLight);
  S.wheelLight = new THREE.PointLight('#ffcf94', 8, 8, 2); S.wheelLight.position.set(8.0, F(4.6) + 1.8, 0); R.add(S.wheelLight);
  // crew on deck: waving deckhand + survivor near the stern
  S.crew = person('#e2a516', true); S.crew.position.set(-5.2, F(-5.2), -1.4); S.crew.rotation.y = 0.6; R.add(S.crew);
  S.surv = person('#f0c21c', true); S.surv.position.set(-7.6, F(-7.6), 0.2); S.surv.rotation.y = 1.2; R.add(S.surv);
  S.deckY = F(-7.6);
  return S;
}

function buildRain(n = 6000) {
  const g = new THREE.BufferGeometry(); const seed = new Float32Array(n * 2 * 3), end = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const s = [hash(i, 1), hash(i, 2), hash(i, 3)]; for (let e = 0; e < 2; e++) { seed.set(s, (i * 2 + e) * 3); end[i * 2 + e] = e; } }
  g.setAttribute('position', new THREE.BufferAttribute(seed, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uCam: { value: new THREE.Vector3() }, uFall: { value: 0 }, uLen: { value: 1 }, uBox: { value: new THREE.Vector3(46, 34, 46) }, uI: { value: 1 }, uSpotP: { value: new THREE.Vector3() }, uSpotD: { value: new THREE.Vector3(0, -1, 0) }, uFlash: { value: 0 } },
    vertexShader: `uniform vec3 uCam, uBox, uSpotP, uSpotD; uniform float uFall, uLen; attribute float aEnd; varying float vA, vLit;
      void main(){ vec3 vel = normalize(vec3(0.32, -1.0, 0.12)); vec3 p = position*uBox + vel*uFall*(0.85 + 0.3*position.x);
        p = mod(p - uCam + 0.5*uBox, uBox) - 0.5*uBox + uCam; p -= vel*uLen*aEnd*(0.7 + 0.6*position.z);
        vec3 q = p - uSpotP; float along = dot(q, uSpotD); float perp = length(q - uSpotD*along); vLit = along > 0.0 ? smoothstep(0.26*along + 1.0, 0.12*along, perp) : 0.0;
        vec4 mv = modelViewMatrix*vec4(p,1.0); vA = smoothstep(40.0, 4.0, -mv.z) * smoothstep(0.6, 2.5, -mv.z); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uI, uFlash; varying float vA, vLit; void main(){ vec3 c = vec3(0.42,0.5,0.62)*(0.18 + 1.6*vLit + 1.2*uFlash); gl_FragColor = vec4(c*vA*uI, 1.0); }` });
  const L = new THREE.LineSegments(g, m); L.frustumCulled = false; L.renderOrder = 5; return L;
}
function buildSpray(n = 1300) {
  const g = new THREE.BufferGeometry(); const s = new Float32Array(n * 3); for (let i = 0; i < n; i++) s.set([hash(i, 7), hash(i, 8), hash(i, 9)], i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(s, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uC: { value: new THREE.Vector3() }, uT: { value: 0 }, uW: { value: 0 }, uPx: { value: 380 }, uFlash: { value: 0 } },
    vertexShader: `uniform vec3 uC; uniform float uT, uPx; varying float vA;
      void main(){ float an = position.x*6.2832 + 0.15*sin(uT*0.7 + position.z*9.0); float life = fract(position.y + uT*0.22*(0.7+0.6*position.z));
        float r = 3.0 + life*24.0; float y = 0.6 + 3.2*position.z*sin(life*3.1416) + life*1.2;
        vec3 p = uC + vec3(cos(an)*r, y, sin(an)*r); vec4 mv = modelViewMatrix*vec4(p,1.0);
        vA = sin(life*3.1416) * (0.4 + 0.6*position.z); gl_PointSize = uPx*(0.9 + 2.2*life)/max(1.0, -mv.z); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uW, uFlash; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vec3(0.5,0.56,0.64)*(1.0+uFlash*2.0), a*vA*uW*0.11); }` });
  const P = new THREE.Points(g, m); P.frustumCulled = false; P.renderOrder = 4; return P;
}
function bolt(seed, from, to) {
  const pts = [from.clone()]; const n = 14; for (let i = 1; i < n; i++) { const t = i / n; const p = from.clone().lerp(to, t); p.x += (hash(seed, i) - 0.5) * 26 * (1 - t * 0.4); p.z += (hash(seed, i + 40) - 0.5) * 14; pts.push(p); } pts.push(to.clone());
  const G = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6.5, 9), transparent: true, fog: false });
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], L = a.distanceTo(b); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, L, 5), mat); c.position.copy(a).add(b).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); G.add(c); }
  for (let k = 0; k < 2; k++) { const i0 = 4 + k * 4; let a = pts[i0].clone(); for (let j = 0; j < 4; j++) { const b = a.clone().add(new THREE.Vector3((hash(seed, 90 + k * 9 + j) - 0.3) * 18, -12 - hash(seed, 70 + j) * 8, (hash(seed, 60 + j) - 0.5) * 8)); const L = a.distanceTo(b);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, L, 4), mat); c.position.copy(a).add(b).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); G.add(c); a = b; } }
  G.visible = false; G.mat = mat; return G;
}

export function buildWorld(gl) {
  const scene = new THREE.Scene(); const W = { scene };
  const pm = new THREE.PMREMGenerator(gl); W.env = pm.fromEquirectangular(skyEnv(ENVP)).texture; pm.dispose();
  scene.environment = W.env; scene.environmentIntensity = 0.85; scene.fog = new THREE.FogExp2(FOG, 0.0062);
  scene.add(skyDome(STORM));
  // storm clouds: dark sprites with moonlit tops
  const puffT = canvasTex(256, 256, (g, w, h) => { for (let i = 0; i < 26; i++) { const r = 24 + hash(i, 3) * 44, x = 128 + (hash(i, 1) - 0.5) * 120, y = 140 + (hash(i, 2) - 0.5) * 70; const gr = g.createRadialGradient(x, y - r * 0.4, r * 0.1, x, y, r); gr.addColorStop(0, 'rgba(120,130,150,0.9)'); gr.addColorStop(0.55, 'rgba(50,56,70,0.85)'); gr.addColorStop(1, 'rgba(20,24,32,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'destination-in'; const m = g.createRadialGradient(128, 135, 20, 128, 135, 124); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.7, 'rgba(0,0,0,0.85)'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(0, 0, w, h); });
  W.clouds = []; for (let i = 0; i < 0; i++) { const mat = new THREE.SpriteMaterial({ map: puffT, transparent: true, depthWrite: false, fog: false, color: new THREE.Color(0.2, 0.22, 0.27), opacity: 0.7 }); const sp = new THREE.Sprite(mat); const s = 700 + hash(i, 4) * 900; sp.scale.set(s * 1.8, s * 0.7, 1);
    const a = hash(i, 5) * Math.PI * 2, r = 1800 + hash(i, 6) * 2400; sp.position.set(Math.cos(a) * r, 650 + hash(i, 7) * 900, Math.sin(a) * r); scene.add(sp); W.clouds.push(sp); }
  for (let i = 0; i < 30; i++) { const mat = new THREE.SpriteMaterial({ map: puffT, transparent: true, depthWrite: false, fog: false, color: new THREE.Color(0.17, 0.19, 0.23), opacity: 0.55 }); const sp = new THREE.Sprite(mat); const sz = 900 + hash(i, 14) * 900; sp.scale.set(sz * 2.2, sz * 0.55, 1);
    const a = (i / 30) * Math.PI * 2 + hash(i, 15) * 0.2, r = 3600 + hash(i, 16) * 900; sp.position.set(Math.cos(a) * r, 260 + hash(i, 17) * 520, Math.sin(a) * r); scene.add(sp); W.clouds.push(sp); }
  // ocean: displaced near patch + flat far plane (fog hides the seam)
  const og = new THREE.PlaneGeometry(520, 520, 360, 360); og.rotateX(-Math.PI / 2); W.oMat = oceanMat(true); W.ocean = new THREE.Mesh(og, W.oMat); W.ocean.receiveShadow = true; scene.add(W.ocean);
  const fg = new THREE.RingGeometry(250, 9000, 64, 1); fg.rotateX(-Math.PI / 2); W.oMat2 = oceanMat(false); const far = new THREE.Mesh(fg, W.oMat2); far.position.y = -0.15; scene.add(far);
  // lights: cold moon key through the clouds, dim sky fill
  W.key = new THREE.DirectionalLight('#9fb2e0', 1.25); scene.add(W.key); scene.add(W.key.target); W.key.castShadow = true; W.key.shadow.mapSize.set(2048, 2048);
  Object.assign(W.key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 160 }); W.key.shadow.bias = -0.0005; W.key.shadow.normalBias = 0.04;
  W.hemi = new THREE.HemisphereLight('#3a4a66', '#0b0e14', 0.75); scene.add(W.hemi);
  W.rim = new THREE.DirectionalLight('#c8d4ff', 0.9); scene.add(W.rim); scene.add(W.rim.target);
  // ship + helicopter
  W.ship = buildShip(); scene.add(W.ship.root); W.shipBase = new THREE.Vector3(7.6, 0, 1.9);
  W.H = buildHeli(); scene.add(W.H.root);
  // searchlight (real spot + soft visible cone)
  W.spot = new THREE.SpotLight('#fff1dc', 900, 140, 0.2, 0.55, 1.4); W.spot.castShadow = true; W.spot.shadow.mapSize.set(1024, 1024); W.spot.shadow.bias = -0.0004; W.spot.position.set(3.0, -0.15, 0); W.H.body.add(W.spot);
  W.spotT = new THREE.Object3D(); scene.add(W.spotT); W.spot.target = W.spotT;
  const coneG = new THREE.ConeGeometry(1, 1, 48, 1, true); coneG.translate(0, -0.5, 0);
  W.cone = new THREE.Mesh(coneG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { uI: { value: 1 } },
    vertexShader: 'varying float vY; varying vec3 vN, vV; void main(){ vY = -position.y; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform float uI; varying float vY; varying vec3 vN, vV; void main(){ float f = pow(abs(dot(normalize(vN), vV)), 1.6); float a = f*(1.0 - smoothstep(0.55, 1.0, vY))*smoothstep(0.0, 0.06, vY)*0.11*uI; gl_FragColor = vec4(vec3(1.0,0.93,0.82)*a, 1.0); }' }));
  W.cone.renderOrder = 6; W.cone.frustumCulled = false; scene.add(W.cone);
  // rain, spray, lightning bolts
  W.rain = buildRain(); scene.add(W.rain); W.spray = buildSpray(); scene.add(W.spray);
  W.bolts = [bolt(3, new THREE.Vector3(-520, 330, -680), new THREE.Vector3(-490, 0, -650)), bolt(9, new THREE.Vector3(380, 280, -760), new THREE.Vector3(330, 0, -700)), bolt(17, new THREE.Vector3(-60, 300, -620), new THREE.Vector3(-40, 0, -560))];
  W.bolts.forEach((b) => scene.add(b));
  // hoist: cable + rescuer and survivor clipped together
  W.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8), new THREE.MeshStandardMaterial({ color: '#e8eaee', metalness: 0.6, roughness: 0.3, emissive: '#5a6070', emissiveIntensity: 0.6 })); scene.add(W.cable);
  W.pair = new THREE.Group(); W.resc = person('#c8321e', false); W.resc.position.set(0.2, -1.7, 0.12); W.pair.add(W.resc); W.surv2 = person('#f0c21c', true); W.surv2.position.set(-0.2, -1.75, -0.12); W.surv2.rotation.y = Math.PI; W.pair.add(W.surv2);
  W.resc.armL.rotation.x = -2.6; W.surv2.armR.rotation.x = 2.6; scene.add(W.pair);
  return W;
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
// s: { wt (sea time s), fall (rain m), slow (0.11..1), heli {x,y,z,yaw,pitch,roll}, rotor: heli state, flash, bolt, hoist (0..1 or -1), wash }
export function updateWorld(W, f, s, camPos) {
  const t = s.wt;
  // ship rides the swell
  const S = W.ship, b = W.shipBase; const hc = waveH(b.x, b.z, t), hb = waveH(b.x + 9, b.z, t), hs = waveH(b.x - 9, b.z, t), hp = waveH(b.x, b.z + 3.2, t), hq = waveH(b.x, b.z - 3.2, t);
  S.root.position.set(b.x, 0.8 * (hc + 0.5 * (hb + hs)) / 2 - 0.1, b.z); S.root.rotation.set(Math.atan2(hp - hq, 6.4) * 0.55, 0, Math.atan2(hb - hs, 18) * 0.7, 'YXZ');
  S.crew.armR.rotation.x = -2.2 - 0.5 * Math.sin(t * 7); S.crew.armL.rotation.x = 0.25;
  // helicopter
  const Hs = s.heli, H = W.H; H.root.position.set(Hs.x, Hs.y, Hs.z); H.root.rotation.set(Hs.roll || 0, Hs.yaw || 0, Hs.pitch || 0, 'YXZ');
  updateHeli(H, s.rotor); H.strobes.forEach((o, i) => { o.visible = ((f + i * 11) % 34) < 3; });
  W.scene.updateMatrixWorld(true);
  // searchlight aims at the ship's stern deck
  const aim = new THREE.Vector3(-7.6, S.deckY, 0.2).applyMatrix4(S.root.matrixWorld); W.spotT.position.copy(aim); W.spotT.updateMatrixWorld();
  const sp = new THREE.Vector3(); W.spot.getWorldPosition(sp); const dir = aim.clone().sub(sp); const len = dir.length(); dir.normalize();
  W.cone.position.copy(sp); W.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir); W.cone.scale.set(len * Math.tan(0.2) * 1.05, len * 1.05, len * Math.tan(0.2) * 1.05); W.cone.material.uniforms.uI.value = s.cone ?? 1;
  W.spot.intensity = 900 * (s.cone ?? 1);
  // moon key follows the action; lightning boosts everything
  const fl = s.flash || 0; const c = new THREE.Vector3(Hs.x, 8, Hs.z);
  W.key.position.copy(c).addScaledVector(STORM.sun, 70); W.key.target.position.copy(c); W.key.target.updateMatrixWorld(); W.key.intensity = 1.25 + 7 * fl;
  W.rim.position.copy(c).add(new THREE.Vector3(-40, 30, 30)); W.rim.target.position.copy(c); W.rim.target.updateMatrixWorld(); W.rim.intensity = 0.9 + 5 * fl;
  W.hemi.intensity = 0.75 + 3 * fl; W.clouds.forEach((cl) => { const b = cl.userData.b || (cl.userData.b = cl.material.color.clone()); cl.material.color.setRGB(b.r + 1.4 * fl, b.g + 1.45 * fl, b.b + 1.6 * fl); });
  W.bolts.forEach((B, i) => { B.visible = s.bolt === i; });
  // sea uniforms
  for (const m of [W.oMat, W.oMat2]) { const u = m.userData.u; u.uT.value = t; u.uHeli.value.set(Hs.x, 0, Hs.z); u.uWash.value = s.wash ?? 1; u.uShip.value.set(S.root.position.x, S.root.position.z, 0, 1); }
  // rain: streak length shrinks in slow motion; lit inside the searchlight cone
  const ru = W.rain.material.uniforms; ru.uCam.value.copy(camPos); ru.uFall.value = s.fall; ru.uLen.value = 0.08 + 1.3 * s.slow; ru.uSpotP.value.copy(sp); ru.uSpotD.value.copy(dir); ru.uFlash.value = fl; ru.uI.value = 0.55 + 0.45 * s.slow;
  const su = W.spray.material.uniforms; su.uC.value.set(Hs.x, 0, Hs.z); su.uT.value = t; su.uW.value = (s.wash ?? 1) * Math.max(0, Math.min(1, (34 - Hs.y) / 14)); su.uFlash.value = fl;
  // hoist
  const hv = s.hoist ?? -1; W.cable.visible = W.pair.visible = hv >= 0;
  if (hv >= 0) { const top = H.hoistTop.clone().applyMatrix4(H.body.matrixWorld); const deck = new THREE.Vector3(-7.4, S.deckY + 1.95, -0.1).applyMatrix4(S.root.matrixWorld);
    const hook = deck.clone().lerp(new THREE.Vector3(top.x, top.y - 3.2, top.z), hv); hook.x += 0.25 * Math.sin(t * 1.3) * hv; hook.z += 0.2 * Math.sin(t * 0.9 + 1) * hv;
    W.pair.position.copy(hook); W.pair.rotation.y = 0.5 + 0.3 * Math.sin(t * 0.6); const d = top.clone().sub(hook); W.cable.position.copy(top).add(hook).multiplyScalar(0.5); W.cable.scale.set(1, d.length(), 1); W.cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    S.surv.visible = false; } else S.surv.visible = true;
}
