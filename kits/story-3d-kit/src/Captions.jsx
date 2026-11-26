// Burned-in word captions (house style exception requested by the user): white bold words with an ink outline, the
// spoken word in yellow. Placed per shot (shot.cap = vertical position as a fraction of the frame) so they stay clear
// of the bit; always inside the Shorts safe zone (top 288 px, bottom 672 px, right 192 px of a 1080x1920 frame clear).
import React from 'react';
import { LINE, SHOTS } from './story.js';

function chunks() {
  const out = [];
  for (const L of LINE) {
    const words = L.text.split(' '), total = L.text.length; let pos = 0; const W = [];
    for (const w of words) { const i = L.text.indexOf(w, pos); W.push({ w, f: L.f0 + (L.f1 - L.f0) * (i / total) }); pos = i + w.length; }
    // groups of up to 4 words, break after commas / periods
    let g = [];
    W.forEach((x, k) => { g.push(x); const end = /[,.!?]$/.test(x.w) || g.length === 4 || k === W.length - 1; if (end) { out.push({ words: g, f0: g[0].f - 2, f1: k + 1 < W.length ? W[k + 1].f - 2 : L.f1 + 6 }); g = []; } });
  }
  return out;
}
const CH = chunks();

export const Captions = ({ frame, width, height }) => {
  const c = CH.find((x) => frame >= x.f0 && frame < x.f1);
  if (!c) return null;
  let si = 0; while (si + 1 < SHOTS.length && frame >= SHOTS[si + 1].f0) si++;
  const y = SHOTS[si].cap ?? 0.6;
  const fs = width * 0.064, safeL = width * 48 / 1080, safeR = width * 192 / 1080;
  const pop = Math.min(1, (frame - c.f0) / 4);
  return (
    <div style={{ position: 'absolute', left: safeL, right: safeR, top: height * y, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: `0 ${fs * 0.28}px`,
      transform: `translateY(-50%) scale(${0.92 + 0.08 * pop})`, opacity: pop }}>
      {c.words.map((x, i) => {
        const on = frame >= x.f - 1 && (i + 1 >= c.words.length || frame < c.words[i + 1].f - 1);
        return (
          <span key={i} style={{ fontFamily: "'Arial Black', 'Arial', 'DejaVu Sans', sans-serif", fontWeight: 900, fontSize: fs, lineHeight: 1.15, letterSpacing: fs * 0.01,
            color: on ? '#f2c94c' : '#ffffff', WebkitTextStroke: `${fs * 0.11}px #351f22`, paintOrder: 'stroke fill',
            textShadow: `0 ${fs * 0.06}px 0 #351f22`, transform: on ? 'translateY(-4%) scale(1.06)' : 'none', display: 'inline-block' }}>{x.w.toUpperCase()}</span>
        );
      })}
    </div>
  );
};
