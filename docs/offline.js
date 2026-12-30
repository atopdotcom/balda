/* Shared offline release manifest, used by the page and service worker. */
(function(root){
 'use strict';
 const version='20261230-1604',label='2026.12.30 16:04';
 const scopeSuffix='-scope-'+encodeURIComponent(new URL('./',root.location.href).href);
 const name='balda-cache-'+version+scopeSuffix;
 const files=['./update-probe.js','./module-bridge.js','./','./index.html','./style.css?v='+version,'./engine.js?v=20261230-1604','./app.js?v='+version,'./trie.js?v='+version,'./search.js?v='+version,'./search-worker.js?v='+version,'./offline.js?v='+version,'./dictionaries/dictionary.js?v=18','./dictionaries/adjectives.js?v=18','./dictionaries/adverbs.js?v=18','./manifest.webmanifest','./icon-192.png','./icon-512.png','./dictionaries/dictionary-license.txt','./dictionaries/lookup.js?v=21','./dictionaries/definitions/LICENSE.txt','./dictionaries/definitions/manifest.json',...Array.from({length:64},(_,i)=>'./dictionaries/definitions/'+String(i).padStart(2,'0')+'.json.gz?v=18')];
 const canonical=file=>new URL(file,root.location.href).href;
 async function count(cache){const entries=await Promise.all(files.map(file=>cache.match(canonical(file))));return entries.filter(r=>r&&r.ok).length}
 async function download(cache,{onProgress=()=>{},fresh=false}={}){
  let complete=0,next=0,failure=null;
  const token=Date.now().toString(36);
  async function worker(){while(next<files.length&&!failure){
   const file=files[next++],key=canonical(file);
   try{
    if(fresh||!(await cache.match(key))){
     const url=new URL(key);url.searchParams.set('_download',token);
     const response=await root.fetch(url.href,{cache:'no-store'});
     if(!response.ok)throw Error('Cannot download '+file+': '+response.status);
     await cache.put(key,response);
    }
    onProgress(++complete,files.length);
   }catch(e){failure=e}
  }}
  await Promise.all(Array.from({length:4},worker));
  if(failure)throw failure;
  if(await count(cache)!==files.length)throw Error('Offline verification failed');
 }
 async function serverVersion(){
  const url=new URL('./index.html',root.location.href);url.searchParams.set('_offline_check',Date.now().toString(36));
  const response=await root.fetch(url.href,{cache:'no-store'});if(!response.ok)throw Error('Version check failed');
  const html=await response.text(),m=html.match(/<meta name="balda-version" content="([^"]+)"/);
  if(!m)throw Error('Release marker missing');return m[1];
 }
 async function copyBundle(from,to){for(const file of files){const key=canonical(file),response=await from.match(key);if(!response||!response.ok)throw Error('Incomplete download');await to.put(key,response)}}
 async function verify(cache){
  const response=await root.fetch(new URL('./bundle-hashes.json',root.location.href),{cache:'no-store'});
  if(!response.ok)throw Error('Release manifest unavailable');
  const manifest=await response.json();
  if(manifest.version!==version||!manifest.files||Object.keys(manifest.files).length!==files.length)throw Error('Invalid release manifest');
  for(const file of files){
   const expected=manifest.files[file],asset=await cache.match(canonical(file));
   if(!/^[a-f0-9]{64}$/.test(expected)||!asset)throw Error('Missing release asset');
   const digest=await root.crypto.subtle.digest('SHA-256',await asset.arrayBuffer());
   const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
   if(hash!==expected)throw Error('Release asset mismatch: '+file);
  }
 }
 root.BALDA_OFFLINE={version,label,name,scopeSuffix,files,canonical,count,download,serverVersion,copyBundle,verify};
})(typeof self!=='undefined'?self:globalThis);
