import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, ease, lerp, prog, useT, useU} from '../lib';

/** The shot sits in a frame; at `breakAt` the subject strip grows out past the frame edges. */
export const FrameBreak: React.FC<EffectProps & {subjectX?: number; subjectW?: number; breakAt?: number; dur?: number; frameScale?: number; outScale?: number}> = ({
  children, subjectX = 0.7, subjectW = 0.3, breakAt = 1.6, dur = 1.1, frameScale = 0.62, outScale = 1.55,
}) => {
  const t = useT();
  const {w, h, u} = useU();
  const appear = prog(t, 0, 0.8, ease.out);
  const s = lerp(1, frameScale, appear);
  const fx = (w - w * s) / 2, fy = (h - h * s) / 2;
  const p = prog(t, breakAt, breakAt + dur, ease.back);
  const sc = lerp(s, s * outScale, p);
  // anchor: bottom-centre of the subject strip stays on the frame's bottom edge
  const ax = fx + s * subjectX * w, ay = fy + s * h;
  const tx = ax - sc * subjectX * w, ty = ay - sc * h;
  const x0 = (subjectX - subjectW / 2) * 100, x1 = (subjectX + subjectW / 2) * 100;
  const tilt = Math.sin(t * 0.8) * 0.6;
  return (
    <AbsoluteFill style={{background: '#10131c', overflow: 'hidden'}}>
      <div style={{position: 'absolute', inset: -u * 6, filter: `blur(${u * 2.5}px) brightness(.45) saturate(1.2)`, transform: 'scale(1.15)'}}>
        <Content>{children}</Content>
      </div>
      <div style={{position: 'absolute', left: fx, top: fy, width: w * s, height: h * s, borderRadius: u * 0.8, overflow: 'hidden',
        border: `${u * 0.5}px solid #fff`, boxSizing: 'content-box', marginLeft: -u * 0.5, marginTop: -u * 0.5, boxShadow: `0 ${u * 2}px ${u * 5}px rgba(0,0,0,.55)`, transform: `rotate(${tilt}deg)`}}>
        <div style={{position: 'absolute', left: 0, top: 0, width: w, height: h, transformOrigin: '0 0', transform: `scale(${s})`}}>
          <Content>{children}</Content>
        </div>
      </div>
      <div style={{position: 'absolute', left: 0, top: 0, width: w, height: h, transformOrigin: '0 0', transform: `translate(${tx}px, ${ty}px) scale(${sc})`,
        clipPath: `inset(0% ${100 - x1}% 0% ${x0}%)`, filter: `drop-shadow(0 ${u * 1.5}px ${u * 2}px rgba(0,0,0,${0.55 * p}))`}}>
        <Content>{children}</Content>
      </div>
    </AbsoluteFill>
  );
};
