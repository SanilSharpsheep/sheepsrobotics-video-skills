---
name: video-qa-checklist
description: "Use before sending or rendering any generated video: stills-first checking, contact sheets, a fresh reviewer agent hunting for small bugs, an intersection check for 3D scenes, and a final-file check (size, loudness, black/frozen frames)."
---

# Video QA checklist

Generated videos fail in small, embarrassing ways: an arm missing for 4 frames, a label pointing at the wrong part, a prop floating 2 cm above a table, a black frame at a cut. This is the order that catches them before the viewer does.

## 1. Stills first, always
Order: one still → a still for every shot → a 5 s motion test of the hardest shot (only if something is new) → full preview → final render. Never skip ahead.
- Render stills at half scale at the beat times (when each subject is named). Tile them into a contact sheet and look at every one yourself.
- Look for: objects hiding a face, name or label; characters cropped at the frame edge; props behind heads; poles or lamps crossing the subject; anything passing through the lens; black polygons or empty openings; the camera inside a wall; floating or intersecting objects; z-fighting stripes (two faces at the same height); a wrong fact, date or spelling on screen.
- Fix by moving objects out of the line of sight, not by patching pixels. Re-render and look again.

## 2. Reviewer agent (fresh eyes)
After the stills look clean to you, have a separate agent that has not seen the work review a fresh, complete set of stills rendered from the current code. Ask it for a numbered bug list with frame numbers:
- intersections and floating parts; hands or feet off the controls they should touch
- wrong arrow directions; arrows partly off-screen
- labels pointing at the wrong thing, overlapping each other, or covering faces
- HUD frames that went blank (a code error kills the whole overlay)
- anything that reads wrong at phone size
Fix everything, re-render the stills, run it again until it answers READY. For a new look, also ask it to score colour, lighting, ink, textures, characters, depth and composition out of 10 against a reference sheet.

## 3. 3D intersection check (automatic)
For 3D scenes with characters, add a `Check` composition (see `kits/story-3d-kit/src/Check.jsx`): it steps through every frame with the real cameras and poses, samples each character's silhouette in world space and tests it against the boxes of nearby solid meshes. The result must be empty. ~30 s for 1,600 frames.

## 4. Motion check on the preview
- Contact sheet of every 3rd frame:
  `ffmpeg -i preview.mp4 -vf "select='not(mod(n,3))',scale=120:213,tile=10x6" -fps_mode vfr r_%02d.jpg`
  (without `-fps_mode vfr` ffmpeg repeats the first sheet).
- Look for what stills miss: arms present and connected, hands on held props, props still there through each crossfade, nobody half out of frame, no 12+ frame freezes, no 3-frame camera snaps.

## 5. Final file check
- `ffprobe`: 1080x1920, expected fps and duration, audio stream present.
- Loudness: `ffmpeg -i final.mp4 -af ebur128=peak=true -f null -` → about -14 LUFS, true peak ≤ -1 dBTP, voice on top everywhere.
- No unplanned black, white, frozen or single-frame "pop" frames (the MIT `short_qa.py` in github.com/mromidev/claude-animated-shorts does all of this plus per-shot colour and a 2 s contact sheet).
- Re-check facts on screen against the fact map.

## 6. Report honestly
Write `mistakes_round_N.md` (timestamp, shot, problem, severity), fix high severity first, one shot at a time, re-render only changed shots. When handing over, say exactly what was checked (stills vs the full video) and list the weak spots that remain.

## Windows render gotchas
- Every `npm` / `npx` line in a .bat needs `call`, or the .bat stops after the first one.
- Set `TEMP` and `TMP` to a `tmp` folder next to the project: Remotion copies `public/` into a temp bundle on every render and never deletes it.
- Windows paths inside JS strings: forward slashes only.
- Remotion writes a silent audio track; when muxing, map video from the render and audio from the mix explicitly (`-map 0:v:0 -map 1:a:0`).
