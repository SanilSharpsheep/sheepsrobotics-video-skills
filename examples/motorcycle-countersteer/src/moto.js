// Procedural sport bike + rider. Frame: x forward, y up, z left; ground contact line at y = 0.
// root (position + yaw on the road) > lean (roll about the contact line) > body; steering group turns about the raked head axis.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mcurve, loft, stations } from './geo.js';

const TAU = Math.PI * 2;
export const WR = 0.31, FRONT = new THREE.Vector3(0.79, WR, 0), REAR = new THREE.Vector3(-0.7, WR, 0);
export const HEAD = new THREE.Vector3(0.48, 1.0, 0), RAKE = THREE.MathUtils.degToRad(24);
export const AXIS = new THREE.Vector3(-Math.sin(RAKE), Math.cos(RAKE), 0); // steering axis, pointing up/back
export const COM = new THREE.Vector3(-0.05, 0.62, 0); // bike + rider centre of mass (approx.)
const phys = (o) => new THREE.MeshPhysicalMaterial(o), std = (o) => new THREE.MeshStandardMaterial(o);

function wheel(M, front) {
  const g = new THREE.Group(), tw = front ? 0.06 : 0.085;
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(WR - tw, tw, 20, 64), M.tyre); tyre.castShadow = true; g.add(tyre);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(WR - tw * 2 - 0.006, 0.014, 10, 64), M.rim); g.add(rim);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; const sp = new THREE.Mesh(new RoundedBoxGeometry(WR - tw * 2 - 0.05, 0.028, 0.02, 2, 0.008), M.rim); sp.position.set(Math.cos(a) * (WR - tw * 2) / 2, Math.sin(a) * (WR - tw * 2) / 2, 0); sp.rotation.z = a; sp.castShadow = true; g.add(sp); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, front ? 0.16 : 0.2, 18), M.alu); hub.rotation.x = Math.PI / 2; g.add(hub);
  const discs = front ? [0.065, -0.065] : [-0.07];
  for (const z of discs) { const d = new THREE.Mesh(new THREE.CylinderGeometry(front ? 0.155 : 0.11, front ? 0.155 : 0.11, 0.006, 40), M.disc); d.rotation.x = Math.PI / 2; d.position.z = z; g.add(d); }
  return g;
}

export function buildMoto() {
  const B = { root: new THREE.Group(), lean: new THREE.Group(), body: new THREE.Group(), anchors: {} };
  B.root.add(B.lean); B.lean.add(B.body);
  const M = B.M = {
    paint: phys({ color: '#123a8c', metalness: 0.3, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.05 }),
    white: phys({ color: '#eef0f3', metalness: 0.2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 }),
    black: phys({ color: '#14161a', metalness: 0.2, roughness: 0.4, clearcoat: 0.6 }),
    tyre: std({ color: '#141416', roughness: 0.85 }), rim: phys({ color: '#d6a52b', metalness: 0.9, roughness: 0.25, clearcoat: 0.5 }),
    alu: std({ color: '#b9bec6', metalness: 1, roughness: 0.28 }), disc: std({ color: '#9aa0a8', metalness: 1, roughness: 0.35 }),
    gold: phys({ color: '#d9a43a', metalness: 1, roughness: 0.18, clearcoat: 0.6 }), engine: std({ color: '#2a2d33', metalness: 0.7, roughness: 0.4 }),
    chrome: std({ color: '#c8cad0', metalness: 1, roughness: 0.32 }), screen: phys({ color: '#1a2230', metalness: 0, roughness: 0.05, transparent: true, opacity: 0.55, clearcoat: 1 }),
    leather: phys({ color: '#18191d', roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 }), stripe: phys({ color: '#1f55c8', roughness: 0.4, clearcoat: 0.4 }),
    helmet: phys({ color: '#f2f3f5', metalness: 0.1, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04 }), visor: phys({ color: '#0a0c10', metalness: 0.5, roughness: 0.05, clearcoat: 1 }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.8, 4.4) }), tail: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.15, 0.1) }),
    hl: std({ color: '#ffffff', emissive: '#ff7a22', emissiveIntensity: 0 }),
  };
  const add = (g, m, p = B.body) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; p.add(o); return o; };
  const anchor = (n, p, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); B.anchors[n] = o; };

  // ---- bodywork: one loft from tail tip to nose (fairing, tank, seat, tail) ----
  const YT = mcurve([[-0.98, 0.97], [-0.75, 0.95], [-0.45, 0.84], [-0.2, 0.9], [0.05, 1.04], [0.28, 1.04], [0.5, 0.98], [0.75, 0.86], [0.98, 0.74]]);
  const YB = mcurve([[-0.98, 0.88], [-0.75, 0.8], [-0.45, 0.72], [-0.2, 0.66], [0.05, 0.62], [0.2, 0.42], [0.33, 0.4], [0.43, 0.68], [0.75, 0.68], [0.98, 0.68]]);
  const WD = mcurve([[-0.98, 0.04], [-0.75, 0.16], [-0.45, 0.24], [-0.2, 0.32], [0.05, 0.4], [0.3, 0.5], [0.5, 0.5], [0.75, 0.38], [0.98, 0.1]]);
  const xs = stations(-0.98, 0.98, 120), N = 48;
  const rings = xs.map((x) => { const w = WD(x) / 2, yb = YB(x), yt = YT(x), yc = (yb + yt) / 2, hh = (yt - yb) / 2, r = []; for (let j = 0; j < N; j++) { const t = (j / N) * TAU, c = Math.cos(t), s = Math.sin(t);
    r.push([x, yc + hh * Math.sign(s) * Math.abs(s) ** 0.7, w * Math.sign(c) * Math.abs(c) ** 0.55]); } return r; });
  // paint scheme: blue upper, white lower fairing + tail stripe, black seat area
  add(loft(rings, (p) => (p[1] < 0.6 && p[0] > 0.1) || (p[0] < -0.5 && p[1] < 0.87) ? 1 : 0), [M.paint, M.white]);
  const seat = add(new RoundedBoxGeometry(0.5, 0.06, 0.26, 3, 0.03), M.black); seat.position.set(-0.4, 0.86, 0); seat.rotation.z = -0.08;
  // headlights, windscreen, mirrors, tail light
  for (const sg of [1, -1]) { const h = add(new RoundedBoxGeometry(0.14, 0.05, 0.08, 2, 0.02), M.glow); h.position.set(0.9, 0.73, sg * 0.06); h.rotation.z = -0.35; h.castShadow = false;
    const mr = add(new RoundedBoxGeometry(0.06, 0.04, 0.1, 2, 0.015), M.black); mr.position.set(0.55, 1.08, sg * 0.31); }
  const scr = add(new RoundedBoxGeometry(0.34, 0.012, 0.32, 3, 0.006), M.screen); scr.position.set(0.66, 1.01, 0); scr.rotation.z = 0.62; scr.castShadow = false;
  const tl = add(new RoundedBoxGeometry(0.06, 0.03, 0.1, 2, 0.01), M.tail); tl.position.set(-0.96, 0.92, 0); tl.castShadow = false;
  // engine, frame spars, radiator, exhaust, swingarm, chain, pegs
  const eng = add(new RoundedBoxGeometry(0.5, 0.34, 0.34, 3, 0.05), M.engine); eng.position.set(0.02, 0.44, 0);
  add(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 24), M.engine).position.set(-0.05, 0.3, 0); B.body.children[B.body.children.length - 1].rotation.x = Math.PI / 2;
  for (const sg of [1, -1]) { const sp = add(new RoundedBoxGeometry(0.75, 0.09, 0.04, 2, 0.015), M.alu); sp.position.set(0.1, 0.7, sg * 0.2); sp.rotation.z = -0.32; }
  const hdr = add(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 14), M.chrome); hdr.position.set(-0.15, 0.2, -0.05); hdr.rotation.z = Math.PI / 2 - 0.15;
  const can = add(new THREE.CylinderGeometry(0.075, 0.07, 0.42, 24), M.chrome); can.position.set(-0.6, 0.44, -0.2); can.rotation.z = Math.PI / 2 + 0.3;
  const canEnd = add(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 20), M.engine); canEnd.position.set(-0.8, 0.5, -0.2); canEnd.rotation.z = Math.PI / 2 + 0.3;
  const sw = add(new RoundedBoxGeometry(0.62, 0.08, 0.05, 2, 0.02), M.alu); sw.position.set(-0.42, 0.355, 0.11); sw.rotation.z = 0.15;
  const sw2 = add(new RoundedBoxGeometry(0.62, 0.08, 0.05, 2, 0.02), M.alu); sw2.position.set(-0.42, 0.355, -0.11); sw2.rotation.z = 0.15;
  const chain = add(new RoundedBoxGeometry(0.6, 0.015, 0.02, 1, 0.005), M.engine); chain.position.set(-0.4, 0.4, 0.14); chain.rotation.z = 0.13;
  const shock = add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 12), M.gold); shock.position.set(-0.25, 0.55, 0); shock.rotation.z = -0.5;
  for (const sg of [1, -1]) { const pg = add(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 8), M.alu); pg.position.set(-0.24, 0.38, sg * 0.2); pg.rotation.x = Math.PI / 2; }
  // rear wheel (spins)
  B.rw = wheel(M, false); B.rw.position.copy(REAR); B.body.add(B.rw);
  // ---- steering assembly: pivots about the head axis ----
  B.steer = new THREE.Group(); B.steer.position.copy(HEAD); B.body.add(B.steer);
  const lf = (p) => p.clone().sub(HEAD); // body -> steering-local (no rotation at rest)
  const fa = lf(FRONT), fl = HEAD.distanceTo(FRONT);
  for (const sg of [1, -1]) { const tube = add(new THREE.CylinderGeometry(0.028, 0.028, fl * 0.62, 14), M.gold, B.steer); tube.position.copy(fa).multiplyScalar(0.28).setZ(sg * 0.1); tube.rotation.z = RAKE;
    const outer = add(new THREE.CylinderGeometry(0.038, 0.036, fl * 0.5, 14), M.black, B.steer); outer.position.copy(fa).multiplyScalar(0.74).setZ(sg * 0.1); outer.rotation.z = RAKE;
    const cal = add(new RoundedBoxGeometry(0.06, 0.12, 0.04, 2, 0.012), M.gold, B.steer); cal.position.copy(fa).add(new THREE.Vector3(-0.12, 0.06, sg * 0.085)); }
  const yoke = add(new RoundedBoxGeometry(0.1, 0.03, 0.26, 2, 0.01), M.alu, B.steer); yoke.position.set(0, 0, 0); yoke.rotation.z = RAKE;
  B.grips = []; for (const sg of [1, -1]) { const bar = add(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 10), M.alu, B.steer); bar.rotation.x = Math.PI / 2; bar.position.set(-0.06, -0.02, sg * 0.2);
    const grip = add(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 12), M.black, B.steer); grip.rotation.x = Math.PI / 2; grip.position.set(-0.06, -0.02, sg * 0.31); B.grips.push(grip); }
  B.fw = wheel(M, true); B.fw.position.copy(fa); B.steer.add(B.fw);
  const fender = add(new THREE.TorusGeometry(WR + 0.03, 0.05, 8, 24, 1.3), M.paint, B.steer); fender.position.copy(fa); fender.rotation.z = Math.PI / 2 - 0.2; fender.scale.z = 1.4;
  anchor('grip', B.steer, -0.06, 0.0, 0.33); anchor('gripL', B.steer, -0.06, -0.02, -0.33); anchor('front', B.steer, fa.x, fa.y - WR, 0); anchor('rear', B.body, REAR.x, 0, 0); anchor('com', B.body, COM.x, COM.y, COM.z);
  anchor('fcontact', B.steer, fa.x, fa.y - WR, 0);

  // ---- rider (tucked sport position); arms solved to the grips every frame ----
  const R = B.rider = new THREE.Group(); B.body.add(R);
  const cap = (r, len, m) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m);
  const limb = (r, m) => { const o = cap(r, 1, m); o.castShadow = true; R.add(o); return o; };
  const place = (o, a, b, r) => { const d = b.clone().sub(a), L = d.length(); o.position.copy(a).add(b).multiplyScalar(0.5); o.scale.set(1, Math.max(0.01, (L) / (1 + 2 * r)), 1); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
  const HIP = new THREE.Vector3(-0.42, 0.98, 0), SHO = new THREE.Vector3(0.0, 1.3, 0);
  const torso = cap(0.17, 0.32, M.leather); torso.castShadow = true; R.add(torso); place(torso, HIP, SHO, 0.17); torso.scale.z = 1.25; torso.scale.x = 1.15;
  const st = new THREE.Mesh(new THREE.CapsuleGeometry(0.172, 0.3, 4, 14, 1), M.stripe); st.scale.set(0.35, 1, 1.26); R.add(st); place(st, HIP, SHO, 0.17); st.scale.x = 0.4; st.scale.z = 1.27; st.position.y += 0.005;
  const hel = new THREE.Mesh(new THREE.SphereGeometry(0.15, 28, 20), M.helmet); hel.castShadow = true; hel.position.set(0.17, 1.42, 0); hel.scale.set(1.15, 1, 1); R.add(hel);
  const vis = new THREE.Mesh(new THREE.SphereGeometry(0.152, 28, 12, -0.9, 1.8, 1.0, 0.7), M.visor); vis.position.copy(hel.position); vis.scale.set(1.15, 1, 1); R.add(vis);
  const hstripe = new THREE.Mesh(new THREE.TorusGeometry(0.151, 0.012, 8, 40, Math.PI), M.stripe); hstripe.position.copy(hel.position); hstripe.rotation.y = Math.PI / 2; hstripe.scale.set(1, 1, 1.15); R.add(hstripe);
  { const neck = cap(0.075, 1, M.leather); neck.castShadow = true; R.add(neck); place(neck, SHO.clone().add(new THREE.Vector3(-0.02, -0.02, 0)), new THREE.Vector3(0.14, 1.36, 0), 0.075); }
  B.limbs = {}; for (const sg of [1, -1]) {
    const thigh = limb(0.075, M.leather), shin = limb(0.06, M.leather), boot = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.09, 0.09, 2, 0.03), M.black); boot.castShadow = true; R.add(boot);
    const h = HIP.clone().setZ(sg * 0.12), kn = new THREE.Vector3(-0.02, 0.8, sg * 0.27), ft = new THREE.Vector3(-0.22, 0.42, sg * 0.21);
    place(thigh, h, kn, 0.075); place(shin, kn, ft, 0.06); boot.position.copy(ft).add(new THREE.Vector3(0.03, -0.01, 0));
    const slider = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.1, 0.03, 2, 0.01), M.white); slider.position.copy(kn).add(new THREE.Vector3(0.0, -0.02, sg * 0.07)); R.add(slider);
    const up = limb(0.06, M.leather), fo = limb(0.05, M.leather), glove = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.06, 0.07, 2, 0.02), M.black); glove.castShadow = true; R.add(glove);
    B.limbs[sg] = { up, fo, glove, sho: SHO.clone().setZ(sg * 0.2) };
  }
  B.place = place;
  return B;
}

const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
// st: { steer (rad, + = front wheel points left), spin (wheel angle rad), hl (0..1 highlight on grip/front) }
export function updateMoto(B, st) {
  B.steer.quaternion.setFromAxisAngle(AXIS, st.steer || 0);
  B.fw.rotation.z = -(st.spin || 0); B.rw.rotation.z = -(st.spin || 0) * (1.0);
  B.root.updateMatrixWorld(true); // whole chain, or the arms solve against last frame's pose
  // arms: shoulder -> elbow -> grip (2-bone IK, elbow bends down and out)
  for (const sg of [1, -1]) { const L = B.limbs[sg]; const g = B.grips[sg > 0 ? 0 : 1]; const gp = g.getWorldPosition(new THREE.Vector3()); B.rider.worldToLocal(gp); gp.x -= 0.02;
    const s = L.sho, d = gp.clone().sub(s), dist = d.length(), a = 0.3, b = 0.3, c = Math.min(dist, a + b - 0.001);
    const along = (a * a - b * b + c * c) / (2 * c), hgt = Math.sqrt(Math.max(0, a * a - along * along)); const dn = d.clone().normalize();
    const bend = new THREE.Vector3(0, -1, sg * 0.6).normalize(); bend.addScaledVector(dn, -bend.dot(dn)).normalize();
    const el = s.clone().addScaledVector(dn, along).addScaledVector(bend, hgt);
    B.place(L.up, s, el, 0.06); B.place(L.fo, el, gp, 0.05); L.glove.position.copy(gp); L.glove.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), gp.clone().sub(el).normalize()); }
  B.M.hl.emissiveIntensity = st.hl || 0;
}
