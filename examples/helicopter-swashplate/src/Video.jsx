import React, { useLayoutEffect, useMemo } from 'react';
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, getInputProps } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildWorld, updateWorld } from './world.js';
import { camAt, stateAt } from './story.js';
import { drawHUD } from './hud.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ';
const Clean = { uniforms: { tDiffuse: { value: null } }, vertexShader: VS,
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); if (!(c.r == c.r) || !(c.g == c.g) || !(c.b == c.b) || c.r > 1e4 || c.g > 1e4 || c.b > 1e4) c = vec4(0.0,0.0,0.0,1.0); gl_FragColor = vec4(clamp(c.rgb, 0.0, 40.0), 1.0); }' };
const Grade = { uniforms: { tDiffuse: { value: null }, tHud: { value: null }, vig: { value: 0.36 }, flash: { value: 0 } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D tHud; uniform float vig; uniform float flash; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv-0.5; d.x *= 0.75; c.rgb *= 1.0 - vig*smoothstep(0.25,0.78,length(d)*1.25);
      float l = dot(c.rgb, vec3(0.299,0.587,0.114)); c.rgb = mix(vec3(l), c.rgb, 1.06); c.rgb = mix(c.rgb, vec3(0.97,0.97,1.0), flash);
      vec4 h = texture2D(tHud, vUv); c.rgb = mix(c.rgb, h.rgb, h.a); gl_FragColor = c; }` };

function Scene({ frame }) {
  const { gl, camera, size, set } = useThree();
  const W = useMemo(() => buildWorld(gl), [gl]);
  useLayoutEffect(() => { set({ scene: W.scene }); }, [W, set]);
  const post = useMemo(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.25; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.localClippingEnabled = true;
    camera.near = 0.1; camera.far = 12000; camera.updateProjectionMatrix();
    const pw = size.width * gl.getPixelRatio(), ph = size.height * gl.getPixelRatio();
    const c = new EffectComposer(gl, new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: 4 })); c.setSize(size.width, size.height);
    c.addPass(new RenderPass(W.scene, camera)); c.addPass(new ShaderPass(Clean));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(size.width, size.height), 0.5, 0.6, 1.2)); c.addPass(new OutputPass());
    const hudC = document.createElement('canvas'); hudC.width = pw; hudC.height = ph; const hudT = new THREE.CanvasTexture(hudC); hudT.colorSpace = THREE.NoColorSpace;
    const grade = new ShaderPass(Grade); grade.uniforms.tHud.value = hudT; c.addPass(grade);
    return { c, grade, hudC, hudT };
  }, [gl, camera, size, W]);
  useLayoutEffect(() => {
    const st = stateAt(frame), A = camAt(frame);
    // camera frame
    const hp = new THREE.Vector3(st.heli.x, st.heli.y, st.heli.z);
    const Mc = A.fr === 'world' ? new THREE.Matrix4() : new THREE.Matrix4().compose(hp, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, A.fr === 'heli' ? st.heli.yaw : 0, 0)), new THREE.Vector3(1, 1, 1));
    camera.fov = A.fov; camera.aspect = size.width / size.height; camera.updateProjectionMatrix();
    camera.position.copy(A.pos).applyMatrix4(Mc); camera.position.y = Math.max(2.5, camera.position.y);
    camera.up.set(0, 1, 0); camera.lookAt(A.look.clone().applyMatrix4(Mc)); camera.updateMatrixWorld();
    updateWorld(W, frame, st, camera.position);
    post.grade.uniforms.flash.value = Math.max(st.white, 0.14 * st.flash);
    const g = post.hudC.getContext('2d'); const v = new THREE.Vector3();
    const toScr = (p) => { p = p.clone().project(camera); return { x: (p.x * 0.5 + 0.5) * post.hudC.width, y: (-p.y * 0.5 + 0.5) * post.hudC.height, vis: p.z < 1 && Math.abs(p.x) < 1.3 && Math.abs(p.y) < 1.3 }; };
    const proj = (n) => { const o = W.H.anchors[n]; if (!o) return { vis: false }; o.getWorldPosition(v); return toScr(v); };
    const projH = (x, y, z) => toScr(W.H.body.localToWorld(new THREE.Vector3(x, y, z)));
    drawHUD(g, frame, st, proj, projH, toScr); post.hudT.needsUpdate = true;
  }, [frame, camera, W, post, size]);
  useFrame(() => { post.c.render(); }, 1);
  return null;
}
export const Video = () => {
  const frame = useCurrentFrame(); const { audio } = getInputProps();
  return (<AbsoluteFill style={{ backgroundColor: '#000' }}>
    <ThreeCanvas width={720} height={1280} camera={{ fov: 40, near: 0.1, far: 12000, position: [0, 1, 30] }} gl={{ antialias: true, preserveDrawingBuffer: true }}>
      <Scene frame={frame} />
    </ThreeCanvas>
    {audio ? <Audio src={staticFile('voiceover.wav')} /> : null}
  </AbsoluteFill>);
};
