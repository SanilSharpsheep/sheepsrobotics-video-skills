import React, { useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig, getInputProps } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildWorld, updateWorld, applyLight } from './world.js';
import { camerasAt, cameraFor } from './story.js';
import { LensBlurPass, lensTarget, lensFor } from './lensblur.js';
import { addForeground } from './foreground.js';
import { InkPass } from './ink.js';
import { GradeShader, gradeForShot, blendGrade, applyGrade, BLOOM } from './grade.js';
import { enableShadows } from './shadows.js';
import { camGlideOrOld, kickAt } from './camfx.js';
import { Captions } from './Captions.jsx';
// Burned-in captions are off by default (many creators add them in their editor). Set to true to render them.
const SHOW_CAPTIONS = false;


// renders camera A (and camera B for crossfades) with per-shot fog
class DualRenderPass extends Pass {
  constructor(scene, camA, camB, w, h) {
    super(); this.scene = scene; this.camA = camA; this.camB = camB; this.needsSwap = false; this.clear = true;
    this.rtB = lensTarget(w, h, { samples: 4 }); this.state = { fogA: null, fogB: null, mix: 0, locA: null, locB: null }; this.applyLoc = () => {};
  }
  setSize(w, h) { this.rtB.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer) {
    const s = this.scene;
    if (this.state.mix > 0) { s.fog = this.state.fogB || null; this.applyLoc(this.state.locB); renderer.setRenderTarget(this.rtB); renderer.clear(); renderer.shadowMap.needsUpdate = true; renderer.render(s, this.camB); }
    s.fog = this.state.fogA || null; this.applyLoc(this.state.locA);
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer); renderer.clear(); renderer.shadowMap.needsUpdate = true; renderer.render(s, this.camA);
  }
}
class MixPass extends Pass {
  constructor(dual) { super(); this.dual = dual;
    this.mat = new THREE.ShaderMaterial({ uniforms: { tA: { value: null }, tB: { value: null }, mixv: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0);} ',
      fragmentShader: 'uniform sampler2D tA; uniform sampler2D tB; uniform float mixv; varying vec2 vUv; void main(){ gl_FragColor = mix(texture2D(tA,vUv), texture2D(tB,vUv), mixv);} ' });
    this.fsq = new FullScreenQuad(this.mat); }
  render(renderer, writeBuffer, readBuffer) {
    this.mat.uniforms.tA.value = readBuffer.texture; this.mat.uniforms.tB.value = this.lens?.texB || this.dual.rtB.texture; this.mat.uniforms.mixv.value = this.dual.state.mix;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.fsq.render(renderer); }
}

function Scene({ frame, scale }) {
  const { gl, camera, size, set } = useThree();
  const world = useMemo(() => addForeground(buildWorld()), []);
  const camB = useMemo(() => new THREE.PerspectiveCamera(70, size.width / size.height, 0.008, 150), [size]);
  useLayoutEffect(() => { set({ scene: world.scene }); }, [world, set]);
  const post = useMemo(() => {
    gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.35; enableShadows(gl);
    camera.near = 0.008; camera.far = 150; camera.updateProjectionMatrix();
    const c = new EffectComposer(gl, lensTarget(size.width * gl.getPixelRatio(), size.height * gl.getPixelRatio())); c.setSize(size.width, size.height);
    const dual = new DualRenderPass(world.scene, camera, camB, size.width, size.height); dual.applyLoc = (l) => applyLight(world, l); c.addPass(dual);
    // order: scene (A + B) -> ink (A + B) -> lens blur (A + B) -> mix -> bloom -> output -> grade
    const ink = new InkPass(world.scene, camera); camB.layers.enable(3); camB.layers.enable(4); ink.setSize(size.width, size.height);
    ink.extra = () => (dual.state.mix > 0 ? [{ target: dual.rtB, camera: camB, fog: dual.state.fogB }] : []); c.addPass(ink);
    const lens = new LensBlurPass({ maxCoC: 24, nearScale: 1.2 }); lens.srcB = dual.rtB; c.addPass(lens);
    const mix = new MixPass(dual); mix.lens = lens; c.addPass(mix);
    c.addPass(new UnrealBloomPass(new THREE.Vector2(size.width, size.height), BLOOM.strength, BLOOM.radius, BLOOM.threshold));
    c.addPass(new OutputPass());
    const grade = new ShaderPass(GradeShader); c.addPass(grade);
    return { c, dual, ink, lens, mix, grade };
  }, [gl, camera, camB, size, world]);
  useLayoutEffect(() => {
    const st = camerasAt(frame);
    const a = camGlideOrOld(st.A, frame);
    const kk = kickAt(st.A, frame, a);
    camera.position.copy(a.pos).add(kk.d); camera.lookAt(a.look.clone().add(kk.d)); camera.rotateZ(a.roll + kk.roll); camera.updateMatrixWorld();
    let b = null;
    if (st.B) { b = camGlideOrOld(st.B, frame); camB.position.copy(b.pos); camB.lookAt(b.look); camB.rotateZ(b.roll); camB.updateMatrixWorld(); }
    post.dual.state = { fogA: st.A.fog, fogB: st.B ? st.B.fog : null, mix: st.B ? st.mix : 0, locA: st.A.loc, locB: st.B ? st.B.loc : null };
    post.mix.enabled = !!st.B && st.mix > 0;
    updateWorld(world, frame, camera, st.A.loc, st.B && st.mix > 0 ? camB : null);
    post.lens.a = lensFor(st.A, frame, camera, a.look, world);
    post.lens.b = st.B && st.mix > 0 ? lensFor(st.B, frame, camB, b.look, world) : null;
    const heat = world.atomDome ? world.atomDome.material.uniforms.heat.value / 0.85 : 0;
    const gp = blendGrade(gradeForShot(st.A, heat), st.B ? gradeForShot(st.B, heat) : null, st.B ? st.mix : 0);
    applyGrade(post.grade, gp, size.width, size.height);
    post.grade.uniforms.flash.value = st.flash;
    gl.toneMappingExposure = 1.35 * (st.A.exp || 1) * (gp.exp || 1);
  }, [frame, camera, camB, world, post, gl, size]);
  useFrame(() => { post.c.render(); }, 1);
  return null;
}

export const Video = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const { audio } = getInputProps();
  return (
    <AbsoluteFill style={{ backgroundColor: '#0b1030' }}>
      <ThreeCanvas width={width} height={height} camera={{ fov: 70, near: 0.008, far: 150, position: [0, 1, 4] }} gl={{ antialias: true, preserveDrawingBuffer: true }}>
        <Scene frame={frame} />
      </ThreeCanvas>
      {SHOW_CAPTIONS ? <Captions frame={frame} width={width} height={height} /> : null}
      {audio ? <Audio src={staticFile('voiceover.wav')} /> : null}
    </AbsoluteFill>
  );
};
