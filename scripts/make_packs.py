"""Build the starter packs (and the everything pack) as folders + zips in dist/.

    python scripts/make_packs.py            # all packs
    python scripts/make_packs.py pixel      # only packs whose name contains "pixel"
"""
import os, shutil, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')
CORE = ['shorts-script-and-sound', 'video-qa-checklist']   # every pack gets these

PACKS = {
    'starter-3d-story-shorts': dict(
        title='3D story Shorts',
        blurb='40-60 s vertical stories: a real 3D world built in code, flat 2D cartoon characters inside it, a camera that always moves. History, science and engineering stories, comedy episodes.',
        skills=['animated-3d-story-video', 'remotion-official', 'auto-video-runbook'],
        kits=['story-3d-kit', 'sfx'], examples=[],
        first='"Give me 5 ideas for a 3D story Short about a bridge that was moved in one piece."'),
    'starter-3d-mechanism-explainers': dict(
        title='3D mechanism explainers',
        blurb='"How it works" Shorts about machines and physics: realistic procedural models, slow-motion replays, HUD readouts, labels on the parts. Two complete example projects included.',
        skills=['mechanism-explainer-3d', 'remotion-official'],
        kits=['sfx'], examples=['motorcycle-countersteer', 'helicopter-swashplate'],
        first='"Make a mechanism explainer Short about how a jet engine works, starting from examples/motorcycle-countersteer."'),
    'starter-pixel-8bit-cutaways': dict(
        title='Pixel / 8-bit cutaways',
        blurb='Pixel-art engineering Shorts: dimensional mechanisms with stepped pixel edges, translucent housings, arcade title plaques and speed counters, plus a "glossy pixel" preset and pixel effects (fire, smoke, sparks).',
        skills=['pixel-cutaway-video', 'pixelbolt-pixel-art', 'remotion-official', 'reference-look-match'],
        kits=['sfx'], examples=[],
        first='"Make a 10-second pixel cutaway pilot: one gear driving a lever inside a translucent housing."'),
    'starter-talking-head-effects': dict(
        title='Talking-head and screen-recording effects',
        blurb='17 Remotion effects for real footage (3D orbit, phone mockup, frame break, dolly zoom, glass text, animated charts, checklists, green screen…) that stack on one shot.',
        skills=['video-effects-pack', 'remotion-official'],
        kits=['video-effects-pack'], examples=[],
        first='"Render a demo of every effect on my clip me.mp4 in 9:16 so I can pick."'),
    'starter-retro-2d-styles': dict(
        title='Retro and print styles',
        blurb='Exact recipes for period looks: 70s cosmic comic page, 1950s modernist cartoon, technical-manual line art, silent-era tinted film, painted top-down "drone" shots, plus ~66 more styles through the Lemo-Opuscar library.',
        skills=['retro-2d-style-recipes', 'lemo-opuscar'],
        kits=['sfx'], examples=[],
        first='"Make a 50-second Short about the Great Emu War in the technical-manual line-art style."'),
    'starter-remake-a-reference': dict(
        title='Remake a reference (the original way)',
        blurb='Break down how any video was made (AI or 3D or live action, music, SFX, captions), measure its look in numbers, then build your own original version and score it side by side.',
        skills=['rea-video', 'reference-look-match', 'remotion-official'],
        kits=['sfx'], examples=[],
        first='"How was ref.mp4 made? Then give me a style card so we can make an original Short with the same look."'),
    'starter-blender-shots': dict(
        title='Blender shots',
        blurb='Connect Claude to Blender, route the job to 94 free specialist Blender skills, and bring the renders into a Short.',
        skills=['blender-video-shots', 'remotion-official'],
        kits=['sfx'], examples=[],
        first='"Get the current Blender scene info." (after the setup in skills/blender-video-shots)'),
}
ALL_SKILLS = sorted(os.listdir(os.path.join(ROOT, 'skills')))
PACKS['everything-pack'] = dict(
    title='Everything pack',
    blurb='Every skill, kit and example in one folder: 3D story Shorts, mechanism explainers, pixel cutaways, footage effects, retro styles, reference remakes, Blender, unattended auto-runs, plus script, voice, sound and QA.',
    skills=ALL_SKILLS, kits=sorted(os.listdir(os.path.join(ROOT, 'kits'))), examples=sorted(os.listdir(os.path.join(ROOT, 'examples'))),
    first='"Give me 5 ideas for a Short, then tell me which style in this pack fits each one."')

INSTALL = """## Install the skills
- **Claude Code / Claude desktop (Code tab):** copy the folders in `skills/` into `~/.claude/skills/` (all projects) or `.claude/skills/` in your video folder (this project only).
- **Claude app (claude.ai):** zip one skill folder at a time (the zip must contain the folder with its `SKILL.md`) and upload it in your Skills settings.
- **Other agents (Codex, Cursor):** point them at the `SKILL.md` files from your `AGENTS.md`.

## What you need
Node.js 20+, ffmpeg and Python 3.10+. A PC with a graphics card renders a 45 s Short in about 5 minutes (`render.bat` on Windows). Claude installs the rest (npm packages, Kokoro voice, sound libraries) the first time.
"""

def build(name, p):
    out = os.path.join(DIST, name)
    shutil.rmtree(out, ignore_errors=True)
    skills = list(dict.fromkeys(p['skills'] + CORE))
    for s in skills: shutil.copytree(os.path.join(ROOT, 'skills', s), os.path.join(out, 'skills', s))
    for k in p['kits']: shutil.copytree(os.path.join(ROOT, 'kits', k), os.path.join(out, 'kits', k), ignore=shutil.ignore_patterns('node_modules'))
    for e in p['examples']: shutil.copytree(os.path.join(ROOT, 'examples', e), os.path.join(out, 'examples', e), ignore=shutil.ignore_patterns('node_modules'))
    for f in ['LICENSE', 'THIRD_PARTY_NOTICES.md', 'DISCLAIMER.md']: shutil.copy(os.path.join(ROOT, f), out)
    lines = [f"# SheepsRobotics video skills: {p['title']}", '', p['blurb'], '', '## What\'s inside', '']
    for s in skills:
        desc = open(os.path.join(ROOT, 'skills', s, 'SKILL.md'), encoding='utf-8').read().split('description:', 1)[1].split('\n', 1)[0].strip().strip('"')
        lines.append(f'- `skills/{s}`: {desc}')
    for k in p['kits']: lines.append(f'- `kits/{k}`: see its README')
    for e in p['examples']: lines.append(f'- `examples/{e}`: a complete, renderable project (see its RESUME.md)')
    lines += ['', INSTALL, '## First prompt to try', p['first'], '', 'Made by the SheepsRobotics YouTube channel. MIT licence; third-party parts keep their own licences (THIRD_PARTY_NOTICES.md).', '']
    open(os.path.join(out, 'README.md'), 'w', encoding='utf-8').write('\n'.join(lines))
    z = os.path.join(DIST, f'{name}.zip')
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as zf:
        for dp, _, fs in os.walk(out):
            for f in fs:
                full = os.path.join(dp, f); zf.write(full, os.path.join(name, os.path.relpath(full, out)))
    print(f'{name}: {len(skills)} skills, {os.path.getsize(z) / 1e6:.1f} MB')

if __name__ == '__main__':
    want = sys.argv[1] if len(sys.argv) > 1 else ''
    os.makedirs(DIST, exist_ok=True)
    for n, p in PACKS.items():
        if want in n: build(n, p)
