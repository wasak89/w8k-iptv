'use strict';
class Player {
  constructor(events){this.events=events;this.video=document.querySelector('video');this.av=window.webapis?.avplay;this.generation=0}
  release(){
    ++this.generation;clearTimeout(this.retryTimer);clearTimeout(this.subTimer);clearTimeout(this.prepareTimer);
    this.video.ontimeupdate=this.video.onerror=this.video.onended=this.video.onplaying=null;
    if(this.av){try{this.av.close()}catch{}}
    else{this.video.pause();this.video.removeAttribute('src');this.video.load()}
    this.events.subtitle('');
  }
  close(){this.item=null;this.release()}
  open(item,position=0,quality='AUTO'){this.item=item;this.position=position;this.quality=quality;this.attempt=0;this.start()}
  start(){
    this.release();
    const token=this.generation, valid=()=>this.item && token===this.generation;
    const fail=()=>{
      if(!valid())return;
      this.release();
      if(this.attempt++<2){this.events.status('retry');this.retryTimer=setTimeout(()=>this.start(),1200*this.attempt)}
      else this.events.status('error');
    };
    const ready=()=>{if(valid()){clearTimeout(this.prepareTimer);this.events.status('playing');this.events.started(this.item)}};
    const tick=(ms)=>{if(valid()){this.position=Math.max(0,ms);this.events.tick(this.position,this.duration())}};
    const end=()=>{if(valid())this.events.end()};
    this.events.status('loading');
    this.prepareTimer=setTimeout(fail,25000);
    try{
      if(this.av){
        const a=this.av;
        a.open(this.item.url);a.setDisplayRect(0,0,1920,1080);
        if(this.quality!=='AUTO') a.setStreamingProperty('ADAPTIVE_INFO','BITRATES='+this.quality);
        a.setListener({onerror:fail,onstreamcompleted:end,oncurrentplaytime:tick,onbufferingstart:()=>{if(valid())this.events.status('loading')},
          onbufferingcomplete:()=>{if(valid())this.events.status('playing')},onsubtitlechange:(duration,text)=>{
            if(!valid())return;this.events.subtitle(text);clearTimeout(this.subTimer);this.subTimer=setTimeout(()=>this.events.subtitle(''),duration);
          }});
        a.prepareAsync(()=>{
          if(!valid())return;
          try{a.play();ready();if(this.item.kind!=='live' && this.position>0)a.seekTo(this.position)}catch{fail()}
        },fail);
      }else{
        const v=this.video;
        v.onplaying=ready;v.onended=end;v.onerror=fail;v.ontimeupdate=()=>tick(v.currentTime*1000);
        const position=this.position;
        v.onloadedmetadata=()=>{if(valid() && this.item.kind!=='live' && position)v.currentTime=position/1000};
        v.src=this.item.url;v.play().catch(fail);
      }
    }catch{fail()}
  }
  duration(){try{return this.av?this.av.getDuration():this.video.duration*1000}catch{return 0}}
  toggle(mode){
    try{
      const paused=this.av?this.av.getState()==='PAUSED':this.video.paused;
      if(mode==='play' || (!mode && paused)){if(this.av)this.av.play();else this.video.play().catch(()=>this.events.status('error'))}
      else if(mode==='pause'||!mode){if(this.av)this.av.pause();else this.video.pause()}
    }catch{this.events.status('error')}
  }
  seek(delta){
    if(this.item?.kind==='live')return;
    const next=Math.max(0,Math.min(this.position+delta,(this.duration() || Infinity)-500));
    try{if(this.av)this.av.seekTo(next);else this.video.currentTime=next/1000}catch{this.events.status('error')}
  }
  bitrates(){
    try{return this.av.getStreamingProperty('AVAILABLE_BITRATE').split(/[|,;]/).map(s=>s.trim()).filter(s=>/^\d+$/.test(s))}
    catch{return []}
  }
  tracks(){try{return this.av?.getTotalTrackInfo() || []}catch{return []}}
  select(type,index){try{this.av.setSelectTrack(type,index)}catch{this.events.status('unsupported')}}
}
