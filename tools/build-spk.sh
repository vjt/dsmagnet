#!/bin/sh
# Builds dist/dsmagnet-<version>-noarch.spk (an uncompressed tar) from spk/ and ui/.
# Version: the argument, or package.json's. Needs only sh, sed and tar (GNU or BSD).
set -eu
cd "$(dirname "$0")/.."

version=${1:-$(sed -n 's/^ *"version": *"\([^"]*\)".*/\1/p' package.json)}
[ -n "$version" ] || { echo "no version" >&2; exit 1; }
sw=$(sed -n 's/^const VERSION = "\(.*\)";/\1/p' ui/sw.js)
[ "$sw" = "$version" ] || { echo "ui/sw.js VERSION is \"$sw\", package is \"$version\": bump both" >&2; exit 1; }

if tar --version 2>/dev/null | grep -q GNU; then
  own="--owner=0 --group=0 --numeric-owner"
else
  own="--uid 0 --gid 0"
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/pkg" "$work/spk" dist

cp -R ui "$work/pkg/ui"
chmod -R u+rwX,go+rX,go-w "$work/pkg/ui"
# shellcheck disable=SC2086
tar -C "$work/pkg" $own -czf "$work/spk/package.tgz" ui

sed "s/@VERSION@/$version/" spk/INFO.in > "$work/spk/INFO"
cp -R spk/conf spk/scripts "$work/spk/"
chmod 755 "$work/spk/scripts/"*
cp ui/images/icon-64.png "$work/spk/PACKAGE_ICON.PNG"
cp ui/images/icon-256.png "$work/spk/PACKAGE_ICON_256.PNG"

out="dist/dsmagnet-$version-noarch.spk"
# shellcheck disable=SC2086
tar -C "$work/spk" $own -cf "$out" INFO package.tgz conf scripts PACKAGE_ICON.PNG PACKAGE_ICON_256.PNG
echo "$out"
