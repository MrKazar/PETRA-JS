#!/usr/bin/env bash
# Publie (ou supprime si <source> est vide) un dossier de préversion sur la branche gh-pages.
# Usage : GH_TOKEN=... publier.sh <source|""> <dossier-cible> <message>
set -euo pipefail
src="$1"; cible="$2"; msg="$3"
dir="$RUNNER_TEMP/gh-pages"
remote="https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
rm -rf "$dir"

if git ls-remote --exit-code --heads "$remote" gh-pages > /dev/null; then
  git clone --quiet --depth 1 --branch gh-pages "$remote" "$dir"
else
  [ -z "$src" ] && { echo "Pas de branche gh-pages : rien à supprimer."; exit 0; }
  mkdir -p "$dir"; git -C "$dir" init --quiet -b gh-pages
  git -C "$dir" remote add origin "$remote"
fi
cd "$dir"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
touch .nojekyll
rm -rf "$cible"
if [ -n "$src" ]; then cp -r "$src" "$cible"; fi
git add -A
if git diff --cached --quiet; then echo "Rien à changer."; exit 0; fi
git commit --quiet -m "$msg"
for i in 1 2 3 4; do
  git push --quiet origin gh-pages && exit 0
  sleep $((i * 5)); git pull --quiet --rebase origin gh-pages
done
exit 1
