import test from 'node:test';import assert from 'node:assert/strict';
import {newRound} from '../js/core.js';
import {grantActive,accessUpdate,onlineRequests,secondaryDraw,trackHost2Presence} from '../js/host2-core.js';
import {watchStageIdentity} from '../js/host2-identity.js';
const control={uid:'host',client:'main',issuedAt:1000};
const grant={expiresAt:50000,controllerUid:'host',controllerClient:'main',controllerIssuedAt:1000};
test('secondary grant expires and is bound to the exact primary controller session',()=>{
  assert.equal(grantActive(grant,control,49999),true);
  for(const [g,c,t] of [[null,control,2000],[grant,null,2000],[grant,control,50000],[grant,{...control,uid:'other'},2000],[grant,{...control,client:'other'},2000],[grant,{...control,issuedAt:1001},2000]])assert.equal(grantActive(g,c,t),false);
});
test('primary can approve, revoke, close all and remove stale grants during takeover',()=>{
  const args={uid:'phone',allow:true,control,client:'main',now:2000};
  const a=accessUpdate({grants:{old:{...grant,expiresAt:1}}},args);
  assert.deepEqual(Object.keys(a.grants),['phone']);assert.ok(grantActive(a.grants.phone,control,2001));
  assert.equal(accessUpdate(a,{...args,allow:false}).grants,undefined);
  assert.equal(accessUpdate(a,{...args,uid:null}).grants,undefined);
  assert.throws(()=>accessUpdate(a,{...args,client:'wrong'}),/主持權/);
});
test('secondary requests list only live devices and order newest first',()=>{
  const requests={a:{requestedAt:1},b:{requestedAt:2},old:{requestedAt:9}};
  assert.deepEqual(onlineRequests(requests,{a:{one:1,two:1},b:{one:1}}).map(([id])=>id),['b','a']);
  assert.deepEqual(onlineRequests(requests,{}),[]);
});
test('secondary draw rejects stale, offline, revoked, expired, busy and absent-TV states',()=>{
  const r=newRound({id:'r',operationId:'start',client:'main',now:1000});
  const args={expected:'start',grant,control,devices:{tv:{screen:{ready:true,version:'1.0.0',seenAt:2000}}},connected:true,uid:'phone',operationId:'draw',issuedAt:2000,now:2000,duration:3000};
  const next=secondaryDraw(r,args);assert.equal(next.count,1);assert.equal(next.client,'phone');assert.equal(next.revealAt,5000);
  for(const patch of [{expected:'old'},{connected:false},{grant:null},{control:{...control,client:'other'}},{now:12000},{devices:{}}])assert.equal(secondaryDraw(r,{...args,...patch}),undefined);
  assert.equal(secondaryDraw(next,{...args,expected:'draw'}),undefined);
});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('verified host can draw without a grant while keeping readiness and stale-operation checks',()=>{
 const r=newRound({id:'r',operationId:'start',client:'main',now:1000});
 const args={expected:'start',grant:null,control:null,devices:{tv:{screen:{ready:true,version:'1.0.0',seenAt:2000}}},connected:true,uid:'host',operationId:'draw',issuedAt:2000,now:2000,duration:3000,authorizedHost:true};
 assert.equal(secondaryDraw(r,args).client,'host');assert.equal(secondaryDraw(r,args).count,1);
 for(const patch of [{authorizedHost:false},{connected:false},{devices:{}},{expected:'old'},{now:12000}])assert.equal(secondaryDraw(r,{...args,...patch}),undefined);
});
test('sign-out invalidates a slower old-account claim check and pending checks lock access',async()=>{
 let user={uid:'host',email:'vincenttuan@gmail.com'},callback,resolveCheck;const states=[];
 const backend={user:()=>user,allowed:()=>new Promise(r=>resolveCheck=r),authChanged:fn=>{callback=fn;return()=>{};}};
 const stop=watchStageIdentity(backend,{pending:()=>states.push('pending'),ready:i=>states.push(i),error:e=>{throw e;}});
 callback();assert.deepEqual(states,['pending']);user=null;callback();await tick();resolveCheck(true);await tick();
 assert.deepEqual(states,['pending','pending',{uid:null,email:'',authorized:false}]);stop();
});
test('token refresh rechecks authorization and failed claims remain locked',async()=>{
 let callback,allow=true;const states=[],errors=[];
 const backend={user:()=>({uid:'host',email:'vincenttuan@gmail.com'}),allowed:async()=>{if(allow==='error')throw Error('network');return allow;},authChanged:fn=>{callback=fn;return()=>{};}};
 const stop=watchStageIdentity(backend,{pending:()=>states.push('pending'),ready:i=>states.push(i.authorized),error:e=>errors.push(e.message)});
 callback();await tick();allow=false;callback();await tick();allow='error';callback();await tick();
 assert.deepEqual(states,['pending',true,'pending',false,'pending']);assert.deepEqual(errors,['network']);stop();
});
function fixture(){
  const events=new EventTarget(),callbacks=new Set(),values=new Map(),calls=[];
  const backend={user:()=>({uid:'phone'}),connection:fn=>{callbacks.add(fn);return()=>callbacks.delete(fn);},disconnectRemove:async p=>{calls.push('register:'+p);},set:async(p,v)=>{calls.push('set:'+p);if(v===null)values.delete(p);else values.set(p,v);}};
  return {events,callbacks,values,calls,backend,connect:v=>{for(const fn of callbacks)fn(v);}};
}
test('presence registers disconnect cleanup before announcing and returns after page cache restore',async()=>{
  const f=fixture(),stop=trackHost2Presence(f.backend,'tab',f.events);
  f.connect(true);await tick();assert.equal(f.values.size,1);assert.ok(f.calls[0].startsWith('register:'));assert.ok(f.calls[1].startsWith('set:'));
  f.events.dispatchEvent(new Event('pagehide'));await tick();assert.equal(f.values.size,0);assert.equal(f.callbacks.size,0);
  f.events.dispatchEvent(new Event('pageshow'));f.connect(true);await tick();assert.equal(f.values.size,1);
  stop();await tick();assert.equal(f.values.size,0);
});
test('closing one secondary tab leaves another tab online',async()=>{
  const f=fixture(),other=new EventTarget();const a=trackHost2Presence(f.backend,'a',f.events),b=trackHost2Presence(f.backend,'b',other);
  f.connect(true);await tick();assert.equal(f.values.size,2);a();await tick();assert.equal(f.values.size,1);b();
});
test('closing while disconnect registration is pending cannot leave a ghost device',async()=>{
  const f=fixture();let resolve;f.backend.disconnectRemove=()=>new Promise(r=>resolve=r);
  const stop=trackHost2Presence(f.backend,'tab',f.events);f.connect(true);stop();resolve();await tick();assert.equal(f.values.size,0);
});
