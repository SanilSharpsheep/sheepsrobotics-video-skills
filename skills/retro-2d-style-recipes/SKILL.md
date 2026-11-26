---
name: retro-2d-style-recipes
description: "Use when a Short should look like a period or print style: 70s cosmic comic page, 1950s modernist cartoon, technical-manual line art, silent-era tinted black-and-white film, or a painted top-down 'drone' look. Exact palettes, line weights and post-processing for each."
---

# Retro and print style recipes

Each recipe is a complete look you can build in code: pycairo (or canvas) for the 2D styles, three.js + a Python post pass for the silent-film style. Every recipe has been used for a finished 40-60 s Short. Script, voice and sound: **shorts-script-and-sound**. For ~66 more styles (watercolor, ukiyo-e, LiDAR survey…) see the **lemo-opuscar** skill.

General rules for all of them:
- Build one small style engine file (`style.py`) with the drawing helpers, then one file of timed shots. Render a single still per shot first, then the motion.
- Render at 2x and downsample for clean ink, or render native if the style wants rough edges.
- Lettering and labels belong to the style (a manual uses typewriter callouts, a comic uses balloons and captions).
- Original characters only. A request for a named character or franchise becomes an original parody.

## 1. 70s cosmic comic page
- Brush ink at 2x: tapered strokes with feathering, "energy crackle" (clusters of black dots and blobs) around power and explosions.
- CMYK flats with Ben-Day dots computed in **page space** at 45° (so the dots grow when the camera pushes in). Plates off-register by ~1 px.
- Newsprint paper #EEE2C2 with grain, browned edges, a gutter fold, warm lamp falloff; show a sliver of the desk outside the page.
- Panels as shots: hard cuts between panels, a slow push-in on the splash panel, a pan across a wide spread with motion blur, small insets for reactions.
- Fonts (free via npm @fontsource): Bangers for SFX lettering ("KRAKA-THOOM"), Comic Neue Bold for captions, Anton for titles.

## 2. 1950s modernist cartoon
- Uneven, broken ink #221C19 at ~2.7 px. Colour blocks offset ~3.6 px from the line art (deliberately misregistered).
- Flat two-tone facets (shadow = 85% of the base colour). Pale aqua / cream dominant, accents mustard #E3A92B, teal #2B8C86, orange-red #D4452B.
- Crayon grain ±5% with a few flecks. Angular, geometric people; stylised rooftops and machines.
- Hard cuts every 1-2 s, parallax drift on 2-3 layers. Anton lettering with per-letter jitter.
- Music: walking bass + vibraphone jazz suits it.

## 3. Technical-manual line art
- Paper #EFEADB with a faint grid. Ink #1B1A16 at ~1/700 of the frame width (~1.6 px at 1080).
- Shading by hatching only; ground by stippling. Tints: olive #6C6D42 and sand #D9C79C.
- Exploded views, callout leaders with numbers, tables, WARNING / CAUTION / NOTE boxes, "FIG. 3" labels, black chapter cards between sections.
- Typeface: Courier Prime (typewriter). Animate "on twos" (12 drawings per second at 30 fps) for a hand-made feel.
- Each "page" is a shot; pages slide or flip. Snare march or tick-tock percussion under it.

## 4. Silent-era film, tinted black and white (3D)
- Build the scene in three.js (headless Chrome), then grade every frame in Python:
  - Orthochromatic luminance: `L = 0.05R + 0.40G + 0.55B` (reds go dark, skies go pale), then a contrast S-curve.
  - Whites blended halfway to #FFCC80 (multiplier [1, .9, .75]) for an amber print.
  - **Hero colour:** give only the hero object coloured materials and everything else neutral grey; a saturation mask then keeps just the hero in colour (~70%). Great for "the only copper thing" or "the one plane that mattered".
  - Film damage: flicker ±5%, grain ±4%, 1-3 drifting scratches, dust specks, ±1 px gate weave, vignette, rounded corners, an iris open at the start and closed at the end.
- Captions as intertitle-style cards or burned in, Playfair Display 900 caps.
- 24 fps. Projector clatter under everything, a piano score (minor key resolving to major at the payoff), narration slightly band-limited for a period-radio sound.
- Signature shots: a camera "rigged" on the vehicle with the rig in frame, a camera on a crane hook, a point of view through a gunsight or porthole.
- Keep cameras outside geometry; use a big floor or table so a downward camera never sees the black void. Scan a contact sheet every 0.5 s before sending.

## 5. Painted, full colour, top-down "drone"
- 2D painted with cairo: soft brush shapes, grain, vignette and a soft bloom in a post step. (A low-poly 3D version of the same scene read as a cheap game; the painted 2D version read as a documentary.)
- Top-down shots measured in real metres, like a satellite flight: wall shadows that grow as water drops show depth, ships, cables, gates, boils of water, tree crowns, buoys, tugs. Dawn, day and gold palettes.
- Mix with painted side shots: low-angle hero shot, close-up of the moving part, a cutaway of the hidden mechanism (valves, tunnels), a tilt-down from one level to another, a sunset silhouette.
- Pad + pulse music, real ambience (birds, water rush, horns).

## Pipeline for the 2D recipes
- `style.py` (drawing helpers + post), `shots.py` (a SHOTS list: start, end, draw function, camera move), `render.py` (renders frames in 2 parallel halves and pipes them to ffmpeg), `audio.py`, `voice/tts.py`.
- Typical speed: about 1 minute (line art) to 5 minutes (painted) for a 60 s Short on a laptop CPU.
- Contact sheet every 0.5-1 s before sending; check spelling of every on-screen word and every date.
