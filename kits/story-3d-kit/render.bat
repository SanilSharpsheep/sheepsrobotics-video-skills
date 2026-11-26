call npm install
set TEMP=%~dp0tmp
set TMP=%~dp0tmp
if not exist tmp mkdir tmp
if not exist out mkdir out
call npx remotion render src/index.jsx Encoder out\full_silent.mp4 --gl=angle --concurrency=4 --image-format=jpeg --jpeg-quality=92 --crf=17
call npx remotion ffmpeg -y -i out\full_silent.mp4 -i public\voiceover.wav -map 0:v:0 -map 1:a:0 -vf scale=1080:1920:flags=lanczos -c:v libx264 -crf 17 -preset medium -c:a aac -b:a 192k -shortest out\final.mp4
pause
