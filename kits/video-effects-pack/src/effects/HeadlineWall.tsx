import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, SERIF, FONT, ease, prog, rand, useT, useU} from '../lib';

const TAGS = ['BREAKING', 'EXCLUSIVE', 'ANALYSIS', 'LIVE', 'REPORT', 'WORLD'];

export const HeadlineWall: React.FC<EffectProps & {headlines?: string[]; start?: number; every?: number; cardScale?: number}> = ({
  children, headlines = ['Everyone is talking about it', 'Experts did not see this coming', 'The numbers say it all', 'A turning point for the industry', 'What happens next will surprise you'],
  start = 0.3, every = 0.55, cardScale = 0.58,
}) => {
  const t = useT();
  const {w, h, u} = useU();
  const rowH = u * 12;
  const n = headlines.length;
  const r = rand(11);
  const tilts = headlines.map(() => (r() - 0.5) * 4);
  const cardW = w * cardScale, cardH = h * cardScale;
  return (
    <AbsoluteFill style={{background: '#1a1b20', overflow: 'hidden'}}>
      {headlines.map((hd, i) => {
        const p = prog(t, start + i * every, start + i * every + 0.6, ease.back);
        const fromLeft = i % 2 === 0;
        const y = h * 0.06 + (i * (h * 0.88 - rowH)) / Math.max(1, n - 1);
        return (
          <div key={i} style={{position: 'absolute', left: -w * 0.05, width: w * 1.1, top: y, height: rowH, background: i % 2 ? '#efe7d6' : '#f7f2e6', display: 'flex', alignItems: 'center', gap: u * 2, padding: `0 ${u * 5}px 0 ${w * 0.07}px`,
            transform: `translateX(${(1 - p) * (fromLeft ? -w : w)}px) rotate(${tilts[i]}deg)`, boxShadow: '0 6px 16px rgba(0,0,0,.45)', borderTop: `${u * 0.3}px solid #111`, borderBottom: `${u * 0.3}px solid #111`}}>
            <div style={{fontFamily: FONT, fontWeight: 900, fontSize: u * 2.2, background: '#c8202f', color: '#fff', padding: `${u * 0.4}px ${u * 1.2}px`, letterSpacing: u * 0.2, whiteSpace: 'nowrap'}}>{TAGS[i % TAGS.length]}</div>
            <div style={{fontFamily: SERIF, fontWeight: 800, fontSize: u * 5.4, color: '#141414', whiteSpace: 'nowrap', letterSpacing: -u * 0.1}}>{hd}</div>
          </div>
        );
      })}
      {(() => {
        const p = prog(t, 0, 0.7, ease.out);
        return (
          <div style={{position: 'absolute', left: (w - cardW) / 2, top: (h - cardH) / 2, width: cardW, height: cardH, borderRadius: u * 1.4, overflow: 'hidden', transform: `scale(${0.85 + 0.15 * p})`, opacity: p,
            boxShadow: `0 0 0 ${u * 0.5}px #fff, 0 ${u * 3}px ${u * 8}px rgba(0,0,0,.7)`}}>
            <Content>{children}</Content>
          </div>
        );
      })()}
    </AbsoluteFill>
  );
};
