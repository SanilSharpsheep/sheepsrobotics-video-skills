---
name: shorts-script-and-sound
description: "Use for any faceless YouTube Short / Reel / TikTok: finding a true story, writing a hook-first script, free local voice-over (Kokoro), CC0 sound effects, the mix, a YouTube-safe export, title and hashtags."
---

# Shorts: script, voice, sound and export

The parts every faceless Short needs, whatever the art style. Style skills (3D story, pixel cutaway, retro 2D, mechanism explainer) handle the picture; this one handles the words and the sound.

## 1. Pick the story
- Search the web for true, surprising stories where something physically big or clever happens: inventions, disasters, big structures, nature's engineering, physics in everyday life, space, materials.
- Confirm every fact with at least 2 independent sources. Drop anything single-source or unclear. Keep a fact map (claim → sources) in `script.md`.
- Pick the one with the best on-screen hook (what moves or changes in front of the viewer) and a setting you haven't used recently.
- Offer the user 5 ideas first: one-line title, the visual hook, the escalation (but / then / so), 2-3 hard numbers or names. Ask "Which one should I write?"

## 2. Write the script
Formula that holds up across hundreds of popular story Shorts:
- **Hook at t=0**, no intro: a paradox stated as fact, 10-16 words ("He lifted a whole hotel six feet, and the guests never woke up."). Common openers: a third-person past-tense absurd action, "If you…", "It's impossible to…, but…".
- **Setting** in 1-2 lines with a named everyman and numbers. Then switch to present tense.
- **Escalation:** others doubt or mock (short in-character lines), stakes climb each beat. Beats: "But…" → "Then…" → the conflict.
- **Mystery beat:** "But why?" / "Wait…?" answered with "Well, …" and often a named term ("it's called…").
- **"You see,"** pivot at 55-90% of the runtime: the mechanism through one everyday analogy ("Picture…", "Ever…?"). Never a lecture.
- **"So…"** consequence, then an ironic payoff in 5-12 words. End on the last word: no outro, no call to action (it loops better).
- Length: 130-150 words, 40-50 s at ~3.35 words/s, 9-12 shots, one idea per sentence, simple words, 1-2 jokes built from real facts (claim vs reality, "Luckily… / Unluckily…").
- Every sentence is illustrated literally on screen. Never narrate what the viewer can already see. Flag any shot shorter than 1.5 s.
- Show the user a shot table (shot, start time, words, line, on screen) and ask "Do you want me to make the video from this script?"

## 3. Voice-over (free, local)
- **Kokoro** (Apache-2.0): `pip install kokoro-onnx soundfile scipy`, then download `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the GitHub release `thewh1teagle/kokoro-onnx` (model-files-v1.0) into `~/kokoro` (or set `KOKORO_DIR`).
- Good narrators: `bm_george` (British male, calm documentary), `am_michael`, `am_fenrir`, `bf_emma`, `af_heart`. Speed 1.05-1.12.
- Generate **sentence by sentence** (see `kits/story-3d-kit/audio/tts.py`): you get exact start/end times for free, which drive the cuts and camera beats.
- Squeeze long pauses (max ~0.24-0.28 s), `atempo` ~1.1 if needed, loudnorm -14 LUFS (`audio/finish_voice.py`).
- Spell tricky names phonetically in the voice text only ("Isère" → "Ee-zair", "Laika" → "Lyka") and keep the real spelling on screen.
- A recorded human voice works too: align sentence ends to its pauses with `silencedetect`.

## 4. Sound
- **Real SFX:** the CC0 library in `kits/sfx/` (Wyzowl SFX Kit, 320 WAVs with sync points, plus ~1,300 CC0 game/UI sounds). `sfx.find('metal impact heavy')`, then `sfx.place(buf, sr, id, t, gain_db, pan=…, lp=…)` lands each sound's sync point exactly on its event.
- **One sound per visible event.** No sound for things the viewer can't see. Far events get a low-pass and a delay (thunder after the flash).
- No cartoon sounds (pops, boings, jingles) on realistic mechanical videos; they're fine on pixel / 8-bit videos.
- **Score:** original and synthesized (numpy), one style that fits the story (march, pizzicato, shanty, chiptune, piano). A hit on the main event and a drop-out before the pivot. Never a known melody; never ripped music.
- **Mix:** music ducked ~3 dB under speech (keyed from the word times) and ~8-10 LU under the voice; SFX about -10 dB under the voice but allowed to poke through on impacts, never on a stressed word. Master -14 LUFS integrated, true peak -1 dBTP, 48 kHz. Check with `ffmpeg -af ebur128=peak=true`.

## 5. Export (YouTube-safe)
```
ffmpeg -i in.mp4 -c:v libx264 -profile:v high -level 4.2 -pix_fmt yuv420p -crf 18 -maxrate 12M -bufsize 24M \
  -r 30 -c:a aac -b:a 192k -ar 48000 -movflags +faststart -vf scale=1080:1920:flags=lanczos out_youtube.mp4
```
A 200+ MB, 30 Mbps file can fail to upload ("file unreadable"); the settings above keep a 60 s Short around 20-90 MB. No film grain: it bloats the file and turns to mush after YouTube's compression.

## 5b. Captions
Captions are off in the render by default. Add them afterwards with a caption tool, for example LoudCaps (free, open source, runs in the browser: https://abayatazhan.github.io/loudcaps-open/studio/). Hand it the final mp4; `sentence_times.json` and the voice-over text help if the tool accepts a transcript.

## 6. Package
- Title: the hook as a repeatable template ("How a ___ works", "Why ___ didn't ___", "___ is NOT the reason"), one emoji max.
- 6-8 hashtags starting with `#Shorts`. A 2-3 sentence description with the sources.
- Keep the Shorts UI safe zones clear of text and key action: bottom ~20% and the right edge.
- Never upload or post on the user's behalf; hand over the file, title, description and hashtags.
- Be honest about what was checked and list known weak spots.
