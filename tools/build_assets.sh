#!/bin/sh
# Rebuild every generated asset of the site from assets-src/.
set -e
cd "$(dirname "$0")/.."
.venv/bin/python tools/build_web_model.py assets-src/watch.glb build/watch-raw.glb "$@"
npx gltf-transform optimize build/watch-raw.glb public/models/watch.glb \
  --compress meshopt --texture-compress webp --texture-size 2048 \
  --join false --flatten false --instance false --palette false --prune-attributes false --simplify false
