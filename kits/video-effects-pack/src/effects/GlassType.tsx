import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, FONT, ease, prog, useT, useU} from '../lib';

export const GlassType: React.FC<EffectProps & {text?: string; at?: number; perWord?: number; align?: 'center' | 'bottom'}> = ({
  children, text = 'Words that actually matter', at = 0.5, perWord = 0.22, align = 'center',
}) => {
  const t = useT();
  const {w, h, u, landscape} = useU();
  const words = text.split(' ');
  const pw = landscape ? w * 0.7 : w * 0.88;
  const fs = u * (landscape ? 8.4 : 8.8);
  const inP = prog(t, at - 0.2, at + 0.5, ease.out);
  const sweep = prog(t, at + 0.2, at + 2.2, ease.inOut);
  return (
    <AbsoluteFill>
      <Content>{children}</Content>
      <div style={{position: 'absolute', left: (w - pw) / 2, top: align === 'center' ? h * 0.5 : h * 0.62, width: pw, transform: `translateY(-50%) scale(${0.95 + 0.05 * inP})`, opacity: inP, boxSizing: 'border-box', padding: `${u * 3.5}px ${u * 4}px`, borderRadius: u * 3.2, overflow: 'hidden',
        background: 'linear-gradient(135deg, rgba(255,255,255,.28), rgba(255,255,255,.08))', backdropFilter: 'blur(26px) saturate(1.5)', WebkitBackdropFilter: 'blur(26px) saturate(1.5)',
        border: '1.5px solid rgba(255,255,255,.45)', boxShadow: `0 ${u * 2.4}px ${u * 6}px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.7), inset 0 -1px 0 rgba(255,255,255,.15)`}}>
        <div style={{position: 'absolute', top: 0, bottom: 0, width: '35%', left: `${-40 + sweep * 150}%`, background: 'linear-gradient(100deg, transparent, rgba(255,255,255,.28), transparent)', transform: 'skewX(-18deg)'}} />
        <div style={{position: 'relative', fontFamily: FONT, fontWeight: 800, fontSize: fs, lineHeight: 1.08, color: '#fff', textAlign: 'center', textShadow: '0 2px 18px rgba(0,0,0,.25)', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: fs * 0.28}}>
          {words.map((wd, i) => {
            const p = prog(t, at + i * perWord, at + i * perWord + 0.55, ease.out);
            return <span key={i} style={{display: 'inline-block', opacity: p, filter: `blur(${(1 - p) * u * 1.2}px)`, transform: `translateY(${(1 - p) * fs * 0.35}px)`, letterSpacing: (1 - p) * fs * 0.12}}>{wd}</span>;
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
