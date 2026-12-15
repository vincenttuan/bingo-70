import test from 'node:test';import assert from 'node:assert/strict';
import {tvFeedback,nativeScreenCommand} from '../js/tv-control.js';
test('only capable EXE pages forward fresh screen commands',()=>{
 const c={id:'close',action:'tv-close',issuedAt:10000},context={native:true,supported:true,now:10001};
 assert.deepEqual(nativeScreenCommand(c,context),{...c,type:'screens'});
 for(const patch of [{native:false},{supported:false},{now:20000},{now:7000}])assert.equal(nativeScreenCommand(c,{...context,...patch}),null);
 for(const patch of [{action:'execute'},{id:''},{issuedAt:NaN}])assert.equal(nativeScreenCommand({...c,...patch},context),null);
 assert.equal(nativeScreenCommand({...c,action:'tv-show'},context).action,'tv-show');
});
test('hidden EXE remains addressable even with stale heartbeat; browser and legacy are distinguished',()=>{
 const d={u:{visible:{kind:'exe',screenControl:true,screenVisible:true,seenAt:10000},hidden:{kind:'exe',screenControl:true,screenVisible:false,seenAt:10000},stale:{kind:'exe',screenControl:true,screenVisible:false,seenAt:0},legacy:{kind:'exe',seenAt:30000},browser:{kind:'browser',screenControl:true,seenAt:30000}}};
 const f=tvFeedback(d,30000);assert.equal(f.supported.length,3);assert.equal(f.visible,1);assert.equal(f.hidden,1);assert.equal(f.legacy,1);
});
test('screen confirmation requires target, latest command, desired visibility and fresh report',()=>{
 const request={id:'new',action:'tv-close',targets:['u/a','u/b']},d={u:{a:{kind:'exe',screenControl:true,screenVisible:false,screenCommandId:'new',seenAt:10000},b:{kind:'exe',screenControl:true,screenVisible:false,screenCommandId:'old',seenAt:10000}}};
 assert.equal(tvFeedback(d,10001,request).confirmed,1);
 d.u.b.screenCommandId='new';d.u.b.screenVisible=true;assert.equal(tvFeedback(d,10001,request).confirmed,1);
 d.u.b.screenVisible=false;assert.equal(tvFeedback(d,10001,request).confirmed,2);
 assert.equal(tvFeedback(d,40000,request).confirmed,0);
});
