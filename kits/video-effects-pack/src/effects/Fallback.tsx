import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, FONT, ease, lerp, prog, useT, useU} from '../lib';

/** Plain, clean version for any shot an effect doesn't suit: gentle push-in, optional lower-third. */
export const Fallback: React.FC<EffectProps & {push?: number; dur?: number; caption?: string; start?: number}> = ({children, push = 0.04, dur = 5, caption, start = 0.5}) => {
  const t = useT();
  const {w, h, u} = useU();
  const s = lerp(1, 1 + push, prog(t, 0, dur, ease.inOut));
  const c = prog(t, start, start + 0.6, ease.out);
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <div style={{position: 'absolute', inset: 0, transform: `scale(${s})`}}><Content>{children}</Content></div>
      {caption && (
        <div style={{position: 'absolute', left: w * 0.06, bottom: h * 0.08, fontFamily: FONT, fontWeight: 700, fontSize: u * 3.6, color: '#fff', padding: `${u * 0.8}px ${u * 1.8}px`, background: 'rgba(0,0,0,.55)', borderLeft: `${u * 0.6}px solid #fff`, opacity: c, transform: `translateX(${(1 - c) * -u * 4}px)`}}>{caption}</div>
      )}
    </AbsoluteFill>
  );
};
