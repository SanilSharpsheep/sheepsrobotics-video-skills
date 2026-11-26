# CC0 sound-effects helper

`sfx.py` searches two free CC0 sound libraries and places sounds on exact frames in a numpy mix.

## Setup (once)
```bash
mkdir -p ~/sfxlib && cp sfx.py ~/sfxlib/
git clone --depth 1 https://github.com/wyzowl/sfx-kit ~/sfxlib/sfx-kit
git clone --depth 1 https://github.com/Mcamento8/open-game-sfx-index ~/sfxlib/open-game-sfx-index
pip install numpy scipy soundfile
```
Set `SFXLIB` if you put it somewhere else. Together the two libraries are about 250 MB.

- **Wyzowl SFX Kit**: 320 WAV files, 48 kHz / 24-bit, CC0. Every sound has a sync point (`sync.at`), `use_for` / `avoid_for` and an "under voice-over" level.
- **Open Game SFX Index**: ~1,300 CC0 sounds from Kenney and OpenGameArt (index MIT, audio CC0). Mostly game, UI and 8-bit; the metal impacts are good for machinery.

## Use in a video's `audio/sound.py`
```python
import sys, os; sys.path.insert(0, os.environ.get('SFXLIB', os.path.expanduser('~/sfxlib'))); import sfx as LIB
LIB.find('metal impact heavy')                     # -> [(id, score, description, seconds)]
LIB.place(SFX, SR, 'impact-medium-firm', t, -9, pan=-0.4, lp=2500)   # the sound's sync point lands on t (seconds)
```
`place()` loads WAV or OGG, resamples to 48 kHz, normalises, applies gain (dB), pan, optional playback rate and low-pass, and starts the sound at `t - sync.at`.

## Rules
- One sound per visible event; nothing for things the viewer can't see.
- Realistic videos: mechanical, impact, cinematic, whoosh, riser, soft click sounds. Skip cartoon sounds (pops, bounces, jingles) unless the video is pixel / 8-bit.
- SFX sit about 10 dB under the voice; loud hits never land on a stressed word.
- Far events get a low-pass and a delay; close mechanical moves stay dry.
