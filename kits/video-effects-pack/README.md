# Video effects pack (Remotion)

17 effects for real footage (talking heads, screen recordings, product clips) plus `Stack` to layer several on one shot. Everything renders locally.

```bash
npm install
# put your footage at public/clip.mp4 (and a green-screen clip at public/clip_green.mp4 for GreenScreen)
npx remotion studio                                   # preview every effect
node scripts/render-demos.mjs --clip me.mp4 --size 1080x1920   # 5 s demo of each effect on YOUR clip
```
Effects: Orbit, CouchWall, UIWorld, FrameBreak, DigitalZoom, PhoneMockup, Checklist, HeadlineWall, ZoomThrough, ChartGrow, Fallback, GreenScreen, PaperCut, DoodleBoil, Vertigo, CoverStory, GlassType. When to use each: see `skills/video-effects-pack/SKILL.md`.

```tsx
<Stack layers={[
  {effect: 'Vertigo', from: 0, to: 2.6, props: {face: {x: 0.8, y: 0.62}, radius: 0.4}},
  {effect: 'DoodleBoil', from: 0.8},
  {effect: 'GlassType', from: 1.6, props: {text: 'Several effects, one shot', align: 'bottom'}},
]} />
```
If Remotion can't download its browser, set `CHROME_PATH` to an installed Chrome.
