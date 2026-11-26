---
name: "video-effects-pack"
description: "Use when making a video that has a screen recording, talking-head, or key point where a polished effect (3D orbit, phone mockup, glass text, chart, etc.) would help; stack effects on one shot."
---

# Video effects pack (Remotion)

A set of 17 reusable Remotion components, one per effect, plus a `Stack` wrapper. Everything renders locally; nothing is uploaded.

## Where the code is
The full source is in `kits/video-effects-pack/` of this repo (one file per effect in `src/effects/`). To use it: copy the folder (or just `src/lib.tsx` + `src/effects/` into an existing Remotion project), `npm install`, and put the footage at `public/clip.mp4`. If Remotion's own browser download is blocked, set `CHROME_PATH` to an installed Chrome (read by `remotion.config.ts`). These effects are for real footage (talking heads, screen recordings, product clips); don't drop them into the 3D story Shorts unless the user asks.

## Effects and when to pick each
- **Orbit**: camera spins 360 degrees around a screen recording and eases out. Opening a screen-recording section.
- **CouchWall**: clip plays on a TV in a cozy room. Casual, "watch this" moments.
- **UIWorld**: app screens float around the clip in 3D (`screens` prop for real screenshots). Product or app overviews.
- **FrameBreak**: subject steps out past the edge of the video frame (`subjectX`, `subjectW`, `breakAt`). Emphasis beat on a talking head.
- **DigitalZoom**: smooth punch-in on the key word (`at`, `focus`, `word`, `scale`). Any line that needs emphasis.
- **PhoneMockup**: recording plays inside a floating phone. Mobile apps, vertical footage.
- **Checklist**: points tick on one by one (`items`, `times`, `side`). Lists spoken aloud.
- **HeadlineWall**: headlines stack up behind the clip (`headlines`). News, "everyone is talking about it".
- **ZoomThrough**: fly through one clip into the next (`nextSrc`/`next`, `at`, `dur`). Transitions.
- **ChartGrow**: bars grow, numbers count up, the top bar pops (`data`, `title`, `unit`). Any statistic.
- **Fallback**: plain clean push-in with optional caption. Use for any shot an effect does not suit; do not force effects onto every shot.
- **GreenScreen**: keys green or blue out of `src` over any background (`background`, `keyColor`, `tolerance`). Needs real green-screen footage.
- **PaperCut**: scene becomes layered paper cutouts, stepped at 8 fps. Playful or craft tone.
- **DoodleBoil**: hand-drawn doodles wiggle around the subject. Light, fun emphasis.
- **Vertigo**: dolly zoom; background stretches while the face stays put (`face`, `radius`). Dramatic reveal; set `face` and `radius` to cover the person.
- **CoverStory**: subject on a magazine cover (`masthead`, `headline`, `lines`). Profiles, "the story of".
- **GlassType**: words on frosted glass over the video (`text`, `align`). Quotes, key statements.

## Using them
Every effect takes `children` as the shot (defaults to `<Clip/>`, i.e. `public/clip.mp4`) and uses `useVideoConfig`, so it works in 16:9 and vertical 9:16. Timing props are in seconds.

Stack several on one shot (first layer is innermost, each layer can be time-boxed and gets its own clock starting at `from`):

```tsx
<Stack layers={[
  {effect: 'Vertigo', from: 0, to: 2.6, props: {face: {x: 0.8, y: 0.62}, radius: 0.4}},
  {effect: 'DoodleBoil', from: 0.8},
  {effect: 'GlassType', from: 1.6, props: {text: 'Several effects, one shot', align: 'bottom'}},
]} />
```

Demo compositions are `Demo-<Name>` and `Demo-Stack` in `src/Root.tsx`. `node scripts/render-demos.mjs --clip <file> [--green <file>] [--size 1920x1080|1080x1920] [--only Orbit,Vertigo]` renders a 5 s demo of each so the user can pick.

## Guidance
- Offer effects only where they serve the line being said; one strong effect per beat beats many.
- Keep the subject clear: place Checklist (`side`), GlassType (`align`) and DoodleBoil away from the face.
- Check a mid-animation still and an end still before rendering the full video; effects peak at different times.
- `face`, `focus` and `subjectX` depend on where the person sits in the frame: check them against the real footage, not the defaults.