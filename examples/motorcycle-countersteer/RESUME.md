# Motorcycle Short: "Turn right to go left" (countersteering) — resume

**Status:** built, two bug-check agent passes on the stills, rendered on a home PC GPU in about 4 minutes. Nothing uploaded.

**Setting / story:** desert canyon road at sunset (new setting); physics-paradox story. Real-time pass through a left bend, rewind, slow-motion replay of countersteering (push left grip → wheel right → tyres run right → bike falls left → steer into the lean → carve), why the lean holds, lean vs speed chart (36° at 60 mph, R = 100 m).

**Files:** `src/path.js` (bend, clothoid entry/exit, bike line with the countersteer step, lean/steer profiles), `src/moto.js` (procedural sport bike + rider, raked steering axis, 2-bone arm IK to the grips), `src/world.js` (mesas, road ribbon with lines, rail, chevrons, scrub, sunset sky + PMREM, tyre track), `src/story.js` (shots, real/rewind/slow-mo distance per frame), `src/hud.js` (telemetry strip, labels, coin inset, chart), `audio/sound.py` (inline-4 synth, wind, CC0 library SFX).

**Lessons:**
- Use `logarithmicDepthBuffer` for big outdoor scenes: the road 3 cm above the ground vanished at 15–30 m under swangle.
- Ribbon index order decides the normal; lit-from-below roads look black.
- Arm IK must update the whole chain (`root.updateMatrixWorld`) first, or it solves against last frame's pose.
- 9:16 frames are narrow: sideways arrows >0.5 m at 5 m distance go off-screen and `arrow()` silently skips them.
- A shadow box that follows the bike clips long sunset shadows into hard rectangles: make the box big or turn off shadows on far casters.
- Keep code edits off comment lines: one edit swallowed a `const` into a comment and blanked every HUD frame (the bug-check agent caught it).
