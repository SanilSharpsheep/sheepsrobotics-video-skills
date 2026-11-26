import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, FONT, SERIF, ease, prog, useT, useU} from '../lib';

export const CoverStory: React.FC<EffectProps & {masthead?: string; issue?: string; headline?: string; lines?: string[]; price?: string; accent?: string}> = ({
  children, masthead = 'VANGUARD', issue = 'NOVEMBER 2026', headline = 'THE YEAR EVERYTHING CHANGED', lines = ['Inside the build', '10 tools worth stealing', 'The honest interview'], price = '$6.99', accent = '#e63946',
}) => {
  const t = useT();
  const {w, h, u} = useU();
  const ch = Math.min(h * 0.9, (w * 0.92) / 0.75);
  const cw = ch * 0.75;
  const p = prog(t, 0, 1.1, ease.out);
  const rotY = Math.sin(t * 0.7) * 9 + (1 - p) * 40;
  const rotX = Math.cos(t * 0.6) * 3;
  const m = prog(t, 0.5, 1.2, ease.out);
  const l = (i: number) => prog(t, 1 + i * 0.25, 1.5 + i * 0.25, ease.out);
  return (
    <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 40%, #2b2f3a, #0d0f14 75%)', perspective: w * 1.8, overflow: 'hidden'}}>
      <div style={{position: 'absolute', left: (w - cw) / 2, top: (h - ch) / 2, width: cw, height: ch, transformStyle: 'preserve-3d', transform: `rotateY(${rotY}deg) rotateX(${rotX}deg) scale(${0.85 + 0.15 * p})`, opacity: Math.min(1, p * 2)}}>
        <div style={{position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: u * 0.4, boxShadow: `0 ${u * 3}px ${u * 8}px rgba(0,0,0,.6)`, background: '#000'}}>
          <Content>{children}</Content>
          <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(rgba(0,0,0,.55), transparent 28%, transparent 55%, rgba(0,0,0,.75))'}} />
          <div style={{position: 'absolute', left: 0, right: 0, top: ch * 0.03, textAlign: 'center', fontFamily: SERIF, fontWeight: 900, fontSize: cw * 0.14, letterSpacing: cw * 0.008, color: '#fff', opacity: m, transform: `translateY(${(1 - m) * -u * 3}px)`, textShadow: '0 2px 12px rgba(0,0,0,.5)'}}>{masthead}</div>
          <div style={{position: 'absolute', left: cw * 0.05, right: cw * 0.05, top: ch * 0.03 + cw * 0.17, display: 'flex', justifyContent: 'space-between', fontFamily: FONT, fontWeight: 700, fontSize: cw * 0.03, color: '#fff', letterSpacing: cw * 0.004, opacity: m}}>
            <span>{issue}</span><span>{price}</span>
          </div>
          <div style={{position: 'absolute', left: cw * 0.06, bottom: ch * 0.08, width: cw * 0.7, fontFamily: FONT, color: '#fff'}}>
            <div style={{fontWeight: 900, fontSize: cw * 0.095, lineHeight: 0.98, background: accent, display: 'inline', padding: `0 ${cw * 0.015}px`, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone', opacity: l(0)} as any}>{headline}</div>
            <div style={{marginTop: ch * 0.025}}>
              {lines.map((ln, i) => <div key={i} style={{fontWeight: 700, fontSize: cw * 0.042, marginTop: ch * 0.01, opacity: l(i + 1), transform: `translateX(${(1 - l(i + 1)) * -u * 3}px)`, textShadow: '0 2px 8px rgba(0,0,0,.7)'}}>▸ {ln}</div>)}
            </div>
          </div>
          <div style={{position: 'absolute', right: cw * 0.05, bottom: ch * 0.03, width: cw * 0.17, height: ch * 0.06, background: '#fff', padding: cw * 0.006, boxSizing: 'border-box', display: 'flex', gap: 1, opacity: m}}>
            {Array.from({length: 26}).map((_, i) => <div key={i} style={{flex: (i * 7) % 3 + 1, background: i % 2 ? '#000' : '#fff'}} />)}
          </div>
        </div>
        <div style={{position: 'absolute', left: cw, top: 0, width: u * 0.8, height: ch, background: '#d9d9d9', transformOrigin: '0 50%', transform: 'rotateY(90deg)'}} />
      </div>
    </AbsoluteFill>
  );
};
