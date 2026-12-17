import test from 'node:test';
import assert from 'node:assert/strict';
import {newRound,drawRound,repairRound,visibleNumbers,visibleRoundView,remaining} from '../js/core.js';
import {paintWheelLights} from '../js/wheel.js';
import {tvFeedback} from '../js/tv-control.js';
const start=()=>newRound({id:'round',operationId:'start',client:'host',now:1000});

test('cached views reuse indexes but never disclose the unrevealed number',()=>{
 let r=start();
 for(let i=1;i<=70;i++){
  r=drawRound(r,{operationId:'draw-'+i,client:'host',now:1000+i*5000,pick:()=>0});
  const rolling=visibleRoundView(r,r.issuedAt),settled=visibleRoundView(r,r.revealAt);
  assert.equal(rolling.count,i-1);assert.equal(settled.count,i);
  assert.equal(rolling.hasNumber(r.last),false);assert.equal(settled.hasNumber(r.last),true);
  assert.equal(visibleRoundView(r,r.issuedAt+100),rolling);
  assert.equal(visibleRoundView(r,r.revealAt+500),settled);
  for(let n=1;n<=70;n++)assert.equal(settled.hasNumber(n),settled.numbers.includes(n));
  assert.ok(Object.isFrozen(settled.numbers));
 }
});
test('repair, new round, distinct snapshots and clock reversal invalidate the correct view',()=>{
 const r=drawRound(start(),{operationId:'draw',client:'host',now:2000,pick:()=>0});
 const settled=visibleRoundView(r,6000);assert.equal(settled.current,1);
 assert.equal(visibleRoundView(r,3000).count,0);
 const repaired=repairRound(r,[70,2,19],{id:'fixed',operationId:'fix',client:'host',now:6000});
 assert.deepEqual(visibleNumbers(repaired,6000),[70,2,19]);assert.equal(visibleRoundView(repaired,6000).hasNumber(1),false);
 assert.equal(visibleRoundView(start(),6000).count,0);
 const sameIdDifferentSnapshot={...r,history:{1:42},last:42};
 assert.equal(visibleRoundView(sameIdDifferentSnapshot,6000).hasNumber(42),true);
 assert.equal(visibleRoundView(r,6000).hasNumber(42),false);
 const pool=remaining(repaired);pool.length=0;assert.equal(remaining(repaired).length,67);
 for(const invalid of [0,71,NaN,'1',null])assert.equal(settled.hasNumber(invalid),false);
});
test('warm animation-frame queries never scan history again',()=>{
 let reads=0;const history=new Proxy({1:7,2:17,3:70},{get(target,key){reads++;return target[key];},ownKeys(){throw Error('must not enumerate history');}});
 const r={...start(),history,count:3,last:70,revealAt:4000};
 visibleRoundView(r,3000);assert.equal(reads,3);
 for(let i=0;i<10000;i++){visibleRoundView(r,i%2?3000:5000).hasNumber(70);}
 assert.equal(reads,3);
});
test('wheel changes at most six cells and clears trails on same-index reveal',()=>{
 for(const size of [70,700]){
  let calls=0;const states=Array.from({length:size},()=>new Set());
  const cells=states.map(set=>({classList:{toggle(name,value){calls++;if(value)set.add(name);else set.delete(name);}}}));
  let previous=null;
  for(const [index,chasing] of [[0,true],[1,true],[size-1,true],[20,true],[20,false],[20,false],[null,false]]){
   calls=0;previous=paintWheelLights(cells,previous,index,chasing);assert.ok(calls<=12);
   states.forEach((state,i)=>{
    assert.equal(state.has('active'),i===index);
    assert.equal(state.has('trail'),chasing&&index!==null&&[1,2].includes((index-i+size)%size));
   });
  }
 }
});
test('50 TV acknowledgements use complete device keys and enforce freshness and command identity',()=>{
 const devices={},targets=[];
 for(let i=0;i<50;i++){const uid='u'+i;devices[uid]={sameTab:{kind:'exe',screenControl:true,screenVisible:false,screenCommandId:'close',seenAt:10000}};targets.push(uid+'/sameTab');}
 const request={id:'close',action:'tv-close',targets};
 assert.equal(tvFeedback(devices,10000,request).confirmed,50);
 devices.u1.sameTab.screenCommandId='old';devices.u2.sameTab.screenVisible=true;
 assert.equal(tvFeedback(devices,10001,request).confirmed,48);
 assert.equal(tvFeedback(devices,35000,request).confirmed,0);
});
