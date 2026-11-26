import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {Clip, EffectProps, ease, prog, useT, useU} from '../lib';

/**
 * Keys the green (or blue) out of `src` and puts the person over a background.
 * Background = `background` prop (a node, or an image path) → else the stacked shot (children) → else a studio gradient.
 */
export const GreenScreen: React.FC<EffectProps & {src?: string; background?: React.ReactNode | string; keyColor?: 'green' | 'blue'; tolerance?: number; scale?: number; offsetX?: number; offsetY?: number}> = ({
  children, src = 'clip.mp4', background, keyColor = 'green', tolerance = 5, scale = 1, offsetX = 0, offsetY = 0,
}) => {
  const t = useT();
  const {w, h, u} = useU();
  const k = tolerance, th = 0.15;
  // alpha = 1 - k*(key - (other+other)/2 - th); despill pulls the key channel toward the others
  const m = keyColor === 'green'
    ? `1 0 0 0 0  0.25 0.5 0.25 0 0  0 0 1 0 0  ${k / 2} ${-k} ${k / 2} 0 ${1 + k * th}`
    : `1 0 0 0 0  0 1 0 0 0  0.25 0.25 0.5 0 0  ${k / 2} ${k / 2} ${-k} 0 ${1 + k * th}`;
  const intro = prog(t, 0, 0.6, ease.out);
  let bg: React.ReactNode;
  if (typeof background === 'string') bg = <Img src={/^https?:/.test(background) ? background : staticFile(background)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />;
  else if (background) bg = background;
  else if (children) bg = children;
  else bg = (
    <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(135deg,#1d2b64,#f8cdda)'}}>
      {[0.2, 0.55, 0.85].map((x, i) => <div key={i} style={{position: 'absolute', left: w * x - u * 12, top: h * (0.15 + 0.25 * i), width: u * 24, height: u * 24, borderRadius: '50%', background: 'rgba(255,255,255,.12)', transform: `translateY(${Math.sin(t + i) * u * 2}px)`}} />)}
    </div>
  );
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      <svg width="0" height="0" style={{position: 'absolute'}}>
        <filter id="gs-key" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={m} /></filter>
      </svg>
      <AbsoluteFill>{bg}</AbsoluteFill>
      <AbsoluteFill style={{filter: 'url(#gs-key) drop-shadow(0 6px 14px rgba(0,0,0,.35))', opacity: intro, transform: `translate(${offsetX * w}px, ${offsetY * h}px) scale(${scale})`}}>
        <Clip src={src} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
