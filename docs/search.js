(function(root){
'use strict';
const E=typeof module==='object'&&module.exports?require('./engine.js'):root.Balda;
const T=typeof module==='object'&&module.exports?require('./trie.js'):root.BaldaTrie;
function best(g,trie,known=()=>true){
 if(!trie||!T.supportsAutomatic(g)||g.status!=='active')return null;
 const game={...g,waiting:false}, n=g.board.length, used=new Set(g.used), seen=new Uint8Array(n), path=[];
 const neighbors=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>j).filter(j=>E.adj(i,j,g.w,g.diag)));
 const available=g.board.map((c,i)=>!c&&E.available(g,i));
 const letters=g.board.map(c=>E.normalize(c,g.yo));let result=null;
 function visit(i,node,index=-1,letter=''){
  if(seen[i])return;
  if(!letters[i]&&(index!==-1||!available[i]))return;
  seen[i]=1;path.push(i);
  function descend(child,newIndex,newLetter){
   if(!child)return;
   if(newIndex!==-1&&child.word&&path.length>=g.min&&(!result||path.length>result.points)&&!used.has(child.word)){
    const p={index:newIndex,letter:newLetter},word=E.word(game,p,path);
    if(!E.validate(game,p,path)&&known(word,g.yo,g))result={...p,path:[...path],word,points:path.length};
   }
   for(const j of neighbors[i])if(!seen[j])visit(j,child,newIndex,newLetter);
  }
  if(letters[i])descend(node.children[letters[i]],index,letter);
  else for(const key of Object.keys(node.children))descend(node.children[key],i,key.toUpperCase());
  path.pop();seen[i]=0;
 }
 for(let i=0;i<n;i++)visit(i,trie.root);
 return result;
}
const api={best};if(typeof module==='object'&&module.exports)module.exports=api;else root.BaldaSearch=api;
})(globalThis);
