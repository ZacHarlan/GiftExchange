#!/usr/bin/env bash
# Re-render all Blender scenes and rebuild assets/*.webp. ("share" comes last: it photographs
# the running app, so it needs the other pictures in place and the dev server up.)
#   bash art/render.sh              # every scene
#   bash art/render.sh gift menorah # just these
#   bash art/render.sh advent       # the Advent calendar's 25 pictures (not part of "every scene")
#   bash art/render.sh alive        # the Nativity's living loop (hours; not part of "every scene"):
#                                   # 60 frames of the shelter for each of its three states, then
#                                   # the films assets/countdown-alive*.mp4. It carries on where it
#                                   # stopped if run again (delete art/build/alive to start afresh).
#   bash art/render.sh trees        # the trees' outlines, for their swaying (about 10 minutes); run
#                                   # it again whenever the countdown picture is re-rendered.
#   bash art/render.sh watch        # the shepherds' field's living loop (about 1.5 hours; not part
#                                   # of "every scene"): the shepherds by their fire and the flock,
#                                   # then the sheep alone -> assets/countdown-watch*.mp4.
# Needs Blender (set BLENDER=/path/to/blender if not in /Applications) and python3 + Pillow.
set -euo pipefail
cd "$(dirname "$0")/.."
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
[[ -x "$BLENDER" ]] || { echo "Blender not found at $BLENDER (set BLENDER=...)" >&2; exit 1; }
python3 -c 'import PIL' 2>/dev/null || { echo "Pillow missing: python3 -m pip install pillow" >&2; exit 1; }

scenes=("$@")
(( ${#scenes[@]} )) || scenes=(gift hero dreidel menorah latkes gelt countdown hanukkah door icons share)

# The countdown's Nativity figures are MakeHuman bodies, made through its Blender add-on MPFB.
# Install "MPFB" from Blender's extensions and, inside it, the "MakeHuman system assets" pack
# (both free; the assets are CC0). art/figures.py says so if either is missing.
mkdir -p art/build
for s in "${scenes[@]}"; do
  echo "[render] $s"
  if [[ "$s" == alive ]]; then
    ART_ALIVE=base,shepherds-manger,magi-manger "$BLENDER" -b --factory-startup -P art/countdown.py -- art/build 2>&1 | grep -E '\[art\] (alive|wrote)|Error|Traceback' || true
    continue
  fi
  if [[ "$s" == trees ]]; then
    # The trees' outlines (art/countdown.py, ART_TREES), then post.py rebuilds the countdown's
    # picture with the trees cut out for swaying (assets/countdown-trees.webp).
    ART_TREES=1 "$BLENDER" -b --factory-startup -P art/countdown.py -- art/build 2>&1 | grep -E '\[art\] wrote|Error|Traceback' || true
    continue
  fi
  if [[ "$s" == watch ]]; then
    ART_ALIVE_FIELD=shepherds,flock "$BLENDER" -b --factory-startup -P art/countdown.py -- art/build 2>&1 | grep -E '\[art\] (alive|wrote)|Error|Traceback' || true
    continue
  fi
  if [[ "$s" == advent ]]; then
    # The Advent calendar's pictures, shot in the countdown's Bethlehem (ART_ADVENT=3,12 for some days).
    ART_ADVENT="${ART_ADVENT:-all}" "$BLENDER" -b --factory-startup -P art/countdown.py -- art/build 2>&1 | grep -E '\[art\]|Error|Traceback' || true
    continue
  fi
  if [[ "$s" == icons ]]; then continue; fi    # drawn by art/post.py itself (the home-screen icons)
  if [[ "$s" == share ]]; then
    # Not a Blender scene: screenshots of the running app (link previews, the countdown strip).
    curl -fsS "http://localhost:${PORT:-8085}/health" >/dev/null || { echo "start the dev server first: bash init.sh" >&2; exit 1; }
    node art/share.js
    continue
  fi
  "$BLENDER" -b --factory-startup -P "art/$s.py" -- art/build 2>&1 | grep -E '\[art\]|Error|Traceback' || true
done
python3 art/post.py "${scenes[@]}"
if [[ " ${scenes[*]} " == *" alive "* ]]; then
  # The films of the living loop, from the frames art/post.py has just finished.
  for pair in base: shepherds-manger:-shepherds magi-manger:-magi; do
    state="${pair%%:*}"; suffix="${pair#*:}"
    [[ -d "art/build/alive-film/$state" ]] || continue
    "$BLENDER" -b --factory-startup -P art/film.py -- "art/build/alive-film/$state" "assets/countdown-alive$suffix.mp4" 20 2>&1 | grep -E '\[art\]|Error|Traceback' || true
  done
fi
if [[ " ${scenes[*]} " == *" watch "* ]]; then
  # The films of the shepherds' field.
  for pair in shepherds: flock:-flock; do
    state="${pair%%:*}"; suffix="${pair#*:}"
    [[ -d "art/build/alive-film/watch-$state" ]] || continue
    "$BLENDER" -b --factory-startup -P art/film.py -- "art/build/alive-film/watch-$state" "assets/countdown-watch$suffix.mp4" 20 2>&1 | grep -E '\[art\]|Error|Traceback' || true
  done
fi
