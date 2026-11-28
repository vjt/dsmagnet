#!/bin/sh
# Dev only: draws the app icons into ui/images/ (the PNGs are committed). Needs ImageMagick 7.
# DSM sizes get a round badge on transparent; Home Screen / manifest sizes are full-bleed squares
# (iOS fills transparency with black and rounds the corners itself).
set -eu
cd "$(dirname "$0")/.."
out=ui/images
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

glyph='<path d="M166 128 V268 A90 90 0 0 0 346 268 V128" fill="none" stroke="#ffffff" stroke-width="84"/>
  <rect x="124" y="112" width="84" height="64" fill="#ff5a5f"/>
  <rect x="304" y="112" width="84" height="64" fill="#ff5a5f"/>'

cat > "$tmp/round.svg" <<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <circle cx="256" cy="256" r="256" fill="#1f6feb"/>
  <g transform="translate(0 30)">$glyph</g>
</svg>
SVG

cat > "$tmp/square.svg" <<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#1f6feb"/>
  <g transform="translate(256 270) scale(0.9) translate(-256 -256)">$glyph</g>
</svg>
SVG

for s in 16 24 32 48 64 72 256; do
  magick -background none -density 384 "$tmp/round.svg" -resize "${s}x${s}" "PNG32:$out/icon-$s.png"
done
for s in 180 192 512; do
  magick -background none -density 384 "$tmp/square.svg" -resize "${s}x${s}" "PNG32:$out/icon-$s.png"
done
ls -1 "$out"
