import React from 'react';
import { Composition } from 'remotion';
import { Video } from './Video.jsx';
import { DURATION } from './story.js';
import { Check } from './Check.jsx';
import { Debug } from './Debug.jsx';
export const Root = () => (
  <>
  <Composition id="Check" component={Check} durationInFrames={1} fps={30} width={720} height={1280} />
  <Composition id="Debug" component={Debug} durationInFrames={1} fps={30} width={720} height={1280} />
  <Composition id="Encoder" component={Video} durationInFrames={DURATION} fps={30} width={720} height={1280} />
  </>
);
