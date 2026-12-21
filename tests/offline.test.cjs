const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'../docs'),source=fs.readFileSync(path.join(root,'offline.js'),'utf8');
class MemoryCache{
 constructor(){this.map=new Map()}
 async match(key){return this.map.get(String(key))}
 async put(key,response){this.map.set(String(key),response)}
}
const progress=[];
let failFile=null,fetches=0,latest='20261221-1311';
const sandbox={URL,Date,location:{href:'https://example.test/balda/sw.js?v=20261221-1311'},fetch:async raw=>{
 const url=new URL(raw);fetches++;
 if(url.searchParams.has('_offline_check'))return{ok:true,text:async()=>'<meta name="balda-version" content="'+latest+'">'};
 if(failFile&&url.pathname.endsWith(failFile))throw Error('Network disconnected');
 return {ok:true,body:url.pathname+url.searchParams.get('v')};
}};
vm.createContext(sandbox);vm.runInContext(source,sandbox);
const o=sandbox.BALDA_OFFLINE;
(async()=>{
 assert.equal(o.files.length,80);
 for(const file of o.files){const f=file.split('?')[0];if(f!=='./')assert(fs.existsSync(path.join(root,f)),file)}
 assert(fs.readFileSync(path.join(root,'index.html'),'utf8').includes('content="'+o.version+'"'));
 assert.equal(await o.serverVersion(),o.version);
 const active=new MemoryCache(),stage=new MemoryCache();
 await o.download(active,{onProgress:(n,total)=>progress.push([n,total])});
 assert.equal(await o.count(active),80);assert.equal(progress.at(-1)[0],80);
 const downloaded=fetches;await o.download(active);assert.equal(fetches,downloaded,'Existing complete copy should not be downloaded during install');
 failFile='27.json.gz';await assert.rejects(o.download(stage,{fresh:true}));assert.equal(await o.count(active),80,'Failed staged download damaged active copy');
 failFile=null;await o.download(stage,{fresh:true});
 assert.equal(await o.count(stage),80);
 await o.copyBundle(stage,active);assert.equal(await o.count(active),80);
 latest='20261219-1500';assert.notEqual(await o.serverVersion(),o.version);
 console.log('All 80 paths verified; download progress, full refresh, interrupted staging, and version detection passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
