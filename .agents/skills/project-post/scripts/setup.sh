#!/usr/bin/env bash
# usage: setup.sh <workdir>
# Prepares <workdir> with playwright-core, sharp, this skill's scripts and the
# cover-card template (kept if already there), and makes the cached Playwright
# Chromium start without sudo (on Linux it fetches missing libraries with
# apt-get download). Prints the env line to prefix node commands with.
set -euo pipefail
W=$1; HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$W/out" "$W/webp"
cp "$HERE"/*.mjs "$HERE"/upload.sh "$W/"
[ -f "$W/cover-card.html" ] || cp "$HERE"/../templates/cover-card.html "$W/"
cd "$W"
[ -f package.json ] || npm init -y >/dev/null
[ -d node_modules/playwright-core ] && [ -d node_modules/sharp ] || npm i -q playwright-core sharp >/dev/null 2>&1
CHROME=$(ls -d "$HOME"/.cache/ms-playwright/chromium-*/chrome-linux*/chrome 2>/dev/null | sort -V | tail -1 || true)
if [ -z "$CHROME" ]; then
  echo "No cached Chromium. Run: npx playwright-core install chromium" >&2; exit 1
fi
LIBDIR=""
if ldd "$CHROME" | grep -q "not found"; then
  mkdir -p "$W/libs/deb" && cd "$W/libs/deb"
  apt-get download libnspr4 libnss3 >/dev/null 2>&1
  apt-get download libasound2t64 >/dev/null 2>&1 || apt-get download libasound2 >/dev/null 2>&1
  for f in *.deb; do dpkg -x "$f" "$W/libs/root"; done
  LIBDIR="$W/libs/root/usr/lib/x86_64-linux-gnu"
  if LD_LIBRARY_PATH="$LIBDIR" ldd "$CHROME" | grep "not found"; then
    echo "Chromium still has missing libraries (above)." >&2; exit 1
  fi
fi
echo "export CHROME=$CHROME${LIBDIR:+ LD_LIBRARY_PATH=$LIBDIR}"
