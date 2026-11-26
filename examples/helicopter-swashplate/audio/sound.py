# Helicopter: synthesized rotor/turbine/rain/sea + CC0 library SFX (Wyzowl SFX Kit via ~/sfxlib) + original score + mix.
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
def noise(d): return rng.standard_normal(max(1, int(d * SR)))
def lib(sid, t, g_db, pan=0.0, lpf=None, rate=1.0): LIB.place(SFX, SR, sid, t, g_db, pan, rate, lpf)
sm = lambda u: np.clip(u, 0, 1) ** 2 * (3 - 2 * np.clip(u, 0, 1))
def ramp(f, a, d=20): return float(sm((f - a) / d))
def shot(f):
    i = 0
    while i + 1 < len(CUT) and f >= CUT[i + 1]: i += 1
    return i
# --- replicate story.js time: slow factor per frame, rotor angle ---
def slow(f):
    i = shot(f)
    if i == 0 or i == 9: return 1.0
    if i == 1: return 1 - 0.89 * ramp(f, CUT[1] + 6, 44)
    return [0, 0, 0.11, 0.3, 0.11, 0.3, 0.3, 0.11, 0.3][i]
fr = np.arange(DURF + 2); S = np.array([slow(f) for f in fr]); PSI = np.cumsum(37 * S) - 37 * S
col = np.array([0.32 + 0.68 * ramp(f, Wf(3, 'lift'), 26) * (1 - ramp(f, Wf(4, 'climbs') + 18, 30)) + 0.12 * ramp(f, Wf(4, 'climbs') + 18, 30) for f in fr])
tS = np.arange(N) / SR; sS = np.interp(tS * FPS, fr, S); psiS = np.interp(tS * FPS, fr, PSI); colS = np.interp(tS * FPS, fr, col)

# ---- main rotor: one blade slap each time a blade passes (every 90 deg); slow-mo = lower, longer, softer whomps ----
passes = np.where(np.diff(np.floor(psiS / 90)) > 0)[0]
for i in passes:
    s = sS[i]; c = colS[i]; t0 = i / SR; d = 0.05 + 0.35 * (1 - s); m = int(d * SR); tt = np.arange(m) / SR
    f0 = 38 + 34 * s
    x = np.sin(2 * np.pi * f0 * tt) * env(m, 0.002 + 0.02 * (1 - s), 0.025 + 0.12 * (1 - s)) + lp(rng.standard_normal(m), 250 + 1400 * s) * env(m, 0.001, 0.012 + 0.06 * (1 - s)) * (0.5 + 0.5 * c)
    add(SFX, x, t0, (0.32 + 0.25 * c) * (0.55 + 0.45 * s))
# turbine whine + gearbox hum: pitch follows time speed
ph = 2 * np.pi * np.cumsum(5200 * sS) / SR; ph2 = 2 * np.pi * np.cumsum(410 * sS) / SR
add(SFX, (0.025 * np.sin(ph) + 0.04 * np.sin(ph2) + 0.02 * np.sin(2.01 * ph2)) * (0.4 + 0.6 * sS), 0, 1.0)
# tail rotor buzz (off while it is stopped in shot 7, spins up on "propeller")
tail = np.ones(N); i6, i7 = int(F(CUT[6]) * SR), int(F(CUT[7]) * SR); tail[i6:i7] = 0
k0 = int(F(Wf(8, 'propeller') - 4) * SR); tail[i7:k0] = 0; tail[k0:k0 + int(0.6 * SR)] = np.linspace(0, 1, min(int(0.6 * SR), N - k0))
phT = 2 * np.pi * np.cumsum(4 * 4.6 * 3.08 * sS * tail) / SR
add(SFX, (np.sign(np.sin(phT)) * 0.5 + np.sin(phT)) * lp(np.abs(rng.standard_normal(N)), 3000) * 0.02 * tail, 0, 1.0)
# rain + wind + sea: full in real time, muffled + quieter in bullet time
rain = bp(rng.standard_normal(N), 1800, 9000); rain_m = lp(rng.standard_normal(N), 700)
add(SFX, rain * 0.09 * sS + rain_m * 0.05 * (1 - sS), 0, 1.0)
gust = 0.6 + 0.4 * np.sin(2 * np.pi * 0.11 * tS) * np.sin(2 * np.pi * 0.037 * tS + 1)
add(SFX, lp(rng.standard_normal(N), 380) * gust * (0.12 * sS + 0.05), 0, 1.0, -0.2)
add(SFX, lp(rng.standard_normal(N), 220) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.09 * tS * np.maximum(sS, 0.2))) * 0.14, 0, 1.0, 0.2)

# ---- library SFX (CC0, Wyzowl SFX Kit), placed on their sync points ----
lib('cinematic-thunder-big', F(52) + 0.35, -9, -0.4, lpf=2500)                  # distant strike (sound arrives after the flash)
lib('reverse-whoosh-medium-soft', F(CUT[1] + 40), -14)                          # time slows into bullet time
lib('boom-drop-soft', F(CUT[1] + 46), -14)
lib('click-toggle-on-soft', F(CUT[2] + 2), -20)                                 # controls strip appears
lib('data-tick', F(Wf(2, 'ring')), -18); lib('data-tick', F(Wf(3, 'twisting') - 4), -18); lib('data-tick', F(Wf(5, 'tilts')), -18); lib('data-tick', F(Wf(8, 'propeller')), -18)
# collective up: hydraulic hiss + the ring sliding home
def hyd(t0, d, g=1.0):
    n = int(d * SR); tt = np.arange(n) / SR; x = bp(rng.standard_normal(n), 900, 4200) * np.sin(np.pi * tt / d) ** 0.7 + 0.3 * np.sin(2 * np.pi * np.cumsum(180 + 60 * tt / d) / SR) * np.sin(np.pi * tt / d)
    add(SFX, x, t0, 0.05 * g)
hyd(F(Wf(3, 'lift')), 0.9); lib('mechanical-slider-light', F(Wf(3, 'lift') + 24), -15); lib('mechanical-latch-light', F(Wf(3, 'lift') + 26), -17)
lib('whoosh-medium-soft', F(Wf(4, 'lift') - 6), -16)                             # LIFT arrow
hyd(F(Wf(5, 'push')), 0.8); lib('mechanical-lock-light', F(Wf(5, 'push') + 22), -16)
lib('whoosh-slow-soft', F(Wf(6, 'tips') - 6), -15)                               # disc tips, thrust arrow
lib('bass-rumble-medium', F(Wf(7, 'spinning')) + 0.25, -12)                      # second strike, far away
lib('whoosh-slow-soft', F(Wf(7, 'shoves')), -15, 0.3)                            # body starts to turn
lib('whoosh-medium-soft', F(Wf(8, 'pushes') - 6), -16, -0.3)                     # PUSH arrow
lib('mechanical-switch-light', F(Wf(9, 'pedal') - 4), -14, -0.3); hyd(F(Wf(9, 'pedal') - 4), 0.6, 0.7)
lib('mechanical-switch-light', F(Wf(9, 'right') - 22), -14, 0.3); hyd(F(Wf(9, 'right') - 22), 0.6, 0.7)
lib('riser-2s-soft', F(CUT[9]), -14)                                             # back to real time on the flash
lib('cinematic-thunder-massive', F(CUT[9]), -6)
lib('boom-hit-medium', F(CUT[9]), -12)
# hoist winch
n = int((DUR - F(CUT[9] + 8)) * SR); tt = np.arange(n) / SR
add(SFX, (np.sin(2 * np.pi * np.cumsum(620 + 80 * np.minimum(1, tt / 1.5)) / SR) + 0.4 * bp(rng.standard_normal(n), 1200, 3000)) * np.minimum(1, tt / 0.3) * np.minimum(1, (n / SR - tt) / 0.5), F(CUT[9] + 8), 0.025)
lib('mechanical-ratchet-heavy', F(CUT[9] + 10), -18)

# ---------------- score (original): storm pulse -> bullet-time pads -> lift-off resolve ----------------
BPM = 120; beat = 60 / BPM
NOTE = lambda n: 440 * 2 ** ((n - 69) / 12)
def pad(t0, t1, notes, g, lpf=900):
    n = int((t1 - t0) * SR); tt = np.arange(n) / SR; x = sum(np.sin(2 * np.pi * NOTE(nn) * (1 + 0.002 * k) * tt) + 0.3 * np.sin(2 * np.pi * NOTE(nn) * 2.003 * tt) for k, nn in enumerate(notes))
    add(MUS, lp(x, lpf) * np.minimum(1, tt / 1.2) * np.minimum(1, (t1 - t0 - tt) / 1.0), t0, g)
def pulse(t0, t1, root, g):
    t = t0; k = 0
    while t < t1 - 0.05:
        m = int(0.18 * SR); tt = np.arange(m) / SR; fq = NOTE(root + (12 if k % 4 == 3 else 0)); x = lp(np.sign(np.sin(2 * np.pi * fq * tt)) * 0.5 + np.sin(2 * np.pi * fq * tt), 700) * env(m, 0.002, 0.06)
        add(MUS, x, t, g * (1.0 if k % 4 == 0 else 0.6)); t += beat / 4; k += 1
def drum(t0, t1, g, every=1.0):
    t = t0
    while t < t1: m = int(0.5 * SR); tt = np.arange(m) / SR; add(MUS, np.sin(2 * np.pi * np.cumsum(45 + 70 * np.exp(-tt / 0.04)) / SR) * env(m, 0.001, 0.2), t, g); t += beat * every
pad(0, F(CUT[1]) + 1.5, [38, 45, 53], 0.05); pulse(0, F(CUT[1] + 40), 38, 0.06); drum(0, F(CUT[1] + 40), 0.25, 2)
pad(F(CUT[1] + 40), F(CUT[9]), [38, 45, 50, 53], 0.04, 600)                     # D minor, slow and low under the explanation
drum(F(CUT[1] + 46), F(CUT[9]) - 0.3, 0.16, 4)                                   # slow heartbeat in bullet time
for k, sec in enumerate([(CUT[2], [62, 65, 69]), (CUT[4], [60, 65, 69]), (CUT[7], [58, 62, 65]), (CUT[8], [57, 61, 64])]):
    f0, ch = sec; pad(F(f0), F(f0) + 3.0, ch, 0.02, 2000)
pad(F(CUT[9]), DUR, [38, 45, 50, 54, 57], 0.055, 1400)                           # D major lift at the end
pulse(F(CUT[9]) + 0.3, DUR - 1.2, 38, 0.07); drum(F(CUT[9]) + 0.3, DUR - 1.2, 0.3, 1)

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
