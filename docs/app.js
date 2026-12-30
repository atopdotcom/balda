'use strict';
const $=id=>document.getElementById(id), E=Balda, WORDS=window.BALDA_WORDS||[], ADJECTIVES=window.BALDA_ADJECTIVES||[], ADVERBS=window.BALDA_ADVERBS||[], alphabet=[...'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'], LEGACY='balda-local-v1', KEY='balda-events-v2';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let store={version:1,active:null,history:[],added:[],profiles:[],hiddenProfiles:[],sound:true};
let observed=null,blocked=false,loaded=false,localAvailable=true;
function decodeStore(raw){
 const a=JSON.parse(raw);
 if(a?.version!==1||!Array.isArray(a.history)||!Array.isArray(a.profiles)||!Array.isArray(a.added))throw Error('Invalid store');
 const read=(x,status)=>{
  const game=E.rebuild(x);
  if(game.status!==status||!validShape(game))throw Error('Invalid record');
  return game;
 };
 return {...a,active:a.active?read(a.active,'active'):null,history:a.history.map(x=>read(x,'done'))};
}
const archived=new WeakMap();
function serialize(){
 const history=store.history.map(x=>{
  if(!archived.has(x))archived.set(x,JSON.stringify(E.pack(x)));
  return archived.get(x)
 });
 const {history:unused,active,...rest}=store;
 return JSON.stringify({...rest,active:active?E.pack(active):null}).slice(0,-1)+',"history":['+history.join(',')+']}';
}
function protect(){
 blocked=true;storageWarning('Сохранение заблокировано. Данные повреждены или изменены в другом окне. Экспортируйте партию и перезагрузите страницу.');
 return Promise.resolve(false);
}
let g=null,pending=null,path=[],currentView='play',replayGame=null,replayIndex=0,modalCallback=null,modalGame=null,drag=false,dragId=null,gesture=null;
// Keep playing even when Safari rejects localStorage. IndexedDB is a separate fallback.
let dbPromise=null,saveChain=Promise.resolve(),saveSerial=0;
function gameDB(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  let request,timer=setTimeout(()=>reject(Error('IndexedDB unavailable')),2000);
  try{request=indexedDB.open('balda-game-data',1)}catch(e){clearTimeout(timer);reject(e);return}
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('state'))request.result.createObjectStore('state')};
  request.onsuccess=()=>{clearTimeout(timer);resolve(request.result)};
  request.onerror=()=>{clearTimeout(timer);reject(request.error||Error('IndexedDB unavailable'))};
  request.onblocked=()=>{clearTimeout(timer);reject(Error('IndexedDB blocked'))};
 });
 return dbPromise;
}
async function dbState(mode,value,key=KEY){
 const db=await gameDB();
 return new Promise((resolve,reject)=>{
  let tx,result,timer=setTimeout(()=>{try{tx.abort()}catch(e){}reject(Error('Storage timeout'))},2500);
  try{tx=db.transaction('state',mode);const os=tx.objectStore('state'),r=mode==='readwrite'?os.put(value,key):os.get(key);r.onsuccess=()=>{result=r.result};tx.oncomplete=()=>{clearTimeout(timer);resolve(result)};tx.onerror=tx.onabort=()=>{clearTimeout(timer);reject(tx.error||Error('Storage unavailable'))}}catch(e){clearTimeout(timer);reject(e)}
 });
}
function storageWarning(message){
 for(const id of ['storage-warning','setup-storage-warning']){const el=$(id);if(el.textContent!==message)el.textContent=message;el.classList.toggle('hidden',!message)}
}
function save(){
 if(!loaded||blocked)return Promise.resolve(false);
 if(!localAvailable&&!dbPromise)return protect();
 if(g)E.account(g);const serial=++saveSerial;
 store.savedAt=Math.max(Date.now(),(Number(store.savedAt)||0)+1);
 const snapshot=serialize();
 try{if(!localAvailable)throw Error();if(localStorage.getItem(KEY)!==observed)return protect();localStorage.setItem(KEY,snapshot);observed=snapshot;storageWarning('');return Promise.resolve(true)}catch(e){}
 saveChain=saveChain.catch(()=>{}).then(async()=>{
  if(serial!==saveSerial)return false;
  try{await dbState('readwrite',snapshot);if(serial===saveSerial)storageWarning('');return true}
  catch(e){if(serial===saveSerial)storageWarning('Сохранение недоступно. Играть можно, но история может не сохраниться.');return false}
 });
 return saveChain;
}
async function restoreStorage(){
 try{observed=localStorage.getItem(KEY)}catch{localAvailable=false}
 let raw;
 try{raw=await dbState('readonly')}catch{}
 try{
  if(observed===null&&raw==null){
   const legacy=localAvailable?localStorage.getItem(LEGACY):null;
   let fallback;
   try{fallback=await dbState('readonly',null,LEGACY)}catch{}
   if(legacy!==null)store={...store,...decodeStore(legacy)};
   if(fallback!=null){const old=decodeStore(fallback);if(Number(old.savedAt||0)>Number(store.savedAt||0))store={...store,...old}}
  }
  if(observed!==null)store={...store,...decodeStore(observed)};
  if(raw!=null){const backup=decodeStore(raw);if(Number(backup.savedAt||0)>Number(store.savedAt||0))store={...store,...backup}}
 }catch{protect()}
 loaded=true;
}
function canonicalName(name){return E.playerName(name)}
function profileNames(){const names=new Map();for(const n of [...store.profiles,...store.history.flatMap(x=>x.players),...(store.active?.players||[])]){const name=canonicalName(n),key=E.playerKey(name);if(key&&!names.has(key))names.set(key,name)}return [...names.values()]}
function canonicalPlayer(n){return profileNames().find(p=>E.playerKey(p)===E.playerKey(n))||canonicalName(n)}
let ratingHistory=null,ratingCount=-1,ratingCache=new Map();
function playerRating(n){
 if(ratingHistory!==store.history||ratingCount!==store.history.length){
  ratingHistory=store.history;ratingCount=store.history.length;ratingCache=E.playerRatings(store.history);
 }
 return ratingCache.get(E.playerKey(n))||{rating:1200,games:0}
}
function ratingText(n){return 'Эло '+Math.round(playerRating(n).rating)}
function hiddenNames(){return new Set((Array.isArray(store.hiddenProfiles)?store.hiddenProfiles:[]).map(canonicalPlayer))}

function setProfiles(){
 const names=profileNames();
 for(const id of ['p1','p2']){
  const select=$(id+'-choice'),input=$(id),key=E.playerKey(input.value);
  select.innerHTML='<option value="">Новый игрок</option>'+names.map(n=>'<option value="'+esc(n)+'">'+esc(n)+' · '+ratingText(n)+'</option>').join('');
  select.value=names.find(n=>E.playerKey(n)===key)||'';
  $(id+'-rating').textContent=key?ratingText(input.value):'';
 }
}
for(const id of ['p1','p2']){
 $(id+'-choice').onchange=()=>{const n=$(id+'-choice').value;$(id).value=n;setProfiles();if(!n)$(id).focus()};
 $(id).addEventListener('input',()=>{const n=profileNames().find(p=>E.playerKey(p)===E.playerKey($(id).value));$(id+'-choice').value=n||'';$(id+'-rating').textContent=$(id).value.trim()?ratingText($(id).value):''});
}
const dictionarySets=Object.fromEntries([['noun',WORDS],['adj',ADJECTIVES],['adv',ADVERBS]].map(([key,words])=>[key,{strict:new Set(words),folded:new Set(words.map(w=>E.normalize(w,true)))}]));
function allowedKeys(o={}){return ['noun',...(o.adj===true?['adj']:[]),...(o.adv===true?['adv']:[])]}

function wordKnown(s,yo,o={}){const w=E.normalize(s,yo);return allowedKeys(o).some(key=>dictionarySets[key][yo?'folded':'strict'].has(w))}
function allowedWords(o={}){return [...new Set(allowedKeys(o).flatMap(key=>dictionarySets[key].strict?[...dictionarySets[key].strict]:[]))]}
const counts=new Map();
function updateDictionaryStatus(){const o={adj:$('adjectives').checked,adv:$('adverbs').checked};const k=allowedKeys(o).join();if(!counts.has(k))counts.set(k,allowedWords(o).length);$('dictionary-status').textContent=counts.get(k).toLocaleString('ru-RU')+' доступных слов'}

$('adjectives').onchange=$('adverbs').onchange=updateDictionaryStatus;

function setMsg(t='',bad=false){clearTimeout(noticeTimer);const invalid=t==='Такого слова нет.';$('invalid-word').classList.toggle('hidden',!invalid);$('message').textContent=invalid?'':t;$('message').className=bad?'error':'';if(invalid){$('bad-word').textContent=E.word(g,pending,path);announceWarning();noticeTimer=setTimeout(()=>setMsg(),500)}}
const desktopFullscreen=window.parent===window&&/Windows|Macintosh|Linux x86/i.test(navigator.userAgent)&&!/Android|Mobile|iPad|iPhone/i.test(navigator.userAgent);
let keepFullscreen=false,fullscreenPending=false,fullscreenBypass=false;
const fullscreenGate=$('fullscreen-gate');
function isFullscreen(){return !!(document.fullscreenElement||document.webkitFullscreenElement)||matchMedia('(display-mode: fullscreen)').matches}
function fullscreenSupported(){const el=document.documentElement;return !!(el.requestFullscreen||el.webkitRequestFullscreen)}
function setFullscreenGate(show,message=''){
 fullscreenGate.classList.toggle('hidden',!show);
 for(const el of document.querySelectorAll('header,main,footer'))el.inert=show;
 $('fullscreen-message').textContent=message;
 $('fullscreen-window').classList.toggle('hidden',!message);
 if(show&&searchJob){suspendGame();renderGame()}
 if(show&&!fullscreenPending)$('fullscreen-enter').focus();if(!show&&g?.status==='active')scheduleBot();
}
function syncFullscreen(){document.body.classList.toggle('fullscreen-session',keepFullscreen||isFullscreen())}
async function enterFullscreen(){
 if(fullscreenBypass||fullscreenPending)return;
 if(isFullscreen()){keepFullscreen=true;setFullscreenGate(false);syncFullscreen();return}
 const el=document.documentElement,request=el.requestFullscreen||el.webkitRequestFullscreen;
 if(!request){if(desktopFullscreen)setFullscreenGate(true,'Этот браузер не поддерживает полноэкранный режим.');return}
 fullscreenPending=true;
 try{
  await request.call(el);keepFullscreen=true;setFullscreenGate(false);syncFullscreen();
 }catch(e){
  keepFullscreen=false;
  if(desktopFullscreen)setFullscreenGate(true,'Не удалось включить полноэкранный режим. Попробуйте ещё раз.');
 }finally{fullscreenPending=false;if(!fullscreenGate.classList.contains('hidden'))$('fullscreen-enter').focus()}
}
function leaveFullscreen(){
 keepFullscreen=false;fullscreenBypass=false;setFullscreenGate(false);syncFullscreen();
 const exit=document.exitFullscreen||document.webkitExitFullscreen;
 if((document.fullscreenElement||document.webkitFullscreenElement)&&exit){try{Promise.resolve(exit.call(document)).catch(()=>{})}catch(e){}}
}
function handleFullscreenChange(){
 if(isFullscreen()){keepFullscreen=true;setFullscreenGate(false)}
 else if(keepFullscreen&&currentView!=='exit'){
  if(g?.status==='active'){suspendGame();if($('definition-dialog').open)$('definition-dialog').close();renderGame()}
  if(desktopFullscreen)setFullscreenGate(true,'Полноэкранный режим завершён. Нажмите, чтобы вернуться.');
 }
 syncFullscreen();
}
document.addEventListener('fullscreenchange',handleFullscreenChange);
document.addEventListener('webkitfullscreenchange',handleFullscreenChange);
$('fullscreen-enter').onclick=()=>enterFullscreen();
$('fullscreen-window').onclick=()=>{fullscreenBypass=true;keepFullscreen=false;setFullscreenGate(false);syncFullscreen()};
function view(v){if(currentView==='play'&&v!=='play')suspendGame();currentView=v;const inGame=v==='play'&&!!g;document.body.classList.toggle('game-screen',inGame);if(v==='exit')leaveFullscreen();document.body.classList.toggle('exited',v==='exit');document.querySelectorAll('.page').forEach(x=>x.classList.add('hidden'));document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x.dataset.view===v));if(v==='play'){if(g){$('game').classList.remove('hidden');renderGame()}else{$('setup').classList.remove('hidden');setProfiles();syncPresets();if(!$('seed').value||$('seed').value.length!==boardSize.w)shuffleSeed()}}else{$(v).classList.remove('hidden');if(v==='history')renderHistory();if(v==='stats')renderStats()}}
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>view(b.dataset.view));
const fields=['computer','p1','p2','layout','mode','minutes','seconds','adjectives','adverbs','diagonal','yo','min'];
let ready=false;
const prefsKey=LEGACY+'-preferences';
function remember(){
 if(!ready||blocked)return;
 store.settings={...store.settings,boardSize:{...boardSize}};delete store.settings.width;delete store.settings.height;
 for(const id of fields){const el=$(id);if(!el.validity.valid)continue;store.settings[id]=el.type==='checkbox'?el.checked:el.value}
 store.preferencesTime=Date.now();
 try{localStorage.setItem(prefsKey,JSON.stringify({settings:store.settings,time:store.preferencesTime}))}catch{}
 save()
}
function loadSettings(){
 try{const pref=JSON.parse(localStorage.getItem(prefsKey));if(pref?.time>=(store.preferencesTime||0))store.settings=pref.settings}catch{}
 const saved=store.settings||{};
 const legacy={w:Number(saved.width),h:Number(saved.height)};
 const active=store.active;
 boardSize=validSize(saved.boardSize)?{w:saved.boardSize.w,h:saved.boardSize.h}:validSize(legacy)?legacy:validSize(active)?{w:active.w,h:active.h}:{w:5,h:5};
 ready=true;
 $('width').disabled=$('height').disabled=false;
 document.querySelectorAll('[data-size]').forEach(b=>b.disabled=false);
 for(const id of fields){const el=$(id),v=store.settings?.[id];if(v!==undefined)el[el.type==='checkbox'?'checked':'value']=v}
 $('time-fields').classList.toggle('hidden',$('mode').value==='none');syncPresets();updateDictionaryStatus();syncComputer()
}
function syncComputer(){const allowed=!$('adjectives').checked&&!$('adverbs').checked;if(!allowed)$('computer').checked=false;$('computer').disabled=!allowed;$('p2').disabled=$('p2-choice').disabled=$('computer').checked;}
$('setup-form').addEventListener('change',()=>{syncComputer();remember()});
$('setup-form').addEventListener('input',e=>{if(fields.includes(e.target.id))remember()});
function saveSetup(){if(!$('setup').classList.contains('hidden'))remember()}
window.addEventListener('pagehide',saveSetup);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveSetup()});
let suggested='';
function shuffleSeed(){
 syncPresets();
 const w=boardSize.w,old=$('seed').value.trim().toLowerCase();
 const pool=allowedWords({adj:$('adjectives').checked,adv:$('adverbs').checked}).filter(x=>x.length===w&&x!==old);
 suggested=pool.length?pool[Math.floor(Math.random()*pool.length)]:'';$('seed').value=suggested;
 $('setup-error').textContent=''
}
$('shuffle').onclick=shuffleSeed;
$('seed').onfocus=()=>$('seed').select();
// Only intentional edits change the board. Form restoration cannot set the next game size.
let boardSize={w:5,h:5};
function validSize(size){return size&&[size.w,size.h].every(n=>Number.isInteger(n)&&n>=4&&n<=12)}
function syncPresets(){
 for(const [id,key] of [['width','w'],['height','h']]){
  const el=$(id),value=String(boardSize[key]);
  if(el.defaultValue!==value)el.defaultValue=value;
  if(el.value!==value)el.value=value
 }
 document.querySelectorAll('[data-size]').forEach(b=>{
  const chosen=boardSize.w===+b.dataset.size&&boardSize.h===+b.dataset.size;
  b.classList.toggle('chosen',chosen);b.setAttribute('aria-pressed',String(chosen))
 })
}
function chooseSize(next){
 if(!ready||!validSize(next))return;
 const changed=next.w!==boardSize.w;
 boardSize=next;syncPresets();remember();
 if(changed)shuffleSeed()
}
document.querySelectorAll('[data-size]').forEach(b=>{b.disabled=true;b.onclick=()=>chooseSize({w:+b.dataset.size,h:+b.dataset.size})});
for(const [id,key] of [['width','w'],['height','h']]){
 const el=$(id);el.disabled=true;
 el.oninput=()=>{if(document.activeElement===el)chooseSize({...boardSize,[key]:el.valueAsNumber})};
 el.onblur=syncPresets
}
for(const id of ['adjectives','adverbs'])$(id).addEventListener('change',()=>{if($('seed').value===suggested)shuffleSeed()});
function refreshSize(){if(ready&&!document.hidden)syncPresets()}
window.addEventListener('pageshow',refreshSize);
document.addEventListener('visibilitychange',refreshSize);
$('setup-form').addEventListener('reset',()=>setTimeout(refreshSize,0));
$('mode').onchange=()=>{$('time-fields').classList.toggle('hidden',$('mode').value==='none');if($('mode').value==='game'){$('minutes').value=10;$('seconds').value=0}else if($('mode').value==='turn'){$('minutes').value=1;$('seconds').value=0}};
$('setup-form').onsubmit=ev=>{ev.preventDefault();if(!ready)return;syncPresets();let names=[$('p1').value,$('computer').checked?'Компьютер':$('p2').value].map(canonicalPlayer),w=boardSize.w,h=boardSize.h,mode=$('mode').value,limit=+$('minutes').value*60+ +$('seconds').value,yo=$('yo').checked,adj=$('adjectives').checked,adv=$('adverbs').checked,seed=$('seed').value.trim().toLowerCase();const error=t=>$('setup-error').textContent=t;if(!names.every(Boolean)||names[0].toLowerCase()===names[1].toLowerCase())return error('Укажите два разных имени.');if(!Number.isInteger(w)||!Number.isInteger(h)||w<4||w>12||h<4||h>12)return error('Допустимый размер поля: от 4 до 12 клеток.');if(mode!=='none'&&(!Number.isInteger(limit)||limit<1))return error('Укажите положительное время.');if(!seed){seed=E.chooseSeed(allowedWords({adj,adv}),w)}if(!seed||!new RegExp('^[а-яё]{'+w+'}$','i').test(seed)||!wordKnown(seed,yo,{adj,adv}))return error('Начальное слово должно состоять из '+w+' букв и быть в словаре.');error('');remember();$('seed').value='';g=E.make({layout:$('layout').value,players:names,w,h,mode,limit,yo,adj,adv,diag:$('diagonal').checked,min:+$('min').value,custom:false,computer:$('computer').checked&&!adj&&!adv,rated:!$('computer').checked},seed);store.active=g;store.profiles=[...new Set([...store.profiles,...names])];reset();save();unlockAudio();view('play');enterFullscreen();announceTurn()};
const modal=$('modal');function ask(title,msg,yes,callback,token=g?.id){$('modal-title').textContent=title;$('modal-text').textContent=msg;$('modal-yes').textContent=yes;modalCallback=callback;modalGame=token;if(typeof modal.showModal!=='function'){modalCallback=null;if(window.confirm(title+'\n'+msg))callback();return}if(!modal.open)modal.showModal()}
$('modal-no').onclick=()=>{modalCallback=null;modal.close()};$('modal-yes').onclick=()=>{let cb=modalCallback;modalCallback=null;modal.close();cb?.()};modal.addEventListener('cancel',()=>modalCallback=null);modal.addEventListener('close',()=>{if(currentView==='play'&&g?.status==='active')renderGame()});
function clearModal(){if(modal.open&&modalGame===g?.id){modalCallback=null;modal.close()}}
let audioCtx=null,lastCheckpoint=0;
function unlockAudio(){if(store.sound===false)return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audioCtx ||= new AC();if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{})}catch{}}
function playCue(notes,wave='sine',duration=.15){if(store.sound===false||!audioCtx||document.hidden||currentView!=='play')return;try{const play=()=>{if(store.sound===false||audioCtx.state!=='running'||document.hidden)return;const t=audioCtx.currentTime;for(const [j,f] of notes.entries()){const at=t+j*duration,o=audioCtx.createOscillator(),v=audioCtx.createGain();o.type=wave;o.frequency.value=f;v.gain.setValueAtTime(0,at);v.gain.linearRampToValueAtTime(wave==='sine'?.12:.09,at+.015);v.gain.exponentialRampToValueAtTime(.001,at+duration-.015);o.connect(v);v.connect(audioCtx.destination);o.start(at);o.stop(at+duration)}};if(audioCtx.state!=='running')audioCtx.resume().then(play).catch(()=>{});else play()}catch{}}
function announceTurn(){playCue([660,880])}
function announceWarning(){unlockAudio();playCue([330,220],'triangle',.24)}
let noticeTimer,duplicateActive=false,swallowDuplicateClick=false;
function clearDuplicate(){duplicateActive=false;$('duplicate-notice').classList.add('hidden')}
function showDuplicate(){
 duplicateActive=true;$('duplicate-word').textContent=E.word(g,pending,path);
 $('duplicate-notice').classList.remove('hidden');announceWarning();
}
function dismissDuplicate(){clearDuplicate();reset();renderPath()}
document.addEventListener('pointerdown',e=>{
 if(!duplicateActive)return;
 e.preventDefault();e.stopImmediatePropagation();swallowDuplicateClick=true;dismissDuplicate();
},true);
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,()=>{
 if(swallowDuplicateClick)setTimeout(()=>{swallowDuplicateClick=false},0);
},true);
document.addEventListener('click',e=>{
 // The gesture that revealed the warning may also generate a click.
 // Only swallow the click belonging to the next pointerdown.
 if(!swallowDuplicateClick)return;
 e.preventDefault();e.stopImmediatePropagation();swallowDuplicateClick=false;
},true);
document.addEventListener('keydown',e=>{
 if(!duplicateActive)return;
 e.preventDefault();e.stopImmediatePropagation();dismissDuplicate();
},true);
function showKeys(open){
 $('keyboard').classList.toggle('hidden',!open);
 if(open)syncKeyboardSize()
}
function released(){
 if(!playable())return;
 if(!pending||!path.includes(pending.index)){path=[];renderPath();return}
 if(path.length<g.min){if(!pending.letter)pending=null;path=[];renderPath();return}
 if(!pending.letter){showKeys(true);return}
 $('submit').onclick()
}
function reset(){clearDuplicate();cancelSearch();botError=false;pending=null;path=[];drag=false;dragId=null;gesture=null;if(g)delete g.draft;showKeys(false);setMsg()}
function saveDraft(){if(!g||g.status!=='active')return;g.draft={pending:pending?{...pending}:null,path:[...path]};g.checkpointMs=E.timeLeft(g);store.active=g;save()}
function restoreDraft(){const d=g?.draft;pending=d?.pending&&Number.isInteger(d.pending.index)&&E.available(g,d.pending.index)&&(!d.pending.letter||alphabet.includes(d.pending.letter))?{...d.pending}:null;path=Array.isArray(d?.path)?d.path.filter(i=>Number.isInteger(i)&&i>=0&&i<g.board.length&&(g.board[i]||pending?.index===i)):[];drag=false;dragId=null;gesture=null;showKeys(false)}
function suspendGame(){cancelSearch();botError=false;showKeys(false);if(g?.status!=='active')return;if(drag){drag=false;dragId=null;gesture=null;path=[];if(pending&&!pending.letter)pending=null;}clearModal();E.pause(g);saveDraft()}
function update(){if(g?.status==='active'){store.active=g;g.checkpointMs=E.timeLeft(g);save();renderGame();if(g.waiting)announceTurn()}else finish()}
function finish(){cancelSearch(true);clearModal();reset();if(g&&!store.history.some(x=>x.id===g.id))store.history.unshift(g);store.active=null;save();if(currentView==='play')renderGame();else if(currentView==='stats')renderStats();else if(currentView==='history')renderHistory()}
function tick(){if(document.hidden)return;if(ready&&!g&&currentView==='play'&&!['width','height'].includes(document.activeElement?.id)&&(+$('width').value!==boardSize.w||+$('height').value!==boardSize.h))syncPresets();if(g?.status==='active'&&E.expire(g)){clearModal();if($('definition-dialog').open)$('definition-dialog').close();reset();update();if(g?.status==='active')setMsg('Время истекло. Ход пропущен.')}if(g&&currentView==='play'){renderClocks();if(g.status==='active'&&!g.waiting&&Date.now()-lastCheckpoint>=1000){lastCheckpoint=Date.now();g.checkpointMs=E.timeLeft(g);save()}}}
setInterval(tick,200);
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspendGame();else if(g?.status==='active'&&currentView==='play'){renderGame();if(g.waiting)announceTurn()}});
window.addEventListener('pagehide',suspendGame);window.addEventListener('pageshow',e=>{if(e.persisted&&g?.status==='active'&&currentView==='play')renderGame()});
document.addEventListener('freeze',suspendGame);
function formatTime(s){if(s===null)return '∞';let n=Math.max(0,Math.ceil(s||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
function duration(ms){
 const sec=Math.floor(ms/1000),pad=n=>String(n).padStart(2,'0');
 return (sec>=3600?Math.floor(sec/3600)+':':'')+pad(Math.floor(sec/60)%60)+':'+pad(sec%60)
}
function renderClocks(){
 if(!g)return;
 for(let i=0;i<2;i++){const el=$('clock'+i);if(el)el.textContent=duration(E.elapsed(g,i))}
 const hide=g.mode==='none'||g.status!=='active';$('timer-track').classList.toggle('hidden',hide);if(hide)return;
 const left=E.timeLeft(g)/1000,ratio=Math.min(1,left/g.limit);
 $('timer-text').textContent=formatTime(left);
 $('timer-fill').style.width=100*ratio+'%';
 $('timer-fill').style.background=left<=10?'#ec6059':ratio<=.35?'#f5c34b':'#68c785'
}
function applyLayout(){
 const grid=document.querySelector('#game .game-layout');if($('game-controls').parentElement!==grid)grid.appendChild($('game-controls'));
 const tall=g.layout==='tall'||(g.layout!=='wide'&&innerHeight>innerWidth);
 const root=$('game'),actions=$('game-management'),host=root.querySelector(tall?'.game-layout':'.moves');
 root.classList.toggle('tall',tall);root.classList.toggle('wide',!tall);
 if(actions.parentElement!==host)host.appendChild(actions)
}
function manageable(){return g?.status==='active'&&!document.hidden}
function botTurn(){return !!g?.computer&&BaldaTrie.supportsAutomatic(g)&&g.turn===1;}
function playable(){return manageable()&&currentView==='play'&&!g.waiting&&!botTurn()&&!searchJob}
let searchWorker=null,searchJob=null,botError=false;
function cancelSearch(dispose=false){
 if(searchJob||dispose){searchWorker?.terminate();searchWorker=null;searchJob=null}
}
function searchAllowed(){return manageable()&&currentView==='play'&&!modal.open&&fullscreenGate.classList.contains('hidden')}
function requestSearch(kind){
 const game=g,turn=g.turn,moveCount=g.moves.length;
 const job={kind,game,turn,moveCount};searchJob=job;
 const stillCurrent=()=>searchJob===job&&g===game&&g.turn===turn&&g.moves.length===moveCount&&manageable()&&currentView==='play';
 const failed=()=>{
  if(!stillCurrent()){if(searchJob===job)cancelSearch();return}
  cancelSearch(true);
  if(kind==='bot'){E.pause(g);botError=true;saveDraft()}
  renderGame();setMsg('Поиск не удался. Попробуйте ещё раз.',true);
 };
 try{
  if(!searchWorker)searchWorker=new Worker('./search-worker.js?v='+BALDA_OFFLINE.version);
  searchWorker.onerror=failed;searchWorker.onmessageerror=failed;
  searchWorker.onmessage=({data})=>{
   if(!stillCurrent()){if(searchJob===job)cancelSearch();return}
   if(!data||data.error){failed();return}
   const move=data.move;
   // Revalidate worker output against the current authoritative game and dictionary.
   if(move&&(E.validate(g,move,move.path)||!wordKnown(E.word(g,move,move.path),g.yo,g))){failed();return}
   searchJob=null;
   const now=Date.now();
   if(E.expire(g,now)){reset();update();return}
   if(kind==='bot'){
    if(move)E.commit(g,move,move.path,now);else E.skip(g,'Нет допустимого хода',now);
    reset();update();
   }else if(move){
    E.recordHint(g,g.turn);pending={index:move.index,letter:move.letter};path=move.path;renderPath();renderGame();
   }else{renderGame();setMsg('Нет допустимого хода.')}
  };
  searchWorker.postMessage({game});
  renderGame();
 }catch(e){failed()}
}
function scheduleBot(){
 if(searchJob||botError||!searchAllowed()||!botTurn())return;
 if(g.waiting){E.start(g);saveDraft()}
 requestSearch('bot');
}
$('hint').onclick=()=>{if(!playable()||drag||!BaldaTrie.supportsAutomatic(g))return;setMsg();requestSearch('hint')};
function turnName(n){return n==='Марк'?'Ход Марка':/^(ира|ирена|ирина)$/i.test(n)?'Ход Ирены':'Ход: '+n}
$('turn-cover').onclick=()=>{if(!g||document.hidden)return;if(botTurn()){if(botError){botError=false;setMsg();scheduleBot()}return;}unlockAudio();enterFullscreen();if(E.start(g)){g.checkpointMs=E.timeLeft(g);saveDraft();renderGame();if(pending&&!pending.letter)showKeys(true)}};
$('sound').checked=store.sound!==false;
$('sound').onchange=()=>{store.sound=$('sound').checked;save();if(store.sound){unlockAudio();announceTurn()}};
function displayOrder(){return /^(ира|ирена|ирина)$/i.test(g.players[1].trim()) && !/^(ира|ирена|ирина)$/i.test(g.players[0].trim()) ? [1,0] : [0,1]}
function renderGame(){if(!g)return;showKeys(false);applyLayout();
 document.querySelector('[data-letter="Ё"]').classList.toggle('hidden',g.yo);
 $('keyboard').classList.toggle('folded',g.yo);
for(const i of displayOrder()){$('player'+i).parentElement.append($('player'+i));let el=$('player'+i);el.classList.toggle('active',g.status==='active'&&g.turn===i);el.innerHTML='<div class="player-head"><span class="name">'+esc(g.players[i])+(g.skips[i]&&g.status==='active'?'<b class="skip-mark" aria-label="Пропуск">×</b>':'')+'</span><span class="score">'+g.scores[i]+'</span></div><div class="player-foot">'+'<span class="hint-count">Подсказки: '+E.hintCount(g,i)+'</span>'+'<button type="button" class="player-rating" data-rating-player="'+i+'">'+(g.computer&&i===1?'Без рейтинга':ratingText(g.players[i]))+'</button>'+'<span class="clock" id="clock'+i+'"></span></div>'}renderClocks();const waiting=g.status==='active'&&(g.waiting||botTurn());const cover=$('turn-cover');cover.classList.toggle('hidden',!waiting);cover.classList.toggle('amber',g.turn===1);$('turn-cover-name').textContent=botTurn()&&g.status==='active'?'Ход компьютера':turnName(g.players[g.turn]);$('turn-cover-action').textContent=botTurn()?(botError?'Нажмите, чтобы повторить':'Компьютер ищет слово…'):'Нажмите, чтобы начать ход';$('board').classList.toggle('board-covered',waiting);$('board').setAttribute('aria-hidden',String(waiting));renderBoard($('board'),g,g.board,pending,path,playable());renderSelection();renderMoves();renderResult();syncKeyboardSize();scheduleBot()}
function renderResult(){const done=g.status==='done';$('board').classList.toggle('board-ended',done);$('result').classList.toggle('hidden',!done);$('game-controls').classList.toggle('hidden',done);$('game-management').classList.toggle('hidden',done);if(done){$('result-winner').textContent=g.winner===null?'НИЧЬЯ!':'ПОБЕДИТЕЛЬ: '+g.players[g.winner].toUpperCase()+'!';$('result-reason').textContent=g.reason+' · '+displayOrder().map(i=>g.scores[i]).join(' : ')}}
function exitFinished(v){if(g?.status!=='done')return;g=null;reset();view(v)}
$('result-new').onclick=()=>exitFinished('play');
async function quitGame(){
 saveSetup();
 const active=g?.status==='active';
 if(g?.status==='done')g=null;
 view('exit');
 $('exit-message').textContent='Таймер остановлен. Сохранение…';
 const saved=await save();
 if(currentView!=='exit')return;
 $('exit-message').textContent=saved?(active?'Партия сохранена. Таймер остановлен.':'Результаты сохранены.'):'Таймер остановлен. Сохранение недоступно. Можно выйти или экспортировать историю.';
 if(saved)try{window.close()}catch(e){}
}
$('fullscreen-close').onclick=quitGame;$('game-close').onclick=quitGame;$('result-exit').onclick=quitGame;$('quit').onclick=quitGame;$('reopen').onclick=()=>{g=store.active;restoreDraft();view('play');enterFullscreen()};

function renderBoard(container,game,board,pend,chain,interactive=false){
 container.style.setProperty('--cols',game.w);container.style.setProperty('--rows',game.h);if(container.id==='board'){$('board-wrap').style.setProperty('--cols',game.w);$('board-wrap').style.setProperty('--rows',game.h)}
 container.style.setProperty('--letter','clamp(12px, '+Math.min(8,88/game.w)+'vw, '+Math.min(48,470/game.w)+'px)');
 if(container.querySelectorAll('.cell').length!==board.length){container.replaceChildren();for(let i=0;i<board.length;i++){const b=document.createElement('button');b.type='button';b.dataset.i=i;b.className='cell';container.append(b)}}
 const cells=container.querySelectorAll('.cell');
 board.forEach((c,i)=>{let n=chain.indexOf(i),p=pend?.index===i,available=interactive&&E.available(game,i),label=p?pend.letter||'+':c,b=cells[i];b.className='cell '+(c?'filled ':'')+(available?'available ':'')+(p?'pending ':'')+(n>=0?'selected ':'');b.setAttribute('aria-label','Строка '+(Math.floor(i/game.w)+1)+', столбец '+(i%game.w+1)+', '+(label||'пусто'));b.tabIndex=interactive?0:-1;const html=esc(label)+(n>=0?'<span class="index">'+(n+1)+'</span>':'');if(b.innerHTML!==html)b.innerHTML=html});
 if(container.id==='board')syncKeyboardSize();container.querySelector('.trail')?.remove();drawTrail(container,chain)
}
function drawTrail(c,chain){if(chain.length<2)return;const rect=c.getBoundingClientRect();if(!rect.width)return;const pts=chain.map(i=>{const b=c.querySelector('[data-i="'+i+'"]').getBoundingClientRect();return (b.left-rect.left+b.width/2)+','+(b.top-rect.top+b.height/2)}).join(' ');c.insertAdjacentHTML('beforeend','<svg class="trail" viewBox="0 0 '+rect.width+' '+rect.height+'" preserveAspectRatio="none" aria-hidden="true"><polyline points="'+pts+'" fill="none" stroke="#34764e" stroke-opacity=".27" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>')}
// Use measured pixels rather than container-query units or aspect-ratio: older iPad
// Safari versions can compute those as tiny values even in a full-height app.
function syncKeyboardSize(){
 if(!g||currentView!=='play'||$('game').classList.contains('hidden'))return;
 const main=document.querySelector('#game .game-main'),board=$('board'),wrap=$('board-wrap'),keyboard=$('keyboard'),controls=$('game-controls');
 const width=Math.floor(main.clientWidth),height=Math.floor(main.clientHeight);
 if(width<20||height<20)return;
 const px=(n)=>n+'px',gap=parseFloat(getComputedStyle(board).columnGap)||4,keyGap=2,keyPadding=4,cols=g.w,rows=g.h,done=g.status==='done';
 const boardPadding=done?8:0;
 const maxCell=Math.max(1,Math.floor((Math.min(width,750)-gap*(cols-1)-boardPadding)/cols));
 const cell=Math.max(1,Math.min(maxCell,Math.floor((main.clientHeight-gap*(rows-1)-boardPadding-4)/rows))),boardWidth=cols*cell+gap*(cols-1)+boardPadding;
 const grid=main.parentElement,letters=alphabet.length-(g.yo?1:0);
 const usableWidth=grid.clientWidth-2*keyPadding;
 const usableHeight=Math.max(1,Math.floor(grid.clientHeight*.70)-2*keyPadding-49);
 let kcols=9,key=1;
 for(const n of [9,8,7,10,11,6]){
  const r=Math.ceil(letters/n);
  const side=Math.floor(Math.min(cell,(usableWidth-(n-1)*keyGap)/n,(usableHeight-(r-1)*keyGap)/r));
  if(side>key){key=side;kcols=n}
 }
 controls.style.setProperty('--columns',kcols);
 controls.style.setProperty('--key-gap',px(keyGap));
 controls.classList.toggle('compact',kcols<=9);
 const put=(el,name,value)=>{if(el.style.getPropertyValue(name)!==value)el.style.setProperty(name,value)};
 put(wrap,'--measured-board-width',px(boardWidth));put(wrap,'width',px(boardWidth));
 put(wrap,'--measured-cell-size',px(cell));
 put(wrap,'--measured-board-font',px(Math.max(8,Math.min(64,Math.floor(cell*.63)))));
 put(controls,'--cell-size',px(cell));
 put(controls,'--measured-key-size',px(key));
 put(controls,'--measured-keyboard-width',px(key*kcols+keyGap*(kcols-1)));
 put(controls,'--measured-key-font',px(Math.max(10,Math.min(52,Math.floor(key*.75)))));
 put(controls,'--measured-action-font',px(Math.max(12,Math.min(43,Math.floor(key*.78)))));
}

function renderSelection(){
 $('hint').classList.toggle('hidden',!BaldaTrie.supportsAutomatic(g));$('hint').disabled=!playable();$('hint').textContent=searchJob?.kind==='hint'?'Поиск…':'Подсказка';
 $('instruction').textContent=g.waiting?'':path.length?path.map(i=>i===pending?.index?pending.letter||'□':g.board[i]).join(''):'Соедините буквы слова';
 $('keyboard').querySelectorAll('[data-letter]').forEach(b=>{const chosen=pending?.letter===b.dataset.letter;b.classList.toggle('key-chosen',chosen);b.setAttribute('aria-pressed',String(chosen));b.disabled=!playable()});
 $('submit').disabled=!playable()||Boolean(E.validate(g,pending,path));$('cancel').disabled=!playable()&&searchJob?.kind!=='hint';$('skip').disabled=$('resign').disabled=!manageable()||botTurn()||!!searchJob;$('end-game').disabled=!manageable();
}
function renderPath(){
 renderBoard($('board'),g,g.board,pending,path,playable());renderSelection();saveDraft()}
// Only a continuous trace creates a word; a separate placement has an empty path.
function select(i){
 if(!playable())return;
 if(E.expire(g)){reset();update();return}
 setMsg();
 if(path.length>1&&path[path.length-2]===i){popCell();renderPath();return}
 if(path.includes(i)||path.length&&!E.adj(path[path.length-1],i,g.w,g.diag))return;
 if(!g.board[i]&&pending?.index!==i){
  if(pending||!E.available(g,i))return;
  pending={index:i,letter:''}
 }
 path.push(i);renderPath()
}
const boardEl=$('board');let lastBoardPointer=-Infinity;
function beginGesture(i){
 if(!playable())return null;
 if(E.expire(g)){reset();update();return null}
 showKeys(false);setMsg();path=[];
 if(!g.board[i]&&!(pending?.index===i&&pending.letter)){
  if(!E.available(g,i)){if(pending&&!pending.letter)pending=null;renderPath();return null}
  pending={index:i,letter:''};path=[i];renderPath();
  return {start:i,placing:true,moved:false}
 }
 if(pending&&!pending.letter)pending=null;
 const removable=pending?.index===i;
 select(i);
 return {start:i,placing:false,removable,moved:false}
}
function endGesture(action,cancelled=false,endIndex=action?.start){
 if(!action||!playable())return;
 if(cancelled){path=[];if(pending&&!pending.letter)pending=null;renderPath();return}
 if(action.placing&&path.length<g.min){if(path.length===1&&endIndex!==action.start){pending=null;path=[];renderPath();return}path=[];renderPath();showKeys(true);return}
 if(action.removable&&!action.moved){pending=null;path=[];renderPath();return}
 released()
}
boardEl.addEventListener('pointerdown',e=>{
 const b=e.target.closest('.cell');
 if(!b||!playable()||e.button!==0||e.isPrimary===false||drag)return;
 e.preventDefault();lastBoardPointer=performance.now();
 gesture=beginGesture(+b.dataset.i);
 if(!gesture)return;
 drag=true;dragId=e.pointerId;
 try{boardEl.setPointerCapture?.(e.pointerId)}catch{}
});
// While crossing a corner, ignore a shallow graze of an orthogonal neighbour.
function traceCell(e){
 if(!drag||e.pointerId!==dragId||!playable())return;
 const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('.cell');
 if(!b||!boardEl.contains(b))return;
 const i=+b.dataset.i,from=path.length?path[path.length-1]:pending?.index;
 if(g.diag&&from!=null&&Math.abs(i%g.w-from%g.w)+Math.abs(Math.floor(i/g.w)-Math.floor(from/g.w))===1){
  const r=b.getBoundingClientRect();
  const dx=Math.min(e.clientX-r.left,r.right-e.clientX)/r.width;
  const dy=Math.min(e.clientY-r.top,r.bottom-e.clientY)/r.height;
  if(dx+dy<0.22)return;
 }
 if(gesture&&i!==gesture.start)gesture.moved=true;
 select(i)
}
boardEl.addEventListener('pointermove',traceCell);
for(const type of ['pointerup','pointercancel','lostpointercapture'])boardEl.addEventListener(type,e=>{
 if(e.pointerId!==dragId)return;
 const action=gesture;drag=false;dragId=null;gesture=null;lastBoardPointer=performance.now();
 const endCell=type==='pointerup'?document.elementFromPoint(e.clientX,e.clientY)?.closest('.cell'):null;
 endGesture(action,type!=='pointerup',endCell&&boardEl.contains(endCell)?+endCell.dataset.i:null)
});
boardEl.addEventListener('click',e=>{if(e.detail===0&&performance.now()-lastBoardPointer>300){const b=e.target.closest('.cell');if(b)endGesture(beginGesture(+b.dataset.i))}});
$('keyboard').insertAdjacentHTML('afterbegin',alphabet.map(l=>'<button type="button" class="'+('АЕЁИОУЫЭЮЯ'.includes(l)?'vowel':'ЬЪ'.includes(l)?'sign':'consonant')+'" data-letter="'+l+'" aria-pressed="false">'+l+'</button>').join(''));
const keyboardEl=$('keyboard');
keyboardEl.addEventListener('pointerdown',e=>{
 const b=e.target.closest('[data-letter]');
 if(!b||b.disabled||e.button!==0||e.isPrimary===false||drag)return;
 e.preventDefault();
 try{b.setPointerCapture?.(e.pointerId)}catch{}
 chooseLetter(b.dataset.letter)
});
keyboardEl.onclick=e=>{const b=e.target.closest('[data-letter]');if(b&&(e.detail===0||!window.PointerEvent))chooseLetter(b.dataset.letter)};
function chooseLetter(l){
 if(g?.yo&&l==='Ё')l='Е';
 if(!playable()||!alphabet.includes(l)||drag)return;
 if(E.expire(g)){reset();update();return}
 if(!pending||pending.letter)return;
 setMsg();pending.letter=l;showKeys(false);renderPath();
 if(path.includes(pending.index))released()
}
function popCell(){if(path.pop()===pending?.index&&!pending.letter)pending=null}
function eraseLast(){if(path.length)popCell();else if(pending?.letter)pending.letter='';else if(pending)pending=null;setMsg();renderPath()}
document.addEventListener('keydown',e=>{if(currentView!=='play'||!playable()||modal.open||$('definition-dialog').open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;let l=e.key.toUpperCase();if(alphabet.includes(l)){chooseLetter(l);e.preventDefault()}else if(e.key==='Backspace'){eraseLast();e.preventDefault()}else if(e.key==='Escape'){$('cancel').click();e.preventDefault()}else if(e.key==='Enter'&&!$('submit').disabled&&(!e.target.closest('button')||boardEl.contains(e.target)||e.target.closest('[data-letter]'))){$('submit').click();e.preventDefault()}});
$('cancel').onclick=()=>{if(!playable()&&searchJob?.kind!=='hint')return;reset();renderGame();saveDraft()};
function commit(){if(!playable())return;if(E.expire(g)){reset();update();return}let err=E.validate(g,pending,path);if(err){setMsg(err,true);return}let word=E.word(g,pending,path);err=E.commit(g,pending,path);if(err){setMsg(err,true);return}reset();update()}
$('submit').onclick=()=>{if(g?.status==='done'){g=null;reset();view('play');return}if(!playable())return;let err=E.validate(g,pending,path);if(err==='Это слово уже использовано.'){showDuplicate();return}if(err){reset();renderPath();setMsg(err,true);noticeTimer=setTimeout(()=>setMsg(),500);return}let word=E.word(g,pending,path);if(wordKnown(word,g.yo,g))commit();else{setMsg('Такого слова нет.',true);pending=null;path=[];renderPath()}};
$('skip').onclick=()=>{if(!manageable()||botTurn()||searchJob)return;ask('Пропустить ход?',g.skips[g.turn]?'Это второй пропуск подряд. Вы проиграете партию.':'Ещё один пропуск подряд приведёт к поражению.','Пропустить',()=>{if(E.expire(g)){reset();update();return}E.skip(g);reset();update()})};
$('resign').onclick=()=>{if(!manageable()||botTurn()||searchJob)return;ask('Сдаться?','Победа будет присуждена сопернику.','Сдаться',()=>{if(E.expire(g)){reset();update();return}E.resign(g);reset();update()})};
$('end-game').onclick=()=>{if(!manageable())return;if(searchJob){cancelSearch();if(botTurn())E.pause(g);saveDraft();renderSelection()}ask('Завершить игру?','Результат определится по текущему счёту.','Завершить',()=>{if(E.expire(g)){reset();update();return}E.endByScore(g);reset();update()})};
function moveText(m){return m.type==='word'?m.word+' · +'+m.points:m.type==='skip'?m.reason:m.type==='resign'?'Сдался':'Время истекло'}
function renderMoves(){
 const root=$('moves'),previous=new Map([...root.querySelectorAll('.word-column')].map(el=>[el.dataset.player,{top:el.scrollTop,count:+el.dataset.count,game:el.dataset.game}]));
 root.innerHTML='<div class="word-columns">'+displayOrder().map(i=>{const words=g.moves.filter(m=>m.type==='word'&&m.player===i);return '<div class="word-column" data-player="'+i+'" data-game="'+esc(g.id)+'" data-count="'+words.length+'" tabindex="0" aria-label="'+esc(g.players[i])+'">'+words.map(m=>'<button type="button" class="word-entry" data-word="'+esc(m.word.toLowerCase())+'">'+esc(m.word.toLowerCase())+' <span>('+m.points+')</span></button>').join('')+(words.length?'':'<p class="muted small">Нет слов</p>')+'</div>'}).join('')+'</div>';
 for(const el of root.querySelectorAll('.word-column')){const before=previous.get(el.dataset.player);el.scrollTop=before&&before.game===el.dataset.game&&before.count===+el.dataset.count?before.top:el.scrollHeight}
}
const definitionDialog=$('definition-dialog');
$('definition-close').onclick=()=>definitionDialog.close();
$('moves').addEventListener('click',e=>{const entry=e.target.closest('[data-word]');if(entry)showDefinition(entry.dataset.word)});
$('game').addEventListener('click',e=>{
 const b=e.target.closest('[data-rating-player]');if(!b||!g)return;
 const i=+b.dataset.ratingPlayer,n=g.players[i],r=playerRating(n);
 ask(n,g.computer&&i===1?'Компьютер не участвует в рейтинге.':'Эло '+Math.round(r.rating)+' · Рейтинговых партий: '+r.games,'Закрыть',()=>{},null);
});
async function showDefinition(word){
 $('definition-title').textContent=word;
 $('definition-text').textContent='Загрузка…';
 $('definition-source').textContent='';
 if(!definitionDialog.open)definitionDialog.showModal();
 try{const data=(await loadDefinitions(word)).filter(group=>group.length>2);if($('definition-title').textContent!==word||!definitionDialog.open)return;
 const dest=$('definition-text');dest.replaceChildren();
 if(!data.length){dest.textContent='В толковом словаре нет объяснения этого слова.';return}
 for(const [lemma,pos,...meanings] of data){
  if(lemma!==word||data.length>1){const heading=document.createElement('h3');const labels={noun:'существительное',adj:'прилагательное',adv:'наречие',verb:'глагол',name:'имя собственное',pron:'местоимение',num:'числительное'};heading.textContent=lemma+(labels[pos]?' · '+labels[pos]:'');dest.append(heading)}
  const list=document.createElement('ol');for(const value of meanings){const li=document.createElement('li');li.textContent=value;list.append(li)}dest.append(list);
 }
 const source=$('definition-source');source.replaceChildren(document.createTextNode('Источник: '));
 for(const [i,[lemma]] of data.entries()){if(i)source.append(document.createTextNode(', '));const a=document.createElement('a');a.textContent=lemma;a.href='https://ru.wiktionary.org/wiki/'+encodeURIComponent(lemma);a.target='_blank';a.rel='noopener noreferrer';source.append(a)}
 source.append(document.createTextNode(' · Викисловарь, CC BY-SA 4.0'));
 }catch(e){if($('definition-title').textContent===word&&definitionDialog.open)$('definition-text').textContent='Не удалось загрузить толковый словарь.'}
}
const fullDictionary=new RussianDictionary();
function loadDefinitions(word){return fullDictionary.lookup(word,{foldYo:g?.yo!==false})}
function hintSummary(game){return game.players.map((name,i)=>name+': '+E.hintCount(game,i)).join(' · ')}
function renderHistory(){const games=[...(store.active?[store.active]:[]),...store.history];$('history-list').innerHTML=games.length?games.map(x=>'<div class="record"><div><strong>'+esc(x.players.join(' · '))+' — '+x.scores.join(' : ')+'</strong><p>'+esc(new Date(x.created).toLocaleString('ru-RU'))+' · '+x.w+'×'+x.h+' · '+esc(x.seed.toUpperCase())+' · '+esc(x.status==='active'?'В процессе':x.winner===null?'Ничья':x.players[x.winner]+' победил(а)')+'</p><p>Подсказки: '+esc(hintSummary(x))+'</p></div><button data-game="'+esc(x.id)+'">Открыть</button></div>').join(''):'<div class="panel muted">Пока нет сохранённых партий.</div>'}
$('history-list').onclick=e=>{let b=e.target.closest('[data-game]');if(!b)return;replayGame=[store.active,...store.history].find(x=>x?.id===b.dataset.game);if(!replayGame)return;replayIndex=replayGame.moves.length;$('replay').classList.remove('hidden');renderReplay();$('replay').scrollIntoView({behavior:'smooth',block:'start'})};
function renderReplay(){let x=replayGame,m=x.moves[replayIndex-1];$('replay-title').textContent=x.players.join(' · ')+' — '+x.scores.join(' : ')+' · Подсказки: '+hintSummary(x);renderBoard($('replay-board'),x,E.replay(x,replayIndex),null,m?.path||[]);$('replay-step').textContent=replayIndex+' / '+x.moves.length;$('prev').disabled=!replayIndex;$('next').disabled=replayIndex===x.moves.length;$('replay-move').textContent=m?x.players[m.player]+': '+moveText(m):'Начальное слово: '+x.seed.toUpperCase()}
$('prev').onclick=()=>{if(replayIndex>0){replayIndex--;renderReplay()}};$('next').onclick=()=>{if(replayIndex<replayGame.moves.length){replayIndex++;renderReplay()}};$('close-replay').onclick=()=>{$('replay').classList.add('hidden');replayGame=null};
function aggregateStats(){
 const stats=new Map(),pairs=new Map();
 const displayNames=new Map(profileNames().map(n=>[E.playerKey(n),n]));
 for(const n of profileNames())stats.set(n,{spent:0,games:0,wins:0,draw:0,points:0,record:0,longest:''});
 for(const x of store.history){
  const names=x.players.map(n=>displayNames.get(E.playerKey(n))||canonicalName(n));
  if(names[0]===names[1])continue;
  const sorted=[...names].sort(),key=JSON.stringify(sorted),pair=pairs.get(key)||{names:sorted,games:0,wins:[0,0],draw:0,points:[0,0]};
  pair.games++;
  if(x.winner===null)pair.draw++;else pair.wins[sorted.indexOf(names[x.winner])]++;
  names.forEach((n,i)=>{const s=stats.get(n);s.spent+=Number(x.spent?.[i])||0;s.games++;s.points+=x.scores[i];s.record=Math.max(s.record,x.scores[i]);pair.points[sorted.indexOf(n)]+=x.scores[i];if(x.winner===null)s.draw++;else if(x.winner===i)s.wins++;for(const m of x.moves)if(m.player===i&&m.type==='word'&&m.word.length>s.longest.length)s.longest=m.word});
  pairs.set(key,pair);
 }
 return {stats,pairs}
}
function renderStats(){
 const {stats,pairs}=aggregateStats(),hidden=hiddenNames(),visible=[...stats].filter(([n])=>!hidden.has(n)),allPairs=[...pairs.values()].filter(p=>p.names.every(n=>!hidden.has(n)));
 const line=(k,v)=>'<div class="statline"><span>'+k+'</span><strong>'+esc(v)+'</strong></div>';
 $('stats-list').innerHTML=visible.length?'<div class="stats-grid">'+visible.map(([n,s])=>'<div class="panel"><div class="stat-heading"><h3>'+esc(n)+'</h3><button class="stat-remove" data-remove-player="'+esc(n)+'" aria-label="Удалить '+esc(n)+' из статистики" title="Удалить из статистики">Удалить</button></div>'+line('Рейтинг Эло',Math.round(playerRating(n).rating))+line('Рейтинговых партий',playerRating(n).games)+line('Всего партий',s.games)+line('Победы',s.wins)+line('Ничьи',s.draw)+line('Время в игре',duration(s.spent))+line('Общий счёт',s.points)+line('Рекорд за партию',s.record)+line('Самое длинное слово',s.longest||'—')+'</div>').join('')+'</div>':'<div class="panel muted">'+(hidden.size?'Нет отображаемых игроков.':'Статистика появится после первой партии.')+'</div>';
 $('pairs').innerHTML=allPairs.map(p=>'<div class="record"><div><strong>'+esc(p.names.join(' · '))+'</strong><p>Победы '+p.wins.join(' : ')+' · Ничьи '+p.draw+' · Очки '+p.points.join(' : ')+'</p></div><span>'+p.games+' игр</span></div>').join('')||'<p class="muted">Пока нет завершённых встреч.</p>';
 $('hidden-players').classList.toggle('hidden',!hidden.size);
 $('hidden-list').innerHTML=[...hidden].map(n=>'<div class="record"><strong>'+esc(n)+'</strong><button data-restore-player="'+esc(n)+'">Восстановить</button></div>').join('');
}
$('stats-list').onclick=e=>{const b=e.target.closest('[data-remove-player]');if(!b)return;const n=b.dataset.removePlayer;ask('Удалить игрока из статистики?','Игрок «'+n+'» будет скрыт из статистики. История партий и результаты соперников останутся. Игрока можно восстановить.','Удалить',()=>{store.hiddenProfiles=[...new Set([...hiddenNames(),n])];save();renderStats()},null)};
$('hidden-list').onclick=e=>{const b=e.target.closest('[data-restore-player]');if(!b)return;store.hiddenProfiles=[...hiddenNames()].filter(n=>n!==b.dataset.restorePlayer);save();renderStats()};
$('export').onclick=$('exit-export').onclick=()=>{let blob=new Blob([JSON.stringify(store,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='balda-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)};
$('import').onclick=()=>$('import-file').click();
function validGame(x){try{return !!validShape(x)&&!!E.rebuild(x,wordKnown)}catch{return false}}
function validShape(x){return x&&typeof x.id==='string'&&Number.isInteger(x.w)&&x.w>=4&&x.w<=12&&Number.isInteger(x.h)&&x.h>=4&&x.h<=12&&Array.isArray(x.players)&&x.players.length===2&&x.players.every(n=>typeof n==='string')&&Array.isArray(x.board)&&x.board.length===x.w*x.h&&x.board.every(c=>typeof c==='string'&&/^[А-ЯЁ]?$/.test(c))&&Array.isArray(x.initial)&&x.initial.length===x.board.length&&x.initial.every(c=>typeof c==='string'&&/^[А-ЯЁ]?$/.test(c))&&Array.isArray(x.moves)&&x.moves.every(m=>m&&[0,1].includes(m.player)&&['word','skip','timeout','resign'].includes(m.type)&&(m.type!=='word'||(typeof m.word==='string'&&Number.isInteger(m.index)&&m.index>=0&&m.index<x.board.length&&Array.isArray(m.path)&&m.path.every(i=>Number.isInteger(i)&&i>=0&&i<x.board.length))))&&Array.isArray(x.scores)&&x.scores.length===2&&x.scores.every(Number.isFinite)&&Array.isArray(x.skips)&&x.skips.length===2&&x.skips.every(Number.isFinite)&&Array.isArray(x.used)&&x.used.every(w=>typeof w==='string')&&Array.isArray(x.remaining)&&x.remaining.length===2&&x.remaining.every(Number.isFinite)&&[0,1].includes(x.turn)&&['turn','game','none'].includes(x.mode)&&Number.isFinite(x.limit)&&typeof x.seed==='string'&&Number.isFinite(x.created)&&['active','done'].includes(x.status)&&(x.winner===null||[0,1].includes(x.winner))&&(x.deadline===null||Number.isFinite(x.deadline))}
$('import-file').onchange=async e=>{let file=e.target.files[0];e.target.value='';if(!file)return;try{let data=JSON.parse(await file.text());if(data.version!==1||!Array.isArray(data.history)||!data.history.every(x=>validGame(x)&&x.status==='done')||data.active&&(!validGame(data.active)||data.active.status!=='active')||!Array.isArray(data.added)||!data.added.every(w=>typeof w==='string')||!Array.isArray(data.profiles)||!data.profiles.every(n=>typeof n==='string'))throw Error('Неверный формат файла');ask('Импорт истории','Завершённые партии объединятся без дубликатов. '+(store.active&&data.active?'Текущая незавершённая партия будет сохранена, импортированная пропущена.':''),'Импортировать',()=>{const map=new Map(store.history.map(x=>[x.id,x]));for(let x of data.history)if(!map.has(x.id)&&x.id!==store.active?.id)map.set(x.id,E.rebuild(x));store.history=[...map.values()].sort((a,b)=>b.created-a.created);store.added=[...new Set([...store.added,...data.added])];store.profiles=[...new Set([...store.profiles,...data.profiles].map(canonicalName))];if(Array.isArray(data.hiddenProfiles))store.hiddenProfiles=[...new Set([...hiddenNames(),...data.hiddenProfiles.filter(n=>typeof n==='string').map(canonicalName)])];if(!store.active&&data.active&&!map.has(data.active.id)){store.active=E.rebuild(data.active);g=store.active;E.restore(g);restoreDraft()}save();renderHistory();tick()},null)}catch(err){alert('Не удалось импортировать: '+err.message)}};
$('adjectives').disabled=!ADJECTIVES.length;$('adverbs').disabled=!ADVERBS.length;updateDictionaryStatus();$('dictionary-info').textContent='OpenCorpora, редакция 417150 (через pymorphy3-dicts-ru). '+WORDS.length.toLocaleString('ru-RU')+' существительных, '+ADJECTIVES.length.toLocaleString('ru-RU')+' прилагательных и '+ADVERBS.length.toLocaleString('ru-RU')+' наречий. Существительные: именительный падеж единственного числа или только множественного числа. Полные прилагательные: именительный падеж, единственное число, все три рода. Имена собственные, сокращения и ошибочные формы исключены. Данные CC BY-SA 3.0. Словари могут содержать редкие слова и быть неполными.';$('start').disabled=true;
// Offline download is independent of saved games and game settings.
const offline=BALDA_OFFLINE,offlineButton=$('offline-download'),offlineProgress=$('offline-progress');
let offlineBusy=false,offlineRegistration=null;
$('release-version').textContent=offline.label;
function offlineStatus(text){$('offline-main-status').textContent=text;$('offline-status').textContent=text}
function offlineProgressState(done,total){offlineProgress.classList.remove('hidden');offlineProgress.max=total;offlineProgress.value=done;offlineStatus('Загрузка игры: '+done+' из '+total+' файлов ('+Math.floor(done*100/total)+'%)')}
async function localFileCount(){try{return await offline.count(await caches.open(offline.name))}catch(e){return 0}}
function currentWorker(){return offlineRegistration?.active?.scriptURL?.includes('v='+offline.version)}
async function waitActivation(reg){
 const worker=reg.installing||reg.waiting;
 if(worker&&worker.state!=='activated')await new Promise((resolve,reject)=>{
  const check=()=>{if(worker.state==='activated')resolve();else if(worker.state==='redundant')reject(Error('Offline installation failed'))};
  worker.addEventListener('statechange',check);check();
 });
 if(!currentWorker())throw Error('Current release is not installed');
}
async function registerOffline(){
 if(!('serviceWorker'in navigator)||!('caches'in window))throw Error('Offline storage unavailable');
 try{offlineRegistration=await navigator.serviceWorker.register('./sw.js?v='+offline.version)}catch(error){
  offlineRegistration=await navigator.serviceWorker.getRegistration();
  if(!currentWorker())throw error;
 }
 await waitActivation(offlineRegistration);
 return offlineRegistration;
}
async function updateOfflineStatus(){
 if(offlineBusy)return;
 const done=await localFileCount();
 if(offlineBusy)return;
 if(done===offline.files.length&&currentWorker()){offlineProgress.classList.add('hidden');offlineStatus('✓ Все '+done+' файлов сохранены. Можно играть без интернета.')}
 else if(done>0){offlineProgressState(done,offline.files.length)}
 else offlineStatus('Автономная загрузка не завершена.');
}
let initialOffline=registerOffline().then(()=>true).catch(()=>false);
initialOffline.then(async installed=>{if(installed)await updateOfflineStatus();else if(!offlineBusy){offlineProgress.classList.add('hidden');offlineStatus('Автономная загрузка не завершена. Нажми кнопку, чтобы повторить.')}});
const offlinePoll=setInterval(()=>{if(!offlineBusy)updateOfflineStatus()},800);
initialOffline.then(()=>clearInterval(offlinePoll));
async function downloadOffline(){
 if(offlineBusy)return;
 offlineBusy=true;offlineButton.disabled=true;
 const storage=navigator.storage;
 if(storage&&typeof storage.persist==='function'){try{storage.persist().catch(()=>{})}catch(e){}}
 let progressTimer=null;
 try{
  offlineStatus('Проверка новой версии…');
  let latest;
  try{latest=await offline.serverVersion()}catch(e){
   const saved=await localFileCount();
   if(saved===offline.files.length&&currentWorker()){offlineStatus('✓ Все файлы сохранены. Обновления проверим при подключении к интернету.');return}
   throw Error('No network connection');
  }
  if(latest!==offline.version){
   updatePhase='downloading';
   try{sessionStorage.setItem('balda-offline-reload',latest)}catch(e){}
   if(!/^\d{8}-\d{4}$/.test(latest))throw Error('Invalid version');
   const reg=await navigator.serviceWorker.register('./sw.js?v='+latest,{updateViaCache:'none'});
   const worker=reg.installing||reg.waiting;
   if(worker&&worker.state!=='activated')await new Promise((ok,fail)=>{
    const tick=()=>{
     if(worker.state==='activated'){clearInterval(timer);ok();return}
     if(worker.state==='redundant'){clearInterval(timer);fail(Error('Update failed'));return}
     if(worker.state==='installed'&&!document.hidden&&(!g||g.status!=='active')&&!blocked){
      updatePhase='installing';worker.postMessage({type:'APPLY_UPDATE'});
     }
    };
    const timer=setInterval(tick,500);worker.addEventListener('statechange',tick);tick();
   });
   offlineStatus('Найдена новая версия. Открываем её…');
   location.reload();return;
  }
  // If the initial install is still downloading, join it rather than
  // creating a second simultaneous download of the same 25 MB bundle.
  if(!currentWorker()){
   progressTimer=setInterval(async()=>offlineProgressState(await localFileCount(),offline.files.length),350);
   const installed=await initialOffline;
   if(!installed||!currentWorker())await registerOffline();
   clearInterval(progressTimer);progressTimer=null;
  }else{
   // Never replace a live bundle with a partially deployed release.
   const cache=await caches.open(offline.name);
   await offline.verify(cache);
  }
  if(await localFileCount()!==offline.files.length||!currentWorker())throw Error('Offline verification failed');
  offlineStatus('✓ Все '+offline.files.length+' файлов загружены и проверены. Можно играть без интернета.');
  offlineProgress.max=offline.files.length;offlineProgress.value=offline.files.length;
 }catch(e){updateFailure=true;updatePhase=navigator.onLine?'failed':'offline';const done=await localFileCount();offlineStatus(done===offline.files.length&&currentWorker()?'Не удалось обновить. Сохранённая версия готова к автономной работе.':'Не удалось завершить загрузку. Подключись к интернету и повтори.');console.warn('Offline download:',e)}
 finally{if(progressTimer)clearInterval(progressTimer);offlineBusy=false;offlineButton.disabled=false;offlineProgress.classList.add('hidden')}
}
offlineButton.onclick=downloadOffline;
try{const requested=sessionStorage.getItem('balda-offline-reload');if(requested===offline.version){sessionStorage.removeItem('balda-offline-reload');initialOffline.then(()=>{if(currentWorker())updateOfflineStatus();else downloadOffline()})}else if(requested){sessionStorage.removeItem('balda-offline-reload');offlineStatus('Обновление ещё не загрузилось. Нажми кнопку повторно.')}}catch(e){}

async function initializeGame(){
 await restoreStorage();loadSettings();g=store.active;$('sound').checked=store.sound!==false;
 if(g){E.restore(g);restoreDraft();save()}
 $('start').disabled=!WORDS.length;
 if(desktopFullscreen&&!isFullscreen())setFullscreenGate(true,fullscreenSupported()?'':'Этот браузер не поддерживает полноэкранный режим.');else syncFullscreen();
 view('play');
}
if(navigator.locks?.request){
 navigator.locks.request('balda-writer',{ifAvailable:true},lock=>{
  if(!lock){
   document.body.inert=true;alert('Балда уже открыта. Закройте другое окно и обновите страницу.');
   return;
  }
  void initializeGame();
  return new Promise(resolve=>{
   window.addEventListener('pagehide',()=>resolve(),{once:true});
   window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  });
 }).catch(e=>{console.error(e);document.body.textContent='Unable to start safely. Reload the app.'});
}else void initializeGame();

if(typeof ResizeObserver!=='undefined'){const sizeObserver=new ResizeObserver(()=>syncKeyboardSize());sizeObserver.observe(document.querySelector('#game .game-main'));const controlsObserver=new ResizeObserver(()=>{const h=$('game-controls').getBoundingClientRect().height;if(h>0)$('game').style.setProperty('--controls-height',Math.ceil(h)+'px')});controlsObserver.observe($('game-controls'))}
window.addEventListener('resize',()=>{if(g)applyLayout();syncKeyboardSize();for(const [c,chain] of [[$('board'),path],[$('replay-board'),replayGame?.moves[replayIndex-1]?.path||[]]]){c.querySelector('.trail')?.remove();if(c.getBoundingClientRect().width)drawTrail(c,chain)}});

window.addEventListener('orientationchange',()=>{requestAnimationFrame(syncKeyboardSize);setTimeout(syncKeyboardSize,250)});if(window.visualViewport){window.visualViewport.addEventListener('resize',syncKeyboardSize)}

// The module owns its update lifecycle and exposes only non-sensitive status.
let availableRelease=null,updateFailure=false,checkingRelease=false,updatePhase="unknown";
async function checkModuleUpdate(){
 if(checkingRelease)return;
 if(!navigator.onLine){updatePhase='offline';return}
 checkingRelease=true;updatePhase="checking";
 try{
  const latest=await offline.serverVersion();
  if(!/^\d{8}-\d{4}$/.test(latest))throw Error('Invalid release');
  availableRelease=latest===offline.version?null:latest;updateFailure=false;updatePhase=availableRelease?"waiting":"current";
  if(availableRelease&&(!g||g.status!=='active')&&!blocked&&!offlineBusy)await downloadOffline();
 }catch{updateFailure=true;updatePhase=navigator.onLine?"failed":"offline"}finally{checkingRelease=false}
}
window.marksModule={
 status:()=>({protocol:1,id:'balda',version:offline.version,
  state:blocked||updateFailure?'error':offlineBusy?'busy':!loaded?'unknown':'normal',
  phase:updatePhase,targetVersion:availableRelease,update:updateFailure?'failed':offlineBusy?'checking':availableRelease?'pending':currentWorker()?'current':'unknown',
  lastSync:null,safe:loaded&&!blocked&&!offlineBusy&&(!g||g.status!=='active'),settings:false}),
 command:type=>{if(type==='CHECK_UPDATES')return checkModuleUpdate();throw Error('Unsupported action')}
};
window.addEventListener('online',()=>void checkModuleUpdate());
window.addEventListener('focus',()=>void checkModuleUpdate());
setInterval(()=>{if(!document.hidden)void checkModuleUpdate()},60000);
setTimeout(()=>void checkModuleUpdate(),3000);
