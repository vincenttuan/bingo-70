import test from 'node:test';import assert from 'node:assert/strict';import {wheelPosition} from '../js/wheel.js';
test('all 70 targets settle on the correct cell at every supported duration',()=>{
 for(const duration of [2000,3000,5000])for(let last=1;last<=70;last++){
  const round={count:1,last,issuedAt:1000,revealAt:1000+duration};
  for(let t=1000;t<round.revealAt;t+=17){const pos=wheelPosition(round,t);assert.ok(Number.isInteger(pos)&&pos>=0&&pos<70);}
  assert.equal(wheelPosition(round,round.revealAt),last-1);assert.equal(wheelPosition(round,round.revealAt+10000),last-1);
  assert.equal(wheelPosition(round,round.revealAt-1),(last+68)%70);
 }
});
test('late join uses the same path and reset clears the pointer',()=>{const round={count:2,last:70,issuedAt:1000,revealAt:6000};assert.equal(wheelPosition({...round},5200),wheelPosition(round,5200));assert.equal(wheelPosition(null,1000),null);assert.equal(wheelPosition({count:0},1000),null);});
