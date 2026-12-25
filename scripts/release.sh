#!/bin/sh
set -eu

if [ "$#" -ne 2 ]; then
  echo "Usage: sh scripts/release.sh TAG OUTPUT" >&2
  exit 1
fi

sh scripts/check-release.sh "$1"
mkdir "$2"
output=$(cd "$2" && pwd)
name="agent-monitor-for-rex-${1#v}"
stage=$(mktemp -d)
node scripts/export-store.mjs "$stage"
(cd "$stage" && zip -qr "$output/$name-store.zip" .)

cp package.json "$stage/"
ln -s "$PWD/node_modules" "$stage/node_modules"
(cd "$stage" && npm run bundle -- --output "$output/$name.rayext")
zip -qd "$output/$name.rayext" '*.js.map'
zip -q -MM "$output/$name.rayext" LICENSE THIRD_PARTY_NOTICES.md
cd "$output"
unzip -tq "$name.rayext"
unzip -tq "$name-store.zip"
shasum -a 256 "$name.rayext" "$name-store.zip" > SHA256SUMS
