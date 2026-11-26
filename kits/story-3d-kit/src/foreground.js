// Foreground framing objects near the lens (reference: ~1/3 of MS/CU shots have one, blurred to 15-24 px @1080).
// Prototype for the SETS agent: a rubber plant at the conference room's right edge, 0.5 x the focus distance in front
// of Muzzey's close-ups (shots 4-5), so the lens pass blurs it as a soft green shape on the right frame edge.
import * as THREE from 'three';
import { toon, outlined, hash } from './kit.js';
import { cyl } from './props2.js';

export function rubberPlant(scene, x, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  cyl(scene, 0.13 * s, 0.1 * s, 0.26 * s, 0, 0.13 * s, 0, '#b0573a', 16, 0.008, g);           // terracotta pot
  cyl(scene, 0.012 * s, 0.016 * s, 0.85 * s, 0, 0.6 * s, 0, '#4f6b2e', 6, 0, g);             // stem
  const leafGeo = new THREE.SphereGeometry(1, 14, 8); leafGeo.translate(0, 0, 1);              // leaf grows along +z
  const mats = [toon('#3f7a34'), toon('#2f6a2c'), toon('#56913f')];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39996 + hash(i, 4), y = (0.42 + 0.62 * (i / 10)) * s;
    const leaf = new THREE.Mesh(leafGeo, mats[i % 3]);
    leaf.scale.set(0.055 * s, 0.01 * s, 0.11 * s * (1.1 - 0.4 * i / 10));
    leaf.position.set(0, y, 0); leaf.rotation.set(-0.35 - 0.3 * hash(i, 7), a, 0, 'YXZ');
    outlined(leaf, 0.004); g.add(leaf);
  }
  return g;
}

/** add the foreground objects to the built world (call once after buildWorld) */
export function addForeground(w) {
  w.fg = { plant: rubberPlant(w.scene, -1.7, 1.3, 1.05) };
  return w;
}
