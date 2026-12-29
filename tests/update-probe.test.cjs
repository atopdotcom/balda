const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {MessageChannel}=require('node:worker_threads');
const source=fs.readFileSync(path.join(__dirname,'../docs/update-probe.js'),'utf8');
const old='20261228-1136',next='20261229-1421';
function setup({running=old,target=next,allow=true,online=true}={}){
 const messages=[];
 const worker=(version,state='activated')=>({state,addEventListener(){},removeEventListener(){},postMessage(msg,ports){
  if(msg.type==='GET_RELEASE')ports[0].postMessage({version});
  if(msg.type==='APPLY_IF_UNUSED'){if(allow){reg.active=this;this.state='activated';reg.waiting=null}ports[0].postMessage({ok:allow})}
  ports[0].close();
 }});
 const reg={active:running?worker(running):null,waiting:null,installing:null,addEventListener(){},removeEventListener(){},async update(){this.waiting=worker(target,'installed')}};
 const sandbox={URL,MessageChannel,setTimeout,clearTimeout,document:{currentScript:{src:'https://example.test/module/update-probe.js'}},
  navigator:{onLine:online,serviceWorker:{getRegistration:async()=>reg}},
  fetch:async()=>({ok:true,json:async()=>({version:target})})};
 vm.runInNewContext(source,sandbox);
 const probe=Object.values(sandbox.MarksUpdateProbes)[0];
 return {messages,reg,check:async()=>{await probe.check(s=>messages.push({...s}));return messages.at(-1)}};
}
test('checks current and uninstalled modules without opening an editor',async()=>{
 let x=setup({target:old});assert.equal((await x.check()).phase,'current');
 x=setup({running:null});const s=await x.check();assert.equal(s.version,null);assert.equal(s.targetVersion,next);assert.equal(s.phase,'unknown');
});
test('stages and verifies an unused module before reporting current',async()=>{
 const x=setup(),s=await x.check();assert.equal(s.version,next);assert.equal(s.targetVersion,null);
 assert.ok(x.messages.some(v=>v.phase==='verifying'));assert.ok(x.messages.some(v=>v.phase==='installing'));
});
test('defers when activation is unsafe and rejects invalid versions',async()=>{
 let x=setup({allow:false});let s=await x.check();assert.equal(s.phase,'waiting');assert.equal(s.version,old);assert.equal(s.targetVersion,next);
 x=setup({target:'invalid'});assert.equal((await x.check()).phase,'failed');
});
