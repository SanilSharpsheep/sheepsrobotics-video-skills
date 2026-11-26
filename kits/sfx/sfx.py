"""Reusable CC0 sound-effects library for the channel's videos.

Sources (all CC0, no attribution required):
  - Wyzowl SFX Kit  (github.com/wyzowl/sfx-kit): 320 WAV 48 kHz/24-bit with sync points + use_for/avoid_for.
  - Open Game SFX Index (github.com/Mcamento8/open-game-sfx-index): ~1,400 OGG from Kenney + OpenGameArt (CC0-verified).
Usage in a video's sound.py:
    import sys; sys.path.insert(0, os.path.expanduser('~/sfxlib')); import sfx
    sfx.find('metal impact heavy')            -> [(id, score, desc)]
    sfx.place(BUF, SR, 'impact-medium-firm', t_meet, gain_db=-6, pan=0)   # aligns the sound's sync point to t_meet
Rule from the kit: start = t_meet - sync.at (sync.at = the part of the sound that should meet the moment).
"""
import json, os, re, functools
import numpy as np, soundfile as sf
from scipy.signal import resample_poly

ROOT = os.path.dirname(os.path.abspath(__file__))
_pick = lambda *n: next((os.path.join(ROOT, x) for x in n if os.path.isdir(os.path.join(ROOT, x, 'audio')) or os.path.isfile(os.path.join(ROOT, x, 'sounds.json'))), os.path.join(ROOT, n[0]))
KIT, OGI = _pick('sfx-kit', 'wyzowl-sfx-kit'), _pick('open-game-sfx-index', 'open-game-sfx')

@functools.lru_cache(None)
def catalog():
    cat = {}
    k = json.load(open(os.path.join(KIT, 'sounds.json')))
    for s in k['sounds']:
        cat[s['id']] = {'id': s['id'], 'src': 'wyzowl', 'file': os.path.join(KIT, s['file']), 'category': s['category'], 'desc': s.get('description', ''),
                        'tags': s.get('tags', []) + s.get('use_for', []), 'avoid': s.get('avoid_for', []), 'dur': s.get('duration', 0), 'sync': s.get('sync', {}).get('at', 0.0),
                        'vo_db': s.get('under_voiceover_db', -6)}
    o = json.load(open(os.path.join(OGI, 'index.json')))
    for s in o['sounds']:
        f = s.get('file_wav') or s.get('file_ogg') or s.get('file_mp3')
        if not f: continue
        cat['ogi:' + s['id']] = {'id': 'ogi:' + s['id'], 'src': 'kenney/oga', 'file': os.path.join(OGI, f), 'category': s.get('category', ''), 'desc': s.get('title', ''),
                                 'tags': s.get('tags', []) + s.get('use_cases', []) + s.get('mood', []), 'avoid': [], 'dur': s.get('duration_sec', 0), 'sync': 0.0, 'vo_db': -6}
    return cat

def find(query, n=12, src=None):
    words = [w for w in re.split(r'\W+', query.lower()) if w]
    out = []
    for c in catalog().values():
        if src and c['src'] != src: continue
        hay = ' '.join([c['id'], c['category'], c['desc']] + c['tags']).lower()
        sc = sum(3 if w in c['id'].lower() else (1 if w in hay else 0) for w in words)
        if sc: out.append((c['id'], sc, c['desc'][:70], round(c['dur'], 2)))
    return sorted(out, key=lambda r: -r[1])[:n]

@functools.lru_cache(None)
def load(sid, sr=48000):
    c = catalog()[sid]; a, r = sf.read(c['file'], always_2d=True); a = a.mean(1)
    if r != sr: g = np.gcd(int(r), sr); a = resample_poly(a, sr // g, int(r) // g)
    pk = np.abs(a).max() or 1.0; return (a / pk).astype(np.float64), c['sync']

def place(buf, sr, sid, t_meet, gain_db=-6.0, pan=0.0, rate=1.0, lp=None):
    """Mix sound `sid` into stereo `buf` (N x 2) so its sync point lands on t_meet (seconds)."""
    a, sync = load(sid, sr)
    if rate != 1.0: a = np.interp(np.arange(0, len(a), rate), np.arange(len(a)), a); sync /= rate
    if lp:
        from scipy.signal import butter, sosfilt; a = sosfilt(butter(4, lp, fs=sr, output='sos'), a)
    i = int((t_meet - sync) * sr); g = 10 ** (gain_db / 20); gl, gr = np.sqrt(0.5 * (1 - pan)), np.sqrt(0.5 * (1 + pan))
    if i < 0: a = a[-i:]; i = 0
    n = min(len(a), len(buf) - i)
    if n <= 0: return
    buf[i:i + n, 0] += a[:n] * g * gl; buf[i:i + n, 1] += a[:n] * g * gr

if __name__ == '__main__':
    import sys; print(len(catalog()), 'sounds'); [print(r) for r in find(' '.join(sys.argv[1:]) or 'whoosh')]
