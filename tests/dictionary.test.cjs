const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), assert=require('node:assert/strict');
const docs=path.join(__dirname,'../docs');
const context=vm.createContext({window:{},E:require('../docs/engine.js')});
for(const name of ['dictionary','adjectives','adverbs'])vm.runInContext(fs.readFileSync(path.join(docs,'dictionaries',name+'.js'),'utf8'),context);
const src=fs.readFileSync(path.join(docs,'app.js'),'utf8');
vm.runInContext("const WORDS=window.BALDA_WORDS,ADJECTIVES=window.BALDA_ADJECTIVES,ADVERBS=window.BALDA_ADVERBS;"+src.slice(src.indexOf('const dictionarySets='),src.indexOf('function updateDictionaryStatus')),context);
for(const [expr,expected] of [
 ['wordKnown("кошка",true)',true],
 ['wordKnown("красивый",true)',false],
 ['wordKnown("красивый",true,{adj:true})',true],
 ['wordKnown("красивая",true,{adj:true})',true],
 ['wordKnown("красивое",true,{adj:true})',true],
 ['wordKnown("красивые",true,{adj:true})',false],
 ['wordKnown("красивая",true)',false],
 ['wordKnown("кошки",true)',false],
 ['wordKnown("ножницы",true)',true],
 ['wordKnown("сутки",true)',true],
 ['wordKnown("брюки",true)',true],
 ['wordKnown("качели",true)',true],
 ['wordKnown("энергоресурсы",true)',false],
 ['wordKnown("окно",true)',true],
 ['wordKnown("красивый",true,{adv:true})',false],
 ['wordKnown("быстро",true)',false],
 ['wordKnown("быстро",true,{adv:true})',true],
 ['wordKnown("быстро",true,{adj:true})',false],
 ['wordKnown("красивый",true,{adj:true,adv:true})',true],
 ['wordKnown("быстро",true,{adj:true,adv:true})',true],
 ['E.make({w:4,h:4,mode:"none",adj:true,adv:false},"рыба").adj',true],
 ['allowedWords({}).length===window.BALDA_WORDS.length',true],
 ['allowedWords({adj:true,adv:true}).length>allowedWords({adj:true}).length',true]
])assert.equal(vm.runInContext(expr,context),expected,expr);
for(const arr of Object.values(context.window)){
 assert.equal(arr.length,new Set(arr).size);
 assert(arr.every(w=>/^[а-яё]{2,36}$/.test(w)));
}
console.log('Optional dictionary tests passed');
