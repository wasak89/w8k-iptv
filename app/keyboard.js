'use strict';
// Remote-only input option alongside the platform IME.
const Keyboard=(()=>{
  let input=null,layout='ar',draft='',upper=false;
  const layouts={ar:['ضصثقفغعهخحجد','شسيبلاتنمكط','ئءؤرلىةوزظ','أإآَُِ'],en:['qwertyuiop','asdfghjkl','zxcvbnm'],num:['1234567890','.:/?&=_-%','@#!+$*(),','[]{}~;\\|^']};
  function open(target){
    input=target;draft=input.value;layout=input.type==='search'&&document.documentElement.lang==='ar'?'ar':'en';upper=false;
    $('#keyboard').hidden=false;render()
  }
  function render(){
    const box=$('#keyboard');box.replaceChildren();
    box.append(el('h2',input.placeholder || t('إدخال النص','Text entry')));
    const line=el('p',input.type==='password'?'•'.repeat(Math.min(48,draft.length)):draft,'key-preview');box.append(line);
    const show=()=>{line.textContent=input.type==='password'?'•'.repeat(Math.min(48,draft.length)):draft};
    for(const letters of layouts[layout]){
      const row=el('div','','key-row');box.append(row);
      for(const c of letters){const letter=upper?c.toUpperCase():c;btn(row,letter,()=>{draft+=letter;show()})}
    }
    const controls=el('div','','key-row');box.append(controls);
    for(const [name,code] of [['ع','ar'],['ABC','en'],['123','num']])btn(controls,name,()=>{layout=code;render()});
    btn(controls,'⇧',()=>{upper=!upper;render()});btn(controls,t('مسافة','Space'),()=>{draft+=' ';show()});
    btn(controls,'⌫',()=>{draft=draft.slice(0,-1);show()});
    btn(controls,t('تم','Done'),()=>close(true),'primary');btn(controls,t('إلغاء','Cancel'),()=>close(false));box.querySelector('button').focus()
  }
  function close(commit){if(!input)return;const target=input;input=null;$('#keyboard').hidden=true;$('#keyboard').replaceChildren();if(commit){target.value=draft;target.dispatchEvent(new Event('input',{bubbles:true}))}draft='';target.focus()}
  return {open,close,active:()=>Boolean(input)};
})();
