---
name: mechanism-explainer-3d
description: "Use for a 3D 'how it works' Short about a machine or physics effect (engines, rotors, gearboxes, countersteering, sensors): real-looking procedural models in three.js + Remotion, slow-motion replays, HUD readouts and labels, no characters needed."
---

# 3D mechanism explainer Shorts

Two full working examples ship with this repo: `examples/motorcycle-countersteer/` (desert canyon at sunset, real-time pass, rewind, slow-motion replay, lean-vs-speed chart) and `examples/helicopter-swashplate/` (night storm rescue, bullet-time explanation of collective / cyclic / tail rotor). Copy the closer one and replace the world, the machine and the story.

Script, voice, sound and export: use the **shorts-script-and-sound** skill. Checking: **video-qa-checklist**.

## Project layout
- `src/story.js`: shots and cuts from `sentence_times.json`, a time-speed factor per shot (real time, rewind, slow motion), accumulated simulation time, camera keys in world / machine / machine-position frames.
- `src/<machine>.js`: the procedural model plus an `update(state)` that drives every connected part from one value (gear ratio → lever angle → shaft travel) so contacts never drift.
- `src/world.js`: sky + PMREM environment, ground, set dressing, weather.
- `src/hud.js`: telemetry strip (speed, steering, lean…), labels, arrows, 3D arcs, inset charts.
- `audio/sound.py`: synthesized machine beds (engine harmonics per RPM, rotor slaps per blade pass) + CC0 library SFX + original score.
- `render.bat` renders on the user's GPU (`--gl=angle`); `stills.sh` renders half-scale stills and a contact sheet.

## Story shape that works
1. Real-time hook: the surprising thing happens at full speed ("turn right to go left").
2. Rewind (time runs backwards, a whoosh, a VHS-style scrub).
3. Slow-motion or bullet-time replay, one control or force per sentence, each with a label that appears on its word.
4. Why it holds / the payoff number (a small chart built from the scene's real values).
5. Back to real time for the ending, often with a weather or light change (lightning flash, sunset).

## Rules learned on real builds
- Use `logarithmicDepthBuffer: true` for big outdoor scenes: a road 3 cm above the ground vanishes at 15-30 m without it.
- Ribbon geometry: index order decides the normal. A road lit from below renders black.
- IK: call `root.updateMatrixWorld(true)` before solving, or the arms solve against last frame's pose.
- 9:16 frames are narrow. Sideways arrows longer than ~0.5 m at 5 m distance go off-screen; check every arrow is fully inside.
- Label anchors sit on static parts (the rotor head frame), never on spinning parts.
- HUD panels need ~0.93 opacity or moving parts show through.
- Rotor blur discs must be light and faint; dark discs read as smudges.
- The sky dome's below-horizon colour must equal the fog colour, or the horizon shows a seam.
- A shadow camera that follows the subject clips long sunset shadows into hard rectangles: make the box big or turn off shadows on far casters.
- Thin things (cables, hoist lines) need ≥ 7 cm thickness to read on a phone.
- Wide shots of a machine over a vehicle or ship: show the whole hull or none of it; a part poking out of a wave looks like it floats.
- Keep code edits off comment lines: one edit that swallowed a `const` into a comment blanked every HUD frame. A bug-check pass on fresh stills catches this.
- Emissive colours above ~1.2 turn arrows into bloom blobs.
- Never zoom in too much: push ≤ 10% per shot, one shot-size step at most.

## Realism checklist for the machine
- Build from parts, not boxes: bevels, fillets, bolt heads, panel gaps, hoses with sag.
- One material per part; PBR with a sky PMREM so metal reflects the scene.
- Correct mechanics: raked steering axis, real gear ratios, blade pitch that matches the control state. Check one number against a source.
- Motion blur and speed cues come from the world (road dashes, rain streak length tied to time speed, spray), not from shaking the camera.
