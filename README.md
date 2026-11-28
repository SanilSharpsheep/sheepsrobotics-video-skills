# SheepsRobotics video skills

The Claude skills, code kits and example projects behind the SheepsRobotics YouTube channel: faceless Shorts made with Claude from one prompt, rendered for free on your own PC. No paid AI video generator, no stock footage, no voice subscription.

Pick a starter pack for the kind of video you want, or grab the everything pack.

| Pack | For | Main skills |
|---|---|---|
| `starter-3d-story-shorts` | 40-60 s stories in a 3D world with 2D cartoon characters (history, science, comedy) | animated-3d-story-video, story-3d-kit |
| `starter-3d-mechanism-explainers` | "How it works" Shorts about machines and physics, with HUD readouts and slow-motion replays | mechanism-explainer-3d, 2 full example projects |
| `starter-pixel-8bit-cutaways` | Pixel-art engineering cutaways, arcade plaques, pixel fire/smoke/sparks | pixel-cutaway-video, pixelbolt-pixel-art |
| `starter-talking-head-effects` | Real footage: 17 stackable effects (3D orbit, phone mockup, dolly zoom, glass text, charts…) | video-effects-pack |
| `starter-retro-2d-styles` | Period looks: 70s comic, 50s modernist cartoon, technical manual, silent film, painted drone shots | retro-2d-style-recipes, lemo-opuscar |
| `starter-remake-a-reference` | Work out how any video was made, then build your own original version with the same look | rea-video, reference-look-match |
| `starter-blender-shots` | Claude driving Blender, with 94 free specialist Blender skills | blender-video-shots |
| `everything-pack` | All of the above, plus unattended auto-runs | every skill, kit and example |

Every pack also includes **shorts-script-and-sound** (story research, the hook-first script formula, free local voice-over with Kokoro, CC0 sound effects, the mix, YouTube-safe export) and **video-qa-checklist** (stills-first checking, a fresh reviewer agent, intersection checks, final-file checks).

Download a pack from this repo's Releases page, or build them yourself: `python scripts/make_packs.py` (writes folders and zips to `dist/`).

## Recommended extras
- **ponytail** (`skills/ponytail`, MIT, by DietrichGebert, github.com/DietrichGebert/ponytail): a "lazy senior dev" coding mode that makes the smallest change that fully fixes a problem. Handy when Claude is fixing a render bug and starts rewriting half the project.
- **LoudCaps** ([open the studio](https://abayatazhan.github.io/loudcaps-open/studio/)): free, open-source, browser-based animated captions for Shorts, Reels and TikTok. The skills here leave captions off by default; run your finished video through LoudCaps to add them. Not part of this repo, just a link.

## Repo layout
```
skills/      one folder per skill (SKILL.md)
kits/        story-3d-kit (Remotion + three.js engine), video-effects-pack, sfx (CC0 sound helper)
examples/    motorcycle-countersteer, helicopter-swashplate (complete, renderable projects)
scripts/     make_packs.py
```

## Install the skills
- **Claude Code / Claude desktop (Code tab):** copy the folders in `skills/` into `~/.claude/skills/` (all projects) or `.claude/skills/` in your video folder.
- **Claude app (claude.ai):** zip one skill folder at a time (the zip contains the folder with its `SKILL.md`) and upload it in your Skills settings.
- **Codex, Cursor and other agents:** point them at the `SKILL.md` files from your `AGENTS.md`.

You need Node.js 20+, ffmpeg and Python 3.10+. Claude installs the rest the first time. A PC with a graphics card renders a 45 s Short in about 5 minutes with `render.bat`.

## Try it
```
Give me 5 ideas for a 3D story Short about a bridge that was moved in one piece.
```
Claude researches and fact-checks the ideas, writes a hook-first script, asks before building, then builds the world, checks stills, and hands you a `render.bat` to double-click.

## Rules the skills follow
- Original characters, stories and music only. Reference videos are for measuring the look, never for copying.
- Every fact on screen comes from at least two sources.
- Nothing is uploaded or posted for you.

## Licence and notices
MIT (see `LICENSE`). Third-party parts keep their own licences: see `THIRD_PARTY_NOTICES.md`. Remotion is free for individuals and companies of up to 3 people; larger companies need a Remotion company licence.

Independent community project, not affiliated with or endorsed by Anthropic (see `DISCLAIMER.md`). Security reports: `SECURITY.md`. Contributions: `CONTRIBUTING.md`.
