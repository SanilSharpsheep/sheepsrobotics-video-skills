# Synthesized SFX + original score + mix for "Metal that remembers its shape (Nitinol)".
import json, numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
import soundfile as sf
SR = 48000; FPS = 30
E = json.load(open('events.json')); CUT = E['CUT']
DUR = E['DURATION'] / FPS; N = int(SR * DUR)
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
# (header above reused from the Nitinol v2 kit: filters, env, tone, add)
# ---------------- Mecanum: "How a robot drives sideways without turning" ----------------
F = lambda f: f / FPS
def rng_of(k): return F(CUT[k]), (F(CUT[k + 1]) if k + 1 < len(CUT) else DUR)
def noise(d): return rng.standard_normal(max(1, int(d * SR)))
def motor(t0, t1, f0=180, f1=260, g=1.0, pan=0.0):  # brushless whine + gearbox buzz + roller patter, speed envelope
    n = int((t1 - t0) * SR); tt = np.arange(n) / SR; v = np.sin(np.pi * np.clip(tt / (t1 - t0), 0, 1)) ** 0.7
    f = f0 + (f1 - f0) * v; ph = 2 * np.pi * np.cumsum(f) / SR
    s = (np.sin(ph) * 0.5 + 0.35 * np.sin(2 * ph) + 0.2 * np.sin(3.01 * ph)) * v
    s += bp(rng.standard_normal(n), 900, 4000) * 0.35 * v * (0.6 + 0.4 * (np.sin(2 * np.pi * 9 * v * tt * 4) > 0))
    add(SFX, s, t0, 0.22 * g, pan)
def zip_(t0, up=True, g=1.0, pan=0.0):  # arrow draw
    m = int(0.22 * SR); tt = np.arange(m) / SR; f = (900 + 2200 * tt / 0.22) if up else (2600 - 1500 * tt / 0.22)
    add(SFX, np.sin(2 * np.pi * np.cumsum(f) / SR) * env(m, 0.005, 0.1) * 0.5 + bp(rng.standard_normal(m), 3000, 9000) * env(m, 0.003, 0.06) * 0.4, t0, 0.18 * g, pan)
def whoosh(t0, d=0.6, g=1.0):
    m = int(d * SR); tt = np.arange(m) / SR; s = bp(rng.standard_normal(m), 300, 3000) * np.sin(np.pi * tt / d) ** 2
    add(SFX, s, t0, 0.35 * g)
def poof(t0, g=1.0):
    m = int(0.35 * SR); add(SFX, lp(rng.standard_normal(m), 1200) * env(m, 0.003, 0.08) + tone(220, 0.35, 0.002, 0.08) * 0.4, t0, 0.35 * g)
def chime(t0, notes, g=1.0):
    for j, n in enumerate(notes): add(SFX, tone(440 * 2 ** ((n - 69) / 12), 1.2, 0.002, 0.45, ((1, 1), (2, 0.25), (3, 0.1))), t0 + j * 0.035, 0.1 * g, -0.3 + 0.2 * j)

# ---------------- Encoder: robot run, tape measure, ticking sensors, math dings ----------------
for k in [0, 1, 2, 9, 10]:
    a, b = rng_of(k); add(SFX, lp(noise(b - a), 220) * 0.04, a)
motor(F(8), F(100), 160, 260, 1.0)                         # robot drive (motor() from the kit)
m = int(0.15 * SR); add(SFX, lp(rng.standard_normal(m), 600) * env(m, 0.002, 0.05), F(100), 0.25)  # stops
n = int(1.1 * SR); tt = np.arange(n) / SR; add(SFX, bp(rng.standard_normal(n), 1500, 6000) * (0.5 + 0.5 * (np.sin(2 * np.pi * 30 * tt) > 0)) * np.exp(-tt / 0.6), F(CUT[1]) + 0.2, 0.15, 0.4)  # tape zips out
m = int(0.08 * SR); add(SFX, hp(rng.standard_normal(m), 2500) * env(m, 0.001, 0.02), F(CUT[1]) + 1.4, 0.2, 0.4)   # tape click
whoosh(F(CUT[3]) - 0.25, 0.5)
# ticks: slow clicks while the rotor turns slowly, 42 quick clicks for one turn, then a buzz
t0, t1 = F(E['ft']) - 4 / FPS, F(E['turn']) + 4 / FPS
for i in range(42): m = int(0.008 * SR); add(SFX, hp(rng.standard_normal(m), 3000) * env(m, 0.0005, 0.002) + tone(2400, 0.008, 0.0005, 0.002) * 0.4, t0 + (t1 - t0) * (i + 0.5) / 42, 0.12, 0.3)
tk = F(E['tick']) - 0.2
for i in range(int((t0 - tk) * 6)): m = int(0.008 * SR); add(SFX, tone(2400, 0.008, 0.0005, 0.002), tk + i / 6, 0.08, 0.3)
chime(t1, [76, 83])
chime(F(E['divide']) + 0.3, [69, 76])
for k, w in enumerate(['wheel', 'robot']): chime(F(E[w]) + 0.2, [72 + 3 * k, 79 + 3 * k])
motor(F(E['wheel']) - 0.1, F(E['robot']) + 0.5, 90, 140, 0.6)
motor(F(CUT[9]) + 0.1, F(E['stops']) + 0.3, 140, 200, 0.8); chime(F(E['stops']) + 0.3, [69, 76, 81, 85])
m = int(0.4 * SR); add(SFX, tone(330, 0.4, 0.005, 0.15) * 0.7 + tone(262, 0.4, 0.005, 0.15) * 0.5, F(E['checking']) + 0.3, 0.12)

# ---------------- score: bright synth-pluck groove (original), cold arps for the explainer ----------------
BPM = 112; beat = 60 / BPM
NOTE = lambda n: 440 * 2 ** ((n - 69) / 12)
def pluck(fq, dur=0.35, bright=0.6):
    m = int(dur * SR); tt = np.arange(m) / SR; s = np.sign(np.sin(2 * np.pi * fq * tt)) * 0.4 + np.sin(2 * np.pi * fq * tt)
    return lp(s, 900 + 3000 * bright) * env(m, 0.002, dur * 0.35)
def kick(): m = int(0.3 * SR); tt = np.arange(m) / SR; return np.sin(2 * np.pi * np.cumsum(50 + 90 * np.exp(-tt / 0.03)) / SR) * env(m, 0.001, 0.12)
def hat(): m = int(0.05 * SR); return hp(rng.standard_normal(m), 7000) * env(m, 0.001, 0.015)
def clap(): m = int(0.15 * SR); return bp(rng.standard_normal(m), 900, 4000) * env(m, 0.002, 0.05)
def bell(fq, dur=0.8): m = int(dur * SR); tt = np.arange(m) / SR; return (np.sin(2 * np.pi * fq * tt) + 0.3 * np.sin(2 * np.pi * fq * 3.01 * tt) * np.exp(-tt / 0.1)) * env(m, 0.002, dur * 0.4)
prog = [[57, 64, 69, 72], [53, 65, 69, 72], [48, 64, 67, 72], [55, 62, 67, 71]]  # Am, F, C, G
mel = [76, 0, 74, 72, 0, 74, 76, 79, 76, 0, 72, 74, 0, 72, 69, 0]
def groove(t0, t1, mood='full'):
    t = t0; i = 0
    while t < t1 - 0.05:
        bar = (i // 8) % 4; step = i % 8; ch = prog[bar]
        if step in (0, 3, 6): add(MUS, pluck(NOTE(ch[0] - 12), 0.3, 0.2), t, 0.45, 0)
        if mood != 'sparse':
            if step % 4 == 0: add(MUS, kick(), t, 0.5)
            if step % 4 == 2: add(MUS, clap(), t, 0.12, 0.1)
            add(MUS, hat(), t, 0.05 if step % 2 else 0.08, 0.35)
        if step in (0, 4) and mood != 'sparse': [add(MUS, pluck(NOTE(n), 0.5, 0.3), t, 0.05, -0.3 + 0.25 * k) for k, n in enumerate(ch[1:])]
        mn = mel[i % 16]
        if mood == 'full' and mn: add(MUS, pluck(NOTE(mn), 0.25, 0.9), t + 0.005, 0.1, 0.25)
        t += beat / 2; i += 1
def cold(t0, t1):
    n = int((t1 - t0) * SR); tt = np.arange(n) / SR
    add(MUS, lp(np.sin(2 * np.pi * NOTE(45) * tt) + 0.5 * np.sin(2 * np.pi * NOTE(52) * tt), 500) * np.minimum(1, tt / 0.6) * 0.14, t0)
    t = t0 + 0.1; k = 0; arp = [69, 72, 76, 81, 76, 72]
    while t < t1: add(MUS, bell(NOTE(arp[k % 6] + 12)), t, 0.05, -0.4 + 0.15 * (k % 6)); t += beat / 2; k += 1
    t = t0; 
    while t < t1: add(MUS, kick(), t, 0.25); t += beat * 2
groove(0.0, F(CUT[2]) - 0.2, 'full')
groove(F(CUT[2]), F(CUT[3]) - 0.3, 'sparse')
cold(F(CUT[3]) + 0.05, F(CUT[9]) - 0.2)
groove(F(CUT[9]), DUR - 0.8, 'full')
for k, nn in enumerate([57, 64, 69, 72, 76]): add(MUS, bell(NOTE(nn), 1.8), F(E['checking']) + 0.5 + k * 0.03, 0.08, -0.4 + 0.2 * k)
fade = np.ones(N); fade[-int(0.3 * SR):] = np.linspace(1, 0, int(0.3 * SR)); MUS *= fade[:, None]; SFX *= fade[:, None]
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
sfx = SFX * (rms(V) * 10 ** (-13 / 20)) / rms(SFX.mean(1))
mix = np.stack([V, V], 1) * 0.92 + mus + sfx
mix /= max(1.0, np.abs(mix).max() / 0.95)
wavfile.write('mix_raw.wav', SR, mix.astype(np.float32))
wavfile.write('stem_music.wav', SR, mus.astype(np.float32)); wavfile.write('stem_sfx.wav', SR, sfx.astype(np.float32))
print('ok', round(DUR, 2), 'voice', round(len(v) / SR, 2))
