'use strict';
const $=s=>document.querySelector(s);
function el(tag,text='',cls=''){const x=document.createElement(tag);x.textContent=text;if(cls)x.className=cls;return x}
function btn(parent,text,action,cls=''){const b=el('button',text,cls);b.type='button';b.onclick=()=>run(action);parent.append(b);return b}
async function run(action){try{await action()}catch{toast(t('تعذّر إتمام العملية. تحقق من المصدر والاتصال.','Could not complete the action. Check the source and connection.'))}}
function stored(key,initial){try{return JSON.parse(localStorage.getItem('w8k.'+key))??initial}catch{return initial}}
function save(key,value){localStorage.setItem('w8k.'+key,JSON.stringify(value))}
const sections={home:['الرئيسية','Home','⌂'],live:['القنوات المباشرة','Live TV','◉'],movie:['الأفلام','Movies','▣'],series:['المسلسلات','Series','▤'],guide:['دليل البرامج','TV guide','◷'],fav:['المفضلة','Favourites','☆'],resume:['متابعة المشاهدة','Continue watching','▷'],history:['السجل','History','↺'],search:['البحث','Search','⌕'],sources:['قوائم التشغيل','Playlists','≡'],settings:['الإعدادات','Settings','⚙']};
let lang=stored('lang','ar'),section='home',sources=[],vaultOK=false,catalog=stored('catalog',BUNDLED),feed=stored('feed',DEFAULT_FEED);
if(feed===DEFAULT_FEED && Date.parse(catalog.updated)<Date.parse(BUNDLED.updated))catalog=BUNDLED;
let favourites=stored('fav',[]),historyIds=stored('history',[]),positions=stored('positions',{}),items=[],byId=new Map();
let selected=null,editing=false,query='',page=0,episodeList=null,returnId='',busy=false;
const t=(ar,en)=>lang==='ar'?ar:en;
const title=i=>(lang==='ar'&&i.titleAr)||i.title;
const description=i=>(lang==='ar'&&i.descriptionAr)||i.description||'';
const label=k=>sections[k][lang==='ar'?0:1];
const empty=()=>t('لا توجد عناصر متاحة هنا حالياً.','There are no items here yet.');
const time=(d)=>new Intl.DateTimeFormat(lang==='ar'?'ar-GB':'en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hour12:false}).format(d);
function toast(msg){const box=$('#toast');box.textContent=msg;box.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>box.hidden=true,4500)}
function rebuild(){
  items=[...catalog.items.filter(i=>!i.expires||Date.parse(i.expires)>Date.now())];
  for(const s of sources) for(const i of s.items || [])items.push({...i,id:s.id+'.'+i.id,sourceId:s.id});
  byId=new Map(items.map(i=>[i.id,i]));
}
function goto(k){section=k;page=0;selected=null;editing=false;episodeList=null;returnId='';query='';draw();document.querySelector('nav [aria-current=true]')?.focus()}
function navigation(){
  document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';const nav=$('nav');nav.replaceChildren();
  for(const k of Object.keys(sections)){
    const b=btn(nav,'',()=>goto(k));b.append(el('i',sections[k][2]),document.createTextNode(label(k)));b.setAttribute('aria-current',String(k===section));
  }
  $('#section').textContent=label(section);$('time').textContent=time(Date.now());
}
function listFor(){
  if(section==='fav')return favourites.map(k=>byId.get(k)).filter(Boolean);
  if(section==='history'||section==='resume')return historyIds.map(k=>byId.get(k)).filter(i=>i && (section==='history'||positions[i.id]>0));
  let list=items.filter(i=>section==='search' || i.kind===section);
  if(section==='series')list=list.filter(i=>!i.parent);
  if(section==='series')list.sort((a,b)=>String(a.series||a.title).localeCompare(String(b.series||b.title)) || a.season-b.season || a.episode-b.episode);
  const term=Core.norm(query);
  return term?list.filter(i=>Core.norm([i.title,i.titleAr,i.country,i.genre,i.genreAr,i.language,i.series].join(' ')).includes(term)):list;
}
function pic(address){const img=el('img');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';if(address==='assets/bunny.jpg'||/^https:\/\//i.test(address))img.src=address;img.onerror=()=>img.remove();return img}
function card(grid,i){
  const b=btn(grid,'',()=>detail(i),'tile');b.dataset.key=i.id;
  const art=el('span',i.poster?'':i.kind==='live'?(i.title.split(' · ').pop()||'◉').slice(0,18):'▷','art');if(i.poster)art.append(pic(i.poster));
  const meta=[i.series,i.season!=null?'S'+i.season+' · E'+i.episode:'',i.year,lang==='ar'?i.genreAr||i.genre:i.genre,i.country].filter(Boolean).join(' · ');
  b.append(art,el('b',title(i)),el('small',meta||label(i.kind)));
}
function grid(parent,list,limit=32){
  if(!list.length){parent.append(el('p',empty(),'empty'));return}
  const g=el('div','','grid');parent.append(g);page=Math.min(page,Math.floor((list.length-1)/limit));
  for(const i of list.slice(page*limit,(page+1)*limit))card(g,i);
  if(list.length>limit){
    const r=el('div','','row pager');parent.append(r);
    if(page)btn(r,t('السابق','Previous'),()=>{page--;draw();$('.tile')?.focus()});
    r.append(el('span',(page+1)+' / '+Math.ceil(list.length/limit)));
    if((page+1)*limit<list.length)btn(r,t('التالي','Next'),()=>{page++;draw();$('.tile')?.focus()});
  }
}
// Full-page links only. Never pass these sites or imported data to AVPlay as streams.
const officialPages=[
  ['الجزيرة','Al Jazeera','https://www.aljazeera.net/video/live/'],
  ['الجزيرة مباشر','Al Jazeera Mubasher','https://www.aljazeera.net/video/live/الجزيرة-مباشر'],
  ...[
    ['العراقية العامة','Al Iraqiya General','iraqia-general-1'],
    ['العراقية الإخبارية','Al Iraqiya News','iraqi-news-1'],
    ['العراقية الرياضية','Al Iraqiya Sports','iraqi-sports'],
    ['العراقية الكردية','Al Iraqiya Kurdish','iraqi-kurdish-1'],
    ['العراقية السريانية','Al Iraqiya Syriac','syriac'],
    ['العراقية التركمانية','Al Iraqiya Turkmen','turkmen-1']
  ].map(([ar,en,path])=>[ar,en,'https://imn.iq/ar/channels/'+path])
];
function openOfficial(address){
  const url=new URL(address).href;
  const failed=()=>toast(t('تعذّر فتح متصفح التلفزيون','Could not open TV browser'));
  if(!window.tizen){window.open(url,'_blank','noopener,noreferrer');return}
  try{
    const view=new tizen.ApplicationControl('http://tizen.org/appcontrol/operation/view',url);
    tizen.application.launchAppControl(view,null,()=>{},failed);
  }catch{failed()}
}
function officialLinks(parent){
  const matches=officialPages.filter(row=>Core.norm(row.slice(0,2).join(' ')).includes(Core.norm(query)));
  if(!matches.length)return false;
  parent.append(el('h2',t('البث الرسمي في متصفح التلفزيون','Official broadcasts in the TV browser')));
  const links=el('div','','grid official');parent.append(links);
  for(const [ar,en,url] of matches)btn(links,t(ar,en)+' ↗',()=>openOfficial(url));
  return true;
}
function draw(){
  navigation();const v=$('#view');v.replaceChildren();
  if(editing){sourceForm(v,editing===true?null:editing);return}
  if(selected){details(v,selected);return}
  if(episodeList){v.append(el('h1',episodeList.title));grid(v,episodeList.items);return}
  if(section==='home'){
    const f=items.find(i=>i.id==='peach-bbb');
    if(f){const hero=el('article','','hero');hero.append(el('span',t('فيلم مختار','Featured film'),'eyebrow'),el('h1',title(f)),el('p',description(f)));btn(hero,t('▶  مشاهدة الفيلم','▶  Watch film'),()=>detail(f),'primary');v.append(hero)}
    officialLinks(v);
    for(const k of ['resume','live','movie']){
      const list=k==='resume'?historyIds.map(id=>byId.get(id)).filter(i=>i&&positions[i.id]):items.filter(i=>i.kind===k);
      if(list.length){v.append(el('h2',label(k)));grid(v,list.slice(0,4))}
    }
    return;
  }
  v.append(el('h1',label(section)));
  if(section==='sources'){manage(v);return}
  if(section==='settings'){settings(v);return}
  if(section==='guide'){guideView(v);return}
  if(['search','live','movie','series'].includes(section)){
    const input=el('input');input.type='search';input.placeholder=t('بحث بالاسم أو البلد أو التصنيف','Search by title, country or genre');input.ariaLabel=input.placeholder;input.value=query;v.append(input);
    const result=el('div');v.append(result);const render=()=>{result.replaceChildren();
      const linked=(section==='live'||section==='search')&&officialLinks(result);
      const list=listFor();
      if(linked&&list.length)result.append(el('h2',t('داخل التطبيق','In-app playback')));
      if(!linked||list.length)grid(result,list)};input.oninput=()=>{query=input.value;page=0;render()};render();
  }else grid(v,listFor());
}
async function detail(i){
  returnId=i.id;
  if(i.seriesId){
    const s=sources.find(s=>s.id===i.sourceId);
    let ep=s.items.filter(e=>e.parent===i.id);
    if(!ep.length){
      ep=(await Core.episodes(s,i)).map(e=>({...e,id:Core.hash(e.id),parent:i.id}));
      if(!ep.length){toast(empty());return}
      await put({...s,items:[...s.items,...ep]});
    }
    episodeList={title:title(i),items:items.filter(e=>e.parent===i.id)};page=0;
  }else selected=i;
  draw();$('#view button')?.focus();
}
function details(v,i){
  const d=el('div','','detail panel');v.append(d);if(i.poster)d.append(pic(i.poster));const body=el('div');d.append(body);
  body.append(el('span',label(i.kind),'eyebrow'),el('h1',title(i)),el('p',[i.year,i.duration?Math.ceil(i.duration/60)+' '+t('د','min'):'',i.genre,i.country,i.language,i.quality,i.rating?'★ '+i.rating:''].filter(Boolean).join(' · ')),el('p',description(i)));
  if(i.credit)body.append(el('small',i.credit));
  const r=el('div','','row');body.append(r);btn(r,positions[i.id]?t('▶ استئناف','▶ Resume'):t('▶ تشغيل','▶ Play'),()=>play(i),'primary');
  const fav=favourites.includes(i.id);
  btn(r,fav?t('إزالة من المفضلة','Remove favourite'):t('☆ إضافة للمفضلة','☆ Favourite'),()=>{favourites=fav?favourites.filter(k=>k!==i.id):[...favourites,i.id];save('fav',favourites);draw();$('#view button:nth-child(2)')?.focus()});
  if(fav && favourites.indexOf(i.id)>0)btn(r,t('تقديم في المفضلة','Move favourite up'),()=>{const n=favourites.indexOf(i.id);[favourites[n-1],favourites[n]]=[favourites[n],favourites[n-1]];save('fav',favourites);draw();$('#view button')?.focus()});
  btn(r,t('رجوع','Back'),back);
}
function manage(v){
  btn(v,t('＋ إضافة قائمة','＋ Add playlist'),()=>{editing=true;draw();$('#view input')?.focus()},'primary');
  if(!sources.length)v.append(el('p',t('أضف قائمة من مزوّدك المرخّص لعرض محتواها هنا.','Add a playlist from your authorised provider to see it here.')));
  for(const s of sources){
    const box=el('article','','source');box.append(el('h2',s.name),el('small',s.items.length+' · '+new Date(s.updated).toLocaleDateString(lang)));v.append(box);
    const r=el('div','','row');box.append(r);
    if(s.type!=='file')btn(r,t('تحديث','Refresh'),()=>change(async()=>put(await loadSource({...s}))));
    btn(r,t('تعديل','Edit'),()=>{editing=s;draw();$('#view input').focus()});
    btn(r,t('حذف','Delete'),()=>{r.replaceChildren();btn(r,t('تأكيد الحذف','Confirm removal'),()=>change(async()=>{await persist(sources.filter(x=>x.id!==s.id))})).focus();btn(r,t('إلغاء','Cancel'),()=>goto('sources'))});
  }
}
async function persist(next){if(!vaultOK)throw Error('vault');await Vault.save(next);sources=next;rebuild()}
async function put(s){await persist([...sources.filter(x=>x.id!==s.id),s])}
async function change(action){if(busy)return;busy=true;try{await action();editing=false;draw();$('#view button')?.focus();toast(t('تم الحفظ','Saved'))}finally{busy=false}}
async function loadSource(s,fileText){
  if(s.type==='xtream'){
    const fresh=await Core.xtream(s);
    const parents=new Set(fresh.filter(i=>i.seriesId).map(i=>s.id+'.'+i.id));
    s.items=[...fresh,...(s.items||[]).filter(i=>i.parent&&parents.has(i.parent))];
  }
  else if(s.type==='file' && fileText==null && s.items?.length){}
  else {
    const args=[fileText??await Core.read(s.address),s.address||undefined,s.kind,s.name];
    if(args[0].length<200000)s.items=Core.parse(...args);
    else s.items=await new Promise((resolve,reject)=>{
      const w=new Worker('import-worker.js');
      w.onmessage=e=>{w.terminate();if(e.data.error)reject(Error('source'));else resolve(e.data.items)};
      w.onerror=()=>{w.terminate();reject(Error('source'))};w.postMessage(args);
    });
  }
  if(s.epg)s.guide=Core.guide(await Core.read(s.epg));else s.guide={};
  s.updated=Date.now();return s;
}
function field(form,label,type,value=''){
  const l=el('label',label),input=el('input');input.type=type;input.value=value;input.autocomplete='off';l.append(input);form.append(l);return input;
}
function select(form,label,options,value){
  const l=el('label',label),s=el('select');s.setAttribute('aria-label',label);for(const [key,name] of options){const o=el('option',name);o.value=key;s.append(o)}s.value=value;l.append(s);form.append(l);return s;
}
function sourceForm(v,old){
  const f=el('div','','panel');v.append(f);f.append(el('h2',label('sources')));
  const name=field(f,t('اسم القائمة','Playlist name'),'text',old?.name);
  const type=select(f,t('المصدر','Source'),[['url','M3U / M3U8 / JSON'],['file',t('ملف أو نص M3U / JSON','M3U / JSON file or text')],['xtream','Xtream Codes']],old?.type||'url');
  const kind=select(f,t('القسم الافتراضي','Default library'),['live','movie','series'].map(k=>[k,label(k)]),old?.kind||'live');
  const address=field(f,t('رابط HTTPS','HTTPS URL'),'password',old?.address);
  const username=field(f,t('اسم المستخدم','Username'),'text',old?.user),password=field(f,t('كلمة المرور','Password'),'password',old?.pass);
  const file=field(f,t('اختر ملفاً','Choose a file'),'file');file.accept='.m3u,.m3u8,.json';
  const paste=el('textarea');paste.placeholder=t('أو الصق محتوى الملف','Or paste file contents');f.append(paste);
  const epg=field(f,t('رابط XMLTV اختياري','Optional XMLTV URL'),'password',old?.epg);
  const sync=()=>{address.parentNode.hidden=type.value==='file';file.parentNode.hidden=paste.hidden=type.value!=='file';username.parentNode.hidden=password.parentNode.hidden=type.value!=='xtream'};type.onchange=sync;sync();
  btn(f,t('حفظ وتحديث','Save and refresh'),()=>change(async()=>{
    if(!name.value.trim()||!vaultOK)throw Error('name');
    const s={id:old?.id||('src-'+Array.from(crypto.getRandomValues(new Uint32Array(3))).map(n=>n.toString(36)).join('')),type:type.value,kind:kind.value,name:name.value.trim(),address:type.value==='file'?'':Core.url(address.value.trim()),epg:epg.value.trim(),user:username.value,pass:password.value};
    const uploaded=file.files[0];if(uploaded?.size>12*1024*1024)throw Error('size');
    if(old?.type==='file' && s.type==='file')s.items=old.items;
    await put(await loadSource(s,uploaded?await uploaded.text():paste.value||undefined));
  }),'primary');btn(f,t('إلغاء','Cancel'),()=>goto('sources'));
}
function settings(v){
  const box=el('div','','panel');v.append(box);btn(box,lang==='ar'?'English':'العربية',()=>{lang=lang==='ar'?'en':'ar';save('lang',lang);draw();$('#view button').focus()});
  const addr=field(box,t('رابط الفهرس العام','Public catalog URL'),'url',feed);
  btn(box,t('حفظ وفحص التحديث','Save and check for update'),async()=>{const value=addr.value.trim();if(value){const u=new URL(Core.url(value));if(u.search||u.hash)throw Error('public URL');await cloud(u.href)}feed=value;save('feed',feed);draw();$('#view button').focus();toast(t('تم الحفظ','Saved'))});
  box.append(el('p',t('آخر تحديث للفهرس','Catalog updated')+' · '+new Date(catalog.updated).toLocaleString(lang,{timeZone:'Europe/London'})),el('small','W8k IPTV · 0.1.3'));
}
function guideView(v){
  const now=Date.now(), day=d=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London'}).format(d);
  let count=0;
  for(const i of items.filter(i=>i.kind==='live')){
    const s=sources.find(s=>s.id===i.sourceId);const list=(s?.guide?.['ch:'+i.epgId]||i.programmes||[]).filter(p=>day(p.start)===day(now)||p.start<=now && p.end>now);
    if(!list.length)continue;
    const index=count++;if(index<page*20||index>=(page+1)*20)continue;
    const box=el('article','','panel');box.append(el('h2',title(i)));v.append(box);
    const next=list.find(p=>p.start>now);
    for(const p of list)box.append(el('p',[p.start<=now&&now<p.end?t('الآن','Now'):p===next?t('التالي','Next'):'',time(p.start)+'–'+time(p.end),p.title,p.description].filter(Boolean).join(' · ')));

  }
  if(count>20){const row=el('div','','row');v.append(row);if(page)btn(row,t('السابق','Previous'),()=>{page--;draw();$('#view button').focus()});if((page+1)*20<count)btn(row,t('التالي','Next'),()=>{page++;draw();$('#view button').focus()})}
  if(!count)v.append(el('p',t('لا توجد برامج لليوم. يمكنك ربط مصدر XMLTV بقائمة تشغيل.','No guide for today. Link an XMLTV source to a playlist.')));
}
async function cloud(address=feed){
  if(!address)return;
  const data=JSON.parse(await Core.read(address));
  if(!isPublicCatalog(data))throw Error('catalog');
  if(address===DEFAULT_FEED && Date.parse(data.updated)<Date.parse(BUNDLED.updated))return;
  save('catalog',data);catalog=data;rebuild();
}
function back(){
  if(player.item){stop();return}
  if(selected || editing || episodeList){
    if(selected)selected=null;else if(editing)editing=false;else episodeList=null;
    draw();(Array.from(document.querySelectorAll('[data-key]')).find(b=>b.dataset.key===returnId)||$('#view button')||$('nav button')).focus();return;
  }
  if(section!=='home'){goto('home');return}
  if(window.tizen)window.tizen.application.getCurrentApplication().exit();
}
let lastSave=0,hideTimer,digits='',digitTimer;
const messages={retry:['إعادة الاتصال…','Reconnecting…'],loading:['جارٍ التحميل…','Loading…'],error:['تعذّر تشغيل المصدر','Source could not be played'],playing:['',''],unsupported:['الخيار غير متاح لهذا البث','Unavailable for this stream']};
const player=new Player({
  status(code){$('#playstatus').textContent=t(...messages[code]);if(code==='error'){clearTimeout(hideTimer);$('#controls').hidden=false}},
  started(i){historyIds=[i.id,...historyIds.filter(k=>k!==i.id)].slice(0,500);save('history',historyIds);showControls()},
  tick(ms,d){const p=$('progress');p.max=d>0?d:1;p.value=ms;if(Date.now()-lastSave>5000){remember();lastSave=Date.now()}},
  subtitle(text){$('#caption').textContent=text},
  end(){if(player.item)delete positions[player.item.id];stop(false)}
});
function remember(){if(player.item && player.item.kind!=='live' && player.position>0){positions[player.item.id]=Math.floor(player.position);save('positions',positions)}}
function stop(store=true){if(store)remember();else save('positions',positions);clearTimeout(hideTimer);player.close();$('#cinema').hidden=true;$('#shell').hidden=false;document.body.classList.remove('playback');draw();($('#view button')||$('nav button')).focus()}
function showControls(){clearTimeout(hideTimer);$('#controls').hidden=false;hideTimer=setTimeout(()=>{if(!$('#playstatus').textContent)$('#controls').hidden=true},6500)}
function play(i){
  if(player.item)remember();$('#shell').hidden=true;$('#cinema').hidden=false;document.body.classList.add('playback');
  $('video').hidden=!!player.av;$('#av').hidden=!player.av;$('#playing').textContent=title(i);$('#buttons').replaceChildren();$('progress').value=0;
  const b=$('#buttons');btn(b,t('تشغيل / إيقاف مؤقت','Play / pause'),()=>player.toggle());
  if(i.kind!=='live'){btn(b,'−10s',()=>player.seek(-10000));btn(b,'+10s',()=>player.seek(10000))}
  else{btn(b,t('القناة السابقة','Previous channel'),()=>zap(-1));btn(b,t('القناة التالية','Next channel'),()=>zap(1))}
  if(player.av){
    btn(b,t('الصوت والترجمة','Audio & subtitles'),()=>{
      const tracks=player.tracks().filter(r=>['AUDIO','TEXT'].includes(r.type));
      if(!tracks.length){toast(t(...messages.unsupported));return}
      for(const old of b.querySelectorAll('.track'))old.remove();
      for(const tr of tracks){
        let meta={};try{meta=JSON.parse(tr.extra_info)}catch{}
        btn(b,(tr.type==='TEXT'?t('ترجمة','Subtitle'):t('صوت','Audio'))+' '+(meta.language || meta.track_lang || tr.index),()=>player.select(tr.type,tr.index),'track');
      }b.querySelector('.track').focus()
    });
    if(/\.m3u8|\.mpd/i.test(i.url))btn(b,t('معدل البث','Bitrate'),()=>{
      for(const old of b.querySelectorAll('.quality'))old.remove();
      for(const q of ['AUTO',...player.bitrates()])btn(b,q==='AUTO'?t('تلقائي','Automatic'):q+' kbps',()=>player.open(i,player.position,q),'quality');b.querySelector('.quality').focus()
    });
  }
  btn(b,t('إعادة المحاولة','Retry'),()=>player.open(i,player.position));btn(b,t('رجوع','Back'),back);
  player.open(i,positions[i.id]||0);showControls();b.firstChild.focus()
}
function zap(delta){const channels=items.filter(i=>i.kind==='live');if(!channels.length)return;const n=channels.findIndex(i=>i.id===player.item?.id);play(channels[(n+delta+channels.length)%channels.length])}
function move(key){
  const root=Keyboard.active()?$('#keyboard'):player.item?$('#controls'):$('#shell');
  const nodes=Array.from(root.querySelectorAll('button,input,select,textarea')).filter(n=>n.getClientRects().length && !n.disabled);
  const active=document.activeElement;if(!nodes.includes(active)){nodes[0]?.focus();return}
  const center=n=>{const r=n.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]};
  const [x,y]=center(active);const horizontal=key==='ArrowLeft'||key==='ArrowRight',sign=['ArrowLeft','ArrowUp'].includes(key)?-1:1;
  let best,score=Infinity;
  for(const n of nodes){if(n===active)continue;const [nx,ny]=center(n);const axis=(horizontal?nx-x:ny-y)*sign,off=Math.abs(horizontal?ny-y:nx-x);
    if(axis<1 || off>axis*2)continue;const weight=axis+off*4;if(weight<score){score=weight;best=n}}
  best?.focus();
}
const keyMap={10009:'Back',27:'Back',415:'Play',19:'Pause',10252:'Toggle',413:'Stop',417:'Forward',412:'Rewind',427:'ChannelUp',428:'ChannelDown'};
document.addEventListener('keydown',event=>{
  const k=keyMap[event.keyCode]||event.key, n=document.activeElement;
  if(Keyboard.active()){if(k==='Back'){event.preventDefault();Keyboard.close(false)}else if(k.startsWith('Arrow')){event.preventDefault();move(k)}return}
  if(k==='Back'){event.preventDefault();back();return}
  if(['INPUT','TEXTAREA','SELECT'].includes(n?.tagName)){
    if(k==='Enter' && n.tagName!=='SELECT' && n.type!=='file'){event.preventDefault();Keyboard.open(n);return}
    if(!['ArrowUp','ArrowDown'].includes(k)||n.tagName==='SELECT')return;
  }
  if(player.item){
    if(k==='Enter'&&$('#controls').hidden){event.preventDefault();showControls();$('#buttons button').focus();return}
    showControls();
    const actions={Play:()=>player.toggle('play'),Pause:()=>player.toggle('pause'),Toggle:()=>player.toggle(),Stop:stop,Forward:()=>player.seek(30000),Rewind:()=>player.seek(-30000),ChannelUp:()=>zap(1),ChannelDown:()=>zap(-1)};
    if(actions[k]){event.preventDefault();actions[k]();return}
    if(/^\d$/.test(k)){digits=(digits+k).slice(-4);clearTimeout(digitTimer);digitTimer=setTimeout(()=>{const ch=items.filter(i=>i.kind==='live')[Number(digits)-1];digits='';if(ch&&player.item)play(ch)},800);return}
  }
  if(k.startsWith('Arrow')){event.preventDefault();move(k)}
});
try{const input=window.tizen.tvinputdevice;const allowed=new Set(input.getSupportedKeys().map(k=>k.name));for(const k of ['MediaPlay','MediaPause','MediaPlayPause','MediaStop','MediaFastForward','MediaRewind','ChannelUp','ChannelDown',...'0123456789'])if(allowed.has(k))input.registerKey(k)}catch{}
document.addEventListener('visibilitychange',()=>{if(document.hidden && player.item)stop()});
async function refresh(){
  try{await cloud()}catch{}
  if(!busy){
    for(const s of sources.filter(s=>s.epg && Date.now()-(s.guideUpdated||s.updated)>6*3600000)){
      try{const guide=Core.guide(await Core.read(s.epg));if(!busy&&sources.includes(s))await put({...s,guide,guideUpdated:Date.now()})}catch{}
    }
  }
  if(!player.item&&!editing&&!selected&&!query && !document.activeElement?.closest('#view')){const k=document.activeElement?.getAttribute('aria-current');draw();if(k)$('nav [aria-current=true]')?.focus()}
}
async function boot(){
  rebuild();draw();$('nav button').focus();
  try{sources=await Vault.open();vaultOK=true;rebuild();if(!editing&&!player.item){draw();$('nav button').focus()}}catch{toast(t('تعذّر فتح مخزن الاشتراكات الآمن','Secure playlist storage unavailable'))}
  refresh();setInterval(refresh,6*3600000);window.addEventListener('online',refresh);setInterval(()=>{$('time').textContent=time(Date.now())},30000);
}
boot();
