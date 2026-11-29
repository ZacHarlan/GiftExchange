#!/usr/bin/env bash
# Re-render all Blender scenes and rebuild assets/*.webp. ("share" comes last: it photographs
# the running app, so it needs the other pictures in place and the dev server up.)
#   bash art/render.sh              # every scene
#   bash art/render.sh gift menorah # just these
#   bash art/render.sh alive        # the Nativity's living loop (hours; not part of "every scene"):
#                                   # 60 frames of the shelter for each of its three states, then
#                                   # the films assets/countdown-alive*.mp4. It carries on where it
#                                   # stopped if run again (delete art/build/alive to start afresh).
# Needs Blender (set BLENDER=/path/to/blender if not in /Applications) and python3 + Pillow.
set -euo pipefail
cd "$(dirname "$0")/.."
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
[[ -x "$BLENDER" ]] || { echo "Blender not found at $BLENDER (set BLENDER=...)" >&2; exit 1; }
python3 -c 'import PIL' 2>/dev/null || { echo "Pillow missing: python3 -m pip install pillow" >&2; exit 1; }

scenes=("$@")
(( ${#scenes[@]} )) || scenes=(gift hero dreidel menorah latkes gelt countdown hanukkah icons share)

# The countdown's Nativity figures start from Blender Studio's "Human Base Meshes" (CC0, public
# domain). They are fetched once into a cache folder and are not kept in this repo.
HBM_DIR="${HOME}/Library/Caches/giftexchange-art/hbm"
HBM_ZIP="human-base-meshes-bundle-v1.4.1.zip"
if [[ " ${scenes[*]} " == *" countdown "* && ! -f "$HBM_DIR/${HBM_ZIP%.zip}/human_base_meshes_bundle.blend" ]]; then
  echo "[render] fetching Human Base Meshes (CC0)"
  mkdir -p "$HBM_DIR"
  curl -fsSL -o "$HBM_DIR/$HBM_ZIP" "https://download.blender.org/demo/asset-bundles/human-base-meshes/$HBM_ZIP"
  unzip -q -o "$HBM_DIR/$HBM_ZIP" -d "$HBM_DIR"
fi
mkdir -p art/build
for s in "${scenes[@]}"; do
  echo "[render] $s"
  if [[ "$s" == alive ]]; then
    ART_ALIVE=base,shepherds-manger,magi-manger "$BLENDER" -b --factory-startup -P art/countdown.py -- art/build 2>&1 | grep -E '\[art\] (alive|wrote)|Error|Traceback' || true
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
