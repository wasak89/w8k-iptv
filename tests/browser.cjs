// Run with Playwright installed and Chrome available. All fixture sources are intercepted.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile}=require('node:fs/promises');
const path=require('node:path');
(async()=>{
  const server=createServer(async(req,res)=>{
    const file=path.join(__dirname,'../app',new URL(req.url,'http://localhost').pathname.slice(1)||'index.html');
    try{const data=await readFile(file);res.setHeader('content-type',({'.css':'text/css','.js':'text/javascript','.html':'text/html','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png'})[path.extname(file)]||'text/plain');res.end(data)}catch{res.writeHead(404);res.end()}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    const p=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const root='http://127.0.0.1:'+server.address().port;
    await p.goto(root);await p.waitForFunction(()=>vaultOK);
    console.log('startup DOMContentLoaded ms',await p.evaluate(()=>performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd));
    assert.equal(await p.locator('nav button').count(),11);assert.equal(await p.locator('html').getAttribute('dir'),'rtl');
    await p.locator('nav button').first().focus();await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');
    assert.equal(await p.locator('#view h1').textContent(),'القنوات المباشرة');
    assert.equal(await p.locator('.official button').count(),8);
    await p.evaluate(()=>{
      window.opened=[];
      window.tizen={ApplicationControl:class{constructor(op,url){this.op=op;this.url=url}},
        application:{launchAppControl(c){opened.push(c.url)}}};
    });
    await p.getByRole('searchbox').fill('الجزيرة');
    assert.equal(await p.locator('.official button').count(),2);
    await p.locator('.official button').first().press('Enter');
    await p.getByRole('searchbox').fill('العراقية العامة');
    await p.locator('.official button').press('Enter');
    assert.deepEqual(await p.evaluate(()=>{delete window.tizen;return opened}),[
      'https://www.aljazeera.net/video/live/','https://imn.iq/ar/channels/iraqia-general-1']);
    await p.locator('nav button').nth(10).click();await p.getByRole('button',{name:'English',exact:true}).click();assert.equal(await p.locator('html').getAttribute('dir'),'ltr');
    let broken=false;
    await p.route('https://provider.invalid/**',route=>{
      if(broken)return route.fulfill({status:503,body:'unavailable'});
      const url=new URL(route.request().url());
      const body=url.pathname==='/guide' ? '<tv><programme channel="A" start="20260701100000 +0100" stop="20260701110000 +0100"><title>Guide</title></programme></tv>':
        '#EXTM3U\n#EXTINF:-1 tvg-id="A" group-title="Sports",قناة الاختبار\nhttps://provider.invalid/video.m3u8?token=fixture-secret';
      return route.fulfill({headers:{'access-control-allow-origin':'*'},body});
    });
    await p.locator('nav button').nth(9).click();await p.getByText('＋ Add playlist').click();
    await p.getByLabel('Playlist name').fill('My provider');await p.getByLabel('HTTPS URL').fill('https://provider.invalid/list?secret=fixture-secret');
    await p.getByRole('button',{name:'Save and refresh'}).click();await p.getByRole('heading',{name:'My provider'}).waitFor();
    await p.getByRole('button',{name:'Refresh',exact:true}).click();await p.waitForFunction(()=>!busy);
    broken=true;await p.getByRole('button',{name:'Refresh',exact:true}).click();await p.waitForFunction(()=>!busy);
    assert.equal(await p.evaluate(()=>sources[0].items.length),1);
    await p.reload();await p.waitForFunction(()=>vaultOK && sources.length===1);
    assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('fixture-secret')),false);
    assert.equal(await p.evaluate(async()=>{const db=await new Promise(r=>{const q=indexedDB.open('w8k-private');q.onsuccess=()=>r(q.result)});return await new Promise(r=>{const q=db.transaction('vault').objectStore('vault').get('sources');q.onsuccess=()=>r(q.result.data instanceof ArrayBuffer && !new TextDecoder().decode(q.result.data).includes('fixture-secret'))})}),true);
    await p.locator('nav button').nth(8).click();await p.getByRole('searchbox').fill('الاختبار');await p.locator('.tile').click();
    await p.getByText('☆ Favourite').click();await p.locator('nav button').nth(5).click();assert.equal(await p.locator('.tile').count(),1);
    await p.context().setOffline(true);await p.locator('nav button').nth(2).click();assert.ok(await p.locator('.tile').count());await p.context().setOffline(false);
    const bench=await p.evaluate(()=>{
      const s=Array.from({length:10000},(_,i)=>'#EXTINF:-1,Channel '+i+'\nhttps://provider.invalid/'+i).join('\n');
      const start=performance.now(),rows=Core.parse(s);const ms=performance.now()-start;
      const dest=document.createElement('div');grid(dest,rows);return {items:rows.length,ms:Math.round(ms),cards:dest.querySelectorAll('.tile').length,heapMiB:Math.round(performance.memory.usedJSHeapSize/1048576)};
    });assert.equal(bench.cards,32);assert.equal(bench.items,10000);console.log('10k fixture',bench);
    assert.equal(await p.evaluate(()=>Core.timestamp('20260701100000 +0100')===Date.UTC(2026,6,1,9)&&Core.timestamp('20261201100000 +0000')===Date.UTC(2026,11,1,10)),true);
    // Test native adapter contract with a controlled AVPlay double.
    await p.evaluate(()=>{
      let handler,state='NONE';window.testCalls=[];
      player.av={close(){state='NONE'},open(){state='IDLE'},setDisplayRect(){},setListener(h){handler=h},prepareAsync(ok){state='READY';ok()},play(){state='PLAYING'},pause(){state='PAUSED'},getState(){return state},getDuration(){return 600000},seekTo(ms){window.testCalls.push(ms);handler.oncurrentplaytime(ms)},getTotalTrackInfo(){return []}};
      const i=items.find(i=>i.kind==='movie');play(i);handler.oncurrentplaytime(21000);player.toggle('pause');if(state!=='PAUSED')throw Error('pause');
      stop();play(i);stop();
    });assert.deepEqual(await p.evaluate(()=>testCalls),[21000]);
    await p.locator('nav button').nth(6).click();assert.equal(await p.locator('.tile').count(),1);
    await p.reload();await p.waitForFunction(()=>vaultOK);assert.ok(await p.evaluate(()=>positions['peach-bbb']===21000 && favourites.length===1));
    // Native remote keyboard, real file input, raw HLS and structured episodes.
    await p.locator('nav button').nth(8).click();
    await p.getByRole('searchbox').focus();await p.keyboard.press('Enter');
    await p.locator('#keyboard').getByRole('button',{name:'q',exact:true}).click();
    await p.locator('#keyboard').getByRole('button',{name:'Done',exact:true}).click();
    assert.equal(await p.getByRole('searchbox').inputValue(),'q');
    await p.locator('nav button').nth(9).click();await p.getByText('＋ Add playlist').click();
    await p.getByLabel('Playlist name').fill('File import');await p.getByLabel('Source',{exact:true}).selectOption('file');
    await p.getByLabel('Choose a file').setInputFiles({name:'test.m3u',mimeType:'text/plain',buffer:Buffer.from('#EXTM3U\n#EXTINF:-1,File channel\nhttps://provider.invalid/channel.m3u8')});
    await p.getByRole('button',{name:'Save and refresh'}).click();await p.getByRole('heading',{name:'File import'}).waitFor();
    await p.route('https://xtream.invalid/**',route=>{
      const a=new URL(route.request().url()).searchParams.get('action');
      const responses={get_live_streams:[{name:'Demo live',stream_id:1}],get_vod_streams:[{name:'Demo movie',stream_id:2}],get_series:[{name:'Demo series',series_id:3}],get_series_info:{episodes:{1:[{id:11,title:'Episode one',season:1,episode_num:1,container_extension:'mp4'}]}}};
      return route.fulfill({headers:{'access-control-allow-origin':'*'},body:JSON.stringify(responses[a])});
    });
    await p.getByText('＋ Add playlist').click();await p.getByLabel('Playlist name').fill('Series provider');
    await p.getByLabel('Source',{exact:true}).selectOption('xtream');await p.getByLabel('HTTPS URL').fill('https://xtream.invalid/');
    await p.getByLabel('Username',{exact:true}).fill('fixture');await p.getByLabel('Password',{exact:true}).fill('fixture-secret');
    await p.getByRole('button',{name:'Save and refresh'}).click();await p.getByRole('heading',{name:'Series provider'}).waitFor();
    await p.locator('nav button').nth(3).click();await p.locator('.tile').click();await p.getByText('Episode one',{exact:true}).click();
    await p.getByRole('heading',{name:'Episode one'}).waitFor();
    assert.equal(await p.evaluate(()=>Core.parse('#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\na.ts','https://provider.invalid/live.m3u8')[0].url),'https://provider.invalid/live.m3u8');
    assert.equal(await p.evaluate(()=>isPublicCatalog({items:[]})),false);
    await p.locator('nav button').nth(0).click();
    await p.screenshot({path:path.join(__dirname,'../dist/home.png')});
    assert.deepEqual(errors,[]);console.log('PASS browser navigation, locale, import, refresh, retention, encryption, favourites, resume, XMLTV offsets, bounded cards');
  }finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
