#!/usr/bin/env bash
set -euo pipefail
repo=${1:?HitKeep checkout}
commit=${2:?full HitKeep commit}
digest=${3:?SHA-256 of compiled tracker}
[[ "$commit" =~ ^[0-9a-f]{40}$ && "$digest" =~ ^[0-9a-f]{64}$ ]]
mkdir -p artifacts
work=$(mktemp -d artifacts/tracker.XXXXXX)
trap 'rm -rf -- "$work"' EXIT
git -C "$repo" archive "$commit" frontend/dashboard/tsconfig.json frontend/dashboard/src/tracker | tar -xf - -C "$work"
node_modules/.bin/esbuild "$work/frontend/dashboard/src/tracker/index.ts" --bundle --minify --outfile="$work/hk.js"
printf '%s  %s\n' "$digest" "$work/hk.js" | sha256sum --check -
mv "$work/hk.js" artifacts/hk.js
