(function(root){const E={};E.normalize=(s,yo)=>(yo?String(s).trim().toLowerCase().replace(/ё/g,'е'):String(s).trim().toLowerCase());// Hint totals are authoritative, not duplicated in move records; old booleans count as 0/1.
E.hintCount=(g,i)=>{const n=g.hints?.[i];return n===true?1:Number.isSafeInteger(n)&&n>=0?n:0};
E.recordHint=(g,i)=>{g.hints=[E.hintCount(g,0),E.hintCount(g,1)];g.hints[i]++};
E.chooseSeed=(words,width,random=Math.random)=>{const pool=words.filter(word=>word.length===width);return pool.length?pool[Math.floor(random()*pool.length)]:''};E.adj=(a,b,w,diag)=>{let x=Math.abs(a%w-b%w),y=Math.abs(Math.floor(a/w)-Math.floor(b/w));return diag?Math.max(x,y)===1:x+y===1};E.available=(g,i)=>!g.board[i]&&g.board.some((c,j)=>c&&E.adj(i,j,g.w,g.diag));E.make=(o,seed,now=Date.now(),random=Math.random)=>{const board=Array(o.w*o.h).fill('');let row=Math.floor((o.h-1)/2);[...seed.toUpperCase()].forEach((c,i)=>board[row*o.w+i]=c);return {...o,id:globalThis.crypto?.randomUUID?.()||String(now)+Math.random(),created:now,seed,board,initial:board.slice(),scores:[0,0],hints:[0,0],spent:[0,0],skips:[0,0],turn:random()<.5?0:1,waiting:true,used:[E.normalize(seed,o.yo)],moves:[],remaining:[o.limit,o.limit],deadline:null,status:'active',winner:null,reason:''}};E.word=(g,p,path)=>path.map(i=>i===p?.index?p.letter:g.board[i]).join('');E.validate=(g,p,path)=>{if(g.waiting)return 'Сначала начните ход.';if(!p||!p.letter||!E.available(g,p.index)||!path.includes(p.index))return 'Добавленная буква должна входить в слово.';if(path.length<g.min||new Set(path).size!==path.length)return 'Слово слишком короткое или клетка повторяется.';if(path.some((i,k)=>!Number.isInteger(i)||i<0||i>=g.board.length||(!g.board[i]&&i!==p.index)||(k&&!E.adj(path[k-1],i,g.w,g.diag))))return 'Выберите последовательные соседние клетки.';if(g.used.includes(E.normalize(E.word(g,p,path),g.yo)))return 'Это слово уже использовано.';return ''};E.finish=(g,winner,reason,now)=>{E.account(g,now,true);g.status='done';g.winner=winner;g.reason=reason;g.ended=now;g.deadline=null;g.waiting=false;delete g.pausedMs;delete g.draft};
E.elapsed=(g,i,now=Date.now())=>(g.spent?.[i]||0)+(i===g.turn&&Number.isFinite(g.runningSince)?Math.max(0,Math.min(now,g.deadline??now)-g.runningSince):0);
E.account=(g,now=Date.now(),stop=false)=>{
 if(!Number.isFinite(g.runningSince))return;
 g.spent[g.turn]=E.elapsed(g,g.turn,now);
 if(stop)delete g.runningSince;else g.runningSince=now
};
E.timeLeft=(g,now=Date.now())=>g.mode==='none'?null:Number.isFinite(g.deadline)?Math.max(0,g.deadline-now):Number.isFinite(g.pausedMs)?Math.max(0,g.pausedMs):Math.max(0,(g.mode==='game'?g.remaining[g.turn]:g.limit)*1000);
E.start=(g,now=Date.now())=>{if(g.status!=='active'||!g.waiting)return false;const ms=E.timeLeft(g,now);g.runningSince=now;g.waiting=false;g.deadline=ms===null?null:now+ms;delete g.pausedMs;return true};
E.switch=(g,now)=>{E.account(g,now,true);if(g.mode==='game')g.remaining[g.turn]=E.timeLeft(g,now)/1000;g.turn=1-g.turn;g.deadline=null;g.waiting=true;delete g.pausedMs;delete g.draft};
E.skip=(g,reason='Пропуск',now=Date.now())=>{if(g.status!=='active')return;let t=g.turn;g.skips[t]++;g.moves.push({type:'skip',player:t,reason,at:now});if(g.skips[t]>=2)E.finish(g,1-t,'Два пропуска подряд',now);else E.switch(g,now)};
E.pause=(g,now=Date.now())=>{if(g.status!=='active'||g.waiting)return false;E.account(g,now,true);const ms=E.timeLeft(g,now);if(ms!==null)g.pausedMs=ms;g.deadline=null;g.waiting=true;return true};
E.restore=(g,now=Date.now())=>{
 delete g.runningSince;
 if(!g.spent)g.spent=[0,0];
 g.skips=[0,0];for(const m of g.moves)g.skips[m.player]=m.type==='skip'?1:0;
if(g.status!=='active')return;if(g.waiting===true){g.deadline=null;return}const ms=Number.isFinite(g.checkpointMs)?g.checkpointMs:Number.isFinite(g.pausedMs)?g.pausedMs:g.mode==='game'?g.remaining[g.turn]*1000:g.limit*1000;if(g.mode!=='none')g.pausedMs=Math.max(0,ms);g.waiting=true;g.deadline=null};
E.expire=(g,now=Date.now())=>{if(g.status!=='active'||g.waiting||g.deadline===null||now<g.deadline)return false;if(g.mode==='game'){g.moves.push({type:'timeout',player:g.turn,at:now});E.finish(g,1-g.turn,'Время партии истекло',now)}else E.skip(g,'Время хода истекло',now);return true};E.commit=(g,p,path,now=Date.now())=>{if(g.status!=='active')return 'Партия завершена.';let err=E.validate(g,p,path);if(err)return err;const word=E.word(g,p,path),t=g.turn;g.board[p.index]=p.letter;g.used.push(E.normalize(word,g.yo));g.skips[t]=0;g.scores[t]+=path.length;g.moves.push({type:'word',player:t,index:p.index,letter:p.letter,path:[...path],word,points:path.length,at:now});if(g.board.every(Boolean))E.finish(g,g.scores[0]===g.scores[1]?null:g.scores[0]>g.scores[1]?0:1,'Поле заполнено',now);else E.switch(g,now);return ''};E.resign=(g,now=Date.now())=>{if(g.status!=='active')return;g.moves.push({type:'resign',player:g.turn,at:now});E.finish(g,1-g.turn,'Игрок сдался',now)};E.endByScore=(g,now=Date.now())=>{if(g.status!=='active')return;E.finish(g,g.scores[0]===g.scores[1]?null:g.scores[0]>g.scores[1]?0:1,'Партия завершена по счёту',now)};E.replay=(g,n)=>{let b=g.initial.slice();for(const m of g.moves.slice(0,n))if(m.type==='word')b[m.index]=m.letter;return b};
// Rebuild deterministic fields from the seed and the ordered move log.
E.rebuild=(x,known=()=>true)=>{
 if(!Number.isInteger(x.w)||!Number.isInteger(x.h)||x.w<4||x.h<4||x.w>12||x.h>12||
    !Array.isArray(x.moves)||!Number.isInteger(x.min)||x.min<2||
    typeof x.seed!=='string'||x.seed.length!==x.w||!/^[а-яё]+$/i.test(x.seed)||!known(x.seed,x.yo,x))throw Error('Invalid seed');
 const state=E.make({w:x.w,h:x.h,mode:x.mode,limit:x.limit,min:x.min,yo:x.yo,diag:x.diag},x.seed,x.created,()=>0);
 state.turn=x.moves[0]?.player??x.turn;
 for(const m of x.moves){
  if(state.status!=='active'||m.player!==state.turn||![0,1].includes(m.player))throw Error('Invalid turn');
  E.start(state,m.at);
  if(m.type==='word'){
   if(!Array.isArray(m.path)||!Number.isInteger(m.index)||!(/^[А-ЯЁ]$/).test(m.letter)||
      E.validate(state,m,m.path))throw Error('Invalid path');
   const word=E.word(state,m,m.path);
   if(!known(word,x.yo,x)||(m.word!==undefined&&m.word!==word)||(m.points!==undefined&&m.points!==m.path.length))throw Error('Invalid word');
   E.commit(state,m,m.path,m.at);
  }else if(m.type==='skip')E.skip(state,m.reason,m.at);
  else if(m.type==='resign')E.resign(state,m.at);
  else if(m.type==='timeout'&&x.mode==='game')E.finish(state,1-state.turn,'Время партии истекло',m.at);
  else throw Error('Invalid event');
 }
 if(x.status==='done'&&state.status==='active')E.endByScore(state,x.ended);
 for(const k of ['board','initial','scores','used','winner','status','turn']){
  if(x[k]!==undefined&&JSON.stringify(x[k])!==JSON.stringify(state[k]))throw Error('Inconsistent '+k);
 }
 return {...x,initial:state.initial,board:state.board,scores:state.scores,used:state.used,skips:state.skips,winner:state.winner,
  moves:x.moves.map((m,i)=>m.type==='word'?state.moves[i]:m)};
};
E.pack=game=>{
 const {board,initial,scores,used,skips,winner,moves,...source}=game;
 return {...source,moves:moves.map(({word,points,...event})=>event)};
};
// Player identity is local and case-insensitive. Preserve the established Ira aliases.
E.playerName=name=>{
 const n=String(name??'').trim().replace(/\s+/g,' ');
 return /^(ира|ирина|ирена)$/iu.test(n)?'Ира':n;
};
E.playerKey=name=>E.playerName(name).toLocaleLowerCase('ru-RU');
// Ratings are derived from completed, explicitly rated games only.
E.playerRatings=(games,names=[])=>{
 const ratings=new Map();
 const get=name=>{
  const key=E.playerKey(name);
  if(!ratings.has(key))ratings.set(key,{rating:1200,games:0});
  return ratings.get(key);
 };
 names.forEach(get);
 const ordered=games.filter(g=>g.status==='done'&&g.rated===true&&!g.computer&&
  Array.isArray(g.players)&&g.players.length===2&&
  g.players.every(n=>typeof n==='string'&&E.playerKey(n))&&
  E.playerKey(g.players[0])!==E.playerKey(g.players[1])&&
  (g.winner===null||g.winner===0||g.winner===1))
  .sort((a,b)=>(a.ended??a.created)-(b.ended??b.created)||String(a.id).localeCompare(String(b.id)));
 for(const g of ordered){
  const a=get(g.players[0]),b=get(g.players[1]);
  const expected=1/(1+10**((b.rating-a.rating)/400));
  const score=g.winner===null?.5:g.winner===0?1:0,delta=32*(score-expected);
  a.rating+=delta;b.rating-=delta;a.games++;b.games++;
 }
 return ratings;
};
if(typeof module!=='undefined')module.exports=E;else root.Balda=E})(globalThis);
