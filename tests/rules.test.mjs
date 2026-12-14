import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {ref,set,get,runTransaction,onValue} from 'firebase/database';
import {readFile} from 'node:fs/promises';
import {newRound,drawRound,repairRound} from '../js/core.js';
const env=await initializeTestEnvironment({projectId:'demo-bingo-70',database:{host:'127.0.0.1',port:9010,rules:await readFile(new URL('../firebase/database.rules.json',import.meta.url),'utf8')}});
let passed=0;const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
const claims=email=>({email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
const host=env.authenticatedContext('host',claims('vincenttuan@gmail.com')).database();
const publisher=env.authenticatedContext('publisher',claims('gideonwarriors.publisher@gmail.com')).database();
const stranger=env.authenticatedContext('stranger',claims('other@gmail.com')).database();
const unverified=env.authenticatedContext('unverified',{...claims('vincenttuan@gmail.com'),email_verified:false}).database();
const password=env.authenticatedContext('password',{...claims('vincenttuan@gmail.com'),firebase:{sign_in_provider:'password'}}).database();
const display=env.authenticatedContext('tv',{firebase:{sign_in_provider:'anonymous'}}).database();
const guest=env.unauthenticatedContext().database();
const control=(uid,email,client)=>({uid,email,client,issuedAt:Date.now()});
const seed=async(path,data)=>env.withSecurityRulesDisabled(async c=>set(ref(c.database(),path),data));
try{
 await env.clearDatabase();
 await check('authorized Google host can claim control',()=>assertSucceeds(set(ref(host,'control'),control('host','vincenttuan@gmail.com','a'))));
 await check('other Google account cannot claim',()=>assertFails(set(ref(stranger,'control'),control('stranger','other@gmail.com','evil'))));
 await check('unverified and password identities cannot claim',async()=>{await assertFails(set(ref(unverified,'control'),control('unverified','vincenttuan@gmail.com','x')));await assertFails(set(ref(password,'control'),control('password','vincenttuan@gmail.com','x')));});
 let r=newRound({id:'r1',operationId:'reset1',client:'a',now:Date.now()});
 await check('host can start clean round',()=>assertSucceeds(set(ref(host,'round'),r)));
 await check('display reads round but cannot write it',async()=>{await assertSucceeds(get(ref(display,'round')));await assertFails(set(ref(display,'round'),r));await assertFails(get(ref(guest,'round')));});
 await check('display cannot read host control or device directory',async()=>{await assertFails(get(ref(display,'control')));await assertFails(get(ref(display,'devices')));});
 r=drawRound(r,{operationId:'d1',client:'a',now:Date.now(),pick:()=>0});
 await check('first draw accepted',()=>assertSucceeds(set(ref(host,'round'),r)));
 await check('rapid second draw rejected by server',async()=>{const next={...r,count:2,last:2,history:{1:1,2:2},operationId:'rapid'};await assertFails(set(ref(host,'round'),next));});
 await seed('round',{...r,revealAt:Date.now()-1});
 r={...r,revealAt:Date.now()-1};
 const next=drawRound(r,{operationId:'d2',client:'a',now:Date.now(),pick:()=>0});
 await check('duplicate result rejected',()=>assertFails(set(ref(host,'round'),{...next,last:1,history:{1:1,2:1}})));
 await check('history edits, deletions, unknown fields and gaps rejected',async()=>{await assertFails(set(ref(host,'round'),{...next,history:{1:70,2:2}}));await assertFails(set(ref(host,'round'),{...next,history:{2:2}}));await assertFails(set(ref(host,'round'),{...next,secret:'x'}));await assertFails(set(ref(host,'round'),{...next,history:{1:1,2:2,3:3}}));});
 await check('stale queued operation rejected',()=>assertFails(set(ref(host,'round'),{...next,issuedAt:Date.now()-20000,revealAt:Date.now()-17000})));
 await check('concurrent transactions accept exactly one next draw',async()=>{
  const expected=r.count,second=env.authenticatedContext('host',claims('vincenttuan@gmail.com')).database(),stops=[];
  for(const db of [host,second])await new Promise(resolve=>{stops.push(onValue(ref(db,'round'),s=>{if(s.val()?.revealAt<=Date.now())resolve();}));});
  const attempts=await Promise.allSettled([host,second].map((db,i)=>runTransaction(ref(db,'round'),cur=>{if(!cur||cur.count!==expected)return;return drawRound(cur,{operationId:'race'+i,client:'a',now:Date.now(),pick:()=>0});},{applyLocally:false})));
  stops.forEach(fn=>fn());
  if(attempts.filter(a=>a.status==='fulfilled'&&a.value.committed).length!==1)throw Error('Expected one commit: '+JSON.stringify(attempts));
 });
 await check('publisher can take over without clearing round',async()=>{await assertSucceeds(set(ref(publisher,'control'),control('publisher','gideonwarriors.publisher@gmail.com','b')));await assertFails(set(ref(host,'round'),newRound({id:'old-host-reset',operationId:'bad',client:'a',now:Date.now()})));});
 await check('previous tab of same host cannot use stale client ID',()=>assertFails(set(ref(publisher,'round'),newRound({id:'bad-client',operationId:'bad',client:'a',now:Date.now()}))));
 await check('new controller can reset and clear history',()=>assertSucceeds(set(ref(publisher,'round'),newRound({id:'r2',operationId:'reset2',client:'b',now:Date.now()}))));
 await check('display can report only own readiness',async()=>{const d={seenAt:Date.now(),ready:true,version:'1.0.0',roundId:'r2',count:0,audio:true,kind:'browser'};await assertSucceeds(set(ref(display,'devices/tv/screen1'),d));await assertFails(set(ref(display,'devices/other/screen1'),d));await assertFails(set(ref(display,'devices/tv/screen1'),{...d,extra:'x'}));await assertSucceeds(set(ref(display,'devices/tv/screen1'),null));});
 await check('controller settings validated and display writes rejected',async()=>{const s={duration:3000,sound:true,volume:65,client:'b',issuedAt:Date.now()};await assertSucceeds(set(ref(publisher,'settings'),s));await assertFails(set(ref(publisher,'settings'),{...s,volume:999}));await assertFails(set(ref(display,'settings'),s));});
 await check('commands require controller, whitelist and fresh time',async()=>{const c={id:'cmd1',client:'b',action:'test',issuedAt:Date.now()};await assertSucceeds(set(ref(publisher,'command'),c));await assertFails(set(ref(publisher,'command'),{...c,action:'execute'}));await assertFails(set(ref(publisher,'command'),{...c,issuedAt:Date.now()-60000}));await assertFails(set(ref(stranger,'command'),c));});

 let repaired,repairId=0;
 const repairCandidate=(base,numbers)=>repairRound(base,numbers,{id:'repair-'+(++repairId),operationId:'repair-op-'+repairId,client:'b',now:Date.now()});
 await check('controller can recover chosen numbers immediately',async()=>{
  const base=(await get(ref(publisher,'round'))).val();repaired=repairCandidate(base,[70,4,18]);
  await assertSucceeds(set(ref(publisher,'round'),repaired));const read=(await get(ref(display,'round'))).val();if(read.count!==3||read.last!==18||read.revealAt!==read.issuedAt)throw Error('Wrong repair state');
 });
 await check('recovery rejects anonymous, unauthorized, unverified, password and former controllers',async()=>{
  const next=repairCandidate(repaired,[70,4,18,20]);
  for(const db of [display,guest,stranger,unverified,password,host])await assertFails(set(ref(db,'round'),next));
  await assertFails(set(ref(publisher,'round'),{...next,client:'old-tab'}));
 });
 await check('recovery validates duplicates, range, gaps, last, count and source revision',async()=>{
  const next=repairCandidate(repaired,[1,2,3]);
  for(const patch of [
   {history:{1:1,2:1,3:3}},{history:{1:18,2:4,3:18},last:18},
   {history:{1:0,2:2,3:3}},{history:{1:71,2:2,3:3}},{history:{1:1.5,2:2,3:3}},
   {history:{1:1,3:3}},{history:{1:1,2:2,3:3,4:4}},{last:4},{count:2},{count:3.5},
   {repairFrom:'stale'},{id:repaired.id},{issuedAt:Date.now()-20000,revealAt:Date.now()-20000},
   {secret:'x'}, {history:{1:1,2:2,3:3,evil:5}}
  ])await assertFails(set(ref(publisher,'round'),{...next,...patch}));
 });
 await check('recovery cannot overwrite an active draw',async()=>{
  const candidate=repairCandidate(repaired,[9]);await seed('round',{...repaired,revealAt:Date.now()+5000});await assertFails(set(ref(publisher,'round'),candidate));await seed('round',repaired);
 });
 await check('normal drawing after recovery excludes restored numbers and protects history',async()=>{
  const next=drawRound(repaired,{operationId:'after-repair',client:'b',now:Date.now(),pick:()=>0});
  await assertSucceeds(set(ref(publisher,'round'),next));if(next.last!==1)throw Error('Restored numbers not excluded');
  repaired={...next,revealAt:Date.now()-1};await seed('round',repaired);
  const next2=drawRound(repaired,{operationId:'tamper',client:'b',now:Date.now(),pick:()=>0});await assertFails(set(ref(publisher,'round'),{...next2,history:{...next2.history,1:60}}));
 });
 await check('competing recovery writes allow only one source revision',async()=>{
  const attempts=await Promise.allSettled([set(ref(publisher,'round'),repairCandidate(repaired,[6,7])),set(ref(publisher,'round'),repairCandidate(repaired,[8,9]))]);
  if(attempts.filter(x=>x.status==='fulfilled').length!==1)throw Error('Expected one repair commit');repaired=(await get(ref(publisher,'round'))).val();
 });
 await check('all 70 numbers and clearing can be recovered',async()=>{
  repaired=repairCandidate(repaired,Array.from({length:70},(_,i)=>i+1));await assertSucceeds(set(ref(publisher,'round'),repaired));
  repaired=repairCandidate(repaired,[]);await assertSucceeds(set(ref(publisher,'round'),repaired));
  if((await get(ref(display,'round/history'))).exists())throw Error('History not cleared');
 });
 await check('vincent host can restore a missing cloud round after takeover',async()=>{
  await assertSucceeds(set(ref(host,'control'),control('host','vincenttuan@gmail.com','a')));await seed('round',null);
  const recovered=repairRound(null,[11,22,33],{id:'missing-restored',operationId:'missing-op',client:'a',now:Date.now()});await assertSucceeds(set(ref(host,'round'),recovered));
 });
 console.log(`${passed} Firebase rules integration checks passed.`);
}finally{await env.cleanup();}
