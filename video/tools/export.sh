#!/usr/bin/env bash
# Adds the beat-matched music to a recorded walkthrough and writes the final MP4.
# Usage: export.sh <recorded walk.mp4> <final out.mp4>
set -euo pipefail
T="$(cd "$(dirname "$0")" && pwd -W)"
IN="$1"; OUT="$2"; TMP="${OUT%.mp4}.part.mp4"
ffmpeg -v error -y -i "$IN" -i "$T/music_edit.wav" \
  -filter_complex "[0:v]noise=alls=3:allf=t,format=yuv420p[v]" \
  -map "[v]" -map 1:a -t 60 \
  -c:v libx264 -preset slow -crf 16 -profile:v high -level 4.2 -r 60 -g 120 \
  -c:a aac -b:a 320k -movflags +faststart "$TMP"
mv -f "$TMP" "$OUT"
echo "exported $OUT"
