import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, ease, lerp, prog, useT, useU} from '../lib';

/** Dolly-zoom: the background stretches away and settles while the subject's face stays exactly the same size. */
export const Vertigo: React.FC<EffectProps & {face?: {x: number; y: number}; radius?: number; start?: number; dur?: number; stretch?: number; reverse?: boolean}> = ({
  children, face = {x: 0.5, y: 0.45}, radius = 0.24, start = 0.2, dur = 2.8, stretch = 1.9, reverse = false,
}) => {
  const t = useT();
  const {w, h, u} = useU();
  let p = prog(t, start, start + dur, ease.inOut);
  if (reverse) p = 1 - p;
  const sx = lerp(stretch * 1.25, 1, p), sy = lerp(stretch, 1, p);
  const fx = face.x * w, fy = face.y * h;
  const rx = radius * h * 0.95, ry = radius * h * 1.25;
  const mask = `radial-gradient(ellipse ${rx}px ${ry}px at ${fx}px ${fy}px, #000 62%, transparent 100%)`;
  const holeMask = `radial-gradient(ellipse ${rx}px ${ry}px at ${fx}px ${fy}px, transparent 50%, #000 100%)`;
  const streak = Math.sin(p * Math.PI);
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      <div style={{position: 'absolute', inset: 0, maskImage: holeMask, WebkitMaskImage: holeMask}}>
        <div style={{position: 'absolute', inset: 0, transformOrigin: `${fx}px ${fy}px`, transform: `scale(${sx}, ${sy})`, filter: `blur(${(1 - p) * u * 0.6}px) saturate(${1 + 0.3 * (1 - p)})`}}>
          <Content>{children}</Content>
        </div>
      </div>
      <div style={{position: 'absolute', inset: 0, mixBlendMode: 'screen', opacity: streak * 0.5, background: `repeating-conic-gradient(from 0deg at ${fx}px ${fy}px, rgba(255,255,255,.14) 0deg 0.8deg, transparent 0.8deg 6deg)`, maskImage: `radial-gradient(circle at ${fx}px ${fy}px, transparent ${rx}px, #000 ${rx * 2.6}px)`, WebkitMaskImage: `radial-gradient(circle at ${fx}px ${fy}px, transparent ${rx}px, #000 ${rx * 2.6}px)`}} />
      <div style={{position: 'absolute', inset: 0, maskImage: mask, WebkitMaskImage: mask}}>
        <Content>{children}</Content>
      </div>
      <div style={{position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,.5))'}} />
    </AbsoluteFill>
  );
};
