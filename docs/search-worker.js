'use strict';
// Keep trie construction and the exhaustive search off the UI thread.
self.window=self; // The shipped dictionary uses window.BALDA_WORDS.
importScripts('./engine.js?v=20261226-1800','./trie.js?v=20261226-1800','./search.js?v=20261226-1800','./dictionaries/dictionary.js?v=18');
const nouns=BaldaTrie.lazyNouns(BALDA_WORDS);
self.onmessage=({data})=>{
 try{
  const game=data.game;
  const move=BaldaSearch.best(game,nouns.get(game));
  self.postMessage({move});
 }catch(error){self.postMessage({error:String(error)})}
};
