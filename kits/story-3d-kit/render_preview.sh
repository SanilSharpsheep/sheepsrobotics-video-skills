#!/bin/bash
B=${CHROME_PATH:-$(ls -d /opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell 2>/dev/null | head -1)}
BX=${B:+--browser-executable=$B}
mkdir -p build
for r in 0-399 400-799 800-1222; do
  npx remotion render src/index.jsx Encoder build/part_$r.mp4 --frames=$r --scale=0.75 --gl=swangle $BX --concurrency=2 --image-format=jpeg --jpeg-quality=92 --crf=16 > build/log_$r.txt 2>&1 || echo FAIL $r >> build/fail.txt
done
echo done > build/DONE
