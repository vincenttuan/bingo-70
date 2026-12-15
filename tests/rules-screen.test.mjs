import test from 'node:test';
import assert from 'node:assert/strict';
import {rulesVisible,rulesUpdate,rulesFeedback} from '../js/rules-screen.js';
import {canDraw,newRound} from '../js/core.js';
import {secondaryDraw} from '../js/host2-core.js';
const round=newRound({id:'round',operationId:'op',client:'host',now:1000});
const devices={tv:{a:{ready:true,version:'1.0.0',seenAt:2000}}};
const args={expected:'none',visible:true,round,connected:true,authorized:true,devices,uid:'host',id:'show',issuedAt:2000,now:2000};
test('rules are tied to the current progress and a new round automatically dismisses them',()=>{
 const screen=rulesUpdate(null,args);assert.equal(rulesVisible(screen,round),true);
 assert.equal(rulesVisible(screen,{...round,operationId:'reset'}),false);
 assert.equal(rulesVisible({...screen,visible:false},round),false);
 assert.equal(rulesVisible(rulesUpdate(null,{...args,round:null}),null),true);
});
test('show rules rejects rolling, offline, unauthorized, stale and absent-TV requests',()=>{
 for(const patch of [{round:{...round,revealAt:5000}},{connected:false},{authorized:false},{now:12000},{now:-1000},{devices:{}},{expected:'stale'}])assert.equal(rulesUpdate(null,{...args,...patch}),undefined);
});
test('explicit show and hide avoid double-toggle and stale-tab overwrites',()=>{
 const shown=rulesUpdate(null,args);
 assert.equal(rulesUpdate(shown,{...args,expected:'show',id:'repeat'}),undefined);
 assert.equal(rulesUpdate(shown,{...args,visible:false,id:'hide'}),undefined);
 const hidden=rulesUpdate(shown,{...args,expected:'show',visible:false,id:'hide',devices:{}});
 assert.equal(hidden.visible,false);assert.equal(hidden.previousId,'show');
 assert.equal(rulesUpdate(hidden,{...args,expected:'show',visible:false}),undefined);
});
test('rules lock primary and stage draws until explicitly closed',()=>{
 const screen=rulesUpdate(null,args),drawArgs={round,connected:true,controlling:true,devices,now:2000,screen};
 assert.equal(canDraw(drawArgs),false);
 assert.equal(canDraw({...drawArgs,screen:{...screen,visible:false}}),false);
 assert.equal(canDraw({...drawArgs,screen:{...screen,visible:false},devices:{tv:{a:{...devices.tv.a,rulesId:screen.id,rulesVisible:false}}}}),true);
 assert.equal(secondaryDraw(round,{expected:'op',authorizedHost:true,connected:true,uid:'host',operationId:'draw',issuedAt:2000,now:2000,duration:3000,devices,screen}),undefined);
});
test('TV feedback counts only online displays acknowledging this exact screen state',()=>{
 const screen=rulesUpdate(null,args),d={tv:{...devices.tv,b:{...devices.tv.a,rulesId:'show',rulesVisible:true},c:{...devices.tv.a,rulesId:'old',rulesVisible:true},stale:{...devices.tv.a,seenAt:-40000,rulesId:'show',rulesVisible:true}}};
 assert.deepEqual(rulesFeedback(screen,round,d,2000),{visible:true,total:3,confirmed:1});
 assert.deepEqual(rulesFeedback({...screen,id:'hide',visible:false},round,d,2000),{visible:false,total:3,confirmed:0});
});
