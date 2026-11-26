import json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
import os; KD = os.environ.get('KOKORO_DIR', os.path.expanduser('~/kokoro')); k = Kokoro(os.path.join(KD, 'kokoro-v1.0.onnx'), os.path.join(KD, 'voices-v1.0.bin'))
L=["A helicopter's rotor spins at almost the same speed the whole flight, yet it can climb, hover, and fly sideways.",
"It all comes down to one ring under the blades.",
"Lift the collective, and the ring slides up, twisting every blade to take a bigger bite of air.",
"More bite, more lift, and the helicopter climbs.",
"Push the cyclic, and the ring tilts, so each blade bites harder on one side of the circle than the other.",
"The spinning disc tips forward, and the helicopter follows it.",
"But spinning that rotor one way shoves the body the other way.",
"You see, that's why there's a little sideways propeller on the tail. It pushes back so the body stays straight.",
"Press a pedal, and its blades twist too, swinging the nose left or right.",
"Three controls and one ring, steady enough to lift someone off a ship in a storm."]
GAPS={1:0.6, 2:0.9, 7:0.9}
def squeeze(a,sr,maxp=0.24,thr=0.012):
    w=int(0.01*sr); env=np.convolve(np.abs(a),np.ones(w)/w,'same'); q=env<thr; out=[];i=0;n=len(a)
    while i<n:
        j=i
        if q[i]:
            while j<n and q[j]: j+=1
            Lq=j-i; keep=min(Lq,int(maxp*sr)) if (i>0 and j<n) else min(Lq,int(0.03*sr)); out.append(a[i:i+keep])
        else:
            while j<n and not q[j]: j+=1
            out.append(a[i:j])
        i=j
    return np.concatenate(out)
out=[];times=[];t=0.0;gap=0.42;SR=24000
for i,l in enumerate(L):
    a,sr=k.create(l, voice='bm_george', speed=1.12, lang='en-gb'); a=squeeze(a,sr)
    times.append({"i":i+1,"start":round(t,3),"end":round(t+len(a)/sr,3),"text":l}); g=GAPS.get(i+1,gap); out.append(a); out.append(np.zeros(int(g*sr))); t+=len(a)/sr+g
sf.write('vo_tight.wav',np.concatenate(out),SR); json.dump(times,open('sentence_times_raw.json','w'),indent=1)
print('dur',round(t,2))
