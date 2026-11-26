"""Estimated sentence timing so you can build and check stills before the voice-over exists.

    python audio/estimate_times.py            # reads the lines from audio/tts.py (the L = [...] list)

Writes src/sentence_times.json at 3.35 words per second with a 0.3 s gap between sentences.
Replace it with real timing (audio/tts.py + audio/finish_voice.py) before rendering the final.
"""
import ast, json, os, re

WPS, GAP = 3.35, 0.3
src = open(os.path.join('audio', 'tts.py'), encoding='utf-8').read()
m = re.search(r'^L\s*=\s*(\[.*?\])\s*$', src, flags=re.S | re.M)
lines = ast.literal_eval(m.group(1))
t, out = 0.0, []
for i, l in enumerate(lines):
    d = max(1.2, len(l.split()) / WPS)
    out.append({'i': i + 1, 'start': round(t, 3), 'end': round(t + d, 3), 'text': l})
    t += d + GAP
os.makedirs('src', exist_ok=True)
json.dump(out, open('src/sentence_times.json', 'w'), indent=1)
print(f'{len(out)} sentences, about {t:.1f} s (estimated) -> src/sentence_times.json')
