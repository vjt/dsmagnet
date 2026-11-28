#!/bin/sh
# Push the current branch and wait for its CI run on this exact commit; exit with the run's result.
# The test suite runs in GitHub Actions only (the dev machine is a Raspberry Pi).
set -eu
sha=$(git rev-parse HEAD)
branch=$(git rev-parse --abbrev-ref HEAD)
git push -q origin "$branch:refs/heads/$branch"
repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)
id=""
for _ in $(seq 60); do
  id=$(gh run list -R "$repo" --commit "$sha" --workflow ci --json databaseId -q '.[0].databaseId' 2>/dev/null || true)
  [ -n "$id" ] && break
  sleep 3
done
[ -n "$id" ] || { echo "no CI run for $sha" >&2; exit 2; }
gh run watch -R "$repo" "$id" --exit-status >/dev/null 2>&1 && rc=0 || rc=$?
gh run view -R "$repo" "$id" --log 2>/dev/null | sed -n 's/^[^\t]*\t[^\t]*\t[0-9TZ:.-]* //p' | grep -E '^(# (tests|pass|fail)|not ok|  ---|    (error|expected|actual):)' | head -40
echo "ci run $id on $sha: $([ $rc -eq 0 ] && echo PASS || echo FAIL)"
exit $rc
