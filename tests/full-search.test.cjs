const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),E=require('../docs/engine'),T=require('../docs/trie'),S=require('../docs/search');
const c={window:{}};vm.runInNewContext(fs.readFileSync(require.resolve('../docs/dictionaries/dictionary.js'),'utf8'),c);const words=c.window.BALDA_WORDS;
for(const yo of [false,true]){
 const trie=T.create(words,yo),known=new Set(words.map(w=>E.normalize(w,yo)));
 for(const [w,h] of [[4,4],[5,5],[8,8],[12,12],[4,12],[12,4]])for(const diag of [false,true]){
  const seed=E.chooseSeed(words,w,()=>.33);
  const g=E.make({w,h,min:2,yo,diag,mode:'none',limit:0,players:['A','B']},seed,0,()=>0);let max=0;
  while(g.status==='active'){
   E.start(g);const start=performance.now(),m=S.best(g,trie);max=Math.max(max,performance.now()-start);
   if(m){assert.equal(E.validate(g,m,m.path),'');assert(known.has(E.normalize(m.word,yo)));assert.equal(E.commit(g,m,m.path),'')}
   else E.skip(g,'Нет допустимого хода');
   assert(g.moves.length<=w*h*3);
  }
  assert.equal(g.scores.reduce((a,b)=>a+b),g.moves.reduce((a,m)=>a+(m.points||0),0));
  assert.deepEqual(E.replay(g,g.moves.length),g.board);
  console.log(w+'x'+h,'diag='+diag,'yo='+yo,g.moves.length+' moves','max '+max.toFixed(1)+'ms');
 }
}
