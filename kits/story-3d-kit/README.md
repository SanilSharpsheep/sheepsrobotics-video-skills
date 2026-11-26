# Story 3D kit (Remotion + three.js)

The engine behind the **animated-3d-story-video** skill: real 3D worlds built in code, 2D cartoon characters lit by the scene, ink outlines, lens blur, colour grade, a camera that glides onto each subject as it's named, and an automatic intersection check. The included story is an example (a robotics workshop explaining motor encoders); build a new world and story for each video.

## Quick start
```bash
npm install
python audio/estimate_times.py        # estimated timing, so stills work before the voice exists
bash stills.sh test 100 600           # half-scale stills + stills/test_sheet.jpg (Linux / cloud)
```
Voice-over (free, local Kokoro; see the shorts-script-and-sound skill):
```bash
python audio/tts.py                   # edit the L = [...] lines first
python audio/finish_voice.py          # -> public/voiceover.wav + src/sentence_times.json
```
Optional full mix with music and SFX: adapt `audio/sound.py` (it reads `events.json`, written from the story timing) and write the result to `public/voiceover.wav`.

Final render on Windows: double-click `render.bat` (GPU, `--gl=angle`, 720x1280 upscaled to 1080x1920). `preview.bat` makes a fast low-res preview, `test_render.bat` renders 30 frames.

## Files
| File | What it does |
|---|---|
| `src/story.js` | Lines, cuts from sentence times, shots, cameras, grade/lens per shot |
| `src/world.js` | The example world (sets, props, robot, CNC). Replace per video |
| `src/sets.js`, `props.js`, `props2.js`, `foreground.js` | Set dressing and reusable props |
| `src/char.js`, `cardshade.js` | 2D characters (bean heads, ink band, 4-tone faces) lit by the scene lights |
| `src/lights.js`, `shadows.js` | Per-location light rigs (window sun, pendants, shafts + dust), fitted soft shadows |
| `src/paint.js`, `shade.js`, `kit.js` | Painted canvas textures, toon/paint materials, helpers (`warpU` time warp, outlines) |
| `src/ink.js`, `lensblur.js`, `grade.js` | Post chain: screen-space ink → thin-lens blur → bloom → grade presets |
| `src/camfx.js` | Glide camera: moves land on words, push holds, roll, impact kicks |
| `src/Check.jsx` | Frame-by-frame character/mesh intersection check (`npx remotion still src/index.jsx Check check.png`) |
| `src/Captions.jsx` | Optional burned-in word captions (`SHOW_CAPTIONS` in `Video.jsx`, off by default) |
| `audio/tts.py`, `finish_voice.py`, `estimate_times.py`, `sound.py` | Voice, timing and mix |

Remotion is free for individuals and companies of up to 3 people; larger teams need a Remotion company licence.
