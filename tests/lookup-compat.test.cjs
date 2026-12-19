const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'../docs/dictionaries');
async function makeReader(mode){
 let nativeUses=0;
 const sandbox={
  URL,Response,Blob,Uint8Array,Uint16Array,Uint32Array,Int32Array,ArrayBuffer,
  fetch:async url=>{const file=new URL(url).pathname.split('/').pop();return new Response(await fs.readFile(path.join(root,'definitions',file)));},
  TextDecoder:mode==='old'?undefined:TextDecoder,
  DecompressionStream:mode==='modern'?class extends DecompressionStream{constructor(...args){super(...args);nativeUses++}}:mode==='broken'?class{constructor(){throw Error('Simulated native decoder failure')}}:undefined,
 };
 vm.createContext(sandbox);if(mode==='old')vm.runInContext('Object.hasOwn=undefined',sandbox);
 vm.runInContext(await fs.readFile(path.join(root,'lookup.js'),'utf8'),sandbox);
 return {reader:new sandbox.RussianDictionary('https://test.invalid/definitions/'),uses:()=>nativeUses};
}
(async()=>{
 const modern=await makeReader('modern'),old=await makeReader('old'),broken=await makeReader('broken');
 for(let i=0;i<64;i++){
  const file=String(i).padStart(2,'0')+'.json.gz';
  const [a,b]=await Promise.all([modern.reader.read(file),old.reader.read(file)]);
  assert.equal(JSON.stringify(a),JSON.stringify(b),'Different decoded data: '+file);
 }
 assert.equal(modern.uses(),64,'Modern path did not use native decoder');
 for(const word of ['кошка','балда','ёлка','красная','быстро','ножницы']){
  const [a,b,c]=await Promise.all([modern.reader.lookup(word),old.reader.lookup(word),broken.reader.lookup(word)]);
  assert(a.length,word+' not found');assert.equal(JSON.stringify(a),JSON.stringify(b));assert.equal(JSON.stringify(a),JSON.stringify(c));
 }
 console.log('All 64 dictionary shards decoded identically in native and legacy modes; broken native decoder fallback passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
