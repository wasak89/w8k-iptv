'use strict';
const Core = (() => {
  function url(value, base) {
    if (!value) throw Error('URL');
    const result = new URL(value, base);
    if (result.protocol !== 'https:' || result.username || result.password) throw Error('HTTPS');
    return result.href;
  }
  function norm(s) {
    return String(s || '').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f\u064b-\u065fـ]/g,'').replace(/[إأآ]/g,'ا').replace(/ى/g,'ي');
  }
  function hash(s) {
    let a=2166136261,b=5381;
    for (const c of s) { a=Math.imul(a ^ c.charCodeAt(0),16777619); b=Math.imul(b,33)^c.charCodeAt(0); }
    return (a>>>0).toString(36)+(b>>>0).toString(36);
  }
  async function read(address, limit=12*1024*1024) {
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),18000);
    try {
      const response=await fetch(url(address),{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
      if (!response.ok || Number(response.headers.get('content-length'))>limit) throw Error('source');
      const reader=response.body.getReader(), decoder=new TextDecoder();
      let length=0, text='';
      while (true) {
        const {value,done}=await reader.read();
        if(done) break;
        length+=value.length;
        if(length>limit){ controller.abort(); throw Error('size'); }
        text+=decoder.decode(value,{stream:true});
      }
      return text+decoder.decode();
    } finally { clearTimeout(timer); }
  }
  function parse(text, base, defaultKind='live', name='HLS') {
    const rows=[];
    text=text.trim();
    if (/^[[{]/.test(text)) {
      const data=JSON.parse(text);
      for(const row of Array.isArray(data)?data:data.items || []) rows.push(row);
    } else if (/^#EXT-X-/m.test(text)) {
      rows.push({url:base,title:name,kind:defaultKind});
    } else {
      let attrs={},title='';
      for(const line of text.split(/\r?\n/).map(s=>s.trim())) {
        if(line.startsWith('#EXTINF:')){
          attrs=Object.fromEntries(Array.from(line.matchAll(/([\w-]+)="([^"]*)"/g),m=>[m[1],m[2]]));
          title=line.replace(/^(?:[^",]|"[^"]*")*,/,'');
        } else if(line && !line.startsWith('#')){
          rows.push({url:line,title:title || name,poster:attrs['tvg-logo'],epgId:attrs['tvg-id'],country:attrs['tvg-country'],language:attrs['tvg-language'],genre:attrs['group-title'],kind:defaultKind});
          title='';attrs={};
        }
      }
    }
    const seen=new Set(), items=[];
    for(const row of rows){
      if(!row || !row.title) continue;
      try{
        const address=url(row.url,base || undefined);
        if(seen.has(address)) continue;
        seen.add(address);
        const item={...row, url:address, id:hash(String(row.id || address)), kind:['live','movie','series'].includes(row.kind)?row.kind:defaultKind};
        if(item.poster){try{item.poster=url(item.poster,base || undefined)}catch{item.poster=''}}
        items.push(item);
      }catch{}
    }
    if(!items.length) throw Error('empty');
    return items;
  }
  function timestamp(s){
    const m=/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(?:\s*([+-])(\d\d)(\d\d))?$/.exec(s || '');
    if(!m) return NaN;
    const offset=(Number(m[8]||0)*60+Number(m[9]||0))*(m[7]==='-'?-1:1);
    return Date.UTC(+m[1],m[2]-1,+m[3],+m[4],m[5]-offset,+m[6]);
  }
  function guide(xml){
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    if(doc.querySelector('parsererror') || doc.documentElement.tagName!=='tv') throw Error('xml');
    const rows={};
    for(const p of doc.querySelectorAll('programme')){
      const start=timestamp(p.getAttribute('start')),end=timestamp(p.getAttribute('stop')), key='ch:'+p.getAttribute('channel');
      if(end<Date.now()-86400000 || start>Date.now()+7*86400000 || !(end>start)) continue;
      (rows[key] ||= []).push({start,end,title:p.querySelector('title')?.textContent || '',description:p.querySelector('desc')?.textContent || ''});
    }
    for(const list of Object.values(rows)) list.sort((a,b)=>a.start-b.start);
    return rows;
  }
  function api(s,action,extra={}) {
    const address=new URL('player_api.php',url(s.address).replace(/\/?$/,'/'));
    address.search=new URLSearchParams({username:s.user,password:s.pass,action,...extra});
    return address.href;
  }
  async function xtream(s){
    const items=[];
    for(const [kind,action] of [['live','get_live_streams'],['movie','get_vod_streams'],['series','get_series']]){
      const list=JSON.parse(await read(api(s,action)));
      if(!Array.isArray(list)) throw Error('provider');
      for(const r of list){
        const key=String(r.stream_id || r.series_id), extension=kind==='live'?'m3u8':r.container_extension || 'mp4';
        items.push({id:hash(kind+key),kind,title:r.name,poster:r.stream_icon || r.cover,genre:r.genre,description:r.plot,year:r.year,rating:r.rating,epgId:r.epg_channel_id,
          seriesId:kind==='series'?key:undefined,url:kind==='series'?'':stream(s,kind,key,extension)});
      }
    }
    if(!items.length) throw Error('empty');
    return items;
  }
  function stream(s,kind,key,ext){
    return url(s.address).replace(/\/$/,'')+'/'+[kind,s.user,s.pass,key].map(encodeURIComponent).join('/')+'.'+encodeURIComponent(ext);
  }
  async function episodes(s,item){
    const info=JSON.parse(await read(api(s,'get_series_info',{series_id:item.seriesId})));
    return Object.values(info.episodes || {}).flat().map(e=>({...item,seriesId:null,series:item.title,season:+e.season,episode:+e.episode_num,title:e.title || item.title,
      id:item.id+':'+e.id,url:stream(s,'series',e.id,e.container_extension || 'mp4')})).sort((a,b)=>a.season-b.season || a.episode-b.episode);
  }
  return {url,norm,hash,read,parse,guide,timestamp,xtream,episodes};
})();
