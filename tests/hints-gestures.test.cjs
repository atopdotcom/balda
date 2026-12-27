// Test the actual gesture and hint functions in an isolated UI harness, in addition to browser integration tests.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),E=require('../docs/engine');
const opts={w:4,h:4,min:2,yo:true,diag:true,mode:'none',limit:0};
const newGame=()=>{const g=E.make(opts,'море',0,()=>0);E.start(g);return g};
let g=newGame();assert.deepEqual(g.hints,[0,0]);E.recordHint(g,0);E.recordHint(g,0);E.recordHint(g,1);assert.deepEqual(g.hints,[2,1]);assert.deepEqual(g.scores,[0,0]);
assert.equal(E.hintCount(JSON.parse(JSON.stringify(g)),0),2);g.hints=[true,false];E.recordHint(g,0);assert.deepEqual(g.hints,[2,0]);assert.deepEqual(newGame().hints,[0,0]);
const src=fs.readFileSync(require.resolve('../docs/app.js'),'utf8');
const c=vm.createContext({E,g:newGame(),pending:null,path:[],keys:false,submitCount:0,playable:()=>true,showKeys(v){c.keys=v},setMsg(){},renderPath(){},reset(){},update(){},$:()=>({onclick:()=>c.submitCount++})});
vm.runInContext(src.slice(src.indexOf('function released()'),src.indexOf('function reset()'))+src.slice(src.indexOf('function select(i)'),src.indexOf("boardEl.addEventListener('pointerdown'")).replace("const boardEl=$('board');let lastBoardPointer=-Infinity;",'')+src.slice(src.indexOf('function popCell()'),src.indexOf('function eraseLast()')),c);
function state(){return JSON.parse(vm.runInContext('JSON.stringify({pending,path,keys})',c))}
function fresh(){c.g=newGame();c.pending=null;c.path=[];c.keys=false}
function gesture(start,rest=[],cancel=false){const action=c.beginGesture(start);assert.equal(c.keys,false);for(const i of rest){action.moved=true;c.select(i);assert.equal(c.keys,false)}c.endGesture(action,cancel);return state()}
assert.deepEqual(gesture(1),{pending:{index:1,letter:''},path:[],keys:true});
fresh();assert.deepEqual(gesture(1,[5,4]),{pending:{index:1,letter:''},path:[1,5,4],keys:true});
fresh();assert.deepEqual(gesture(4,[5,1]),{pending:{index:1,letter:''},path:[4,5,1],keys:true});
fresh();assert.deepEqual(gesture(1,[5,4],true),{pending:null,path:[],keys:false});
fresh();assert.deepEqual(gesture(15),{pending:null,path:[],keys:false});
fresh();assert.deepEqual(gesture(1,[5,2]),{pending:{index:1,letter:''},path:[1,5],keys:true});
fresh();const tap=c.beginGesture(1);c.endGesture(tap,false,15);assert.deepEqual(state(),{pending:null,path:[],keys:false});
assert(!src.includes('gesture?.placing'));assert(!src.includes('hintUsed()'));
console.log('Hints: independent counters, legacy boolean migration, scoring, persistence, reset; gestures: tap, empty start/end, cancel, unavailable cell, second empty all passed.');
