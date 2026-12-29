// Read-only module update discovery. No editor or user storage is opened.
(function(){
 'use strict';
 const base=new URL('./',document.currentScript.src);
 const probes=globalThis.MarksUpdateProbes||(globalThis.MarksUpdateProbes=Object.create(null));
 const valid=v=>typeof v==='string'&&/^\d{8}-\d{4}$/.test(v);
 function release(worker){
  return new Promise(resolve=>{
   if(!worker)return resolve(null);
   const c=new MessageChannel(),t=setTimeout(()=>{c.port1.close();resolve(null)},1500);
   c.port1.onmessage=e=>{clearTimeout(t);c.port1.close();resolve(valid(e.data?.version)?e.data.version:null)};
   try{worker.postMessage({type:'GET_RELEASE'},[c.port2])}catch{clearTimeout(t);resolve(null)}
  });
 }
 function settled(worker,activated=false){
  return new Promise(resolve=>{
   if(!worker)return resolve(null);
   const done=()=>{if((activated?['activated','redundant']:['installed','activated','redundant']).includes(worker.state)){clearTimeout(t);worker.removeEventListener('statechange',done);resolve(worker.state)}};
   const t=setTimeout(()=>{worker.removeEventListener('statechange',done);resolve('timeout')},120000);
   worker.addEventListener('statechange',done);done();
  });
 }
 probes['balda']={async check(report){
  let s={protocol:1,id:'balda',version:null,targetVersion:null,phase:'checking',update:'checking',state:'unknown',safe:false,settings:false};
  const emit=(phase,update,extra={})=>{s={...s,phase,update,...extra};report(s)};
  emit('checking','checking');
  try{
   const reg=await navigator.serviceWorker?.getRegistration(base.href);
   const running=await release(reg?.active);
   const response=await fetch(new URL('bundle-hashes.json?check='+Date.now(),base),{cache:'no-store'});
   if(!response.ok)throw Error('Release unavailable');
   const target=(await response.json()).version;
   if(!valid(target))throw Error('Invalid release');
   s={...s,version:running,targetVersion:target};
   if(!running){emit('unknown','unknown');return}
   if(target===running){emit('current','current',{targetVersion:null});return}
   if(target<running){emit('unknown','unknown');return}
   if(!reg){emit('waiting','pending');return}
   emit('checking','checking');
   const found=()=>emit('downloading','checking');
   reg.addEventListener('updatefound',found);
   try{await reg.update()}finally{reg.removeEventListener('updatefound',found)}
   if(reg.installing){emit('downloading','checking');const state=await settled(reg.installing);if(state==='redundant')throw Error('Download failed');if(state==='timeout'){emit('waiting','pending');return}}
   if(reg.waiting){
    emit('verifying','checking');
    const waitingVersion=await release(reg.waiting);
    if(waitingVersion!==target){emit('waiting','pending');return}
    // The worker refuses activation while any module window is open.
    const worker=reg.waiting;
    const result=await new Promise(resolve=>{
     const c=new MessageChannel(),t=setTimeout(()=>{c.port1.close();resolve(false)},3000);
     c.port1.onmessage=e=>{clearTimeout(t);c.port1.close();resolve(e.data?.ok===true)};
     try{worker.postMessage({type:'APPLY_IF_UNUSED',lock:'balda-writer'},[c.port2])}catch{clearTimeout(t);resolve(false)}
    });
    if(result){emit('installing','checking');await settled(worker,true);const active=await release(reg.active);if(active===target){emit('current','current',{version:active,targetVersion:null});return}}
    emit('waiting','pending');return;
   }
   const active=await release(reg.active);
   if(active===target)emit('current','current',{version:active,targetVersion:null});
   else emit('waiting','pending');
  }catch{emit(navigator.onLine?'failed':'offline',navigator.onLine?'failed':'unknown')}
 }};
})();
