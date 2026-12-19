/* Standalone Russian Wiktionary dictionary reader. No game dependencies. */
(function(root){
 'use strict';
 const here=typeof document!=='undefined'&&document.currentScript?document.currentScript.src:null;
 const normalize=word=>String(word).trim().toLowerCase().replace(/[\u0300\u0301]/g,'');
 const fold=word=>normalize(word).replace(/ё/g,'е');
 function shard(word){
  let hash=2166136261;
  for(const ch of fold(word))hash=Math.imul(hash^ch.codePointAt(0),16777619)>>>0;
  return String(hash%64).padStart(2,'0')+'.json.gz';
 }
 class RussianDictionary{
  constructor(base=here?new URL('./definitions/',here).href:null,{version='18',cacheSize=8}={}){
   if(!base)throw Error('A dictionary base URL is required');
   this.base=String(base);this.version=version;this.cacheSize=cacheSize;this.cache=new Map();
  }
  async read(file){
   if(this.cache.has(file)){const promise=this.cache.get(file);this.cache.delete(file);this.cache.set(file,promise);return promise}
   const url=new URL(file,this.base);if(this.version)url.searchParams.set('v',this.version);
   const promise=fetch(url).then(async response=>{
    if(!response.ok)throw Error('Dictionary file unavailable: '+response.status);
    const bytes=await response.arrayBuffer(),head=new Uint8Array(bytes,0,Math.min(2,bytes.byteLength));
    if(head[0]!==31||head[1]!==139)return JSON.parse(new TextDecoder().decode(bytes));
    if(!root.DecompressionStream)throw Error('This browser cannot decompress gzip');
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
   }).catch(error=>{this.cache.delete(file);throw error});
   this.cache.set(file,promise);while(this.cache.size>this.cacheSize)this.cache.delete(this.cache.keys().next().value);
   return promise;
  }
  async lookup(word,{foldYo=true}={}){
   const key=normalize(word);if(!key)return [];
   const dict=await this.read(shard(key));
   if(Object.hasOwn(dict,key))return dict[key];
   return foldYo?Object.keys(dict).filter(k=>fold(k)===fold(key)).flatMap(k=>dict[k]):[];
  }
 }
 root.RussianDictionary=RussianDictionary;
 if(typeof module!=='undefined'&&module.exports)module.exports={RussianDictionary,normalize,fold,shard};
})(globalThis);
