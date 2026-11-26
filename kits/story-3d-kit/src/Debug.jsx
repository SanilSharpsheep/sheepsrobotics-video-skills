import React, { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import * as THREE from 'three';
import { buildWorld, updateWorld } from './world.js';
import { camerasAt, cameraFor } from './story.js';
function run() {
  const w = buildWorld(); const f = 250; const st = camerasAt(f); const a = cameraFor(st.A, f);
  const cam = new THREE.PerspectiveCamera(70, 720 / 1280, 0.05, 900); cam.position.copy(a.pos); cam.lookAt(a.look); cam.updateMatrixWorld();
  updateWorld(w, f, cam, st.A.loc); w.scene.updateMatrixWorld(true);
  const out = [];
  w.scene.traverse((o) => { if (!(o.isMesh || o.isSprite || o.isPoints)) return; let vis = true; let p = o; while (p) { if (!p.visible) vis = false; p = p.parent; } if (!vis) return;
    const b = new THREE.Box3().setFromObject(o); const d = b.distanceToPoint(cam.position); if (d < 1.6) out.push(`${o.type} ${o.geometry?.type} d=${d.toFixed(2)} c=${b.getCenter(new THREE.Vector3()).toArray().map((v) => v.toFixed(2))} col=${o.material?.color?.getHexString?.()}`); });
  return out.join('\n');
}
export const Debug = () => { const t = useMemo(() => run(), []); return <AbsoluteFill style={{ background: '#fff', fontSize: 16, padding: 10, whiteSpace: 'pre-wrap' }}>{t}</AbsoluteFill>; };
