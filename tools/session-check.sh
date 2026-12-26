#!/bin/sh
# Dev only: measures on a real DSM what docs/api.md says about sessions. Prints codes and yes/no, no tokens.
# usage: DSM=https://nas:5001 ACCOUNT=name tools/session-check.sh < file-with-the-password
set -eu
api=$DSM/webapi/entry.cgi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
umask 077
tr -d '\n' > "$work/pw"

# call <cookie jar> <token or ""> <form fields>...: one POST with that jar's cookies, from DSM's own origin as a browser says.
call() {
  jar=$1 token=$2
  shift 2
  for field; do set -- "$@" --data-urlencode "$field"; shift; done
  [ -z "$token" ] || set -- "$@" -H "X-SYNO-TOKEN: $token"
  [ -z "$ORIGIN" ] || set -- "$@" -H "Origin: $ORIGIN" -H "Referer: $ORIGIN/"
  curl -sk --max-time 15 -b "$work/$jar" -c "$work/$jar" "$@" "$api"
}
result() { sed -n 's/.*"success":true.*/ok/p; s/.*"code":\([0-9]*\).*/error \1/p' | head -1; }
synotoken() { sed -n 's/.*"synotoken":"\([^"]*\)".*/\1/p'; }
login() { call "$1" "" api=SYNO.API.Auth version=6 method=login "account=$ACCOUNT" "passwd@$work/pw" "session=$2" format=cookie enable_syno_token=yes; }
token() { call "$1" "" api=SYNO.API.Auth version=6 method=token; }
tasks() { call "$1" "$2" api=SYNO.DownloadStation2.Task version=2 method=list 'type=["emule"]' type_inverse=true; }
same() { [ -n "$1" ] && [ "$1" = "$2" ] && echo yes || echo no; }

ORIGIN=$DSM
touch "$work/none"
echo "no session: token $(token none | result), list $(tasks none "" | result)"
for session in webui DownloadStation; do
  login "$session" "$session" > "$work/reply"
  first=$(synotoken < "$work/reply")
  echo "$session: login $(result < "$work/reply"), list $(tasks "$session" "$first" | result), list without token $(tasks "$session" "" | result)"
  echo "$session: token without Origin and Referer $(ORIGIN='' token "$session" | result)"
  token "$session" > "$work/reply"
  second=$(synotoken < "$work/reply")
  echo "$session: token $(result < "$work/reply"), same as login's $(same "$first" "$second"), list with it $(tasks "$session" "$second" | result), list with login's $(tasks "$session" "$first" | result)"
done
for session in webui DownloadStation; do
  call "$session" "$(token "$session" | synotoken)" api=SYNO.API.Auth version=6 method=logout session=DownloadStation > "$work/reply"
  echo "$session: logout with session=DownloadStation $(result < "$work/reply"), then token $(token "$session" | result)"
done
