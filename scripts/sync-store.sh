#!/bin/sh
set -eu

root=$(git -C "${1:?Pass the Raycast extensions checkout}" rev-parse --show-toplevel)
dir=extensions/agent-monitor-for-rex
cd "$(dirname "$0")/.."
branch=$(git -C "$root" branch --show-current)
case "$branch" in
  main|master|"") echo "Use a Store submission branch" >&2; exit 1 ;;
esac
if [ -n "$(git -C "$root" status --porcelain --untracked-files=all -- "$dir")" ]; then
  echo "Store extension has local changes" >&2
  exit 1
fi
node -e 'if (require(process.argv[1]).name !== "agent-monitor-for-rex") process.exit(1)' "$root/$dir/package.json"
stage=$(mktemp -d)
node scripts/export-store.mjs "$stage"
if [ -L "$root/$dir" ] || [ -n "$(find "$root/$dir" -name node_modules -prune -o -type l -print)" ]; then
  echo "Unexpected symlink in Store extension" >&2
  exit 1
fi
git -C "$root" ls-files -- "$dir" | while IFS= read -r file; do
  if [ ! -f "$stage/${file#"$dir"/}" ] && [ "$file" != "$dir/.gitignore" ]; then
    echo "Review extra Store file before syncing: $file" >&2
    exit 1
  fi
done
cp -R "$stage/." "$root/$dir/"
git -C "$root" add -- "$dir"
git -C "$root" diff --cached --check -- "$dir"
git -C "$root" diff --cached --stat -- "$dir"
