(function(root){
 'use strict';
 const E=typeof module==='object'&&module.exports?require('./engine.js'):root.Balda;
 function create(allowedWords,yo=false){
  const node=()=>({children:Object.create(null),word:null});
  const rootNode=node();
  let size=0;
  for(const word of allowedWords){
   const key=E.normalize(word,yo);
   if(!key)continue;
   let current=rootNode;
   for(const letter of key)current=current.children[letter]||(current.children[letter]=node());
   if(current.word===null){current.word=key;size++;}
  }
  function find(prefix){
   let current=rootNode;
   for(const letter of E.normalize(prefix,yo)){
    current=current.children[letter];if(!current)return null;
   }
   return current;
  }
  return {root:rootNode,size,find,has:word=>find(word)?.word!=null,hasPrefix:prefix=>find(prefix)!==null};
 }
 // Derived cache: one dictionary and one normalization mode at a time.
 function supportsAutomatic(options={}){return options.adj!==true&&options.adv!==true;}
 function lazyNouns(words){
  let cached=null,fold=null;
  return {
   get(options={}){
    if(!supportsAutomatic(options)){cached=null;fold=null;return null;}
    const yo=!!options.yo;
    if(!cached||fold!==yo){cached=create(words,yo);fold=yo;}
    return cached;
   },
   clear(){cached=null;fold=null;}
  };
 }
 const api={create,supportsAutomatic,lazyNouns};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.BaldaTrie=api;
})(globalThis);
