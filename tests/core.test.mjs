import test from 'node:test';import assert from 'node:assert/strict';
import {newRound,drawRound,repairRound,remaining,visibleNumbers,isHostClaims,canDraw,randomIndex} from '../js/core.js';
const initial=()=>newRound({id:'round-a',operationId:'reset',client:'client-a',now:10000});
test('70 draws contain every number exactly once, then stop',()=>{let r=initial();for(let i=1;i<=70;i++){r=drawRound(r,{operationId:'draw-'+i,client:'client-a',now:10000+i*5000,pick:n=>Math.floor(n/2)});assert.equal(r.count,i);}assert.equal(new Set(Object.values(r.history)).size,70);assert.deepEqual([...Object.values(r.history)].sort((a,b)=>a-b),Array.from({length:70},(_,i)=>i+1));assert.equal(remaining(r).length,0);assert.throws(()=>drawRound(r,{operationId:'extra',client:'c',now:999999}),/全部/);});
test('animation hides result from count and history until reveal',()=>{const r=drawRound(initial(),{operationId:'d',client:'c',now:11000,pick:()=>0});assert.deepEqual(visibleNumbers(r,13999),[]);assert.deepEqual(visibleNumbers(r,14000),[1]);assert.throws(()=>drawRound(r,{operationId:'e',client:'c',now:12000}),/等待/);});
test('retry of same operation does not consume another number',()=>{const r=drawRound(initial(),{operationId:'d',client:'c',now:11000,pick:()=>0});assert.equal(drawRound(r,{operationId:'d',client:'c',now:15000}),r);});
test('only two verified Google accounts pass host identity check',()=>{for(const email of ['vincenttuan@gmail.com','gideonwarriors.publisher@gmail.com'])assert.equal(isHostClaims({email,email_verified:true,firebase:{sign_in_provider:'google.com'}}),true);for(const claims of [{email:'other@gmail.com',email_verified:true,firebase:{sign_in_provider:'google.com'}},{email:'vincenttuan@gmail.com',email_verified:false,firebase:{sign_in_provider:'google.com'}},{email:'vincenttuan@gmail.com',email_verified:true,firebase:{sign_in_provider:'password'}}])assert.equal(isHostClaims(claims),false);});
test('draw needs connection, controller and current ready display',()=>{const context={round:initial(),connected:true,controlling:true,devices:{u:{c:{ready:true,version:'1.0.0',seenAt:12000}}},now:15000};assert.equal(canDraw(context),true);for(const change of [{connected:false},{controlling:false},{devices:{}},{now:50000}])assert.equal(canDraw({...context,...change}),false);});
test('new round clears all prior numbers',()=>{const r=newRound({id:'next',operationId:'reset2',client:'c',now:20000});assert.equal(remaining(r).length,70);assert.deepEqual(visibleNumbers(r,20000),[]);});
test('unbiased random sampler rejects high-tail values',()=>{let calls=0;const api={getRandomValues:a=>{a[0]=calls++===0?4294967295:5;}};assert.equal(randomIndex(70,api),5);assert.equal(calls,2);});

test('repair restores selection immediately, keeps order, and excludes recovered numbers from draws',()=>{
 const numbers=[70,3,18],r=repairRound(initial(),numbers,{id:'repair',operationId:'fix',client:'c',now:20000});
 assert.deepEqual(visibleNumbers(r,20000),numbers);assert.equal(r.last,18);assert.equal(r.repairFrom,'reset');
 assert.ok(numbers.every(n=>!remaining(r).includes(n)));const next=drawRound(r,{operationId:'draw',client:'c',now:21000,pick:()=>0});assert.equal(next.last,1);assert.deepEqual(visibleNumbers(next,25000),[70,3,18,1]);
});
test('repair supports missing round, all 70, clearing, and retry',()=>{
 const opts={id:'fix',operationId:'op',client:'c',now:100000},all=Array.from({length:70},(_,i)=>i+1),r=repairRound(null,all,opts);
 assert.equal(r.count,70);assert.equal(r.repairFrom,'none');assert.equal(remaining(r).length,0);assert.equal(repairRound(r,all,opts),r);
 const empty=repairRound(r,[],{...opts,id:'empty',operationId:'empty'});assert.equal(empty.count,0);assert.equal(empty.last,0);assert.deepEqual(visibleNumbers(empty,100000),[]);
});
test('repair rejects duplicate, invalid, and active draw data',()=>{
 const opts={id:'fix',operationId:'op',client:'c',now:100000};for(const invalid of [[1,1],[0],[71],[1.5],['2'],null,Array(71).fill(1)])assert.throws(()=>repairRound(initial(),invalid,opts));
 const rolling=drawRound(initial(),{operationId:'draw',client:'c',now:10000});assert.throws(()=>repairRound(rolling,[1],{...opts,now:11000}),/等待/);
 assert.throws(()=>repairRound(initial(),[1],{...opts,id:'round-a'}),/版本/);
});
