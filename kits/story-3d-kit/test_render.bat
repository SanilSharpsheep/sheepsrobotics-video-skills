call npm install
set TEMP=%~dp0tmp
set TMP=%~dp0tmp
if not exist tmp mkdir tmp
if not exist out mkdir out
call npx remotion render src/index.jsx Encoder out\test_30f.mp4 --frames=0-29 --gl=angle --concurrency=4
pause
