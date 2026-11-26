call npm install
set TEMP=%~dp0tmp
set TMP=%~dp0tmp
if not exist tmp mkdir tmp
if not exist out mkdir out
call npx remotion render src/index.jsx Encoder out\preview_silent.mp4 --scale=0.75 --gl=angle --concurrency=4 --image-format=jpeg
call npx remotion ffmpeg -y -i out\preview_silent.mp4 -i public\voiceover.wav -map 0:v:0 -map 1:a:0 -c:v libx264 -crf 20 -c:a aac -b:a 160k -shortest out\preview.mp4
pause
