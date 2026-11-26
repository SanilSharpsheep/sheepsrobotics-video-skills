#!/bin/sh
# usage: scripts/stills.sh <frame> [names...]  -> out/stills/<name>.png
F=${1:-70}; shift
NAMES=${@:-Orbit CouchWall UIWorld FrameBreak DigitalZoom PhoneMockup Checklist HeadlineWall ZoomThrough ChartGrow Fallback GreenScreen PaperCut DoodleBoil Vertigo CoverStory GlassType Stack}
mkdir -p out/stills
for n in $NAMES; do npx remotion still src/index.ts Demo-$n out/stills/$n.png --frame=$F --log=error || echo "FAIL $n"; done
