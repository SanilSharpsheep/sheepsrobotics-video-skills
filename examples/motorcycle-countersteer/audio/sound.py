# Motorcycle: synthesized inline-4 engine, wind and tyre noise + CC0 library SFX (Wyzowl SFX Kit via ~/sfxlib) + original score + mix.
import json, numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
import soundfile as sf
SR = 48000; FPS = 30
T = json.load(open('sentence_times.json'))
LF = [(t['start'] * FPS, t['end'] * FPS, t['text'].lower()) for t in T]
CUT = [0 if i == 0 else round(l[0]) - 3 for i, l in enumerate(LF)]
DURF = round(LF[-1][1]) + 62
def Wf(line, word, occ=1):
    f0, f1, txt = LF[line - 1]; idx = -1; fr = 0
    for _ in range(occ): idx = txt.index(word.lower(), fr); fr = idx + 1
    return round(f0 + (f1 - f0) * idx / len(txt))
E = {'CUT': CUT, 'DURATION': DURF}
DUR = DURF / FPS; N = int(SR * DUR)
rng = np.random.default_rng(7)
def bp(x, lo, hi, o=4): return sosfilt(butter(o, [lo, hi], btype='band', fs=SR, output='sos'), x)
def lp(x, f, o=4): return sosfilt(butter(o, f, btype='low', fs=SR, output='sos'), x)
def hp(x, f, o=4): return sosfilt(butter(o, f, btype='high', fs=SR, output='sos'), x)
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / d)
def tone(f, dur, a=0.002, d=0.3, harm=((1, 1),)):
    m = int(dur * SR); t = np.arange(m) / SR; f = np.broadcast_to(f, (m,)) if np.ndim(f) else np.full(m, f); ph = 2 * np.pi * np.cumsum(f) / SR
    return sum(g * np.sin(ph * h) for h, g in harm) * env(m, a, d)
SFX = np.zeros((N, 2)); MUS = np.zeros((N, 2))
def add(buf, sig, t0, g=1.0, pan=0.0):
    i = int(t0 * SR)
    if i >= N: return
    if i < 0: sig = sig[-i:]; i = 0
    n = min(len(sig), N - i); gl, gr = np.sqrt(0.5 * (1 - pan)), np.sqrt(0.5 * (1 + pan))
    buf[i:i + n, 0] += sig[:n] * g * gl; buf[i:i + n, 1] += sig[:n] * g * gr

import sys, os
sys.path.insert(0, os.environ.get('SFXLIB', os.path.expanduser('~/sfxlib'))); import sfx as LIB
F = lambda f: f / FPS
def lib(sid, t, g_db, pan=0.0, lpf=None, rate=1.0): LIB.place(SFX, SR, sid, t, g_db, pan, rate, lpf)
SLOW = [1, 1, 0.1, 0.08, 0.05, 0.06, 0.02, 0.03, 0.15, 1]
def shot(f):
    i = 0
    while i + 1 < len(CUT) and f >= CUT[i + 1]: i += 1
    return i
REW = 16
fr = np.arange(DURF + 2); sl = np.array([SLOW[shot(f)] for f in fr], float)
rew = np.array([1.0 if (shot(f) == 1 and f >= CUT[2] - REW) else 0.0 for f in fr])
tS = np.arange(N) / SR; sS = np.interp(tS * FPS, fr, sl); rS = np.interp(tS * FPS, fr, rew)
sS = np.where(rS > 0.5, 2.5, sS)  # rewind: everything runs fast (and backwards, but noise doesn't care)
# ---- inline-4 at ~9000 rpm: firing at 300 Hz with harmonics + intake roar; slow-mo drops it to a deep throb ----
rpm = 9000 * np.ones(N); i1 = int(F(CUT[1] - 20) * SR); rpm[:i1] = 9000 + 300 * np.sin(2 * np.pi * 0.3 * tS[:i1])
fire = rpm / 60 * 2 * sS; ph = 2 * np.pi * np.cumsum(fire) / SR
eng = sum(a * np.sin(h * ph + h) for h, a in [(1, 1.0), (2, 0.55), (3, 0.35), (4, 0.22), (0.5, 0.4), (6, 0.12)])
eng = lp(eng * (1 + 0.25 * np.sin(ph * 0.5)), 2500) + 0.25 * lp(rng.standard_normal(N), 600) * (0.3 + 0.7 * sS)
add(SFX, eng * 0.12, 0, 1.0)
# wind + tyre roar follow real speed; muffled in slow motion
wind = bp(rng.standard_normal(N), 300, 5000) * sS + lp(rng.standard_normal(N), 250) * (1 - sS) * 0.6
add(SFX, wind * 0.09, 0, 1.0)
# ---- library SFX (CC0, Wyzowl SFX Kit) on their sync points ----
lib('whoosh-fast-medium', F(70), -12, 0.4)                                 # camera swings past the bike
lib('reverse-whoosh-long-strong', F(CUT[2]), -10)                          # rewind
lib('boom-drop-soft', F(CUT[2]), -14)                                      # into slow motion
lib('data-tick', F(CUT[2] + 4), -20)
lib('foley-plastic-slide', F(Wf(3, 'press')), -14)                         # grip pushed
lib('mechanical-switch-light', F(Wf(3, 'right') - 4), -16)
lib('whoosh-slow-soft', F(Wf(4, 'tires')), -15, 0.4); lib('whoosh-slow-soft', F(Wf(4, 'fall')), -15, -0.4)
lib('data-tick', F(Wf(4, 'bike') - 6), -18)
lib('money-coin-spin', F(Wf(5, 'coin')), -12)
lib('whoosh-medium-soft', F(Wf(6, 'swings')), -15)
lib('boom-hit-soft', F(CUT[6]), -14)                                       # the freeze
lib('data-tick', F(Wf(8, 'gravity') - 6), -18); lib('data-tick', F(Wf(8, 'flings') - 6), -18); lib('shimmer-short-soft', F(Wf(8, 'cancel')), -16)
lib('data-chart-reveal', F(CUT[8] + 4), -16)
lib('riser-2s-soft', F(CUT[9]), -14)                                       # back to real time
lib('whoosh-medium-hard', F(CUT[9]), -11)
# ---------------- score (original): warm sunset groove -> sparse pads in slow motion -> groove back ----------------
BPM = 104; beat = 60 / BPM
NOTE = lambda n: 440 * 2 ** ((n - 69) / 12)
def pad(t0, t1, notes, g, lpf=1200):
    n = int((t1 - t0) * SR); tt = np.arange(n) / SR; x = sum(np.sin(2 * np.pi * NOTE(nn) * (1 + 0.002 * k) * tt) + 0.3 * np.sin(2 * np.pi * NOTE(nn) * 2.003 * tt) for k, nn in enumerate(notes))
    add(MUS, lp(x, lpf) * np.minimum(1, tt / 1.0) * np.minimum(1, (t1 - t0 - tt) / 0.8), t0, g)
def pluck(fq, dur=0.3): m = int(dur * SR); tt = np.arange(m) / SR; return lp(np.sign(np.sin(2 * np.pi * fq * tt)) * 0.4 + np.sin(2 * np.pi * fq * tt), 1800) * env(m, 0.002, dur * 0.35)
def kick(): m = int(0.3 * SR); tt = np.arange(m) / SR; return np.sin(2 * np.pi * np.cumsum(50 + 90 * np.exp(-tt / 0.03)) / SR) * env(m, 0.001, 0.12)
def hat(): m = int(0.05 * SR); return hp(rng.standard_normal(m), 7000) * env(m, 0.001, 0.015)
prog = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]]
def groove(t0, t1):
    t = t0; i = 0
    while t < t1 - 0.05:
        ch = prog[(i // 8) % 4]; st = i % 8
        if st in (0, 3, 6): add(MUS, pluck(NOTE(ch[0])), t, 0.4)
        if st % 4 == 0: add(MUS, kick(), t, 0.45)
        add(MUS, hat(), t, 0.05, 0.3)
        if st == 0: [add(MUS, pluck(NOTE(n), 0.6), t, 0.05, -0.3 + 0.25 * k) for k, n in enumerate(ch[1:])]
        t += beat / 2; i += 1
groove(0, F(CUT[2] - REW))
pad(F(CUT[2]), F(CUT[9]), [45, 52, 57, 60, 64], 0.035, 900)
for k, f0 in enumerate([CUT[3], CUT[5], CUT[7], CUT[8]]): pad(F(f0), F(f0) + 3, [69, 72, 76] if k % 2 == 0 else [67, 71, 74], 0.015, 2200)
groove(F(CUT[9]), DUR - 1.0); pad(DUR - 2.2, DUR, [45, 57, 61, 64, 69], 0.05, 2500)

# ---------- mix ----------
v, vsr = sf.read('voice_only.wav')
if v.ndim > 1: v = v.mean(1)
if vsr != SR:
    from scipy.signal import resample_poly; v = resample_poly(v, SR, vsr)
V = np.zeros(N); V[:min(N, len(v))] = v[:N]
e = np.convolve(np.abs(V), np.ones(int(0.05 * SR)) / int(0.05 * SR), 'same'); key = (e > 0.02).astype(float)
key = np.convolve(key, np.ones(int(0.25 * SR)) / int(0.25 * SR), 'same'); duck = 10 ** (-6 * np.clip(key, 0, 1) / 20)
def rms(x): return np.sqrt(np.mean(x ** 2) + 1e-12)
mus = MUS * duck[:, None]; mus *= (rms(V) * 10 ** (-13 / 20)) / rms(mus.mean(1))
sfx = SFX * (rms(V) * 10 ** (-10 / 20)) / rms(SFX.mean(1))
mix = np.stack([V, V], 1) * 0.92 + mus + sfx
mix /= max(1.0, np.abs(mix).max() / 0.95)
wavfile.write('mix_raw.wav', SR, mix.astype(np.float32))
wavfile.write('stem_music.wav', SR, mus.astype(np.float32)); wavfile.write('stem_sfx.wav', SR, sfx.astype(np.float32))
print('ok', round(DUR, 2), 'voice', round(len(v) / SR, 2))
