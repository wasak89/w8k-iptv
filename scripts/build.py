import argparse
import json
import re
import shutil
import subprocess
import zipfile
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree as ET

root=Path(__file__).resolve().parents[1]
args=argparse.ArgumentParser()
args.add_argument('--feed',default='')
args.add_argument('--profile')
opt=args.parse_args()
if not opt.feed:
    opt.feed=json.loads((root/'app/catalog.js').read_text().split('const DEFAULT_FEED=')[-1].strip().rstrip(';'))
if not opt.feed:
    binding=root/'dist/feed-url.txt'
    if binding.is_file():opt.feed=binding.read_text().strip()
if opt.feed and not re.fullmatch(r'https://[a-zA-Z0-9.-]+/[a-zA-Z0-9_./-]+',opt.feed):
    raise SystemExit('Expected public HTTPS feed')
out=root/'dist'
out.mkdir(exist_ok=True)
stage=out/'widget'
stage.mkdir(exist_ok=True)
shutil.copytree(root/'app',stage,dirs_exist_ok=True)
data=json.loads((root/'public/catalog.json').read_text())
bootstrap='const BUNDLED='+json.dumps(data,ensure_ascii=False)+';\nconst DEFAULT_FEED='+json.dumps(opt.feed)+';\n'
(stage/'catalog.js').write_text(bootstrap)
class Assets(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in ('src', 'href') and value and not value.startswith('$WEBAPIS'):
                if not (stage/value).is_file():raise SystemExit('Missing asset: '+value)
Assets().feed((stage/'index.html').read_text())
ET.parse(stage/'config.xml')
for js in stage.glob('*.js'):
    subprocess.run(['node','--check',str(js)],check=True)
if opt.profile:
    cli=root/'.tools/tizen-studio/tools/ide/bin/tizen'
    subprocess.run([str(cli),'package','-t','wgt','-s',opt.profile,'-o',str(out),'--',str(stage)],check=True)
    signed=out/'W8k IPTV.wgt'
    with zipfile.ZipFile(signed) as z:
        if z.testzip() or not {'author-signature.xml','signature1.xml'} <= set(z.namelist()):
            raise SystemExit('Invalid signed widget')
        if z.read('catalog.js') != bootstrap.encode():
            raise SystemExit('Catalog mismatch')
    signed.replace(out/'W8k-IPTV.wgt')
else:
    archive=out/'W8k-IPTV-unsigned.wgt'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
        for f in sorted(stage.rglob('*')):
            if f.is_file():z.write(f,f.relative_to(stage))
    with zipfile.ZipFile(archive) as z:
        assert not z.testzip() and 'config.xml' in z.namelist()
    print(archive,archive.stat().st_size)
