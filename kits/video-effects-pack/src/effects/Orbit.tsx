import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, ease, prog, useT, useU, FONT} from '../lib';

export const Orbit: React.FC<EffectProps & {spin?: number; turns?: number; bg?: string; label?: string}> = ({
  children, spin = 3.2, turns = 1, bg = '#0a0c12', label = 'SCREEN REC',
}) => {
  const t = useT();
  const {w, h, u} = useU();
  const p = prog(t, 0, spin, ease.out);
  const angle = (1 - p) * 360 * turns;
  const sw = Math.min(w * 0.8, h * 0.8 * (16 / 9));
  const sh = sw * 9 / 16;
  return (
    <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 40%, #1b2236 0%, ${bg} 70%)`, perspective: w * 1.5, overflow: 'hidden'}}>
      {/* floor grid */}
      <div style={{position: 'absolute', left: -w, width: w * 3, top: h * 0.72, height: h * 2, transform: 'rotateX(78deg)', transformOrigin: '50% 0',
        backgroundImage: 'linear-gradient(rgba(120,160,255,.22) 2px, transparent 2px), linear-gradient(90deg, rgba(120,160,255,.22) 2px, transparent 2px)',
        backgroundSize: `${u * 8}px ${u * 8}px`, maskImage: 'linear-gradient(#000, transparent 70%)', WebkitMaskImage: 'linear-gradient(#000, transparent 70%)'}} />
      <div style={{position: 'absolute', inset: 0, transformStyle: 'preserve-3d',
        transform: `translateZ(${-w * 0.45 * (1 - p)}px) rotateX(${-8 * (1 - p)}deg) rotateY(${angle}deg)`}}>
        <div style={{position: 'absolute', left: (w - sw) / 2, top: (h - sh) / 2 - u * 2, width: sw, height: sh, transformStyle: 'preserve-3d'}}>
          <div style={{position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: u * 1.2, backfaceVisibility: 'hidden',
            boxShadow: `0 0 ${u * 6}px rgba(110,150,255,.35)`, border: `${u * 0.35}px solid #232a3d`}}>
            <Content>{children}</Content>
          </div>
          <div style={{position: 'absolute', inset: 0, borderRadius: u * 1.2, background: 'linear-gradient(145deg,#2a3148,#131826)', transform: 'rotateY(180deg)',
            backfaceVisibility: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#7d8bb5', fontFamily: FONT, fontWeight: 700, letterSpacing: u * 1, fontSize: u * 3}}>
            {label}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
