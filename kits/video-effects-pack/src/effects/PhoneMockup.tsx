import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, ease, prog, useT, useU} from '../lib';

export const PhoneMockup: React.FC<EffectProps & {bg?: string; color?: string}> = ({children, bg = 'linear-gradient(135deg,#5a3df0,#e94f8a)', color = '#0e0e12'}) => {
  const t = useT();
  const {w, h, u} = useU();
  const ph = Math.min(h * 0.84, w * 1.5);
  const pw = ph * 0.485;
  const intro = prog(t, 0, 1, ease.out);
  const rotY = Math.sin(t * 0.9) * 14 + (1 - intro) * -50;
  const rotX = Math.cos(t * 0.7) * 5;
  const bob = Math.sin(t * 1.6) * u * 1.2;
  const r = pw * 0.14;
  return (
    <AbsoluteFill style={{background: bg, perspective: w * 1.6, overflow: 'hidden'}}>
      <div style={{position: 'absolute', left: w / 2 - pw * 0.7, top: h * 0.5 + ph * 0.46, width: pw * 1.4, height: u * 3, borderRadius: '50%', background: 'rgba(0,0,0,.35)', filter: `blur(${u * 1.6}px)`, transform: `scale(${1 - bob / (u * 20)})`}} />
      <div style={{position: 'absolute', left: (w - pw) / 2, top: (h - ph) / 2 + bob, width: pw, height: ph, transformStyle: 'preserve-3d',
        transform: `rotateY(${rotY}deg) rotateX(${rotX}deg) scale(${0.8 + 0.2 * intro})`, opacity: intro}}>
        <div style={{position: 'absolute', inset: 0, borderRadius: r, background: color, boxShadow: `0 0 0 ${u * 0.3}px #3a3a44, 0 ${u * 3}px ${u * 6}px rgba(0,0,0,.5)`, padding: u * 1.1, boxSizing: 'border-box'}}>
          <div style={{width: '100%', height: '100%', borderRadius: r * 0.78, overflow: 'hidden', position: 'relative', background: '#000'}}>
            <Content>{children}</Content>
            <div style={{position: 'absolute', left: '50%', top: u * 1, width: pw * 0.28, height: u * 2.6, marginLeft: -pw * 0.14, borderRadius: 99, background: '#000'}} />
            <div style={{position: 'absolute', inset: 0, background: `linear-gradient(${115 + Math.sin(t) * 10}deg, rgba(255,255,255,.2), rgba(255,255,255,0) 32%)`}} />
          </div>
        </div>
        <div style={{position: 'absolute', right: -u * 0.4, top: ph * 0.22, width: u * 0.5, height: ph * 0.09, background: '#3a3a44', borderRadius: 4}} />
        <div style={{position: 'absolute', left: -u * 0.4, top: ph * 0.18, width: u * 0.5, height: ph * 0.05, background: '#3a3a44', borderRadius: 4}} />
        <div style={{position: 'absolute', left: -u * 0.4, top: ph * 0.26, width: u * 0.5, height: ph * 0.08, background: '#3a3a44', borderRadius: 4}} />
      </div>
    </AbsoluteFill>
  );
};
