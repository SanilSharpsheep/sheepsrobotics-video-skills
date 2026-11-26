---
name: "pixelbolt-pixel-art"
description: "Use when a video or project needs pixel-art effects or sprites (fire, smoke, steam, sparks, explosions, icons, tiles, short loops) or a pixel PNG frame sequence for Remotion, before hand-writing a drawing script."
---

# Pixelbolt pixel art

From https://github.com/skulitom/Pixelbolt (MIT). Local, no account, no API key, no image model. Needs Node.js 20+.

This is a standalone copy, so there is no checkout: run every command as `npx -y pixelbolt@latest <command>`. Read any `docs/`, schema or `examples/` path below from https://raw.githubusercontent.com/skulitom/Pixelbolt/main/<path>, or clone the repo once (`git clone --depth 1 https://github.com/skulitom/Pixelbolt ~/pixelbolt`) and use `node ~/pixelbolt/bin/pixelbolt.js` instead. The repo's main branch can be ahead of the npm release: if `help` doesn't know a command or option, leave it out rather than guess.

Not for vector/SVG, photo editing or image-model pictures (it can redraw a logo or icon as pixel art). In this project it supplies **effects and small assets** for the pixel cutaway Shorts (see **pixel-cutaway-video**). Mechanisms themselves come from three.js or Blender.

## Where to start
| Request | Start from |
|---|---|
| A ready-made effect (fire, torch, smoke, steam, explosion, splash, waterfall, spell, portal, sparks) | `presets --find <word>` lists matches. `compile --preset <name> --out <recipe.json>` (add `--size 64x64` to cut or pad, never scale; `--frames 8`; `--animation <name>`). `presets <name> --out <source.json>` saves the source to edit. A GIF only: `gif --preset <name> --out <new.gif> --sheet <frames.png>`. A preset is a first draft: compare it with the request and tune. |
| Sparks, dust, a spell to change | `examples/effects.fx.json`, `examples/<element>-spells.fx.json`; `help craft "Effects"` |
| Icon, hand-drawn sprite, caption | `examples/coin.json`, `examples/caption.json`, or `init <recipe.json>`. Read `help quickstart` first (the recipe format) |
| A colour variant | Compile, then `patch` the palette; `inspect <recipe> --palette` shows which keys colour what. `help craft "Colour variants"` |
| Edit an existing PNG | `import <image.png> --out <recipe.json>` (`--frame 24x24` for a sheet) |
| Turning isometric prop | `help guide "Sprite stacks"` |
| A lit scene from pieces | `examples/forest-spirit-lit.scene.json`; `scene <scene.json> --image <view.png> --scale 4` |
| **Frames for a video editor (Remotion)** | `sequence <recipe> --out <dir> --fps 30 --size 1080p --seconds 4`: numbered PNGs with alpha, enlarged by a whole number, plus a README with the ffmpeg command. Use the same pixel scale as the video's grid (270×480 ×4). `help craft "Exports and delivery"` |

## The loop
A pose/effect source is not a recipe: compile it first. Then:
1. **Validate:** `validate <recipe>`. Fix all listed errors. Don't guess field names; check `help guide <word>` or `help schema`.
2. **Inspect:** `inspect <recipe> --out <frames.png> --native --diagnostics`, then look at the image. A valid recipe can still look bad.
3. **Patch** through the recipe, never the exports: `patch <recipe> --changes <changes.json> --out <new recipe>`.
4. **Render:** `render <recipe> --out <dir> --look --expect '{"width":64,"height":64,"frames":8}'`. Look at `look.png` (zoom with `inspect <recipe> --region x,y,w,h --scale 4`), read the `check`, fix mismatches, render again.
5. **GIF if asked:** add `--gif` (or `--gif-scale <1-16>`) to the render, or `gif <recipe> --out <new.gif>`.
6. **Look and refine:** list what the request names (subject, motion, size, colours), compare against `look.png`, fix the worst difference, and render into a new folder. Do at least two rounds for an effect or animation.
7. **Deliver** paths to the recipe, sheet/atlas, GIF or frame folder, plus any `notes` the tools returned.

Keep the JSON recipe; it is the source. Save edits to new recipes and render each attempt into a new folder (`--force` only on your own output). Stay inside the palette. For this project, match the video's palette (navy/plum, cream, coral, gold, lavender, teal) by patching preset palettes. If size or colours are open, pick a default, say it in one line, and build.

## Read more only when needed
`help <topic> ["<section>"]`: `help quickstart`; `help craft "<section>"` (Rules, Drawing by hand, Characters, Colour variants, Effects, Tiles and scenes, Isometric, Lit sprites, Exports and delivery, Limits); `help guide "<heading>"`; `help workflow "<section>"`. Repo docs: `docs/agent-quick-start.md`, `docs/agent-craft.md`, `docs/agent-guide.md`, `docs/art-workflow.md`.

Limits: one frame ≤1024 px a side and ≤262,144 px total (320×180, 640×360 and 512×512 fit). A project is ≤256 frames and ≤4,194,304 px.