const NAME='balda-cache-v15';
const FILES=['./','./index.html','./style.css?v=15','./engine.js?v=15','./app.js?v=15','./dictionary.js?v=15','./adjectives.js?v=15','./adverbs.js?v=15','./manifest.webmanifest','./icon-192.png','./icon-512.png','./dictionary-license.txt'];
self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('balda-cache-')&&k!==NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
 if(e.request.mode==='navigate'){
  e.respondWith(fetch(e.request).catch(async()=>{const cache=await caches.open(NAME);return await cache.match('./index.html')||Response.error()}));
 }else{
  e.respondWith(caches.open(NAME).then(async cache=>await cache.match(e.request)||fetch(e.request)));
 }
});
