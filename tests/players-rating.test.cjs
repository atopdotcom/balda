const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../docs/engine.js');

test('names share one identity, including established Ira aliases',()=>{
 assert.equal(E.playerKey('  Марк  '),E.playerKey('мАрК'));
 assert.equal(E.playerKey('Ирина'),E.playerKey('Ира'));
 assert.equal(E.playerKey('Анна   Мария'),E.playerKey('анна мария'));
});
test('only new completed rated human games affect Elo',()=>{
 const base={players:['Марк','Ира'],status:'done',winner:0,created:1};
 const ratings=E.playerRatings([
  {...base,id:'old'},
  {...base,id:'active',rated:true,status:'active'},
  {...base,id:'bot',rated:true,computer:true},
  {...base,id:'same',rated:true,players:['Марк','марк']},
  {...base,id:'new',rated:true}
 ],['Марк','Ирина','Анна']);
 assert.deepEqual(ratings.get('марк'),{rating:1216,games:1});
 assert.deepEqual(ratings.get('ира'),{rating:1184,games:1});
 assert.deepEqual(ratings.get('анна'),{rating:1200,games:0});
});
test('draws and chronological order are deterministic',()=>{
 const games=[
  {id:'b',created:2,ended:4,players:['марк','Ира'],status:'done',rated:true,winner:null},
  {id:'a',created:1,ended:3,players:['Марк','Ирина'],status:'done',rated:true,winner:0}
 ];
 const a=E.playerRatings(games),b=E.playerRatings([...games].reverse());
 assert.deepEqual([...a],[...b]);
 assert.equal(a.get('марк').games,2);
 assert.ok(a.get('марк').rating<1216);
 assert.ok(Math.abs(a.get('марк').rating+a.get('ира').rating-2400)<1e-8);
});
test('rating eligibility survives game storage and restoration',()=>{
 const game=E.make({w:4,h:4,players:['Марк','Ира'],mode:'none',limit:0,
  yo:false,diag:false,min:3,rated:true},'море',100,()=>0);
 E.resign(game,200);
 const restored=E.rebuild(JSON.parse(JSON.stringify(E.pack(game))));
 assert.equal(restored.rated,true);
 assert.equal(E.playerRatings([restored]).get('марк').games,1);
});
