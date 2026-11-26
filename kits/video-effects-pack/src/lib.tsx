import React, {createContext, useContext} from 'react';
import {OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig, interpolate, Easing} from 'remotion';

export const ease = {
  out: Easing.bezier(0.16, 1, 0.3, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  back: Easing.bezier(0.34, 1.56, 0.64, 1),
  linear: (x: number) => x,
};

// Stack gives each layer its own clock: effect time 0 = the layer's "from".
const Offset = createContext(0);
export const LayerOffset = Offset.Provider;

export const useGlobalT = () => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  return f / fps;
};
export const useT = () => useGlobalT() - useContext(Offset);

/** w, h in px; u = 1% of the short side (use for sizes so effects work in any aspect). */
export const useU = () => {
  const {width, height} = useVideoConfig();
  return {w: width, h: height, u: Math.min(width, height) / 100, landscape: width >= height};
};

export const prog = (t: number, a: number, b: number, e: (x: number) => number = ease.out) =>
  interpolate(t, [a, b], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: e});

export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

export const FONT = 'Helvetica, Arial, "Liberation Sans", "Segoe UI", sans-serif';
export const SERIF = 'Georgia, "Times New Roman", "Liberation Serif", serif';

export const DEFAULT_SRC = 'clip.mp4';

export const rand = (seed: number) => {
  let s = (seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
};

export const Clip: React.FC<{
  src?: string;
  startFrom?: number;
  fit?: 'cover' | 'contain';
  style?: React.CSSProperties;
  muted?: boolean;
}> = ({src = DEFAULT_SRC, startFrom = 0, fit = 'cover', style, muted = true}) => {
  const url = /^(https?:|data:|blob:)/.test(src) ? src : staticFile(src);
  return (
    <OffthreadVideo
      src={url}
      startFrom={startFrom}
      muted={muted}
      style={{width: '100%', height: '100%', objectFit: fit, display: 'block', ...style}}
    />
  );
};

/** The shot an effect works on: whatever you pass as children, or your clip. */
export const Content: React.FC<{children?: React.ReactNode}> = ({children}) => <>{children ?? <Clip />}</>;

export type EffectProps = {children?: React.ReactNode};

export const fill: React.CSSProperties = {position: 'absolute', left: 0, top: 0, width: '100%', height: '100%'};
