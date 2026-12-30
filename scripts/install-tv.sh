#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
if [[ $# != 2 ]]; then echo 'Usage: scripts/install-tv.sh TV_IP SAMSUNG_PROFILE'; exit 2; fi
tv_ip="$1"
profile="$2"
sdk=".tools/tizen-studio/tools"
"$sdk/sdb" connect "$tv_ip:26101"
target=$("$sdk/sdb" devices | awk -v address="$tv_ip:26101" '$1==address && $2=="device" {print $3;exit}')
if [[ -z "$target" ]]; then echo 'TV is not connected in developer mode'; exit 1; fi
args=(--profile "$profile")
if [[ -s dist/feed-url.txt ]]; then args+=(--feed "$(cat dist/feed-url.txt)"); fi
python3 scripts/build.py "${args[@]}"
signed=$(python3 - <<'PY'
from pathlib import Path
import zipfile
for p in sorted(Path('dist').glob('*.wgt'),key=lambda p:p.stat().st_mtime,reverse=True):
    with zipfile.ZipFile(p) as z:
        if {'author-signature.xml','signature1.xml'} <= set(z.namelist()) and not z.testzip():
            print(p.name)
            break
PY
)
test -n "$signed"
"$sdk/ide/bin/tizen" install -n "$signed" -t "$target" -- dist
"$sdk/ide/bin/tizen" run -p W8kMediaTV.W8kIPTV -t "$target"
