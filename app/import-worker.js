'use strict';
importScripts('core.js');
self.onmessage=event=>{
  try{self.postMessage({items:Core.parse(...event.data)})}
  catch{self.postMessage({error:true})}
};
