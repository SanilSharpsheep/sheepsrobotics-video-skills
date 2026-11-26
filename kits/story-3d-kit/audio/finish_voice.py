"""Turn the raw Kokoro take into the files the video reads.

Run from the video folder after `python audio/tts.py`:
    python audio/finish_voice.py [--tempo 1.1]

In:  vo_tight.wav + sentence_times_raw.json   (written by audio/tts.py)
Out: voice_only.wav                           (sped up, loudness -14 LUFS)
     public/voiceover.wav                     (copy of voice_only.wav; audio/sound.py later overwrites it with the full mix)
     src/sentence_times.json                  (sentence start/end in seconds, scaled to the new tempo)
Needs ffmpeg on PATH.
"""
import json, os, shutil, subprocess, sys

tempo = float(sys.argv[sys.argv.index('--tempo') + 1]) if '--tempo' in sys.argv else 1.1
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', 'vo_tight.wav',
                '-af', f'atempo={tempo},loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', 'voice_only.wav'], check=True)
times = json.load(open('sentence_times_raw.json'))
for t in times:
    t['start'] = round(t['start'] / tempo, 3)
    t['end'] = round(t['end'] / tempo, 3)
os.makedirs('src', exist_ok=True); os.makedirs('public', exist_ok=True)
json.dump(times, open('src/sentence_times.json', 'w'), indent=1)
shutil.copy('voice_only.wav', 'public/voiceover.wav')
print(f'{len(times)} sentences, {times[-1]["end"]:.2f} s -> src/sentence_times.json, public/voiceover.wav')
