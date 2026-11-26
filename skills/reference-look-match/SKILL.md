---
name: reference-look-match
description: "Use when the user wants a video to look like a reference video or channel: measure the look in numbers (light, colour, grain, pixel grid, camera rhythm, script shape), write a style card, build an original version and score it side by side. Never copies the reference."
---

# Match a reference look (without copying it)

Goal: the same *craft* (light, colour, rhythm, script shape), with your own story, characters, shots and music. Reference frames are for measuring only: never re-upload them, ship them, trace them, or name the creator in your video, title or description.

Use **rea-video** when the question is "how was this made?" (AI vs 3D vs live action, what music, what packaging). Use this skill when the question is "make ours look like that".

## 1. Get numbers, not adjectives
"Warm and cinematic" can't be copied; "median luma .45, shadows blue-violet, bloom only on emissives" can.
- **Frames:** sample every frame (or every 0.2 s) from 10-20 reference videos the user has the right to view. If you can only watch in a browser, sample the playing `<video>` onto a canvas and read pixel statistics there.
- **Light and colour:** median luma, contrast (luma std), 2nd and 98th percentiles (are blacks crushed?), saturation, split tone (shadow hue vs highlight hue), how light changes over the video (where the darkest stretch lands).
- **Pixel art:** the pixel grid (what fraction of colour edges land on x mod N = 0), dither pattern and number of levels, outline width.
- **Camera:** frame differencing → number of hard cuts, move length in frames, peak speed in px/frame, share of still vs moving frames, transition types.
- **Script:** read the caption track or transcript with timing: hook length, words per second, where "You see" / "So" land, side-character lines, how it ends.
- **Sound:** voice type and speed, music style and BPM, SFX per event, loudness.
Write it all to `style_card.md` with the numbers and the sample size.

## 2. Build a pilot
- Lock one still that hits the style card (palette, light, ink weight, depth). Then a 5-10 s motion test. Only then the full video.
- Every pixel-sized parameter (ink width, blur radius) scales with output height, so half-scale stills match the final.

## 3. Score it side by side
- Side-by-side sheet: your stills on top, reference frames below (`sbs_sheet.py` in github.com/mromidev/claude-animated-shorts, MIT). Compare light, colour, ink weight and depth, not character design.
- Compute the same statistics on your frames and list the gaps (e.g. "highlights .08 too warm, shadows crushed: 2nd percentile .04 vs .10").
- Ask a fresh reviewer agent to score each area out of 10 with a numbered fix list. Fix the biggest gap, re-render, re-score. Three rounds usually close most of it.
- Parallel agents help: give each one area (lighting, characters, grade, set dressing) in its own sandbox copy, then merge.

## 4. Stay original
- Your own story, characters, locations, shot list, title wording and music.
- If the user names a franchise or a creator's character, make an original parody instead (own designs and names) and say so in one sentence.
- Credit open-source tools you use; don't credit or tag the reference creator as if they endorsed it.
