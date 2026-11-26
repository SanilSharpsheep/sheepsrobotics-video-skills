---
name: "remotion-official"
description: "Use when building or editing any Remotion video or composition: loads Remotion's official agent best practices (create, markup, timing, transitions, captions, audio, rendering, Studio)."
---

# Remotion official skills (loader)

Remotion maintains its own agent skills at https://github.com/remotion-dev/skills: 13 skills with many reference files. A saved skill can only hold this one file, so fetch the official set into the workspace on first use and read only the parts the task needs.

## Setup (once per session)
```bash
[ -d ~/remotion-skills ] || git clone --depth 1 https://github.com/remotion-dev/skills ~/remotion-skills
R=~/remotion-skills/skills
```
To refresh, run `git -C ~/remotion-skills pull`. On the user's PC (a local Claude Code session) the native install is `npx remotion skills add` inside the Remotion project.

## Which file to read
Start with `$R/remotion-best-practices/SKILL.md`, which is the router. Where it links `./<name>/REFERENCE.md`, read `$R/<name>/SKILL.md` instead (same content in this repo layout).

| Task | Read |
|---|---|
| New project or composition | `$R/remotion-create/SKILL.md` (+ `video-layout.md`, `tailwind.md`) |
| Writing markup: animation, timing, sequencing, transitions, text, fonts, images, GIFs, audio, SFX, 3D, effects, motion blur, light leaks | `$R/remotion-markup/SKILL.md`, then only the matching topic file in that folder (e.g. `timing.md`, `sequencing.md`, `transitions.md`, `local-fonts.md`, `gifs.md`, `sfx.md`, `3d.md`, `text-highlights.md`) |
| Keeping markup editable in Studio | `$R/remotion-interactivity/SKILL.md` |
| Captions / subtitles | `$R/remotion-captions/SKILL.md` |
| Video/audio metadata, trimming, cropping | `$R/remotion-multimedia/SKILL.md` |
| Rendering (CLI, transparent video, advanced) | `$R/remotion-render/SKILL.md` |
| Studio preview | `$R/remotion-studio/SKILL.md` |
| Looking up APIs | `$R/remotion-docs/SKILL.md` |
| Upgrading | `$R/remotion-upgrade/SKILL.md` |
| Licence questions | `$R/remotion-license/SKILL.md` (free for individuals and companies of up to 3 people; larger orgs need a licence) |

## Rules worth keeping in mind without opening files
- Drive all animation from `useCurrentFrame()` + `interpolate()` / `spring()`. CSS transitions/animations and Tailwind animation classes don't render.
- Get `fps` from `useVideoConfig()` and write timing as `n * fps` on the JSX props.
- Keep `useCurrentFrame()` in the smallest component that needs it.
- Don't overwrite edits the user made outside the conversation.
- Only render the final when the user explicitly asks. Send a quick preview MP4 first; the full-quality render runs on the user's PC via `render.bat` (fast on a GPU, `--gl=angle` on Windows).

## Pixel-art note
For 8-bit work (see **pixel-cutaway-video**): render the pixel layer at its native grid (e.g. 270×480) and scale up by an integer with `image-rendering: pixelated`. Keep overlay positions on whole grid pixels, and avoid sub-pixel `interpolate` results on pixel layers (round them).