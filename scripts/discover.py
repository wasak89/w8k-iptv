"""Identify Arabic and UK candidates for human rights review. Never publish their stream URLs."""
import datetime as dt
import json
import re
import subprocess
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'sources'/'candidates.json'
BASE='https://iptv-org.github.io/iptv/'
FEEDS=['countries/iq.m3u','languages/ara.m3u','countries/gb.m3u']
ORDER=['IQ','EG','SA','AE','KW','BH','QA','OM','LB','SY','MA','DZ','TN','LY','PS','GB']

def main():
    old=json.loads(OUT.read_text()) if OUT.exists() else {}
    cache=old.get('feeds',{})
    for feed in FEEDS:
        result=subprocess.run(['curl','-fsSL','--proto','=https','--proto-redir','=https','--max-time','16',
            '--max-filesize','4194304',BASE+feed],capture_output=True)
        if result.returncode:continue
        text=result.stdout.decode('utf-8-sig',errors='replace')
        if not text.lstrip().startswith('#EXTM3U'):continue
        candidates={}
        for line in text.splitlines():
            if not line.startswith('#EXTINF:'):continue
            match=re.search(r'tvg-id="([^"]+)"',line)
            if not match:continue
            key=match[1].partition('@')[0]
            country=key.rsplit('.',1)[-1].upper()
            name=re.split(r',(?=[^"]*$)',line,maxsplit=1)[-1].strip()
            if not name or '://' in name:continue
            candidates[key]=dict(name=name[:140],country=country,verification='awaiting-broadcaster-permission')
        if candidates:cache[feed]=dict(checked=dt.datetime.now(dt.timezone.utc).isoformat(),items=candidates)
    if not cache:raise SystemExit('No review directory available')
    # Bound the public review queue while preserving representation from each priority country.
    for feed,entry in cache.items():
        groups={}
        for k,row in sorted(entry['items'].items()):
            group=groups.setdefault(row['country'],{})
            if len(group)<40:group[k]=row
        entry['items']={k:v for country in dict.fromkeys(ORDER+sorted(groups)) for k,v in groups.get(country,{}).items()}
    tmp=OUT.with_suffix('.tmp')
    tmp.write_text(json.dumps(dict(feeds=cache),ensure_ascii=False,indent=2)+'\n')
    tmp.replace(OUT)
    print(sum(len(entry['items']) for entry in cache.values()),'review entries across feeds')

if __name__=='__main__':main()
