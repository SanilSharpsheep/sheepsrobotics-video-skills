import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {Content, EffectProps, FONT, ease, prog, rand, useT, useU} from '../lib';

const MockScreen: React.FC<{i: number; w: number; h: number}> = ({i, w, h}) => {
  const r = rand(i + 3);
  const accents = ['#5b8def', '#ff7a59', '#2ecc9a', '#b072ff', '#ffc233'];
  const a = accents[i % accents.length];
  const rows = Array.from({length: 4}, () => 0.35 + r() * 0.6);
  const bars = Array.from({length: 6}, () => 0.2 + r() * 0.8);
  return (
    <div style={{width: w, height: h, background: '#f6f7fb', borderRadius: w * 0.05, overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,.45)', fontFamily: FONT, position: 'relative'}}>
      <div style={{height: h * 0.14, background: a, display: 'flex', alignItems: 'center', padding: `0 ${w * 0.05}px`, gap: w * 0.03}}>
        <div style={{width: h * 0.07, height: h * 0.07, borderRadius: '50%', background: 'rgba(255,255,255,.85)'}} />
        <div style={{width: w * 0.35, height: h * 0.04, borderRadius: 99, background: 'rgba(255,255,255,.8)'}} />
      </div>
      <div style={{padding: w * 0.05}}>
        <div style={{display: 'flex', alignItems: 'flex-end', gap: w * 0.03, height: h * 0.3, marginBottom: h * 0.05}}>
          {bars.map((b, k) => <div key={k} style={{flex: 1, height: `${b * 100}%`, background: k === 3 ? a : '#d5d9e6', borderRadius: 6}} />)}
        </div>
        {rows.map((rw, k) => (
          <div key={k} style={{display: 'flex', alignItems: 'center', gap: w * 0.03, marginBottom: h * 0.035}}>
            <div style={{width: h * 0.06, height: h * 0.06, borderRadius: 8, background: k % 2 ? '#d5d9e6' : a, opacity: 0.8}} />
            <div style={{width: `${rw * 60}%`, height: h * 0.035, borderRadius: 99, background: '#c5cadb'}} />
          </div>
        ))}
      </div>
    </div>
  );
};

export const UIWorld: React.FC<EffectProps & {screens?: string[]; count?: number; drift?: number}> = ({children, screens, count = 9, drift = 26}) => {
  const t = useT();
  const {w, h, u, landscape} = useU();
  const heroW = landscape ? Math.min(w * 0.5, h * 0.5 * 16 / 9) : w * 0.82;
  const heroH = heroW * 9 / 16;
  const R = w * 0.78;
  const cw = landscape ? w * 0.2 : w * 0.34;
  const ch = cw * 1.25;
  const intro = prog(t, 0, 1.4, ease.out);
  const cam = Math.sin(t * 0.55) * drift;
  const push = prog(t, 0, 5, ease.inOut) * w * 0.12;
  return (
    <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 45%, #2a2f4a, #0b0d18 75%)', perspective: w * 1.1, overflow: 'hidden'}}>
      <div style={{position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transform: `translateZ(${push}px) rotateY(${cam}deg)`}}>
        {Array.from({length: count}).map((_, i) => {
          const row = i % 3; // 0 upper, 1 mid, 2 lower
          const n = Math.ceil(count / 3);
          const col = Math.floor(i / 3);
          const phi = (-78 + (156 * (col + (row === 1 ? 0.5 : 0))) / n) * (1 - 0.1 * row);
          const y = (row - 1) * ch * 1.12 + Math.sin(t * 1.1 + i * 1.7) * u * 1.2;
          const x = w / 2 - cw / 2, top = h / 2 - ch / 2;
          const appear = prog(t, 0.1 + i * 0.07, 0.9 + i * 0.07, ease.out) * intro;
          return (
            <div key={i} style={{position: 'absolute', left: x, top, width: cw, height: ch, opacity: appear,
              transform: `rotateY(${phi}deg) translateZ(${-R * (0.9 + 0.1 * appear)}px) translateY(${y}px)`}}>
              {screens && screens[i % screens.length]
                ? <Img src={/^https?:/.test(screens[i % screens.length]) ? screens[i % screens.length] : staticFile(screens[i % screens.length])} style={{width: '100%', height: '100%', objectFit: 'cover', borderRadius: cw * 0.05, boxShadow: '0 20px 50px rgba(0,0,0,.45)'}} />
                : <MockScreen i={i} w={cw} h={ch} />}
            </div>
          );
        })}
        <div style={{position: 'absolute', left: (w - heroW) / 2, top: (h - heroH) / 2, width: heroW, height: heroH, borderRadius: u * 1.2, overflow: 'hidden',
          boxShadow: `0 0 ${u * 8}px rgba(120,150,255,.5), 0 ${u * 3}px ${u * 6}px rgba(0,0,0,.5)`, transform: `translateZ(${u * 4}px) scale(${0.85 + 0.15 * intro})`}}>
          <Content>{children}</Content>
        </div>
      </div>
    </AbsoluteFill>
  );
};
