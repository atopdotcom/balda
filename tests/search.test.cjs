const assert=require('node:assert/strict'),E=require('../docs/engine'),T=require('../docs/trie'),S=require('../docs/search');
const words=['кот','крот','рот','ток','коты','кит','кёт'];
for(const yo of [false,true])for(const diag of [false,true]){
 const g=E.make({w:4,h:4,min:2,yo,diag,mode:'none',limit:0},'кот');E.start(g);const trie=T.create(words,yo);
 function brute(){let max=0;for(let i=0;i<g.board.length;i++)if(E.available(g,i))for(const letter of 'КРОТЫИЕЁ'){
 const p={index:i,letter};function walk(path){if(path.length>4)return;const word=E.word(g,p,path);if(!E.validate(g,p,path)&&words.some(w=>E.normalize(w,yo)===E.normalize(word,yo)))max=Math.max(max,path.length);for(let j=0;j<g.board.length;j++)if(!path.includes(j)&&(g.board[j]||j===i)&&E.adj(path.at(-1),j,g.w,diag))walk([...path,j]);}for(let j=0;j<g.board.length;j++)if(g.board[j]||j===i)walk([j]);}return max;}
 for(let step=0;step<4;step++){const m=S.best(g,trie);assert.equal(m?.points||0,brute());if(!m)break;assert.equal(E.commit(g,m,m.path),'');E.start(g);}
 assert.equal(S.best({...g,adj:true},trie),null);
}
console.log('Search matches independent exhaustive enumeration in four configurations.');
