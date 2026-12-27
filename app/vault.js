// One atomic encrypted snapshot. The non-exportable device key is structured-cloned into IndexedDB.
const Vault=(()=>{
  let db,key,queue=Promise.resolve();
  function operation(mode,fn){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('vault',mode), req=fn(tx.objectStore('vault'));
      tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=()=>reject(Error('storage'));
    });
  }
  async function open(){
    db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('w8k-private',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('vault');
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(Error('storage'));
    });
    key=await operation('readonly',s=>s.get('key'));
    if(!key){
      key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
      await operation('readwrite',s=>s.add(key,'key'));
    }
    const entry=await operation('readonly',s=>s.get('sources'));
    if(!entry)return [];
    const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:entry.iv},key,entry.data);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  function save(sources){
    const plain=new TextEncoder().encode(JSON.stringify(sources));
    queue=queue.catch(()=>{}).then(async()=>{
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain);
      await operation('readwrite',s=>s.put({iv,data},'sources'));
    });
    return queue;
  }
  return {open,save};
})();
