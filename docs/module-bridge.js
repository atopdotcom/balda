// Versioned, same-origin status and command interface. Never transmit user data.
(function(){
 'use strict';
 if(window.parent===window)return;
 let parentWindow;
 try{
  parentWindow=window.parent;
  if(parentWindow.location.origin!==location.origin||!parentWindow.location.pathname.startsWith('/marks-apps/'))return;
 }catch{return}
 window.addEventListener('message',async e=>{
  if(e.origin!==location.origin||e.source!==parentWindow||e.data?.protocol!==1)return;
  const {type,request}=e.data;
  if(!Number.isSafeInteger(request)||!['STATUS','SETTINGS','CHECK_UPDATES'].includes(type))return;
  let result;
  try{
   const module=window.marksModule;
   if(!module)throw Error('Not ready');
   if(type==='STATUS')result=await module.status();
   else{await module.command(type);result={ok:true}}
  }catch{result={error:'Module unavailable'} }
  parentWindow.postMessage({protocol:1,type:'RESPONSE',request,result},location.origin);
 });
})();
