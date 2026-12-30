// Optional isolated Chromium smoke test. Set BALDA_CHROMIUM to the browser executable.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const http=require('node:http'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'../docs'),fixtureRoot=path.resolve(__dirname,'../../test-fixtures');
const chrome=process.env.BALDA_CHROMIUM;
if(!chrome){console.error('Set BALDA_CHROMIUM to a Chromium executable.');process.exit(2)}
fs.mkdirSync(fixtureRoot,{recursive:true});
const profile=fs.mkdtempSync(path.join(fixtureRoot,'balda-browser-'));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.gz':'application/octet-stream'};
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}
 fs.readFile(file,(err,data)=>{if(err){res.writeHead(404).end();return}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(data)});
});
let browser,ws;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port+'/';
 let diagnostics='';
 browser=spawn(chrome,['--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
 browser.stderr.on('data',b=>{diagnostics=(diagnostics+b.toString()).slice(-1500)});
 browser.on('error',e=>{diagnostics+=e.message});
 let port;
 for(let i=0;i<100;i++){try{port=+fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];break}catch{}await sleep(100)}
 if(!port)throw Error('Chromium did not start: '+diagnostics+' exit='+browser.exitCode);
 const target=await (await fetch('http://127.0.0.1:'+port+'/json/new?'+encodeURIComponent(base),{method:'PUT'})).json();
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 let serial=0;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 for(let i=0;i<150;i++){if(await evaluate("typeof ready!=='undefined' && ready"))break;await sleep(100)}
 assert.equal(await evaluate("typeof ready!=='undefined' && ready"),true,'app initialized');
 const result=await evaluate(`(()=>{
  const sample=E.make({w:4,h:4,players:['Марк','Ира'],mode:'none',limit:0,yo:false,diag:false,min:3,rated:true},'море',100,()=>0);
  E.resign(sample,200);store.history=[sample];store.profiles=['Марк','Ира'];setProfiles();
  const choices=[...$('p1-choice').options].map(o=>o.textContent);
  $('p1-choice').value='Марк';$('p1-choice').dispatchEvent(new Event('change'));
  const selected=$('p1').value, rating=playerRating('марк').rating;
  g=E.make({w:4,h:4,players:['Марк','Ира'],mode:'none',limit:0,yo:false,diag:false,min:3},'море',300,()=>0);
  g.waiting=false;g.used.push('ром');pending={index:1,letter:'Р'};path=[1,5,4];
  const before=JSON.stringify([g.board,g.scores,g.turn,g.moves]);
  $('submit').onclick();
  const shown=!$('duplicate-notice').classList.contains('hidden')&&$('duplicate-word').textContent==='РОМ';
  document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}));
  const cleared=$('duplicate-notice').classList.contains('hidden')&&!pending&&!path.length;
  return {choices,selected,rating,shown,cleared,unchanged:before===JSON.stringify([g.board,g.scores,g.turn,g.moves])};
 })()`);
 assert.ok(result.choices.some(s=>s.includes('Марк')&&s.includes('Эло')));
 assert.equal(result.selected,'Марк');assert.equal(result.rating,1184);
 assert.equal(result.shown,true);assert.equal(result.cleared,true);assert.equal(result.unchanged,true);
 // Exercise the actual pointerup followed by the browser-generated click.
 const cells=await evaluate(`(()=>{
  swallowDuplicateClick=false;
  g=E.make({w:4,h:4,players:['Марк','Ира'],mode:'none',limit:0,yo:false,diag:false,min:3},'море',300,()=>0);
  g.waiting=false;g.used.push('ром');pending={index:1,letter:'Р'};path=[];
  setFullscreenGate(false);view('play');renderGame();
  const first=$('board').querySelector('[data-i="1"]');first.scrollIntoView({block:'center'});
  return [1,5,4].map(i=>{const r=$('board').querySelector('[data-i="'+i+'"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}});
 })()`);
 const mouse=(type,point,buttons=0)=>send('Input.dispatchMouseEvent',{type,...point,button:buttons||type!=='mouseMoved'?'left':'none',buttons,clickCount:type==='mouseMoved'?0:1});
 await mouse('mousePressed',cells[0],1);
 await mouse('mouseMoved',cells[1],1);
 await mouse('mouseMoved',cells[2],1);
 await mouse('mouseReleased',cells[2]);
 await sleep(250);
 const warningState=await evaluate(`({shown:!$('duplicate-notice').classList.contains('hidden'),word:$('duplicate-word').textContent})`);
 assert.equal(warningState.shown&&warningState.word==='РОМ',true,'warning survives the completing gesture');
 await mouse('mousePressed',cells[2],1);await mouse('mouseReleased',cells[2]);
 assert.equal(await evaluate(`$('duplicate-notice').classList.contains('hidden')&&!pending&&!path.length`),true,'next tap dismisses without starting a new move');
 ws.send(JSON.stringify({id:999999,method:'Browser.close'}));
 await sleep(1500);
 console.log('Browser smoke passed: player picker, Elo, duplicate notice and reset.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
 if(ws)ws.close();if(browser&&browser.exitCode===null){browser.kill();await sleep(1000)}
 server.close();
 const resolved=path.resolve(profile);
 if(path.dirname(resolved)===fixtureRoot&&path.basename(resolved).startsWith('balda-browser-')){
  try{fs.rmSync(resolved,{recursive:true,force:true,maxRetries:8,retryDelay:300})}
  catch(e){console.warn('Temporary browser profile could not be removed: '+resolved)}
 }
});
