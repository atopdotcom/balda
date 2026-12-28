const E=require('../docs/engine'),assert=require('node:assert/strict');
const opts={w:4,h:4,min:2,players:['A','B'],mode:'turn',limit:60,diag:true,yo:true};
const game=E.make(opts,'море',0,()=>0);
function check(){
 const copy=E.rebuild(JSON.parse(JSON.stringify(E.pack(game))));
 for(const k of ['board','initial','scores','used','winner','moves','turn','status'])assert.deepEqual(copy[k],game[k]);
}
check();
E.start(game,1);assert.equal(E.commit(game,{index:1,letter:'Р'},[1,5,4],2),'');check();
assert.throws(()=>E.rebuild({...game,scores:[999,0]}));
assert.throws(()=>E.rebuild({...game,moves:[{...game.moves[0],path:[1,1,4]}]}));
E.skip(game,'pass',3);check();E.skip(game,'pass',4);check();E.skip(game,'pass',5);check();
console.log('Replay round trips and rejection passed');
