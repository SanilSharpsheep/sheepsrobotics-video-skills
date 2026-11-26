---
name: auto-video-runbook
description: "Use for scheduled or unattended runs that make one finished Short end to end with nobody watching: pick a fresh story, script, voice, build, check, render, and deliver for review. Never uploads."
---

# Auto video runbook (unattended runs)

Each run makes ONE finished Short and leaves it for the user to review. Nobody is watching, so never stop to ask: take the best reading, write which one you took at the top of `PROGRESS.md`, and keep going. Never upload or post anywhere.

## 0. Setup (fresh session)
1. Load the style skill for the series (for example **animated-3d-story-video** or **mechanism-explainer-3d**) plus **shorts-script-and-sound** and **video-qa-checklist**.
2. Read the list of past videos (`videos/*/RESUME.md` or your notes). Do not repeat a topic **or** a setting.
3. Copy the kit (`kits/story-3d-kit/`) or the closest example into `videos/<slug>/` and run `npm install`.
4. Voice: Kokoro (see shorts-script-and-sound). SFX: `kits/sfx/` (clone the two CC0 libraries into `~/sfxlib` if missing).
5. QA tools: `git clone --depth 1 https://github.com/mromidev/claude-animated-shorts ~/ext/cas` (short_qa.py).

## 1. Idea
Search the web for true, surprising science / engineering / history stories with a strong on-screen hook. Pick one with a topic and setting not used before. Confirm every fact with 2+ sources.

## 2. Script
Use the formula from shorts-script-and-sound. Approve it yourself against the rulebook (hook at t=0, doubter line, mystery beat, "You see" mechanism with an analogy, "So…" consequence, ironic last line, 130-150 words).

## 3. Build
- New `story.js` (shots, cuts from sentence times, locations, grade, lens, transitions) and a new `world.js` with a **new location, palette and lighting**. Keep the engine files; change only their tables.
- Vary the explainer look too (cutaway, x-ray, chalkboard, paper diagram, in-world overlay), not the same blueprint grid every time.
- Camera: push ≤ 10% per shot, people no closer than medium close-ups, one deliberate close insert at most.
- Stills of every shot → look → reviewer agent → fix → repeat until READY (video-qa-checklist).
- Sound: events from the word times, synthesized beds + CC0 library SFX, original score, ducking, -14 LUFS.

## 4. Render
- If the user's PC is connected and reachable: put the project in `videos/<slug>/` there and run `render.bat` (GPU, a few minutes). Watch `out\` for `final.mp4`, then check it (ffprobe, contact sheet every 3 s, loudness).
- Otherwise leave the project ready and tell the user to double-click `render.bat`.

## 5. Deliver
- The video (or the ready project), the voice-over PDF and `sentence_times.json` (for caption tools), checked stills.
- A message with: title (one emoji max), YouTube description with sources, 6-8 hashtags starting with #Shorts, and the honest list of weak spots.
- `RESUME.md` in the video folder: what was built, setting used, lessons. If the kit got better (bug fixes, new helpers), copy the improvement back into `kits/`.
