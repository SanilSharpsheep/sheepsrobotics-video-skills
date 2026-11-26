import React from 'react';
import {Audio, Composition, staticFile} from 'remotion';
import {AbsoluteFill} from 'remotion';
import {effects, Stack, EffectName} from './effects';
import {Clip} from './lib';

export type DemoProps = {width: number; height: number; seconds: number; withAudio: boolean};
const defaults: DemoProps = {width: 1280, height: 720, seconds: 5, withAudio: true};
const FPS = 30;

// What each demo shows. Everything runs on public/clip.mp4 (Green Screen uses public/clip_green.mp4).
const demoProps: Record<EffectName, Record<string, any>> = {
  Orbit: {},
  CouchWall: {},
  UIWorld: {},
  FrameBreak: {subjectX: 0.8, subjectW: 0.26},
  DigitalZoom: {at: 1.4, focus: {x: 0.8, y: 0.5}, word: 'THIS ONE', scale: 2.3},
  PhoneMockup: {},
  Checklist: {side: 'left'},
  HeadlineWall: {},
  ZoomThrough: {nextSrc: 'clip.mp4', nextStart: 3, nextStyle: {filter: 'hue-rotate(150deg) saturate(1.3)'}, at: 1.8, dur: 1.4},
  ChartGrow: {},
  Fallback: {caption: 'A clean, plain shot'},
  GreenScreen: {src: 'clip_green.mp4'},
  PaperCut: {focus: {x: 0.5, y: 0.5}},
  DoodleBoil: {},
  Vertigo: {face: {x: 0.8, y: 0.62}, radius: 0.4},
  CoverStory: {},
  GlassType: {align: 'bottom'},
};

const Demo: React.FC<{name: EffectName} & DemoProps> = ({name, withAudio}) => {
  const E = effects[name] as React.FC<any>;
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <E {...demoProps[name]} />
      {withAudio && name !== 'GreenScreen' && <Audio src={staticFile('clip.mp4')} />}
    </AbsoluteFill>
  );
};

const StackDemo: React.FC<DemoProps> = ({withAudio}) => (
  <AbsoluteFill style={{background: '#000'}}>
    <Stack
      layers={[
        {effect: 'Vertigo', from: 0, to: 2.6, props: {face: {x: 0.8, y: 0.62}, radius: 0.4, dur: 2.2}},
        {effect: 'DigitalZoom', from: 2.6, to: 5, props: {at: 0.2, focus: {x: 0.8, y: 0.5}, word: 'STACKED', scale: 1.8}},
        {effect: 'DoodleBoil', from: 0.8},
        {effect: 'GlassType', from: 1.6, props: {text: 'Several effects, one shot', align: 'bottom'}},
      ]}
    />
    {withAudio && <Audio src={staticFile('clip.mp4')} />}
  </AbsoluteFill>
);

export const Root: React.FC = () => {
  const names = Object.keys(effects) as EffectName[];
  const meta = ({props}: {props: DemoProps}) => ({width: props.width, height: props.height, durationInFrames: Math.round(props.seconds * FPS)});
  return (
    <>
      {names.map((n) => (
        <Composition key={n} id={`Demo-${n}`} component={Demo as any} fps={FPS} width={defaults.width} height={defaults.height} durationInFrames={FPS * defaults.seconds}
          defaultProps={{name: n, ...defaults}} calculateMetadata={meta as any} />
      ))}
      <Composition id="Demo-Stack" component={StackDemo as any} fps={FPS} width={defaults.width} height={defaults.height} durationInFrames={FPS * defaults.seconds}
        defaultProps={defaults} calculateMetadata={meta as any} />
      <Composition id="Plain" component={(() => <Clip />) as any} fps={FPS} width={defaults.width} height={defaults.height} durationInFrames={FPS * defaults.seconds}
        defaultProps={defaults} calculateMetadata={meta as any} />
    </>
  );
};
