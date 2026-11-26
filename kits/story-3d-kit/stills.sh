#!/bin/bash
# usage: ./stills.sh prefix f1 f2 ...   (renders half-scale stills, then a sheet)
B=${CHROME_PATH:-$(ls -d /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell 2>/dev/null | head -1)}
BX=${B:+--browser-executable=$B}
P=$1; shift
for f in "$@"; do npx remotion still src/index.jsx Encoder stills/${P}_$f.png --frame=$f --scale=0.5 --gl=swangle $BX 2>&1 | grep -iE "error|exception" | head -5; done
python3 - "$P" "$@" <<'PY'
import sys
from PIL import Image, ImageDraw
P=sys.argv[1]; fs=sys.argv[2:]
ims=[]
for f in fs:
    try: im=Image.open(f'stills/{P}_{f}.png').convert('RGB').resize((270,480))
    except Exception: im=Image.new('RGB',(270,480),'red')
    ImageDraw.Draw(im).text((6,6),f,fill=(255,255,0)); ims.append(im)
cols=min(6,len(ims)); rows=(len(ims)+cols-1)//cols
s=Image.new('RGB',(270*cols,480*rows))
for i,im in enumerate(ims): s.paste(im,((i%cols)*270,(i//cols)*480))
s.save(f'stills/{P}_sheet.jpg',quality=88)
PY
