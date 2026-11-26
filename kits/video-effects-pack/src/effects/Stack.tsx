import React from 'react';
import {Content, LayerOffset, useGlobalT} from '../lib';
import {Orbit} from './Orbit';
import {CouchWall} from './CouchWall';
import {UIWorld} from './UIWorld';
import {FrameBreak} from './FrameBreak';
import {DigitalZoom} from './DigitalZoom';
import {PhoneMockup} from './PhoneMockup';
import {Checklist} from './Checklist';
import {HeadlineWall} from './HeadlineWall';
import {ZoomThrough} from './ZoomThrough';
import {ChartGrow} from './ChartGrow';
import {Fallback} from './Fallback';
import {GreenScreen} from './GreenScreen';
import {PaperCut} from './PaperCut';
import {DoodleBoil} from './DoodleBoil';
import {Vertigo} from './Vertigo';
import {CoverStory} from './CoverStory';
import {GlassType} from './GlassType';

export const effects = {
  Orbit, CouchWall, UIWorld, FrameBreak, DigitalZoom, PhoneMockup, Checklist, HeadlineWall, ZoomThrough,
  ChartGrow, Fallback, GreenScreen, PaperCut, DoodleBoil, Vertigo, CoverStory, GlassType,
} as const;
export type EffectName = keyof typeof effects;

export type StackLayer = {
  effect: EffectName;
  props?: Record<string, any>;
  /** seconds on the timeline when this effect switches on (effect's own clock starts here) */
  from?: number;
  /** seconds when it switches off again (default: never) */
  to?: number;
};

const Gate: React.FC<{layer: StackLayer; children: React.ReactNode}> = ({layer, children}) => {
  const t = useGlobalT();
  const from = layer.from ?? 0, to = layer.to ?? Infinity;
  if (t < from || t >= to) return <>{children}</>;
  const E = effects[layer.effect] as React.FC<any>;
  return (
    <LayerOffset value={from}>
      <E {...layer.props}>{children}</E>
    </LayerOffset>
  );
};

/**
 * Stack several effects on one shot. Layers apply in order: the first is innermost (closest to your clip),
 * each later one wraps the result. Each layer can be time-boxed with from/to.
 *
 *   <Stack layers={[
 *     {effect: 'Vertigo', from: 0, to: 3},
 *     {effect: 'DoodleBoil', from: 1},
 *     {effect: 'GlassType', from: 2, props: {text: 'This is the point'}},
 *   ]} />
 */
export const Stack: React.FC<{layers: StackLayer[]; children?: React.ReactNode}> = ({layers, children}) => {
  let node: React.ReactNode = <Content>{children}</Content>;
  layers.forEach((layer, i) => {
    const inner = node;
    node = <Gate key={i} layer={layer}>{inner}</Gate>;
  });
  return <>{node}</>;
};
