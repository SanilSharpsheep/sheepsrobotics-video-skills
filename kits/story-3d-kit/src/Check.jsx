// Frame-by-frame intersection check: every visible character card is sampled on its drawn silhouette and
// tested against the solid props and walls around it. Results go to the browser console (run with --log=verbose).
import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { buildWorld, updateWorld } from './world.js';
import { camerasAt, cameraFor, DURATION, SHOTS } from './story.js';

const SOLID = new Set(['BoxGeometry', 'CylinderGeometry', 'ExtrudeGeometry', 'LatheGeometry', 'SphereGeometry', 'ConeGeometry', 'OctahedronGeometry', 'TorusGeometry']);
const LOCX = { shop: [-10, 10], gears: [990, 1020] };

function runCheck() {
  const w = buildWorld(); const scene = w.scene; scene.updateMatrixWorld(true);
  const cam = new THREE.PerspectiveCamera(70, 720 / 1280, 0.05, 900);
  const cards = new Set(Object.values(w.cards).map((c) => c.mesh));
  const devices = new Set(); Object.values(w.devices).forEach((d) => d.traverse((o) => devices.add(o)));
  const solids = [];
  scene.traverse((o) => {
    if (!o.isMesh || cards.has(o) || devices.has(o)) return;
    if (o.material && o.material.side === THREE.BackSide) return; // ink hulls
    const t = o.geometry.type; if (!SOLID.has(t)) return;
    const b = new THREE.Box3().setFromObject(o); const sz = b.getSize(new THREE.Vector3()); if (Math.max(sz.x, sz.y, sz.z) > 20) return;
    b.expandByScalar(-0.01); solids.push({ b, name: `${t.replace('Geometry', '')}@(${b.getCenter(new THREE.Vector3()).toArray().map((v) => v.toFixed(2)).join(',')})` });
  });
  const near = new Map(); // per card: solids within 2.5 m
  Object.entries(w.cards).forEach(([k, c]) => { const p = c.mesh.position; near.set(k, solids.filter((s) => s.b.distanceToPoint(p) < 2.5)); });
  const hits = {};
  const pt = new THREE.Vector3();
  for (let f = 0; f < DURATION; f++) {
    const st = camerasAt(f); const a = cameraFor(st.A, f);
    cam.position.copy(a.pos); cam.lookAt(a.look); cam.updateMatrixWorld();
    updateWorld(w, f, cam, st.A.loc);
    const [x0, x1] = LOCX[st.A.loc];
    for (const [k, c] of Object.entries(w.cards)) {
      const m = c.mesh; if (!m.visible || m.position.x < x0 || m.position.x > x1) continue;
      const S = near.get(k); if (!S.length) continue;
      m.updateMatrixWorld(true);
      const img = c.ctx.getImageData(0, 0, 600, 1000).data;
      const found = new Set();
      for (let py = 6; py < 1000; py += 12) for (let px = 6; px < 600; px += 12) {
        if (img[(py * 600 + px) * 4 + 3] < 128) continue;
        pt.set((px - 300) / 600 * c.scale, ((1000 - py) / 600 - 0.04) * c.scale, 0); // card geometry is translated so y matches this
        pt.y = ((1000 - py) / 600) * c.scale - 0.04 * c.scale; m.localToWorld(pt);
        for (const s of S) if (s.b.containsPoint(pt)) found.add(s.name + (py < 470 ? ' [head]' : py < 660 ? ' [body/arms]' : ' [legs]'));
      }
      if (found.size) { (hits[k] = hits[k] || []).push([f, [...found]]); }
    }
  }
  // compress into frame ranges
  const out = {};
  for (const [k, L] of Object.entries(hits)) {
    const r = []; let s0 = L[0][0], prev = L[0][0], what = new Set(L[0][1]);
    for (let i = 1; i <= L.length; i++) { const cur = L[i]; if (cur && cur[0] === prev + 1) { prev = cur[0]; cur[1].forEach((x) => what.add(x)); continue; } r.push([s0, prev, [...what]]); if (cur) { s0 = prev = cur[0]; what = new Set(cur[1]); } }
    out[k] = r;
  }
  console.log('CHECK_RESULT ' + JSON.stringify(out));
  return out;
}

export const Check = () => {
  const out = useMemo(() => runCheck(), []);
  return <AbsoluteFill style={{ background: '#fff', fontSize: 14, padding: 10, whiteSpace: 'pre-wrap' }}>{JSON.stringify(out, null, 1)}</AbsoluteFill>;
};
