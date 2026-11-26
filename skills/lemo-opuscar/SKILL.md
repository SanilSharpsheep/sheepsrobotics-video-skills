---
name: "lemo-opuscar"
description: "Make a short film in a Lemo-Opuscar code-rendered style (watercolor, ukiyo-e, LiDAR survey, etc.) when the user names the style or lemo-opuscar."
---

# Lemo-Opuscar film styles

Third-party, MIT-licensed style library by Lemomo: https://github.com/lemomo-ai/lemo-opuscar
It holds ~66 film styles, each with a STYLE.md prompt, plus shared guides and render tools (Node + headless browser + Python audio). This skill fetches the library and hands over to it.

Use it only when the user asks for a film/video in one of its styles, or names Lemo-Opuscar. For other videos, keep using the normal workflow.

## Steps

1. **Get the library.** Clone it with the library's own setup script:
   - First time: `git clone --depth 1 https://github.com/lemomo-ai/lemo-opuscar.git ~/lemo-opuscar`
   - Then run: `sh ~/lemo-opuscar/plugin/skills/lemo-opuscar/scripts/setup.sh` (it updates the clone and prints `LIB=<path>` on its last line).
2. **Install the tools early**, in the background: `sh "$LIB/plugin/skills/lemo-opuscar/scripts/setup.sh" deps` (a few minutes the first time). Add `deps voice` or `deps music` only if the film needs them.
3. **Follow the library.** Read `$LIB/plugin/skills/lemo-opuscar/SKILL.md` for the skill-mode rules (project folder, running tools from `$LIB` with absolute project paths, absolute library URLs in pages), then `$LIB/AGENTS.md` from its **Start** section, then `$LIB/DIRECTOR.md`, `$LIB/TECHNIQUE.md` and `$LIB/styles/<style>/STYLE.md` for the chosen style. The style index is `$LIB/styles/README.md`.
4. Deliver what `$LIB/DIRECTOR.md` §11 lists, in the project folder, and tell the user where it is.

## Defaults

- Save each film under `videos/<name>/` in the user's own workspace, not inside the library.
- Narration: Kokoro (see the **shorts-script-and-sound** skill) or the user's own voice, unless they ask for the library's own TTS.
- Most videos go out as YouTube Shorts: make a vertical 1080x1920 cut unless the user asks for widescreen.
- Treat the library as third-party code: it runs scripts and installs packages, so mention that the first time.