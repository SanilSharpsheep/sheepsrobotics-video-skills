import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Content, EffectProps, ease, prog, rand, useT, useU} from '../lib';

const PATHS: Record<string, string> = {
  star: 'M0 -10 L3 -3 L10 -3 L4.5 1.5 L6.5 9 L0 4.5 L-6.5 9 L-4.5 1.5 L-10 -3 L-3 -3 Z',
  heart: 'M0 8 C-12 -2 -8 -11 0 -5 C8 -11 12 -2 0 8 Z',
  spiral: 'M0 0 C2 -2 4 0 3 3 C1 7 -5 6 -6 0 C-7 -8 3 -12 9 -6 C14 0 10 10 2 12',
  arrow: 'M-12 4 C-6 -6 4 -6 10 2 M10 2 L4 0 M10 2 L9 -5',
  squiggle: 'M-12 0 C-9 -6 -6 6 -3 0 C0 -6 3 6 6 0 C9 -6 11 4 12 0',
  circle: 'M0 -9 C7 -10 11 -3 9 3 C7 10 -4 11 -9 5 C-12 -1 -7 -9 1 -9',
  spark: 'M0 -10 L0 10 M-10 0 L10 0 M-7 -7 L7 7 M-7 7 L7 -7',
  bolt: 'M3 -11 L-5 1 L0 1 L-3 11 L6 -2 L1 -2 Z',
};
const COLORS = ['#ffd23f', '#ff5d8f', '#3ec6ff', '#ffffff', '#8bf06b'];

export const DoodleBoil: React.FC<EffectProps & {count?: number; boil?: number; seed?: number}> = ({children, count = 16, boil = 3, seed = 4}) => {
  const f = useCurrentFrame();
  const t = useT();
  const {w, h, u} = useU();
  const r = rand(seed);
  const names = Object.keys(PATHS);
  const items = Array.from({length: count}, (_, i) => {
    // push doodles to the outer ring so the subject stays clear
    let x = r(), y = r();
    const dx = x - 0.5, dy = y - 0.5;
    if (dx * dx / 0.1 + dy * dy / 0.12 < 1) { x = 0.5 + dx * 2.2 + Math.sign(dx || 1) * 0.1; y = 0.5 + dy * 1.8 + Math.sign(dy || 1) * 0.08; }
    return {x: Math.min(0.95, Math.max(0.05, x)) * w, y: Math.min(0.94, Math.max(0.06, y)) * h, s: u * (0.35 + r() * 0.35), rot: (r() - 0.5) * 50, name: names[Math.floor(r() * names.length)], col: COLORS[Math.floor(r() * COLORS.length)], at: 0.15 + (i / count) * 1.6};
  });
  const bseed = Math.floor(f / boil) % 5;
  const step = Math.floor(f / boil);
  return (
    <AbsoluteFill>
      <Content>{children}</Content>
      <svg width="0" height="0" style={{position: 'absolute'}}>
        <filter id="db-boil" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed={bseed} result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale={u * 0.9} /></filter>
      </svg>
      <svg width={w} height={h} style={{position: 'absolute', inset: 0, filter: 'url(#db-boil)'}}>
        {items.map((d, i) => {
          const p = prog(t, d.at, d.at + 0.5, ease.out);
          const wob = Math.sin(step * 1.7 + i * 2.3) * 7;
          return (
            <g key={i} transform={`translate(${d.x} ${d.y}) rotate(${d.rot + wob}) scale(${d.s * (0.6 + 0.4 * p)})`} opacity={p}>
              <path d={PATHS[d.name]} fill="none" stroke="#1a1a1a" strokeWidth={3.8} strokeLinecap="round" strokeLinejoin="round" opacity={0.55} transform="translate(0.7 0.9)" />
              <path d={PATHS[d.name]} fill="none" stroke={d.col} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};
