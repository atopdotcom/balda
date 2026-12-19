const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {shard}=require('../docs/dictionaries/lookup.js');
const root=path.join(__dirname,'../docs/dictionaries/definitions');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const all={};
let defined=0;
for(const file of manifest.files){
 const entries=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,file))));
 for(const [word,groups] of Object.entries(entries)){
  assert.equal(shard(word),file);
  assert(groups.every(([lemma,pos,...meanings])=>lemma&&pos&&meanings.every(m=>typeof m==='string'&&m.length)));
  if(groups.some(g=>g.length>2))defined++;
 }
 Object.assign(all,entries);
}
for(const word of ['балда','ёлка','быстро','ножницы','замок','красный','красная','красное','бежать','они','чтобы','Москва'.toLowerCase()])assert(all[word]?.length,word);
assert(all.красная.some(g=>g[0]==='красный'&&g.length>2));
assert(all.красное.some(g=>g[0]==='красный'&&g.length>2));
assert.equal(Object.keys(all).length,manifest.entries);
assert.equal(defined,manifest.entriesWithDefinitions);
assert(manifest.entries>500000);
console.log('Full dictionary integrity:',manifest.entries,'lookup keys,',defined,'with glosses');
