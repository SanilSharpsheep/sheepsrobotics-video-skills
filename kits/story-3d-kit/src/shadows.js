// Cast shadows + contact darkening (SHADOWS area).
//  - one shadow-casting key (the existing W.key DirectionalLight), PCFSoft, 2048 map, ortho frustum fitted to the
//    location each time applyLight() switches location (fitShadow), so the map texels land on the set, not the world.
//  - every world mesh receives; solid props cast; room shells (walls / ceilings / floors / huge facades) do not cast,
//    so a key from outside the room still lights the interior.
//  - character cards cast their alpha-tested silhouette (customDepthMaterial with the card canvas + alphaTest) and
//    receive scene shadow on an unlit card shader (dims to CARD_SHADE, no self-shadow acne thanks to a card bias).
//  - baked contact darkening: soft multiply pads under every prop that rests on something (raycast at build time)
//    plus soft gradients in room corners (wall/floor, wall/ceiling); one merged draw call, no SSAO pass.
//  - soft multiply contact pool under each card's feet (replaces the flat 32 % disc).
import * as THREE from 'three';

// ---- per-location shadow frustum: c = centre of the set, r = radius in metres to cover (ortho half-size) ----
// r was chosen so the map covers what the cameras of that location see near the action; texel = 2r / MAP.
export const SHADOW_FIT = {
// k = shadow.intensity; floor = everything except the key is scaled by this inside a cast shadow, so shade/lit lands
// near the reference's day ratio (Y .49-.52, lighting.md 3) although our hemi + point fills stay on (measured .66-.72 without).
  shop: { c: [-0.2, 0.9, 0.0], r: 2.0, k: 1.0, floor: 0.6 },
  gears: { c: [1000, 1.6, 0], r: 4, k: 0.5, floor: 0.85 },
};
export const MAP = 2048;
const CARD_SHADE = 0.74;   // card brightness inside a cast shadow (reference heads only dim a little, V >= .86 after grade)
const CARD_BIAS_M = 0.08;  // metres of extra depth bias on cards: a flat card never shadows itself
const SHADE_TINT = new THREE.Vector3(0.40, 0.35, 0.46); // multiply colour at full contact strength (hue-keeping, a bit violet)

// room interiors for the corner gradients: [cx, x half inner width, back wall inner z, front z, height]
const ROOMS = [
  [0, 2.35, -1.0, 2.5, 2.8],
];

export function enableShadows(gl) {
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.shadowMap.autoUpdate = false; // DualRenderPass sets needsUpdate before each scene render (Bokeh's depth pass must not redo it)
}

// ---- world materials: capture the key's shadow visibility inside three's light loop (directional light 0 = the only
// shadow caster; three sorts casters first) and also scale fill/ambient by uShadowFloor in cast shadow.
// NOTE: if the LIGHTS area merges shade.ts twoTone() (which captures sunVis the same way), drop this patch: twoTone's
// shade colour already does the job and the two would both rewrite lights_fragment_begin.
const SH_U = { uShadowFloor: { value: 0.7 } };
const LFB = THREE.ShaderChunk.lights_fragment_begin
  .replace('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]',
    'sunVis = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]')
  .replace('vDirectionalShadowCoord[ i ] ) : 1.0;', 'vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\tdirectLight.color *= sunVis;');
const LFB_OK = LFB.includes('directLight.color *= sunVis');
function shadeFloor(m) {
  if (!LFB_OK || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || m.userData.shFloor) return; // leave other patches alone
  m.userData.shFloor = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SH_U);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uShadowFloor;')
      .replace('#include <lights_fragment_begin>', 'float sunVis = 1.0;\n' + LFB)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float shF = mix( uShadowFloor, 1.0, sunVis ); reflectedLight.directDiffuse *= shF; reflectedLight.indirectDiffuse *= shF; }');
  };
  const prev = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => prev() + '|shFloor1';
}

const isPlane = (g) => /Plane|Circle|Ring/.test(g.type);
const litMat = (m) => m && (m.isMeshToonMaterial || m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial);

function sizes(b) { return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]; }

// ---------- multiply decal material (contact pads + corner gradients) ----------
function decalMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTint: { value: SHADE_TINT } },
    vertexShader: `attribute vec2 aP; attribute vec2 aH; attribute vec2 aK; varying vec2 vP; varying vec2 vH; varying vec2 vK;
      void main(){ vP = aP; vH = aH; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uTint; varying vec2 vP; varying vec2 vH; varying vec2 vK;
      void main(){ vec2 q = abs(vP) - max(vH - vK.x, 0.0); float d = length(max(q, 0.0)) / vK.x;
        float a = vK.y * (1.0 - smoothstep(0.0, 1.0, d)); a *= a > 0.004 ? 1.0 : 0.0;
        gl_FragColor = vec4(mix(vec3(1.0), uTint, a), 1.0); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
}
class DecalBatch {
  constructor() { this.pos = []; this.p = []; this.h = []; this.k = []; this.idx = []; }
  // centre, two unit axes, outer half sizes, ramp width (m), strength 0..1
  quad(c, u, v, hu, hv, ramp, s) {
    const n = this.pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.pos.push(c.x + u.x * a * hu + v.x * b * hv, c.y + u.y * a * hu + v.y * b * hv, c.z + u.z * a * hu + v.z * b * hv);
      this.p.push(a * hu, b * hv); this.h.push(hu, hv); this.k.push(Math.max(1e-3, ramp), s);
    }
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aP', new THREE.Float32BufferAttribute(this.p, 2));
    g.setAttribute('aH', new THREE.Float32BufferAttribute(this.h, 2));
    g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 2));
    g.setIndex(this.idx);
    const m = new THREE.Mesh(g, decalMaterial());
    m.renderOrder = -1; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.raycast = () => {};
    m.name = 'contactDecals';
    return m;
  }
}

// ---------- card: unlit look, dims in the key's cast shadow ----------
const CARD_U = { uCardShade: { value: CARD_SHADE }, uCardBias: { value: 0.004 } };
function cardMaterial(basic) {
  const m = new THREE.MeshLambertMaterial({ map: basic.map, color: basic.color.clone(), transparent: basic.transparent, alphaTest: basic.alphaTest, side: basic.side });
  m.shadowSide = THREE.DoubleSide;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, CARD_U);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCardShade; uniform float uCardBias;')
      .replace('#include <envmap_fragment>', `
        float cardVis = 1.0;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          cardVis = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity,
            directionalLightShadows[ 0 ].shadowBias - uCardBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
        #endif
        outgoingLight = diffuseColor.rgb * mix( uCardShade, 1.0, cardVis );`);
  };
  m.customProgramCacheKey = () => 'cardShadow1';
  return m;
}
let _blobTex;
function blobTex() {
  if (_blobTex) return _blobTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  // multiply factors (linear): tight dark core at the feet, smooth falloff, white (no-op) at the rim
  gr.addColorStop(0, 'rgb(96,86,110)'); gr.addColorStop(0.35, 'rgb(130,120,145)'); gr.addColorStop(0.7, 'rgb(205,200,212)'); gr.addColorStop(1, 'rgb(255,255,255)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  _blobTex = new THREE.CanvasTexture(c); return _blobTex;
}
function blobMaterial() {
  return new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, fog: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
}

export function setupShadows(W) {
  const { scene } = W;
  const key = W.key;
  key.castShadow = true;
  key.shadow.mapSize.set(MAP, MAP);
  key.shadow.bias = -0.0004;
  scene.add(key.target);
  scene.updateMatrixWorld(true);

  // subtrees that move or are characters: no contact pads
  const moving = new Set();
  const mark = (o) => o && o.traverse((x) => moving.add(x));
  Object.values(W.devices || {}).forEach(mark); mark(W.lens); mark(W.flag); mark(W.thermo);
  const cardMeshes = new Set(Object.values(W.cards).flatMap((c) => [c.mesh, c.shadow]));

  // ---- classify world meshes ----
  const all = [], casters = [];
  const bb = new THREE.Box3();
  scene.traverse((o) => {
    if (!o.isMesh || cardMeshes.has(o)) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    o.receiveShadow = true;
    all.push(o);
    if (litMat(m) && !o.isInstancedMesh) [].concat(o.material).forEach(shadeFloor);
    if (o.isInstancedMesh || !m || m.isShaderMaterial || m.side === THREE.BackSide) { o.castShadow = false; return; }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    const [sx, sy, sz] = sizes(bb), s = [sx, sy, sz].sort((a, b) => a - b);
    const shell = (s[0] < 0.35 && s[1] > 2.4) || s[2] > 15;          // walls, ceilings, floors, facades, hangar arch
    const flat = sy < 0.005;                                         // papers, decals, floor lines
    const plane = isPlane(o.geometry) && m.side !== THREE.DoubleSide; // window panes, posters, signs stuck on surfaces
    const basic = m.isMeshBasicMaterial && m.side !== THREE.DoubleSide; // glowing lamp discs, labels
    o.castShadow = !(shell || flat || plane || basic);
    if (o.castShadow && !moving.has(o)) casters.push({ o, box: bb.clone() });
  });

  // ---- contact pads: soft multiply quads under props that rest on a surface ----
  const D = new DecalBatch(), rc = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
  const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3();
  const targets = all.filter((o) => !o.isInstancedMesh && !moving.has(o));
  let pads = 0;
  for (const { o, box } of casters) {
    const [sx, sy, sz] = sizes(box);
    if (Math.max(sx, sz) > 6 || sy < 0.015) continue;
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, oy = box.min.y + 0.06;
    rc.set(new THREE.Vector3(cx, oy, cz), down); rc.far = 0.6;
    const hit = rc.intersectObjects(targets, false).find((h) => h.object !== o && h.object.parent !== o && h.object !== o.parent && h.face);
    if (!hit) continue;
    nrm.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
    if (nrm.y < 0.7) continue;
    const gap = Math.max(0, hit.distance - 0.06);
    if (gap > 0.45) continue;
    const fx = sx / 2, fz = sz / 2, small = Math.min(sx, sz);
    const m = Math.min(0.3, 0.03 + 0.12 * Math.min(small, 1.2) + 0.6 * gap);
    const s = 0.62 * (1 - gap / 0.45) * (sy < 0.06 ? 0.5 : 1);
    D.quad(new THREE.Vector3(cx, hit.point.y + 0.004, cz), X, Z, fx + m, fz + m, Math.min(2 * m, fx + m, fz + m), s);
    pads++;
  }
  // ---- corner gradients in the two rooms (lighting.md: ~15 % wall->floor gradient, no SSAO look) ----
  for (const [cx, hx, zb, zf, h] of ROOMS) {
    const len = zf - zb, zc = (zb + zf) / 2;
    D.quad(new THREE.Vector3(cx, 0.004, zb), X, Z, hx, 0.42, 0.42, 0.26);                 // floor along back wall
    D.quad(new THREE.Vector3(cx, 0, zb + 0.004), X, Y, hx, 0.5, 0.5, 0.24);               // back wall base
    D.quad(new THREE.Vector3(cx, h, zb + 0.004), X, Y, hx, 0.45, 0.45, 0.2);              // back wall top
    D.quad(new THREE.Vector3(cx, h - 0.004, zb), X, Z, hx, 0.4, 0.4, 0.2);                // ceiling along back wall
    for (const sgn of [-1, 1]) {
      const xw = cx + sgn * hx;
      D.quad(new THREE.Vector3(xw, 0.004, zc), Z, X, len / 2, 0.42, 0.42, 0.26);          // floor along side wall
      D.quad(new THREE.Vector3(xw - sgn * 0.004, 0, zc), Z, Y, len / 2, 0.5, 0.5, 0.24);  // side wall base
      D.quad(new THREE.Vector3(xw - sgn * 0.004, h, zc), Z, Y, len / 2, 0.45, 0.45, 0.2); // side wall top
      D.quad(new THREE.Vector3(xw - sgn * 0.004, h / 2, zb + 0.004), Y, X, h / 2, 0.45, 0.45, 0.22); // vertical back corner
    }
  }
  W.decals = D.mesh(); scene.add(W.decals);
  W.shadowInfo = { casters: casters.filter((c) => c.o.castShadow).length, pads };

  // ---- cards: cast alpha-tested silhouettes, receive on an unlit card shader, soft contact pool ----
  const bm = blobMaterial();
  Object.values(W.cards).forEach((c) => {
    c.basicMat = c.mat;
    c.litMat = c.mat; // merged build: cards keep the lit cardshade.js material (it floors the key shadow itself)
    c.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: c.tex, alphaTest: 0.5, side: THREE.DoubleSide });
    c.mesh.castShadow = true; c.mesh.receiveShadow = true;
    c.shadow.material = bm; c.shadow.renderOrder = -1; c.shadow.scale.set(0.95, 0.5, 1); c.shadow.castShadow = false; c.shadow.receiveShadow = false;
  });
}

/** debug: log the casters between probe points and the key (bench runs) */
export function probeShadow(W, probes) {
  const rc = new THREE.Raycaster(), list = [];
  W.scene.traverse((o) => { if (o.isMesh && o.castShadow && !o.isInstancedMesh) list.push(o); });
  for (const [name, p, dir] of probes) {
    rc.set(new THREE.Vector3(...p), new THREE.Vector3(...dir).normalize()); rc.far = 60;
    const h = rc.intersectObjects(list, false).slice(0, 3).map((x) => `${x.object.geometry.type}@${x.object.getWorldPosition(new THREE.Vector3()).toArray().map((v) => v.toFixed(2))} d=${x.distance.toFixed(2)} ${x.object.material.type}`);
    window.__probe = (window.__probe || []).concat('PROBE ' + name + ': ' + (h.length ? h.join(' | ') : 'clear'));
  }
  window.__probe.push('info ' + JSON.stringify(W.shadowInfo));
}

const _c = new THREE.Vector3(), _d = new THREE.Vector3();
/** call at the end of applyLight(w, loc) with the key's direction (towards the light, any length) */
export function fitShadow(W, loc, dir) {
  const F = SHADOW_FIT[loc]; if (!F || !W.key.castShadow) return;
  const key = W.key, r = F.r;
  _c.set(...F.c); _d.set(...dir).normalize();
  const D = 2 * r + 5;
  key.position.copy(_c).addScaledVector(_d, D); key.target.position.copy(_c);
  key.updateMatrixWorld(); key.target.updateMatrixWorld();
  const cam = key.shadow.camera;
  cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = Math.max(0.1, D - 1.8 * r); cam.far = D + 1.8 * r;
  cam.updateProjectionMatrix();
  key.shadow.normalBias = 0.0035 * r;   // ~1.8 texels
  key.shadow.intensity = F.k; SH_U.uShadowFloor.value = F.floor;
  CARD_U.uCardBias.value = CARD_BIAS_M / (cam.far - cam.near);
}

/** benchmarking / A-B: false = baseline look (no shadow map, flat blob-free cards back on MeshBasic, no pads) */
export function setShadowsActive(W, gl, on) {
  gl.shadowMap.enabled = on; W.decals.visible = on;
  Object.values(W.cards).forEach((c) => { const m = on ? c.litMat : c.basicMat; m.color.copy(c.mat.color); c.mat = m; c.mesh.material = m; });
}
