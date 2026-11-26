import React from 'react';
import { Composition } from 'remotion';
import { Video } from './Video.jsx';
import { DURATION } from './story.js';
export const Root = () => (<Composition id="Moto" component={Video} durationInFrames={DURATION} fps={30} width={720} height={1280} />);
