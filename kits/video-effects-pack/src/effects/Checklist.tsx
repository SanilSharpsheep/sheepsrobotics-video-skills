import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, FONT, ease, prog, useT, useU} from '../lib';

export const Checklist: React.FC<EffectProps & {items?: string[]; times?: number[]; start?: number; every?: number; title?: string; accent?: string; side?: 'left' | 'right'}> = ({
  children, items = ['Hook them in 3 seconds', 'One idea per shot', 'Show it, don’t tell it', 'End on the payoff'], times, start = 0.8, every = 1.0, title = 'THE PLAN', accent = '#2ecc9a', side = 'right',
}) => {
  const t = useT();
  const {w, h, u, landscape} = useU();
  const cardW = landscape ? w * 0.36 : w * 0.86;
  const left = landscape ? (side === 'right' ? w * 0.6 : w * 0.04) : (w - cardW) / 2;
  const top = landscape ? h * 0.18 : h * 0.5;
  const rowH = u * 8;
  const cardIn = prog(t, 0, 0.6, ease.out);
  return (
    <AbsoluteFill>
      <Content>{children}</Content>
      <div style={{position: 'absolute', inset: 0, background: landscape ? `linear-gradient(${side === 'right' ? 90 : 270}deg, transparent 40%, rgba(0,0,0,.45))` : 'linear-gradient(transparent 40%, rgba(0,0,0,.55))'}} />
      <div style={{position: 'absolute', left, top, width: cardW, padding: u * 2.4, boxSizing: 'border-box', borderRadius: u * 2, background: 'rgba(16,18,26,.78)', border: '1px solid rgba(255,255,255,.18)',
        backdropFilter: 'blur(14px)', boxShadow: '0 20px 50px rgba(0,0,0,.45)', fontFamily: FONT, color: '#fff', opacity: cardIn, transform: `translateY(${(1 - cardIn) * u * 4}px)`}}>
        <div style={{fontSize: u * 2.4, fontWeight: 800, letterSpacing: u * 0.5, color: accent, marginBottom: u * 1.6}}>{title}</div>
        {items.map((it, i) => {
          const at = times ? times[i] : start + i * every;
          const c = prog(t, at, at + 0.35, ease.out);
          const pop = prog(t, at, at + 0.4, ease.back);
          return (
            <div key={i} style={{display: 'flex', alignItems: 'center', height: rowH, gap: u * 1.8, opacity: 0.55 + 0.45 * Math.max(c, i === 0 && !times && t < start ? 1 : 0)}}>
              <div style={{width: u * 4.6, height: u * 4.6, flex: 'none', borderRadius: u * 1.1, border: `${u * 0.35}px solid ${c > 0.05 ? accent : 'rgba(255,255,255,.5)'}`, background: c > 0.05 ? accent : 'transparent', transform: `scale(${1 + Math.sin(pop * Math.PI) * 0.18})`, position: 'relative'}}>
                <svg viewBox="0 0 24 24" style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}}>
                  <path d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="#fff" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - c} />
                </svg>
              </div>
              <div style={{fontSize: u * 3.3, fontWeight: 700, lineHeight: 1.1}}>{it}</div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
