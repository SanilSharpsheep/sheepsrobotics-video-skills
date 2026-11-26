import * as THREE from 'three';

// monotone cubic (Fritsch-Carlson) through [[x,y],...], clamped outside the range
export function mcurve(pts) {
  pts = [...pts].sort((a, b) => a[0] - b[0]);
  const n = pts.length, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// loft: rings[i] = array of [x,y,z]; all rings same length; closed around; optional matFn(faceCentroid,i,j)->0/1
export function loft(rings, matFn = null) {
  const N = rings.length, M = rings[0].length;
  const pos = new Float32Array(N * M * 3);
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const p = rings[i][j]; pos.set(p, (i * M + j) * 3); }
  const idx = [[], []];
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < M; j++) {
    const a = i * M + j, b = i * M + ((j + 1) % M), c = (i + 1) * M + j, d = (i + 1) * M + ((j + 1) % M);
    let g = 0;
    if (matFn) { const p = rings[i][j], q = rings[i + 1][(j + 1) % M]; g = matFn([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], i, j); }
    idx[g].push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const all = idx[0].concat(idx[1]); geo.setIndex(all);
  geo.addGroup(0, idx[0].length, 0); if (idx[1].length) geo.addGroup(idx[0].length, idx[1].length, 1);
  geo.computeVertexNormals();
  return geo;
}

// cosine-spaced stations, dense near both ends
export function stations(x0, x1, n) {
  const xm = (x0 + x1) / 2, hl = (x1 - x0) / 2, out = [];
  for (let i = 0; i < n; i++) { const s = -1 + (2 * i) / (n - 1); out.push(xm + hl * Math.sin((Math.PI / 2) * s)); }
  return out;
}

export const spow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
