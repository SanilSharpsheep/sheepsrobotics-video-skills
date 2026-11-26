import json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
import os; KD = os.environ.get('KOKORO_DIR', os.path.expanduser('~/kokoro')); k = Kokoro(os.path.join(KD, 'kokoro-v1.0.onnx'), os.path.join(KD, 'voices-v1.0.bin'))
L=["This robot drove exactly two meters, and it never once looked at the floor.",
"Leo measured it twice, because he didn't believe it.",
"So how does a robot know how far it went?",
"You see, inside the motor is a sensor that counts every bit of every turn.",
"It's called an encoder.",
"Magnets spin past tiny sensors, and each pass sends a little electric tick.",
"This motor makes forty-two ticks every turn.",
"Count the ticks, divide by forty-two, and you know how many times the motor turned.",
"Through the gearbox, that tells you how far the wheel turned, and the wheel's distance around tells you how far the robot rolled.",
"So the robot stops right at two meters.",
"Leo's tape measure agrees. He's still checking."]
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
    times.append({"i":i+1,"start":round(t,3),"end":round(t+len(a)/sr,3),"text":l}); out.append(a); out.append(np.zeros(int(gap*sr))); t+=len(a)/sr+gap
sf.write('vo_tight.wav',np.concatenate(out),SR); json.dump(times,open('sentence_times_raw.json','w'),indent=1)
print('dur',round(t,2))
