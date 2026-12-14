#!/usr/bin/env bash
# Preview videos (T29, docs/STORE_ASSETS_PLAN.md §2) from the frames of scripts/record_preview.mjs.
#   bash scripts/encode_preview.sh landscape|portrait <framesRoot> <out.mp4>
# 1) the four segments (cart 5 s, staffed 4 s, night 4 s, skyline 5 s at 30 fps) → <framesRoot>/gameplay.mp4 with
#    0.3 s crossfades (17.1 s); 2) the cover still (1.5 s) crossfades (0.5 s) into the gameplay → 18.1 s.
# Landscape: 1920×1080. Portrait 1080×1620 (2:3): no black bars — the portrait cover is the backdrop (title on top),
# the full gameplay band below it and a native-resolution close-up band at the bottom.
# H.264 yuv420p, 30 fps, faststart, no audio. FFMPEG overrides the ffmpeg binary.
set -euo pipefail
MODE=${1:?landscape|portrait}; ROOT=${2:?frames root}; OUT=${3:?out.mp4}
FF=${FFMPEG:-ffmpeg}
GP="$ROOT/gameplay.mp4"
ENC=(-c:v libx264 -preset slow -pix_fmt yuv420p -color_range tv -r 30 -movflags +faststart -an)

if [ ! -f "$GP" ]; then
  "$FF" -hide_banner -loglevel error -y \
    -framerate 30 -i "$ROOT/cart/f%04d.jpg" -framerate 30 -i "$ROOT/staffed/f%04d.jpg" \
    -framerate 30 -i "$ROOT/night/f%04d.jpg" -framerate 30 -i "$ROOT/skyline/f%04d.jpg" \
    -filter_complex "[0]scale=in_range=pc:out_range=tv,format=yuv420p,settb=AVTB[a];[1]scale=in_range=pc:out_range=tv,format=yuv420p,settb=AVTB[b];[2]scale=in_range=pc:out_range=tv,format=yuv420p,settb=AVTB[c];[3]scale=in_range=pc:out_range=tv,format=yuv420p,settb=AVTB[d];\
[a][b]xfade=transition=fade:duration=0.3:offset=4.7[ab];[ab][c]xfade=transition=fade:duration=0.3:offset=8.4[abc];\
[abc][d]xfade=transition=fade:duration=0.3:offset=12.1,scale=out_range=tv,format=yuv420p[v]" \
    -map "[v]" -c:v libx264 -preset slow -crf 10 -pix_fmt yuv420p -color_range tv -r 30 -an "$GP"
fi

case "$MODE" in
  landscape)
    "$FF" -hide_banner -loglevel error -y -loop 1 -framerate 30 -t 1.5 -i "$ROOT/cover_1920x1080.png" -i "$GP" \
      -filter_complex "[0]format=yuv420p,settb=AVTB[c];[1]format=yuv420p,settb=AVTB[g];[c][g]xfade=transition=fade:duration=0.5:offset=1.0,scale=out_range=tv,format=yuv420p[v]" \
      -map "[v]" -crf 18 "${ENC[@]}" "$OUT" ;;
  portrait)
    "$FF" -hide_banner -loglevel error -y -loop 1 -framerate 30 -t 1.5 -i "$ROOT/cover_1080x1620.png" -i "$GP" \
      -loop 1 -framerate 30 -t 17.1 -i "$ROOT/cover_1080x1620.png" \
      -filter_complex "[1]split=2[g1][g2];[g1]scale=1080:608:flags=lanczos[main];[g2]crop=1080:356:420:560[det];\
[2]format=yuva420p,colorchannelmixer=rr=0.8:gg=0.8:bb=0.8[bg];[bg][main]overlay=0:638[t];[t][det]overlay=0:1258,format=yuv420p,settb=AVTB[comp];\
[0]format=yuv420p,settb=AVTB[c];[c][comp]xfade=transition=fade:duration=0.5:offset=1.0,scale=out_range=tv,format=yuv420p[v]" \
      -map "[v]" -crf 18 "${ENC[@]}" "$OUT" ;;
  *) echo "mode: landscape|portrait" >&2; exit 2 ;;
esac
echo "wrote $OUT"
