#!/bin/bash
# Authenticated first publication. Refuse to replace an existing repository.
set -eu
cd "$(dirname "$0")/.."
shopt -s nullglob
local_cli=(.tools/gh/*/bin/gh)
gh_bin="${GH_BIN:-${local_cli[0]:-gh}}"
owner=$("$gh_bin" api user --jq .login)
repo="$owner/w8k-iptv"
if ! git remote get-url origin >/dev/null 2>&1; then
  "$gh_bin" repo create "$repo" --public --source=. --remote=origin
fi
remote=$(git remote get-url origin)
case "$remote" in
  "https://github.com/$repo"|"https://github.com/$repo.git"|"git@github.com:$repo.git") ;;
  *) echo 'Unexpected Git remote'; exit 1 ;;
esac
git -c credential.helper= -c "credential.helper=!$gh_bin auth git-credential" push -u origin main
"$gh_bin" workflow run catalog.yml --repo "$repo" --ref main
feed="https://raw.githubusercontent.com/$repo/main/public/catalog.json"
mkdir -p dist
echo "$feed" > dist/feed-url.txt
python3 scripts/build.py --feed "$feed"
