importScripts('./offline.js?v=20261223-1811');
const OFFLINE=BALDA_OFFLINE,NAME=OFFLINE.name;
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(NAME);
 // A new release gets a separate cache. Never remove the old one until the
 // complete new bundle has been downloaded and checked.
 await OFFLINE.download(cache);
 if(await OFFLINE.serverVersion()!==OFFLINE.version)throw Error('Release changed during download');
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const cache=await caches.open(NAME);
 if(await OFFLINE.count(cache)!==OFFLINE.files.length)throw Error('Incomplete release');
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith('balda-cache-')&&k!==NAME).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
 if(e.request.mode==='navigate'){
  e.respondWith(fetch(e.request).then(r=>{if(!r.ok)throw Error('Navigation unavailable');return r}).catch(async()=>{const cache=await caches.open(NAME);return await cache.match(OFFLINE.canonical('./index.html'))||Response.error()}));
 }else{
  e.respondWith(caches.open(NAME).then(async cache=>await cache.match(e.request)||fetch(e.request)));
 }
});
