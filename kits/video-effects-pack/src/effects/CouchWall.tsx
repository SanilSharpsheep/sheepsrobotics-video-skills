import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, ease, prog, useT, useU} from '../lib';

export const CouchWall: React.FC<EffectProps & {push?: number; wall?: string}> = ({children, push = 0.22, wall = '#d8b99a'}) => {
  const t = useT();
  const {w, h, u, landscape} = useU();
  const tvW = landscape ? Math.min(w * 0.5, h * 0.5 * 16 / 9) : w * 0.86;
  const tvH = tvW * 9 / 16;
  const tvX = (w - tvW) / 2;
  const tvY = h * (landscape ? 0.12 : 0.2);
  const p = prog(t, 0, 5, ease.inOut);
  const s = 1 + push * p;
  const ox = w / 2, oy = tvY + tvH / 2;
  const glow = 0.8 + 0.2 * Math.sin(t * 7);
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#2a1d18'}}>
      <div style={{position: 'absolute', inset: 0, transform: `scale(${s})`, transformOrigin: `${ox}px ${oy}px`}}>
        {/* wall + wainscot */}
        <div style={{position: 'absolute', left: 0, top: 0, width: w, height: h * 0.66, background: `linear-gradient(#e6cfb3, ${wall})`}} />
        <div style={{position: 'absolute', left: 0, top: h * 0.5, width: w, height: h * 0.16, background: '#a9795a', borderTop: `${u * 0.5}px solid #8a5f45`}} />
        {/* floor + rug */}
        <div style={{position: 'absolute', left: 0, top: h * 0.66, width: w, height: h * 0.34, background: 'linear-gradient(#6b4630,#46291a)'}} />
        <div style={{position: 'absolute', left: w * 0.12, top: h * 0.8, width: w * 0.76, height: h * 0.14, borderRadius: '50%', background: '#b8553f', opacity: 0.8}} />
        {/* pictures */}
        {[[0.06, 0.12, 0.09, 0.14, '#4a7c8c'], [0.17, 0.2, 0.06, 0.09, '#d6a24a'], [0.84, 0.1, 0.09, 0.13, '#7a9a5c']].map(([x, y, pw, ph, c], i) => (
          <div key={i} style={{position: 'absolute', left: (x as number) * w, top: (y as number) * h, width: (pw as number) * w, height: (ph as number) * h, background: c as string, border: `${u * 0.7}px solid #5a3b27`, boxShadow: '0 4px 8px rgba(0,0,0,.3)'}} />
        ))}
        {/* lamp */}
        <div style={{position: 'absolute', left: w * 0.9, top: h * 0.3, width: u * 9, height: u * 9, borderRadius: '50%', background: `radial-gradient(#ffe7a8, rgba(255,210,120,0) 70%)`, opacity: glow}} />
        <div style={{position: 'absolute', left: w * 0.9 + u * 3.6, top: h * 0.3 + u * 6, width: u * 1.2, height: h * 0.34, background: '#3a2a22'}} />
        {/* plant on shelf */}
        <div style={{position: 'absolute', left: w * 0.04, top: h * 0.46, width: u * 9, height: u * 6, background: '#c26a45', borderRadius: `0 0 ${u * 3}px ${u * 3}px`}} />
        {[-30, -10, 10, 30].map((r, i) => (
          <div key={i} style={{position: 'absolute', left: w * 0.04 + u * 3.5, top: h * 0.46 - u * 9, width: u * 2.4, height: u * 10, background: '#4f8a4a', borderRadius: '50%', transform: `rotate(${r + Math.sin(t * 1.5 + i) * 3}deg)`, transformOrigin: '50% 100%'}} />
        ))}
        {/* TV stand */}
        <div style={{position: 'absolute', left: tvX - u * 3, top: tvY + tvH + u * 2.5, width: tvW + u * 6, height: u * 4, background: '#3b2a20', borderRadius: u * 0.6}} />
        {/* TV */}
        <div style={{position: 'absolute', left: tvX, top: tvY, width: tvW, height: tvH, background: '#0b0b0d', borderRadius: u * 1,
          padding: u * 0.9, boxSizing: 'border-box', boxShadow: `0 0 ${u * 14}px rgba(140,180,255,${0.35 * glow}), 0 ${u * 1.5}px ${u * 3}px rgba(0,0,0,.5)`}}>
          <div style={{width: '100%', height: '100%', overflow: 'hidden', borderRadius: u * 0.4, position: 'relative'}}>
            <Content>{children}</Content>
            <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(120deg, rgba(255,255,255,.14), rgba(255,255,255,0) 35%)'}} />
          </div>
        </div>
        {/* couch */}
        <div style={{position: 'absolute', left: w * 0.1, top: h * 0.62, width: w * 0.8, height: h * 0.3, background: '#2f5f63', borderRadius: `${u * 5}px ${u * 5}px ${u * 2}px ${u * 2}px`, boxShadow: '0 10px 20px rgba(0,0,0,.45)'}} />
        <div style={{position: 'absolute', left: w * 0.06, top: h * 0.7, width: w * 0.1, height: h * 0.22, background: '#3b747a', borderRadius: u * 3}} />
        <div style={{position: 'absolute', left: w * 0.84, top: h * 0.7, width: w * 0.1, height: h * 0.22, background: '#3b747a', borderRadius: u * 3}} />
        {[0.24, 0.5].map((x, i) => (
          <div key={i} style={{position: 'absolute', left: w * x, top: h * 0.74, width: w * 0.26, height: h * 0.13, background: '#3d7176', borderRadius: u * 2.5, boxShadow: 'inset 0 -6px 10px rgba(0,0,0,.2)'}} />
        ))}
        <div style={{position: 'absolute', left: w * 0.2, top: h * 0.68, width: u * 8, height: u * 8, background: '#e2a63d', borderRadius: u * 1.4, transform: 'rotate(-12deg)'}} />
      </div>
      <div style={{position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 40%, transparent 50%, rgba(20,10,5,.55))'}} />
    </AbsoluteFill>
  );
};
