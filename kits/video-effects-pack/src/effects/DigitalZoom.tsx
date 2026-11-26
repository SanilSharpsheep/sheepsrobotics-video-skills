import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, FONT, ease, lerp, prog, useT, useU} from '../lib';

export const DigitalZoom: React.FC<EffectProps & {at?: number; dur?: number; scale?: number; focus?: {x: number; y: number}; word?: string; hold?: boolean}> = ({
  children, at = 1.2, dur = 0.8, scale = 2.4, focus = {x: 0.5, y: 0.5}, word = 'THE WORD', hold = true,
}) => {
  const t = useT();
  const {w, h, u} = useU();
  const p = prog(t, at, at + dur, ease.inOut);
  const brk = prog(t, at - 0.5, at, ease.out); // brackets close in just before the punch
  const out = hold ? 0 : prog(t, at + dur + 1, at + dur + 1.6, ease.inOut);
  const s = lerp(1, scale, p) * (1 - out) + out * 1;
  const fx = focus.x * w, fy = focus.y * h;
  const bw = u * 30 * (1 + (1 - brk) * 0.6);
  const bh = u * 12 * (1 + (1 - brk) * 0.6);
  const corner = (cx: number, cy: number, rx: string, ry: string) => (
    <div style={{position: 'absolute', left: fx + cx * bw / 2 - (cx < 0 ? 0 : u * 3), top: fy + cy * bh / 2 - (cy < 0 ? 0 : u * 3), width: u * 3, height: u * 3,
      borderColor: '#ffd23f', borderStyle: 'solid', borderWidth: 0, [`border${ry}Width`]: u * 0.5, [`border${rx}Width`]: u * 0.5} as any} />
  );
  const labelP = prog(t, at + dur * 0.6, at + dur + 0.3, ease.back);
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <div style={{position: 'absolute', inset: 0, transformOrigin: `${fx}px ${fy}px`, transform: `scale(${s})`,
        filter: `blur(${Math.sin(p * Math.PI) * u * 0.5}px)`}}>
        <Content>{children}</Content>
      </div>
      <div style={{position: 'absolute', inset: 0, opacity: brk * (1 - out), pointerEvents: 'none'}}>
        {corner(-1, -1, 'Left', 'Top')}{corner(1, -1, 'Right', 'Top')}{corner(-1, 1, 'Left', 'Bottom')}{corner(1, 1, 'Right', 'Bottom')}
      </div>
      <div style={{position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.4))', opacity: p}} />
      <div style={{position: 'absolute', left: 0, width: w, top: h * 0.78, textAlign: 'center', fontFamily: FONT, fontWeight: 900, fontSize: u * 9, letterSpacing: u * 0.4, color: '#fff',
        textShadow: '0 4px 20px rgba(0,0,0,.6)', opacity: labelP, transform: `translateY(${(1 - labelP) * u * 4}px) scale(${0.9 + 0.1 * labelP})`}}>
        <span style={{background: '#ffd23f', color: '#111', padding: `0 ${u * 1.6}px`, borderRadius: u * 0.8}}>{word}</span>
      </div>
    </AbsoluteFill>
  );
};
