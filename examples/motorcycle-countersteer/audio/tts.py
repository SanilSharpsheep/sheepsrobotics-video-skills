import json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
import os; KD = os.environ.get('KOKORO_DIR', os.path.expanduser('~/kokoro')); k = Kokoro(os.path.join(KD, 'kokoro-v1.0.onnx'), os.path.join(KD, 'voices-v1.0.bin'))
L=["To turn a motorcycle left at highway speed, the rider first steers the front wheel right.",
"It sounds backwards, but every rider does it, most without ever noticing.",
"Press the left grip forward, and the front wheel points right for a split second.",
"The tires run out from under the bike, so the whole machine starts to fall left.",
"Now it's leaning, and a leaning wheel rolls in a curve, like a coin tipped on a table.",
"The front wheel swings back into the lean, and the bike carves left.",
"But why doesn't it just fall over?",
"You see, the turn flings the bike outward while gravity pulls it in, and the lean is where the two cancel.",
"Faster, or a tighter bend, means more lean. At sixty here, about thirty-five degrees.",
"So the quickest way to turn left is, for a moment, to turn right."]
GAPS={2:0.9, 6:0.6, 9:0.7}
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
