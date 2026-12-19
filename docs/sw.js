const NAME='balda-cache-v19';
const FILES=['./','./index.html','./style.css?v=19','./engine.js?v=18','./app.js?v=19','./dictionaries/dictionary.js?v=18','./dictionaries/adjectives.js?v=18','./dictionaries/adverbs.js?v=18','./manifest.webmanifest','./icon-192.png','./icon-512.png','./dictionaries/dictionary-license.txt','./dictionaries/lookup.js?v=18','./dictionaries/definitions/LICENSE.txt','./dictionaries/definitions/manifest.json',...Array.from({length:64},(_,i)=>'./dictionaries/definitions/'+String(i).padStart(2,'0')+'.json.gz?v=18')];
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
