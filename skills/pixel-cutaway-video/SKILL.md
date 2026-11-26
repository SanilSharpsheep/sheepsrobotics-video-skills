---
name: "pixel-cutaway-video"
description: "Use when making 8-bit / pixel-art style videos, especially pixel-styled 3D mechanical cutaway Shorts with arcade title plaques, or when replicating such a reel with rea-video."
---

# Pixel cutaway video (8-bit engineering Shorts)

The look: dimensional mechanisms with stepped pixel edges, translucent housings over solid moving parts, and flat arcade UI (cream plaques, speed counters) on top. Sources: style analysis of popular pixel-cutaway reels, plus the 3D→pixel lessons from github.com/fabriciof807/pixel-art-skills (MIT, after Mekai Games' "How to Transform a 3D Model Into Pixel Art").

## 0. Replicating a reference reel
If the user gives a reference video, run the **rea-video** skill on it first (`decompose --lang en`, then visual review and merge). Take the cut points, shot list, rhythm (`video/rhythm.md`), packaging (plaques, counters, label timing) and audio (chiptune BPM, SFX on events) from it. Then build an **original** version with this skill: same techniques, our own mechanism, palette tweaks, title wording and music. Never copy the creator's artwork, characters or exact title design.

## 1. Style bible (lock before animating)
| Element | Rule |
|---|---|
| Background | Deep navy / plum, subdued so moving parts pop |
| Palette by function | cream labels · coral/red accents and levers · gold gears · lavender/blue metal · teal circuit boards · orange fire / blue water when relevant. Fix ~16–26 colours per video and snap everything to them |
| Light | One broad key from the **upper left**, same in every shot. Top faces pale, side faces cool slate/purple, contact areas near-black |
| Shading | Toon, **3 bands per material** (shadow, mid, highlight). Shadows lean cool, highlights warm. No AO, bloom, soft light or anti-aliasing on the final render |
| Shadows | Dark contact shadows under gears, inside housings, where parts overlap; ground shadow under big objects |
| Highlights | Metal: thin bright edges. Plastic: broad patches. Glow only on the active component |
| Pixel texture | One pixel scale for the whole video. Stair-step contours; ordered/Bayer dithering only at shading transitions, never all-over noise |
| Transparency | Housing ghosted with a thin pale contour; internals opaque |
| Outlines | 1 px dark outline on the object; thin contour lines where two parts overlap (use a part-ID pass) |
| Typography | Cream plaques, red/gold border, dark offset shadow, heavy uppercase pixel lettering. Reusable components: title plaque, callout, speed counter |

Write the chosen palette hexes, pixel grid and light direction into the video's art notes and never change them per shot.

## 2. Format and pipeline
- **Pixel grid:** render at **270×480**, upscale 4× nearest-neighbour to **1080×1920**. Every element, overlays included, must sit on that grid. Draw UI at 270×480 and scale it, or use `image-rendering: pixelated` with integer positions.
- **Route A (default, fits the house pipeline): Remotion + three.js.** Build mechanisms procedurally as separate meshes, one material per part. Use an orthographic camera (or a long lens) and `MeshToonMaterial` with a 3-step gradient map, then render to a 270×480 target with no antialiasing. Add a post-pass that does palette snap → Bayer dither at band edges → outline/contour from a part-ID buffer. Then integer-upscale. Send a preview MP4 first; the user runs `render.bat` on their PC for full quality.
- **Route B (only when the user asks for Blender): Blender via the existing MCP link.** Use the `pixel-art-style` / `retro-8bit-style` skills from the Blender skills pack (github.com/arjun988/blender-skills, MIT; see the **blender-video-shots** skill). Lucas Roedel's free Pixel Art Rendering addon (Eevee, Bayer dither, multiple lights; lucasroedel.gumroad.com/l/pixel_art, updated for Blender 5.0) is the quickest look; test a short shot first because results vary by version. Use an orthographic camera tilted ~30° for an isometric read (26.57° gives exact 2:1 diagonals); test both. **Rotate or animate the model, not the camera, when pixel stability matters.** A moving camera makes pixels swim, so prefer fixed or slow, whole-pixel camera moves.
- **Simple diagrams / effects:** use the **pixelbolt-pixel-art** skill for sparks, smoke, steam, fire and small icons, exported with `sequence … --fps 30` as PNGs with alpha and composited in Remotion.
- **Overlays and edit:** Remotion (see the **remotion-official** skill). Titles and speed counters are anchored to the screen; labels point at parts.
- **Cleanup order (scripted over every frame, identical treatment):** palette snap → remove isolated stray pixels → part contours from the ID mask → 1 px outer outline → floor/contact shadow. Never hand-fix one frame. Fix the model or shader and re-render.

## 3. Shot design
- Start wide on the whole object, push into the mechanism, then pull back out to reconnect it to the whole. Pans follow assemblies horizontally.
- **One explanatory idea per shot.** Don't stack headline + counter + 4 labels + motion at once; give explanations slightly more time than the reference reels do.
- Animate mechanically connected parts together from one driver value (gear ratio → lever angle → shaft travel) so contacts never drift.
- Pulse highlights to guide the eye as a counter rises.

## 4. Build order
1. **Pilot first:** a 10 s shot with one gear driving one lever inside a translucent housing.
2. **Lock one still style frame** covering palette, light, shadows, outline thickness and title plaque. Send it to the user for approval.
3. Animate the mechanism, then choreograph camera and labels around the explanation.
4. Add Remotion overlays: one question, a few short labels, a clearly explained speed indicator.
5. Chiptune bed + SFX on events (gear clicks, counter ticks, plaque pops). Use original or licensed music only.
6. Review, then expand to the full Short.

## 5. Review checklist (stills and playback)
- Silhouette readable at 270×480 with flat fill; each part distinguishable.
- No flickering edges or swimming pixels between frames; dithering pattern stays put (screen-space Bayer can crawl on moving objects, so check).
- Shadows don't drift relative to contacts; gear teeth mesh.
- No colours outside the palette (count unique colours per frame).
- Labels don't overlap moving parts or each other; text is on the pixel grid.
- Light direction and palette unchanged across shots.
If something reads wrong, fix the model/shader and re-render rather than patching frames in 2D.

## Preset 2: "glossy pixel" (full-frame dither over a PBR render)
A second look, measured on a popular car-engine reel. Use it when the subject is glossy (cars, phones, chrome) instead of the toon default above.
| | Default (toon pixel) | Glossy pixel |
|---|---|---|
| Grid | 270x480, nearest-neighbour 4x | 360x640, nearest-neighbour 3x |
| Shading | Toon, 3 bands, 1 px outline | PBR: `MeshPhysicalMaterial` clearcoat 1, clearcoatRoughness .08, roughness .35, metalness .3; no ink outline, only 1 px dark panel gaps |
| Dither | Only at band edges | Full-frame Bayer 4x4 at 8 levels per channel, last in the chain: `c = floor(c*7 + bayer(p)/16)/7` |
| Light | Upper-left key | Sunset environment (PMREM of a canvas equirect: top #b8a8c8, horizon #f08a40, ground #3a3036), warm back key #ffcf96, peach rim |
- Bloom before the pixel pass; no lens blur. Snap the camera to whole low-res pixels so pixels don't swim.
- Speed without moving the camera: lock on the subject, spin the wheels, scroll road dashes and foreground cables past.
- Cutaway section: orthographic camera, charcoal backdrop (#141519) with a soft radial patch behind the subject, heavy vignette. Pipes as `TubeGeometry` on CatmullRom curves with a halftone and chevron texture scrolling along the UVs (exhaust orange #e07a2a, intake blue #8ec8e8), section cuts via clipping planes with flat #c8ccd4 caps. "Focus by light": dim everything except the active part.
- Rhythm: a ~0.5 s eased move, then a ~1.2 s hold, one idea per hold. Transition in and out with a Bayer step-threshold dissolve (~0.8 s) while the camera pushes into the subject and a mini diagram scales up to full frame. End on the opening frame so the video loops.
- Graphics: pixel monospace font, typewriter captions in a dark box with an orange left bar, 1 px leader-line labels, numbered step badges, big onomatopoeia pops, HUD bars driven by one value (rpm).

## Starter brief (for a new video)
"Original vertical engineering explainer with pixel-styled dimensional cutaways. Deep navy background, cream title plaques, coral accents, gold moving parts, cool lavender metal. Consistent upper-left light, 3 shading bands, dark contact shadows, selective bright edges, restrained dithering. Translucent housing, opaque internals. Mechanically consistent motion. Whole-object → close-up → back out. Titles and speed indicators anchored to the screen. One idea per shot. Deliver a still style frame and a 10-second pilot before expanding."