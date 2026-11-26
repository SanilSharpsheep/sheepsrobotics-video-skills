import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mcurve, loft, stations } from './geo.js';

// Original twin-engine rescue helicopter (no real make), metres. Heli frame: x forward (nose +x), y up (cabin floor y 0),
// z = left. Main rotor turns counter-clockwise seen from above (+y). Rotor head: mast, hub, 4 grips + pitch horns,
// 4 pitch links, rotating upper swashplate ring, stationary lower ring, 3 servo rods.
export const MAST = new THREE.Vector3(0.1, 0, 0), HUB_Y = 3.35, SW_Y = 2.88, R_ROTOR = 5.6, TAIL = new THREE.Vector3(-7.75, 1.95, 0.38), R_TAIL = 1.0;
const TAU = Math.PI * 2;
const phys = (o) => new THREE.MeshPhysicalMaterial(o), std = (o) => new THREE.MeshStandardMaterial(o);
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

export function buildHeli() {
  const H = { root: new THREE.Group(), body: new THREE.Group(), anchors: {} }; H.root.add(H.body);
  const M = H.M = {
    white: phys({ color: '#eceef1', metalness: 0.2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }),
    red: phys({ color: '#d2321c', metalness: 0.2, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 }),
    dark: std({ color: '#26292e', metalness: 0.5, roughness: 0.45 }),
    glass: phys({ color: '#0b1420', metalness: 0.1, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.4 }),
    steel: std({ color: '#c9ccd2', metalness: 1, roughness: 0.25 }),
    blade: phys({ color: '#646b76', metalness: 0.2, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: '#ff7a22', emissiveIntensity: 0 }),
    tip: std({ color: '#f2c21a', metalness: 0.2, roughness: 0.4 }),
    ring: std({ color: '#b8bcc4', metalness: 1, roughness: 0.22, emissive: '#2f8dff', emissiveIntensity: 0 }),
    ring2: std({ color: '#d8a64a', metalness: 1, roughness: 0.25, emissive: '#ff8a3d', emissiveIntensity: 0 }),
    link: std({ color: '#e0e2e6', metalness: 1, roughness: 0.2, emissive: '#ff8a3d', emissiveIntensity: 0 }),
    servo: std({ color: '#5a5f68', metalness: 0.8, roughness: 0.35 }),
    fairing: phys({ color: '#eceef1', metalness: 0.2, roughness: 0.3, clearcoat: 1, transparent: true }),
    tyre: std({ color: '#111214', roughness: 0.9 }),
    tblade: phys({ color: '#646b76', metalness: 0.2, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: '#ff7a22', emissiveIntensity: 0 }),
  };
  const add = (g, m, p = H.body) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; p.add(o); return o; };
  const anchor = (n, p, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); H.anchors[n] = o; };
  // ---- fuselage: rounded-box sections; red lower band via a second loft clipped below a line is overkill: use 2 materials by height
  const W = mcurve([[-8.05, 0.05], [-7.8, 0.3], [-4.2, 0.62], [-3.0, 0.95], [-2.0, 1.85], [0, 2.0], [2.5, 1.92], [3.6, 1.35], [4.25, 0.35], [4.42, 0.05]]);
  const YB = mcurve([[-8.05, 1.75], [-7.8, 1.6], [-4.2, 1.4], [-3.0, 1.0], [-2.0, 0.25], [0, 0.05], [2.5, 0.12], [3.6, 0.38], [4.25, 0.85], [4.42, 0.95]]);
  const YT = mcurve([[-8.05, 1.85], [-7.8, 2.0], [-4.2, 2.0], [-3.0, 2.0], [-2.0, 2.08], [0, 2.12], [2.5, 2.05], [3.6, 1.72], [4.25, 1.1], [4.42, 1.0]]);
  const xs = stations(-8.05, 4.42, 160), N = 64;
  const rings = xs.map((x) => { const w = W(x) / 2, yb = YB(x), yt = YT(x), yc = (yb + yt) / 2, hh = (yt - yb) / 2, r = []; for (let j = 0; j < N; j++) { const t = (j / N) * TAU, c = Math.cos(t), s = Math.sin(t);
    r.push([x, yc + hh * Math.sign(s) * Math.abs(s) ** (2 / 3), w * Math.sign(c) * Math.abs(c) ** (2 / 3)]); } return r; });
  add(loft(rings, (p) => (p[1] < 0.75 && p[0] > -3.2 ? 1 : 0)), [M.white, M.red]);
  // cockpit glazing + cabin windows + sliding door outline
  const glazeT = (x, y, sz, sg, tilt) => { const m = add(new RoundedBoxGeometry(sz[0], sz[1], 0.02, 3, 0.08), M.glass); const w = W(x) / 2; m.position.set(x, y, sg * (w * 0.98)); m.rotation.y = sg > 0 ? 0 : Math.PI; m.rotation.x = tilt || 0; return m; };
  for (const sg of [1, -1]) { glazeT(2.9, 1.45, [0.8, 0.6], sg, 0); glazeT(1.0, 1.35, [0.75, 0.6], sg, 0); glazeT(-0.4, 1.35, [0.75, 0.6], sg, 0); }
  const ws = add(new RoundedBoxGeometry(1.0, 0.05, 1.5, 3, 0.1), M.glass); ws.position.set(3.85, 1.42, 0); ws.rotation.z = -0.95;
  // roof engine cowling + exhausts
  const cw = add(new RoundedBoxGeometry(3.1, 0.5, 1.25, 4, 0.18), M.white); cw.position.set(-0.55, 2.3, 0);
  for (const sg of [1, -1]) { const ex = add(new THREE.CylinderGeometry(0.16, 0.18, 0.4, 16, 1, true), M.dark); ex.rotation.z = Math.PI / 2; ex.position.set(-2.15, 2.35, sg * 0.42); }
  // tail: fin + stabiliser + RESCUE word on the boom
  const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(-0.9, 1.5); fin.lineTo(-1.35, 1.5); fin.lineTo(-1.1, 0); fin.closePath();
  const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }); fg.translate(0, 0, -0.05); const fm = add(fg, M.red); fm.position.set(-7.0, 1.9, 0);
  const st = add(new RoundedBoxGeometry(0.7, 0.06, 2.4, 3, 0.03), M.white); st.position.set(-6.2, 1.75, 0);
  const word = canvasTex(512, 96, (g, w, h) => { g.fillStyle = '#d2321c'; g.font = '900 72px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RESCUE', w / 2, h / 2 + 4); });
  for (const sg of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.26), new THREE.MeshStandardMaterial({ map: word, transparent: true, roughness: 0.4 })); const ta = Math.atan((W(-4.6) - W(-6.1)) / 2 / 1.5); p.position.set(-5.35, 1.72, sg * (W(-5.35) / 2 + 0.05)); p.rotation.y = sg > 0 ? -ta : Math.PI + ta; H.body.add(p); }
  // landing gear: sponsons + wheels
  for (const sg of [1, -1]) { const sp = add(new RoundedBoxGeometry(1.6, 0.5, 0.5, 3, 0.18), M.white); sp.position.set(-0.6, 0.35, sg * 1.1);
    for (const x of [-0.3, -0.9]) { const w = add(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 20), M.tyre); w.rotation.x = Math.PI / 2; w.position.set(x, -0.08, sg * 1.18); } }
  { const w = add(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 18), M.tyre); w.rotation.x = Math.PI / 2; w.position.set(3.2, -0.05, 0); }
  // searchlight under the nose + hoist arm (right side, -z)
  const sl = add(new THREE.CylinderGeometry(0.16, 0.2, 0.25, 18), M.dark); sl.position.set(3.0, 0.0, 0); const lens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.8, 3.2) })); lens.rotation.x = Math.PI / 2; lens.position.set(3.0, -0.13, 0); H.body.add(lens);
  const arm = add(new RoundedBoxGeometry(0.25, 0.22, 1.2, 2, 0.06), M.white); arm.position.set(0.6, 2.05, 1.35);
  H.hoistTop = new THREE.Vector3(0.6, 1.95, 1.9);
  { const hk = add(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 14), M.dark); hk.position.set(0.6, 1.98, 1.9); }
  // nav lights + strobes
  H.strobes = []; for (const [x, y, z, c] of [[-7.9, 2.05, 0, [3, 3, 3]], [0.2, 2.6, 0, [3, 0.2, 0.1]], [-0.5, -0.05, 0, [3, 0.2, 0.1]]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) })); s.position.set(x, y, z); H.body.add(s); H.strobes.push(s); }
  // ---- rotor head (main) ----
  const head = H.head = new THREE.Group(); head.position.copy(MAST); H.body.add(head);
  H.fair = add(new THREE.CylinderGeometry(0.42, 0.62, 0.62, 32), M.fairing, head); H.fair.position.y = 2.86;
  add(new THREE.CylinderGeometry(0.075, 0.09, HUB_Y - 2.55 + 0.1, 20), M.steel, head).position.y = (HUB_Y + 2.55) / 2;
  { const base = add(new THREE.CylinderGeometry(0.46, 0.52, 0.12, 36), M.dark, head); base.position.y = 2.58; }
  // servo rods (stationary) from the roof to the lower ring, 3 at 120 deg
  H.servos = []; for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + Math.PI / 6; const s = add(new THREE.CylinderGeometry(0.03, 0.03, 1, 10), M.servo, head); const b = add(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 12), M.servo, head); b.position.set(Math.cos(a) * 0.3, 2.62, Math.sin(a) * 0.3); H.servos.push({ s, a }); }
  // swashplate: lower ring (stationary, tilts + slides) and upper ring (rotates with the rotor)
  H.swash = new THREE.Group(); head.add(H.swash);
  H.lower = add(new THREE.TorusGeometry(0.31, 0.035, 12, 48), M.ring, H.swash); H.lower.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 40, 1, true), M.ring, H.swash);
  H.upperG = new THREE.Group(); H.swash.add(H.upperG); const up = add(new THREE.TorusGeometry(0.29, 0.03, 12, 48), M.ring2, H.upperG); up.rotation.x = Math.PI / 2; up.position.y = 0.07;
  anchor('swash', H.swash, 0.0, 0.03, 0.33);
  // rotating part: hub + grips + blades (+ the rotor tilts as a disc for cyclic)
  H.rotor = new THREE.Group(); H.rotor.position.y = HUB_Y; head.add(H.rotor); H.spin = new THREE.Group(); H.rotor.add(H.spin);
  add(new THREE.CylinderGeometry(0.22, 0.26, 0.18, 24), M.steel, H.spin);
  const cap = add(new THREE.SphereGeometry(0.2, 24, 12, 0, TAU, 0, Math.PI / 2), M.steel, H.spin); cap.position.y = 0.09;
  for (let k = 0; k < 4; k++) { const yk = add(new RoundedBoxGeometry(0.5, 0.1, 0.2, 2, 0.03), M.steel, H.spin); yk.position.set(Math.cos(k * TAU / 4) * 0.3, 0, -Math.sin(k * TAU / 4) * 0.3); yk.rotation.y = k * TAU / 4; }
  H.blades = []; H.links = [];
  const bladeG = new RoundedBoxGeometry(R_ROTOR - 0.7, 0.07, 0.48, 2, 0.03); bladeG.translate((R_ROTOR - 0.7) / 2 + 0.7, 0, 0);
  const tipG = new THREE.BoxGeometry(0.5, 0.075, 0.485); tipG.translate(R_ROTOR - 0.25, 0, 0);
  for (let k = 0; k < 4; k++) { const az = (k / 4) * TAU; const arm = new THREE.Group(); arm.rotation.y = az; H.spin.add(arm);
    const grip = add(new THREE.CylinderGeometry(0.07, 0.07, 0.55, 14), M.steel, arm); grip.rotation.z = Math.PI / 2; grip.position.x = 0.5;
    const feather = new THREE.Group(); feather.position.x = 0.3; arm.add(feather); // blade pitches about its span (x) axis
    const b = add(bladeG, M.blade, feather); b.position.x = -0.3; const tp = add(tipG, M.tip, feather); tp.position.x = -0.3;
    const horn = add(new THREE.BoxGeometry(0.06, 0.05, 0.28), M.steel, feather); horn.position.set(0.15, -0.02, -0.16);
    H.blades.push({ arm, feather, az }); const link = add(new THREE.CylinderGeometry(0.018, 0.018, 1, 8), M.link, head); H.links.push(link); }
  anchor('blade', head, 2.0, 3.35, 1.6); anchor('link', head, -0.18, 3.17, 0.23);
  // blur disc for fast spin
  H.disc = new THREE.Mesh(new THREE.CircleGeometry(R_ROTOR, 64), new THREE.MeshBasicMaterial({ color: '#59606a', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); H.disc.rotation.x = -Math.PI / 2; H.rotor.add(H.disc);
  // ---- tail rotor (axis along z), pitch spider ----
  H.tail = new THREE.Group(); H.tail.position.copy(TAIL); H.body.add(H.tail); add(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 16), M.steel, H.tail).rotation.x = Math.PI / 2;
  H.tspin = new THREE.Group(); H.tail.add(H.tspin); H.tblades = [];
  const tbG = new RoundedBoxGeometry(R_TAIL - 0.15, 0.03, 0.2, 2, 0.01); tbG.translate((R_TAIL - 0.15) / 2 + 0.15, 0, 0);
  for (let k = 0; k < 4; k++) { const a = new THREE.Group(); a.rotation.z = (k / 4) * TAU; H.tspin.add(a); const fe = new THREE.Group(); a.add(fe); const b = add(tbG, M.tblade, fe); b.rotation.x = Math.PI / 2; H.tblades.push(fe); }
  H.tdisc = new THREE.Mesh(new THREE.CircleGeometry(R_TAIL, 40), new THREE.MeshBasicMaterial({ color: '#1a1c20', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); H.tail.add(H.tdisc);
  anchor('tail', H.tail, 0, 0, 0.2);
  return H;
}

// st: { psi (deg, rotor azimuth), tpsi (deg), col 0..1, cyc -1..1 (forward), ped -1..1, blur 0..1, tblur, glow {swash, blades, links, tail}, fair (opacity) }
export function updateHeli(H, st) {
  const col = st.col || 0, cyc = st.cyc || 0;
  // swashplate: slides up with collective, tilts nose-down with forward cyclic
  const sy = SW_Y + 0.13 * col, tilt = -0.14 * cyc;
  H.swash.position.set(0, sy, 0); H.swash.rotation.set(0, 0, tilt);
  H.upperG.rotation.y = THREE.MathUtils.degToRad(st.psi || 0);
  // servo rods: from the roof (y 2.55) to the lower ring at their azimuth
  const ringY = (a) => sy + Math.sin(tilt) * Math.cos(a) * 0.3; // tilt about z lowers +x side for tilt<0
  for (const S of H.servos) { const x = Math.cos(S.a) * 0.3, z = Math.sin(S.a) * 0.3, y1 = ringY(S.a) - 0.02, y0 = 2.62; S.s.position.set(x, (y0 + y1) / 2, z); S.s.scale.y = Math.max(0.01, y1 - y0); }
  // rotor: spin + disc tilt follows the cyclic; blades feather: collective + cyclic (max/min a quarter turn after the ring's high/low point)
  H.spin.rotation.y = THREE.MathUtils.degToRad(st.psi || 0); H.rotor.rotation.z = -0.1 * (st.disc ?? cyc);
  H.blades.forEach((B, k) => { const az = THREE.MathUtils.degToRad(st.psi || 0) + B.az; const pitch = THREE.MathUtils.degToRad(4 + 16 * col + 9 * cyc * Math.sin(az)); B.feather.rotation.x = pitch;
    // pitch link from the upper ring (rotating, at the blade's azimuth + 25 deg lead) up to the horn
    const la = az + 0.45, lx = Math.cos(la) * 0.29, lz = -Math.sin(la) * 0.29; const y0 = sy + 0.07 + Math.sin(tilt) * lx, y1 = HUB_Y - 0.05;
    const L = H.links[k]; L.position.set(lx, (y0 + y1) / 2, lz); L.scale.y = Math.max(0.05, y1 - y0); });
  H.M.blade.emissiveIntensity = (st.glow?.blades || 0) * 0.4; H.M.ring.emissiveIntensity = (st.glow?.swash || 0) * 1.2; H.M.ring2.emissiveIntensity = (st.glow?.swash || 0) * 1.0; H.M.link.emissiveIntensity = (st.glow?.links || 0) * 1.4; H.M.tblade.emissiveIntensity = (st.glow?.tail || 0) * 1.2;
  H.disc.material.opacity = 0.16 * (st.blur || 0); H.tdisc.material.opacity = 0.4 * (st.tblur ?? st.blur ?? 0);
  H.M.fairing.opacity = st.fair ?? 1; H.M.fairing.depthWrite = (st.fair ?? 1) > 0.9; H.fair.visible = (st.fair ?? 1) > 0.02;
  // tail rotor
  H.tspin.rotation.z = THREE.MathUtils.degToRad(st.tpsi || 0); H.tblades.forEach((fe) => { fe.rotation.x = THREE.MathUtils.degToRad(8 + 14 * (st.ped || 0)); });
  H.tail.visible = st.tailOn ?? true;
}
