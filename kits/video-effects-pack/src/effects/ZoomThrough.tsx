import React from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {Clip, Content, EffectProps, ease, lerp, prog, useT, useU} from '../lib';

/** Fly through the current shot into `next` (a node), or a second clip via `nextSrc`. */
export const ZoomThrough: React.FC<EffectProps & {next?: React.ReactNode; nextSrc?: string; nextStart?: number; nextStyle?: React.CSSProperties; at?: number; dur?: number; focus?: {x: number; y: number}}> = ({
  children, next, nextSrc, nextStart = 0, nextStyle, at = 1.6, dur = 1.2, focus = {x: 0.5, y: 0.5},
}) => {
  const t = useT();
  const {fps} = useVideoConfig();
  const {u} = useU();
  const p = prog(t, at, at + dur, ease.inOut);
  const sA = Math.exp(p * Math.log(9));
  const sB = lerp(0.25, 1, ease.out(p));
  const fade = prog(p, 0.5, 0.92, ease.linear);
  const o = `${focus.x * 100}% ${focus.y * 100}%`;
  const streak = Math.sin(p * Math.PI);
  const B = next ?? <Clip src={nextSrc} startFrom={Math.round(nextStart * fps)} style={nextStyle} />;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      <div style={{position: 'absolute', inset: 0, transform: `scale(${sB})`, transformOrigin: '50% 50%', filter: `blur(${(1 - p) * u * 1.2}px)`, opacity: Math.min(1, p * 3)}}>{B}</div>
      <div style={{position: 'absolute', inset: 0, transform: `scale(${sA})`, transformOrigin: o, filter: `blur(${p * u * 1.4}px)`, opacity: 1 - fade}}>
        <Content>{children}</Content>
      </div>
      <div style={{position: 'absolute', inset: 0, background: `radial-gradient(circle at 50% 50%, rgba(255,255,255,${0.55 * streak}) 0%, rgba(255,255,255,0) 45%)`, mixBlendMode: 'screen'}} />
      <div style={{position: 'absolute', inset: 0, background: `repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,${0.12 * streak}) 0deg 1.2deg, transparent 1.2deg 7deg)`, mixBlendMode: 'screen'}} />
    </AbsoluteFill>
  );
};
