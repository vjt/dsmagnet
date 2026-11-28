#!/bin/sh
# Checks the layout of a built .spk; exits non-zero naming each missing piece.
set -eu
spk=${1:?usage: tools/check-spk.sh <file.spk>}
[ -f "$spk" ] || { echo "no such file: $spk" >&2; exit 1; }

bad=0
need() { # need <where> <listing> <path>...
  where=$1 listing=$2
  shift 2
  for f; do
    printf '%s\n' "$listing" | grep -qxF "$f" || { echo "missing in $where: $f" >&2; bad=1; }
  done
}

outer=$(tar -tf "$spk" 2>/dev/null | sed 's|^\./||') || outer=""
need "$spk" "$outer" INFO package.tgz conf/privilege scripts/start-stop-status \
  PACKAGE_ICON.PNG PACKAGE_ICON_256.PNG

inner=$(tar -xOf "$spk" package.tgz 2>/dev/null | tar -tzf - 2>/dev/null | sed 's|^\./||') || inner=""
need package.tgz "$inner" ui/index.html ui/config ui/app.js ui/manifest.json

info=$(tar -xOf "$spk" INFO 2>/dev/null) || info=""
for line in 'package="dsmagnet"' 'arch="noarch"' 'dsmuidir="ui"'; do
  printf '%s\n' "$info" | grep -qxF "$line" || { echo "INFO lacks: $line" >&2; bad=1; }
done
printf '%s\n' "$info" | grep -q '^version="[0-9]' || { echo "INFO lacks a version" >&2; bad=1; }

[ "$bad" -eq 0 ] && echo "ok: $spk"
exit "$bad"
