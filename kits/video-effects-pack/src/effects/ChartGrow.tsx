import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Content, EffectProps, FONT, ease, prog, useT, useU} from '../lib';

type Datum = {label: string; value: number};
export const ChartGrow: React.FC<EffectProps & {data?: Datum[]; title?: string; unit?: string; start?: number; dur?: number; stagger?: number; showVideo?: boolean; format?: (v: number) => string}> = ({
  children, data = [{label: 'Q1', value: 42}, {label: 'Q2', value: 58}, {label: 'Q3', value: 51}, {label: 'Q4', value: 96}, {label: 'Q5', value: 73}], title = 'GROWTH', unit = '', start = 0.5, dur = 1.5, stagger = 0.14, showVideo = true,
  format = (v) => Math.round(v).toLocaleString(),
}) => {
  const t = useT();
  const {w, h, u, landscape} = useU();
  const max = Math.max(...data.map((d) => d.value));
  const top = data.findIndex((d) => d.value === max);
  const pw = landscape ? w * 0.62 : w * 0.9, ph = landscape ? h * 0.7 : h * 0.5;
  const px = (w - pw) / 2, py = (h - ph) / 2;
  const inP = prog(t, 0, 0.6, ease.out);
  const chartH = ph * 0.62;
  const gap = pw * 0.03;
  const bw = (pw * 0.88 - gap * (data.length - 1)) / data.length;
  const popAt = start + dur + stagger * data.length;
  return (
    <AbsoluteFill>
      {showVideo && <div style={{position: 'absolute', inset: 0, filter: `blur(${u * 0.8 * inP}px) brightness(${1 - 0.55 * inP})`}}><Content>{children}</Content></div>}
      <div style={{position: 'absolute', left: px, top: py, width: pw, height: ph, borderRadius: u * 2.2, background: 'rgba(14,17,26,.82)', border: '1px solid rgba(255,255,255,.16)', boxShadow: '0 24px 60px rgba(0,0,0,.5)',
        fontFamily: FONT, color: '#fff', opacity: inP, transform: `scale(${0.94 + 0.06 * inP})`, padding: `${u * 2.4}px ${pw * 0.06}px`, boxSizing: 'border-box'}}>
        <div style={{fontSize: u * 2.6, fontWeight: 800, letterSpacing: u * 0.5, color: '#9fb4ff'}}>{title}</div>
        <div style={{position: 'absolute', left: pw * 0.06, right: pw * 0.06, bottom: u * 5.5, height: chartH, display: 'flex', alignItems: 'flex-end', gap}}>
          {data.map((d, i) => {
            const g = prog(t, start + i * stagger, start + i * stagger + dur, ease.out);
            const isTop = i === top;
            const pop = isTop ? prog(t, popAt, popAt + 0.5, ease.back) : 0;
            const bounce = isTop ? 1 + Math.sin(pop * Math.PI) * 0.12 : 1;
            return (
              <div key={i} style={{width: bw, position: 'relative', height: (d.value / max) * chartH * g, borderRadius: `${u * 0.8}px ${u * 0.8}px 0 0`, background: isTop && pop > 0 ? 'linear-gradient(#ffd23f,#ff9f1c)' : 'linear-gradient(#7aa2ff,#4a6fe0)',
                transform: `scaleX(${isTop ? 1 + (bounce - 1) * 0.6 : 1}) scaleY(${bounce})`, transformOrigin: '50% 100%', boxShadow: isTop && pop > 0 ? `0 0 ${u * 5 * pop}px rgba(255,190,50,.8)` : 'none'}}>
                <div style={{position: 'absolute', left: -u * 2, right: -u * 2, top: -u * 4.4, textAlign: 'center', fontSize: u * 3.2, fontWeight: 800, fontVariantNumeric: 'tabular-nums', opacity: g > 0.02 ? 1 : 0}}>
                  {format(d.value * g)}{unit}
                </div>
                <div style={{position: 'absolute', left: -u * 2, right: -u * 2, top: '100%', marginTop: u * 1, textAlign: 'center', fontSize: u * 2.4, color: '#aab3cf', fontWeight: 600}}>{d.label}</div>
                {isTop && pop > 0 && <div style={{position: 'absolute', left: '50%', top: -u * 9.5, transform: `translateX(-50%) scale(${pop})`, background: '#ffd23f', color: '#111', fontWeight: 900, fontSize: u * 2.2, padding: `${u * 0.4}px ${u * 1.2}px`, borderRadius: 99, whiteSpace: 'nowrap'}}>TOP ★</div>}
              </div>
            );
          })}
        </div>
        <div style={{position: 'absolute', left: pw * 0.06, right: pw * 0.06, bottom: u * 5.5, height: 2, background: 'rgba(255,255,255,.25)'}} />
      </div>
    </AbsoluteFill>
  );
};
