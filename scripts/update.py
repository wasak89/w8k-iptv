"""Publish a personal, link-only directory from reviewed public sources."""
import datetime as dt
import json
import os
import re
import subprocess
import time
from pathlib import Path
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public'
FEED = 'https://streaming.media.ccc.de/streams/v2.json'
HOSTS = {'shabab.showtv.ps', 'streaming.media.ccc.de', 'cdn.c3voc.de', 'media.w3.org', 'htvint.mada.ps', 'htvmada.mada.ps'}


def permitted(url):
    p = urlsplit(url)
    transport = p.scheme == 'https' or (p.scheme == 'http' and p.hostname == 'htvint.mada.ps' and p.port == 8888)
    return transport and (p.hostname in HOSTS or (p.hostname or '').endswith('.c3voc.de')) and not (p.username or p.password or p.query or p.fragment)


def request(url, size=1024 * 1024, head=False, sample=False, redirects=3):
    if not permitted(url):
        raise ValueError('unreviewed-host')
    args = ['curl', '--silent', '--fail', '--max-time', '12', ]
    if sample and urlsplit(url).hostname == 'shabab.showtv.ps':
        # The live origin closes range requests. Stop after a bounded TS sample.
        with subprocess.Popen(args + [url], stdout=subprocess.PIPE) as stream:
            try:
                data = stream.stdout.read(2048)
            finally:
                stream.stdout.close()
                if stream.poll() is None:
                    stream.terminate()
        return data
    if head:
        args += ['--head']
    else:
        args += ['--max-filesize',str(size)]
    if sample:
        args += ['--range', '0-2047']
    result = subprocess.run(args + ['--write-out', '\n%{redirect_url}', url], capture_output=True)
    if result.returncode:
        raise ValueError('http-' + str(result.returncode))
    body, _, target = result.stdout.rpartition(b'\n')
    if target:
        if redirects == 0:
            raise ValueError('redirect-limit')
        return request(target.decode(), size, head, sample, redirects-1)
    if len(body) > size:
        raise ValueError('size')
    return body


def discover():
    events = json.loads(request(FEED))
    rows = []
    for event in events:
        if not event['isCurrentlyStreaming']:
            continue
        for group in event['groups']:
            for room in group['rooms']:
                if not room.get('guid') or group.get('group') != 'Main Halls':
                    continue
                urls = [s['urls']['hls']['url'] for s in room['streams']
                        if s['type'] in ('video', 'hls') and 'hls' in s['urls'] and permitted(s['urls']['hls']['url'])]
                if urls:
                    rows.append(dict(id='voc-' + room['guid'], kind='live', title=event['conference'] + ' · ' + room['display'],
                                     source=room['link'], terms='https://streaming.media.ccc.de/about/', status='approved-personal-player',
                                     country='DE' if event['slug']=='40c3' else '',genre='Conference', genreAr='مؤتمرات', url=urls[0], alternatives=urls[1:],
                                     expires=event['endsAt'], epgId=room['guid'], programmes=[
                                         dict(start=t['start']*1000, end=t['end']*1000, title=t['title'], description=t.get('speaker',''))
                                         for t in (room.get('talks') or {}).values() if isinstance(t,dict) and t.get('start') and t.get('end')]))
    return rows


def probe(url):
    if url.endswith('.mp4'):
        if b'video/mp4' not in request(url, head=True).lower():
            raise ValueError('media-type')
        return ''
    manifest = request(url).decode()
    if not manifest.startswith('#EXTM3U'):
        raise ValueError('manifest')
    lines = manifest.splitlines()
    quality = re.findall(r'RESOLUTION=(\d+x\d+)', manifest)
    if '#EXT-X-STREAM-INF' in manifest:
        child = next(line for line in lines if line.strip() and not line.startswith('#'))
        manifest = request(urljoin(url, child)).decode()
        url = urljoin(url, child)
    segments = [line for line in manifest.splitlines() if line.strip() and not line.startswith('#')]
    if '#EXTINF:' not in manifest or not segments:
        raise ValueError('segments')
    # Read only the segment header to identify the transport container.
    sample = request(urljoin(url,segments[-1]),size=2*1024*1024,sample=True)
    ts = len(sample)>376 and sample[0]==sample[188]==sample[376]==0x47
    mp4 = sample[4:8] in (b'styp',b'moof',b'ftyp',b'sidx',b'emsg')
    if not (ts or mp4):
        raise ValueError('segment-container')
    return ', '.join(quality)


def read(name, default):
    file = OUT / name
    return json.loads(file.read_text()) if file.exists() else default


def write(name, content):
    file = OUT / name
    temp = file.with_suffix('.tmp')
    temp.write_text(content)
    os.replace(temp,file)


def dump(value):
    return json.dumps(value,ensure_ascii=False,indent=2) + '\n'


def main():
    OUT.mkdir(exist_ok=True)
    old = read('catalog.json', {'items':[]})
    previous = {i['id']:i for i in old['items']}
    health = read('health.json', {})
    rows = json.loads((ROOT/'sources/catalog.json').read_text())['items']
    try:
        rows += discover()
    except (ValueError,KeyError,TypeError):
        rows += [i for i in previous.values() if i['id'].startswith('voc-')]
        print('Discovery unavailable; retaining known event sources')
    accepted, seen, report = [], set(), {}
    now = dt.datetime.now(dt.timezone.utc).isoformat()
    for row in rows:
        if row['status'] not in ('approved','approved-personal-player') or row['url'] in seen:
            continue
        seen.add(row['url'])
        key = row['id']
        start = time.monotonic()
        for url in dict.fromkeys([row['url'], *row.get('alternatives',[])]):
            try:
                quality = probe(url)
                row.update(url=url,quality=quality or row.get('quality',''))
                accepted.append(row)
                report[key] = dict(failures=0,checked=now,ms=round((time.monotonic()-start)*1000))
                break
            except (ValueError, StopIteration) as e:
                error = str(e)[:35]
        else:
            failures = health.get(key,{}).get('failures',0)+1
            report[key] = dict(failures=failures,checked=now,error=error,scope='runner only')
            if failures < 3 and key in previous:
                accepted.append(previous[key])
        time.sleep(.2)
    write('health.json',dump(report))
    if not any(v['failures']==0 for v in report.values()):
        raise SystemExit('No successful probes; preserving last catalog')
    accepted.sort(key=lambda r:(r.get('country')!='IQ',r.get('language')!='ar',r['title']))
    write('catalog.json',dump(dict(version=1, updated=now,items=accepted)))
    lines=['#EXTM3U']
    for row in accepted:
        if row['kind']=='live':
            title=' '.join(row['title'].splitlines())
            logo = f' tvg-logo="{row["poster"]}"' if row.get('poster','').startswith('https://') else ''
            lines.extend([f'#EXTINF:-1 tvg-id="{row.get("epgId","")}"{logo},{title}',row['url']])
    write('channels.m3u','\n'.join(lines)+'\n')
    print(f'{len(accepted)} items, {sum(r["failures"]==0 for r in report.values())} probes passed')

if __name__=='__main__':
    main()
