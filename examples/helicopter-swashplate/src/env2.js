import * as THREE from 'three';
// Parameterised sky: one function for the PMREM reflection map (half-float equirect) and the visible dome (shader).
// P: { zen, high, mid, low, hor, gnd, gndHor, sun: Vector3, disc (0/1), glow: [wide, tight], glowCol }
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function skyJS(P, d) {
  const el = Math.asin(Math.max(-1, Math.min(1, d[1]))); let c;
  if (el >= 0) { c = mix(P.hor, P.low, sstep(0.0, 0.07, el)); c = mix(c, P.mid, sstep(0.05, 0.22, el)); c = mix(c, P.high, sstep(0.2, 0.6, el)); c = mix(c, P.zen, sstep(0.55, 1.4, el)); }
  else c = mix(P.gndHor, P.gnd, sstep(0.0, -0.3, el));
  const s = P.sun, ang = Math.acos(Math.max(-1, Math.min(1, d[0] * s.x + d[1] * s.y + d[2] * s.z)));
  const g = Math.exp(-ang * 7) * P.glow[0] + Math.exp(-ang * 30) * P.glow[1]; c = c.map((v, i) => v + g * P.glowCol[i]);
  if (P.disc && ang < 0.03) c = c.map((v, i) => v + 24 * [1, 0.9, 0.72][i]);
  return c;
}
export function skyEnv(P, W = 512, H = 256) {
  const data = new Uint16Array(W * H * 4);
  for (let r = 0; r < H; r++) for (let q = 0; q < W; q++) { const v = (r + 0.5) / H, u = (q + 0.5) / W, phi = (u - 0.5) * Math.PI * 2, th = (v - 0.5) * Math.PI;
    const c = skyJS(P, [Math.cos(phi) * Math.cos(th), Math.sin(th), Math.sin(phi) * Math.cos(th)]), o = (r * W + q) * 4;
    for (let i = 0; i < 3; i++) data[o + i] = THREE.DataUtils.toHalfFloat(c[i]); data[o + 3] = THREE.DataUtils.toHalfFloat(1); }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const v3 = (a) => `vec3(${a.map((x) => x.toFixed(4)).join(',')})`;
export function skyDome(P, R = 9000) {
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: P.sun } },
    vertexShader: 'varying vec3 vD; void main(){ vD = (modelMatrix*vec4(position,1.0)).xyz - cameraPosition; gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform vec3 sun; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float el = asin(clamp(d.y,-1.0,1.0)); vec3 c;
        if (el >= 0.0) { c = mix(${v3(P.hor)}, ${v3(P.low)}, smoothstep(0.0,0.07,el)); c = mix(c, ${v3(P.mid)}, smoothstep(0.05,0.22,el)); c = mix(c, ${v3(P.high)}, smoothstep(0.2,0.6,el)); c = mix(c, ${v3(P.zen)}, smoothstep(0.55,1.4,el)); }
        else c = mix(${v3(P.gndHor)}, ${v3(P.gnd)}, smoothstep(0.0,-0.3,el));
        float ang = acos(clamp(dot(d, sun),-1.0,1.0)); c += (exp(-ang*7.0)*${P.glow[0].toFixed(3)} + exp(-ang*30.0)*${P.glow[1].toFixed(3)}) * ${v3(P.glowCol)};
        ${P.disc ? 'c += smoothstep(0.032, 0.028, ang) * 24.0 * vec3(1.0,0.9,0.72);' : ''}
        
        gl_FragColor = vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 32), mat); m.frustumCulled = false; m.renderOrder = -10; return m;
}
// dawn at the airport (sun just below the horizon) and sunrise above the clouds
export const DAWN = { zen: [0.03, 0.05, 0.14], high: [0.08, 0.12, 0.3], mid: [0.32, 0.3, 0.5], low: [0.85, 0.5, 0.42], hor: [1.2, 0.68, 0.38], gnd: [0.02, 0.02, 0.03], gndHor: [0.12, 0.08, 0.09],
  sun: new THREE.Vector3(0.82, -0.03, -0.57).normalize(), disc: 0, glow: [0.6, 1.2], glowCol: [1.0, 0.62, 0.3] };
export const SUNRISE = { zen: [0.05, 0.12, 0.38], high: [0.14, 0.27, 0.6], mid: [0.38, 0.42, 0.68], low: [0.85, 0.6, 0.48], hor: [1.15, 0.75, 0.48], gnd: [0.5, 0.48, 0.58], gndHor: [0.95, 0.75, 0.66],
  sun: new THREE.Vector3(0.75, 0.09, -0.65).normalize(), disc: 1, glow: [0.7, 2.2], glowCol: [1.0, 0.68, 0.38] };
