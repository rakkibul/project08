#!/usr/bin/env bash
# Puts the recorded swarm take (work/swarm/swarm.mp4, 1040x1100) inside the browser frame
# (work/bg.png + work/mask.png from frame.mjs) and adds the first 18 s of the music edit.
# Output: video/halcyon-swarm.mp4 (1080x1920, 60 fps).
set -euo pipefail
T="$(cd "$(dirname "$0")" && pwd -W)"
OUT="$T/../halcyon-swarm.mp4"; TMP="${OUT%.mp4}.part.mp4"
cd "$T"
ffmpeg -v error -y \
  -loop 1 -framerate 60 -i work/bg.png \
  -i work/swarm/swarm.mp4 \
  -loop 1 -framerate 60 -i work/mask.png \
  -i music_edit.wav \
  -filter_complex "[1:v]format=rgba[c];[2:v]format=gray[m];[c][m]alphamerge[cm];[0:v][cm]overlay=20:414:shortest=1,noise=alls=2:allf=t,format=yuv420p[v];[3:a]atrim=0:18,asetpts=PTS-STARTPTS,afade=t=out:st=17.1:d=0.9[a]" \
  -map "[v]" -map "[a]" -t 18 \
  -c:v libx264 -preset slow -crf 16 -profile:v high -level 4.2 -r 60 -g 120 \
  -c:a aac -b:a 320k -movflags +faststart "$TMP"
mv -f "$TMP" "$OUT"
echo "exported $OUT"
