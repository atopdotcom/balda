// Run after updating the release marker and before deploying docs/.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.join(__dirname,'../docs'),context={URL,Date,self:{location:{href:'https://example.test/balda/sw.js'}}};
vm.runInNewContext(fs.readFileSync(path.join(root,'offline.js'),'utf8'),context);
const {version,files}=context.self.BALDA_OFFLINE,hashes={};
for(const name of files){
 const file=name.split('?')[0]==='./'?'index.html':name.split('?')[0];
 hashes[name]=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
}
fs.writeFileSync(path.join(root,'bundle-hashes.json'),JSON.stringify({version,files:hashes},null,2)+'\n');
