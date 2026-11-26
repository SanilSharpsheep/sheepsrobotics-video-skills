// Renders a 5 s demo of every effect on YOUR clip, locally. Nothing is uploaded anywhere.
//   node scripts/render-demos.mjs --clip "C:\path\me.mp4" [--green "C:\path\greenscreen.mp4"]
//        [--size 1920x1080 | 1080x1920] [--seconds 5] [--only Orbit,Vertigo] [--chrome /path/to/chrome]
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition, openBrowser} from '@remotion/renderer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']] : a), []));
const [width, height] = (args.size || '1280x720').split('x').map(Number);
const seconds = Number(args.seconds || 5);
const outDir = path.join(root, 'out');
fs.mkdirSync(outDir, {recursive: true});
fs.mkdirSync(path.join(root, 'public'), {recursive: true});

if (args.clip) fs.copyFileSync(path.resolve(args.clip), path.join(root, 'public', 'clip.mp4'));
if (args.green) fs.copyFileSync(path.resolve(args.green), path.join(root, 'public', 'clip_green.mp4'));
else if (args.clip) fs.copyFileSync(path.resolve(args.clip), path.join(root, 'public', 'clip_green.mp4')); // no green clip given: Green Screen demo keys your normal clip (little will key out)

const all = ['Orbit', 'CouchWall', 'UIWorld', 'FrameBreak', 'DigitalZoom', 'PhoneMockup', 'Checklist', 'HeadlineWall', 'ZoomThrough', 'ChartGrow', 'Fallback', 'GreenScreen', 'PaperCut', 'DoodleBoil', 'Vertigo', 'CoverStory', 'GlassType', 'Stack'];
const only = args.only ? args.only.split(',') : all;
const chrome = args.chrome || process.env.CHROME_PATH;

console.log('Bundling…');
const serveUrl = await bundle({entryPoint: path.join(root, 'src', 'index.ts')});
const browserExecutable = chrome || undefined;
const browser = await openBrowser('chrome', {browserExecutable, chromiumOptions: {gl: 'swangle'}});
const inputProps = {width, height, seconds, withAudio: true};
for (const name of only) {
  const id = `Demo-${name}`;
  const t0 = Date.now();
  const composition = await selectComposition({serveUrl, id, inputProps, puppeteerInstance: browser});
  const outputLocation = path.join(outDir, `${String(all.indexOf(name) + 1).padStart(2, '0')}-${name}.mp4`);
  await renderMedia({composition, serveUrl, codec: 'h264', outputLocation, inputProps, puppeteerInstance: browser, concurrency: Math.max(1, Math.min(6, os.cpus().length)), crf: 18, logLevel: 'error'});
  console.log(`✓ ${name}  (${((Date.now() - t0) / 1000).toFixed(0)}s) → ${outputLocation}`);
}
await browser.close({silent: true});
console.log('Done. Pick your favourites in the out/ folder.');
