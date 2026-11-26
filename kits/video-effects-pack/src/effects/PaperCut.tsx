import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, ease, prog, rand, useT, useU} from '../lib';

const blob = (cx: number, cy: number, rx: number, ry: number, seed: number, n = 28, jit = 0.07) => {
  const r = rand(seed);
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (r() - 0.5) * 2 * jit;
    pts.push(`${(cx + Math.cos(a) * rx * k) * 100}% ${(cy + Math.sin(a) * ry * k) * 100}%`);
  }
  return `polygon(${pts.join(',')})`;
};

/** Scene becomes layered paper cutouts, stepped like stop-motion (8 fps). */
export const PaperCut: React.FC<EffectProps & {fps?: number; colors?: [string, string, string]; focus?: {x: number; y: number}}> = ({
  children, fps = 8, colors = ['#e07a5f', '#3d405b', '#81b29a'], focus = {x: 0.5, y: 0.5},
}) => {
  const t0 = useT();
  const t = Math.floor(t0 * fps) / fps;
  const {w, h, u} = useU();
  const layers = [
    {rx: 0.98, ry: 0.98, sc: 1.07, tint: colors[0], ta: 0.55, seed: 1, from: [0, -h]},
    {rx: 0.58, ry: 0.58, sc: 1.035, tint: colors[1], ta: 0.38, seed: 7, from: [w, 0]},
    {rx: 0.36, ry: 0.4, sc: 1.0, tint: colors[2], ta: 0.0, seed: 13, from: [-w, h * 0.3]},
  ];
  return (
    <AbsoluteFill style={{background: '#f3ead7', overflow: 'hidden'}}>
      <svg width="0" height="0" style={{position: 'absolute'}}>
        <filter id="pc-grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" /><feColorMatrix values="0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 0 0.2  0 0 0 0.35 0" /></filter>
      </svg>
      {layers.map((L, i) => {
        const p = prog(t, i * 0.45, i * 0.45 + 0.7, ease.out);
        const dx = Math.sin(t * 1.3 + i * 2) * u * 0.5, dy = Math.cos(t * 1.1 + i) * u * 0.4;
        return (
          <div key={i} style={{position: 'absolute', inset: 0, filter: `drop-shadow(${u * 0.5}px ${u * 0.9 + i * u * 0.4}px ${u * 0.9}px rgba(30,20,10,.4))`,
            transform: `translate(${(1 - p) * L.from[0] + dx}px, ${(1 - p) * L.from[1] + dy}px)`}}>
            <div style={{position: 'absolute', inset: 0, clipPath: blob(focus.x, focus.y, L.rx + 0.012, L.ry + 0.016, L.seed + Math.floor(t * 2)), background: '#f6efdc'}} />
            <div style={{position: 'absolute', inset: 0, clipPath: blob(focus.x, focus.y, L.rx, L.ry, L.seed + Math.floor(t * 2)), overflow: 'hidden'}}>
              <div style={{position: 'absolute', inset: 0, transform: `scale(${L.sc})`, transformOrigin: `${focus.x * 100}% ${focus.y * 100}%`, filter: i < 2 ? 'saturate(.6) contrast(1.05)' : 'saturate(1.05)'}}>
                <Content>{children}</Content>
              </div>
              {L.ta > 0 && <div style={{position: 'absolute', inset: 0, background: L.tint, opacity: L.ta, mixBlendMode: 'multiply'}} />}
              <div style={{position: 'absolute', inset: 0, opacity: 0.7, mixBlendMode: 'multiply'}}><svg width="100%" height="100%"><rect width="100%" height="100%" filter="url(#pc-grain)" /></svg></div>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
