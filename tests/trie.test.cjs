const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const T=require('../docs/trie.js'),E=require('../docs/engine.js');
test('prefix, terminal, duplicates, normalization',()=>{
 const t=T.create(['кот','коты','код','кит','КОТ','ёлка']);
 assert.equal(t.size,5);assert(t.has(' КОТ '));assert(t.has('коты'));assert(t.hasPrefix('ко'));assert(!t.has('ко'));assert(!t.hasPrefix('коб'));assert(!t.has('елка'));assert(t.has('ёлка'));assert.equal(t.find('кот').word,'кот');assert(!T.create([]).has(''));
 const f=T.create(['ёлка','елка'],true);assert.equal(f.size,1);assert(f.has('ЁЛКА'));assert(f.has('елка'));assert(f.hasPrefix('ёл'));
});
test('real dictionaries agree with existing wordKnown for every word and option',()=>{
 const docs=path.join(__dirname,'../docs'),c=vm.createContext({window:{},E});
 for(const n of ['dictionary','adjectives','adverbs'])vm.runInContext(fs.readFileSync(path.join(docs,'dictionaries',n+'.js'),'utf8'),c);
 const src=fs.readFileSync(path.join(docs,'app.js'),'utf8');
 vm.runInContext('const WORDS=window.BALDA_WORDS,ADJECTIVES=window.BALDA_ADJECTIVES,ADVERBS=window.BALDA_ADVERBS;'+src.slice(src.indexOf('const dictionarySets='),src.indexOf('function updateDictionaryStatus')),c);
 const allowed=vm.runInContext('allowedWords',c),known=vm.runInContext('wordKnown',c);
 const all=allowed({adj:true,adv:true});
 for(const adj of [false,true])for(const adv of [false,true])for(const yo of [false,true]){
  const o={adj,adv},start=performance.now(),t=T.create(allowed(o),yo),ms=performance.now()-start;
  for(const w of all)assert.equal(t.has(w),known(w,yo,o),w);
  for(const w of ['','абракадабраабракадабра','123','кот!'])assert.equal(t.has(w),known(w,yo,o),w);
  assert.equal(t.size,new Set(allowed(o).map(w=>E.normalize(w,yo))).size);
  console.log(JSON.stringify({adj,adv,yo,words:t.size,buildMs:Math.round(ms)}));
 }
});

test('empty input and strict normalization',()=>{
 for(const yo of [false,true]){const t=T.create(['','  ','кот','ёлка'],yo);assert.equal(E.normalize('',yo),'');assert.equal(t.size,2);assert.equal(t.find(''),t.root);assert(t.hasPrefix(''));assert(!t.has(''));assert(!t.has('е'));}
});
test('lazy noun-only automatic search, cache and invalidation',()=>{
 let builds=0;const words={*[Symbol.iterator](){builds++;yield 'ёлка';yield 'елка';}};
 const lazy=T.lazyNouns(words);assert.equal(builds,0);
 for(const o of [{adj:true},{adv:true},{adj:true,adv:true}]){assert(!T.supportsAutomatic(o));assert.equal(lazy.get(o),null);}
 assert.equal(builds,0);const strict=lazy.get({});assert.equal(strict.size,2);assert.equal(lazy.get({yo:false}),strict);assert.equal(builds,1);
 const folded=lazy.get({yo:true});assert.equal(folded.size,1);assert.equal(builds,2);assert.equal(lazy.get({adj:true}),null);assert.notEqual(lazy.get({yo:true}),folded);assert.equal(builds,3);lazy.clear();assert.notEqual(lazy.get({yo:true}),folded);assert.equal(builds,4);
});
