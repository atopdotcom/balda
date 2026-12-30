importScripts('./offline.js?v=20261230-1210');
const OFFLINE=BALDA_OFFLINE,NAME=OFFLINE.name;
function activeRelease(worker){
 return new Promise(resolve=>{
  if(!worker)return resolve(null);
  const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();resolve(null)},1200);
  channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data?.version||null)};
  try{worker.postMessage({type:'GET_RELEASE'},[channel.port2])}catch{clearTimeout(timer);resolve(null)}
 });
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const active=self.registration.active;
 const activeVersion=await activeRelease(active),old=active?new URL(active.scriptURL).searchParams.get('v'):null;
 if(active&&await caches.has(NAME)&&(activeVersion===OFFLINE.version||old===OFFLINE.version)){
  if(old===OFFLINE.version)throw Error('Release version must change');
  await OFFLINE.verify(await caches.open(NAME));await self.skipWaiting();return;
 }
 const cache=await caches.open(NAME);
 // A new release gets a separate cache. Keep the previous bundle intact.
 try{
  await OFFLINE.download(cache,{fresh:true});
  await OFFLINE.verify(cache);
  if(await OFFLINE.serverVersion()!==OFFLINE.version)throw Error('Release changed during download');
 }catch(error){await caches.delete(NAME);throw error}
 if(!active||!old||old<'20261228-1136')await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const cache=await caches.open(NAME);
 if(await OFFLINE.count(cache)!==OFFLINE.files.length)throw Error('Incomplete release');
 const keys=await caches.keys();
 const scopeSuffix=OFFLINE.scopeSuffix;
 const retained=keys.filter(k=>k.startsWith('balda-cache-')&&k.endsWith(scopeSuffix)).sort().reverse();
  await Promise.all(retained.slice(6).filter(k=>k!==NAME).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 if(e.request.mode!=='navigate'&&e.request.cache==='reload')return;
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
 if(e.request.mode==='navigate'){
  e.respondWith(caches.open(NAME).then(cache=>cache.match(OFFLINE.canonical('./index.html'))).then(r=>r||Response.error()));
 }else{
  e.respondWith(caches.open(NAME).then(async cache=>await cache.match(e.request)||fetch(e.request)));
 }
});

self.addEventListener('message',e=>{
 if(e.data?.type==='GET_RELEASE')e.ports[0]?.postMessage({version:OFFLINE.version});
 if(e.data?.type==='APPLY_UPDATE'&&e.source?.url?.startsWith(self.registration.scope))e.waitUntil(self.skipWaiting());
});

// Only activate from a probe when no application window is using this scope.
self.addEventListener('message',event=>{
 if(event.data?.type!=='APPLY_IF_UNUSED')return;
 const expected='balda-writer';
 event.waitUntil((async()=>{
  const reply=ok=>event.ports[0]?.postMessage({ok});
  if(event.data.lock!==expected||!self.navigator?.locks){reply(false);return}
  try{
   await self.navigator.locks.request(expected,{ifAvailable:true},async lock=>{
    if(!lock){reply(false);return}
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    if(windows.some(w=>w.url.startsWith(self.registration.scope))){reply(false);return}
    await self.skipWaiting();reply(true);
   });
  }catch{reply(false)}
 })());
});
