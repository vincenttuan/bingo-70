import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {ref,set,get,runTransaction,onValue,serverTimestamp} from 'firebase/database';
import {readFile} from 'node:fs/promises';
import {newRound,drawRound,repairRound} from '../js/core.js';
import {archiveRecord} from '../js/round-archive.js';
const env=await initializeTestEnvironment({projectId:'demo-bingo-70',database:{host:'127.0.0.1',port:9010,rules:await readFile(new URL('../firebase/database.rules.json',import.meta.url),'utf8')}});
const phone=env.authenticatedContext('phone',{firebase:{sign_in_provider:'anonymous'}}).database();
const phone2=env.authenticatedContext('phone2',{firebase:{sign_in_provider:'anonymous'}}).database();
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
 await check('new controller can archive then reset and clear history',async()=>{const current=(await get(ref(publisher,'round'))).val();await assertSucceeds(set(ref(publisher,'roundArchives/'+current.id),archiveRecord(current,serverTimestamp(),'publisher')));await assertSucceeds(set(ref(publisher,'round'),newRound({id:'r2',operationId:'reset2',client:'b',now:Date.now()})));});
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

 await check('secondary may register only its own request and per-tab presence',async()=>{
  const request={name:'台上手機',requestedAt:serverTimestamp()};
  await assertSucceeds(set(ref(phone,'host2Requests/phone'),request));
  await assertFails(set(ref(phone,'host2Requests/phone2'),request));
  await assertFails(set(ref(guest,'host2Requests/phone'),request));
  await assertFails(set(ref(stranger,'host2Requests/stranger'),request));
  await assertFails(set(ref(phone,'host2Requests/phone'),{...request,requestedAt:1}));
  await assertFails(set(ref(phone,'host2Requests/phone'),{...request,name:'x'.repeat(31)}));
  await assertFails(set(ref(phone,'host2Requests/phone'),{...request,approved:true}));
  await assertSucceeds(set(ref(phone,'host2Presence/phone/tab1'),1));
  await assertSucceeds(set(ref(phone,'host2Presence/phone/tab2'),1));
  await assertFails(set(ref(phone,'host2Presence/phone2/tab'),1));
  await assertFails(set(ref(phone,'host2Presence/phone/tab1'),2));
  await assertSucceeds(set(ref(phone,'host2Presence/phone/tab1'),null));
 });
 let mainControl=(await get(ref(host,'control'))).val();
 const grantFor=()=>({expiresAt:Date.now()+60000,controllerUid:mainControl.uid,controllerClient:mainControl.client,controllerIssuedAt:mainControl.issuedAt});
 const accessFor=(grants)=>({client:mainControl.client,issuedAt:Date.now(),...(grants?{grants}:{})});
 const base=()=>newRound({id:'secondary-round',operationId:'secondary-start',client:'a',now:Date.now()-1000});
 const phoneDraw=(r)=>drawRound(r,{operationId:crypto.randomUUID(),client:'phone',now:Date.now(),duration:3000,pick:()=>0});
 await seed('round',base());
 await check('unapproved secondary cannot draw, self-approve or read host directories',async()=>{
  await assertFails(set(ref(phone,'round'),phoneDraw(base())));
  await assertFails(set(ref(phone,'host2Access'),accessFor({phone:grantFor()})));
  await assertFails(set(ref(phone,'host2Access/grants/phone'),grantFor()));
  await assertFails(get(ref(phone,'host2Requests')));await assertFails(get(ref(phone,'host2Presence')));await assertFails(get(ref(phone,'control')));await assertFails(get(ref(phone,'devices')));
  await assertSucceeds(get(ref(phone,'host2Requests/phone')));await assertSucceeds(get(ref(phone,'host2Access/grants/phone')));
 });
 await check('only current primary session can approve bounded grants for existing requests',async()=>{
  const a=accessFor({phone:grantFor()});
  await assertFails(set(ref(publisher,'host2Access'),a));
  await assertFails(set(ref(host,'host2Access'),{...a,client:'old-tab'}));
  for(const patch of [{expiresAt:Date.now()-1},{expiresAt:Date.now()+43201000},{controllerClient:'old-tab'},{controllerUid:'other'},{controllerIssuedAt:0},{extra:true}])await assertFails(set(ref(host,'host2Access'),accessFor({phone:{...grantFor(),...patch}})));
  await assertFails(set(ref(host,'host2Access'),accessFor({unrequested:grantFor()})));
  await assertSucceeds(set(ref(host,'host2Access'),a));
  await assertSucceeds(get(ref(phone,'control')));await assertSucceeds(get(ref(phone,'devices')));
  await assertFails(get(ref(phone2,'host2Access/grants/phone')));await assertFails(get(ref(phone,'host2Access')));
 });
 await check('approved secondary can append one number using primary animation duration',async()=>{
  const r=(await get(ref(phone,'round'))).val();
  await assertFails(set(ref(phone,'round'),{...phoneDraw(r),client:'a'}));
  await assertFails(set(ref(phone,'round'),drawRound(r,{operationId:'wrong-duration',client:'phone',now:Date.now(),duration:5000,pick:()=>0})));
  await assertSucceeds(set(ref(phone,'round'),phoneDraw(r)));
  const current=(await get(ref(phone,'round'))).val();if(current.count!==1)throw Error('Expected one number');
  await assertFails(set(ref(phone,'round'),{...current,count:2,last:2,history:{1:1,2:2},operationId:'rapid-secondary'}));
 });
 await check('secondary cannot reset, repair, delete, alter history or operate host controls',async()=>{
  const r={...(await get(ref(phone,'round'))).val(),revealAt:Date.now()-1};await seed('round',r);
  await assertFails(set(ref(phone,'round'),newRound({id:'bad-reset',operationId:'reset',client:'phone',now:Date.now()})));
  await assertFails(set(ref(phone,'round'),repairRound(r,[8],{id:'bad-repair',operationId:'repair',client:'phone',now:Date.now()})));
  await assertFails(set(ref(phone,'round'),null));
  const draw=phoneDraw(r);await assertFails(set(ref(phone,'round'),{...draw,history:{1:70,2:2}}));await assertFails(set(ref(phone,'round'),{...draw,last:1,history:{1:1,2:1}}));
  await assertFails(set(ref(phone,'settings'),{duration:3000,sound:true,volume:65,client:'phone',issuedAt:Date.now()}));
  await assertFails(set(ref(phone,'command'),{id:'bad-cmd',action:'black',client:'phone',issuedAt:Date.now()}));
  await assertFails(set(ref(phone,'control'),control('phone','vincenttuan@gmail.com','phone')));
 });
 await check('primary and secondary concurrent draws commit only one next number',async()=>{
  const r={...(await get(ref(phone,'round'))).val(),revealAt:Date.now()-1};await seed('round',r);
  const result=await Promise.allSettled([set(ref(host,'round'),drawRound(r,{operationId:'primary-race',client:'a',now:Date.now(),pick:()=>0})),set(ref(phone,'round'),phoneDraw(r))]);
  if(result.filter(x=>x.status==='fulfilled').length!==1)throw Error('Expected exactly one winner');
 });
 await check('revocation immediately blocks secondary even with cached draw data',async()=>{
  const r={...(await get(ref(phone,'round'))).val(),revealAt:Date.now()-1};await seed('round',r);
  await assertSucceeds(set(ref(host,'host2Access'),accessFor(null)));
  await assertFails(set(ref(phone,'round'),phoneDraw(r)));await assertFails(get(ref(phone,'devices')));
  await assertSucceeds(set(ref(host,'host2Access'),accessFor({phone:grantFor()})));
  await seed('host2Access/grants/phone/expiresAt',Date.now()-1);await assertFails(set(ref(phone,'round'),phoneDraw(r)));
 });
 await check('expired queued draws and another anonymous device cannot use an approval',async()=>{
  await assertSucceeds(set(ref(host,'host2Access'),accessFor({phone:grantFor()})));
  const r=(await get(ref(phone,'round'))).val(),draw=phoneDraw(r);
  await assertFails(set(ref(phone2,'round'),{...draw,client:'phone2'}));
  await assertFails(set(ref(phone,'round'),{...draw,issuedAt:Date.now()-20000,revealAt:Date.now()-17000}));
 });
 await check('primary takeover invalidates old approvals until new controller re-approves',async()=>{
  await assertSucceeds(set(ref(publisher,'control'),control('publisher','gideonwarriors.publisher@gmail.com','publisher-new')));
  const r=(await get(ref(phone,'round'))).val();await assertFails(set(ref(phone,'round'),phoneDraw(r)));
  mainControl=(await get(ref(publisher,'control'))).val();await assertFails(set(ref(host,'host2Access'),accessFor(null)));
  await assertSucceeds(set(ref(publisher,'host2Access'),accessFor({phone:grantFor()})));
  await assertSucceeds(set(ref(phone,'round'),phoneDraw(r)));
 });

 await check('both verified Google accounts can draw directly without a grant or changing controller',async()=>{
  await seed('host2Access',null);const before=(await get(ref(publisher,'control'))).val();
  for(const [db,uid] of [[host,'host'],[publisher,'publisher']]){
   const r=base();await seed('round',r);
   await assertSucceeds(set(ref(db,'round'),drawRound(r,{operationId:'direct-'+uid,client:uid,now:Date.now(),duration:3000,pick:()=>0})));
   await assertSucceeds(get(ref(db,'devices')));
  }
  if(JSON.stringify((await get(ref(publisher,'control'))).val())!==JSON.stringify(before))throw Error('Direct draw changed main controller');
 });
 await check('direct draw rejects strangers, non-Google claims, unverified email and anonymous callers',async()=>{
  const r=base();await seed('round',r);
  for(const [db,uid] of [[stranger,'stranger'],[unverified,'unverified'],[password,'password'],[phone,'phone'],[guest,'guest']])await assertFails(set(ref(db,'round'),drawRound(r,{operationId:'bad-'+uid,client:uid,now:Date.now(),duration:3000,pick:()=>0})));
 });
 await check('direct host path cannot reset, repair, alter history, change duration or use another client',async()=>{
  const r=base();await seed('round',r);
  const direct=drawRound(r,{operationId:'direct-shape',client:'host',now:Date.now(),duration:3000,pick:()=>0});
  await assertFails(set(ref(host,'round'),{...direct,client:'publisher'}));
  await assertFails(set(ref(host,'round'),{...direct,revealAt:direct.issuedAt+5000}));
  await assertFails(set(ref(host,'round'),newRound({id:'direct-reset',operationId:'bad-reset',client:'host',now:Date.now()})));
  await assertFails(set(ref(host,'round'),repairRound(r,[8],{id:'direct-repair',operationId:'bad-repair',client:'host',now:Date.now()})));
  await assertFails(set(ref(host,'round'),null));
  await assertFails(set(ref(host,'settings'),{duration:3000,sound:true,volume:65,client:'host',issuedAt:Date.now()}));
  await assertFails(set(ref(host,'command'),{id:'direct-command',action:'black',client:'host',issuedAt:Date.now()}));
  await assertSucceeds(set(ref(host,'round'),direct));await seed('round',{...direct,revealAt:Date.now()-1});
  const next=drawRound({...direct,revealAt:Date.now()-1},{operationId:'direct-next',client:'host',now:Date.now(),duration:3000,pick:()=>0});
  await assertFails(set(ref(host,'round'),{...next,history:{1:70,2:2}}));
 });
 await check('main host and direct Google stage host racing still append only one number',async()=>{
  const r=base();await seed('round',r);
  const results=await Promise.allSettled([set(ref(publisher,'round'),drawRound(r,{operationId:'main-direct-race',client:'publisher-new',now:Date.now(),duration:3000,pick:()=>0})),set(ref(host,'round'),drawRound(r,{operationId:'stage-direct-race',client:'host',now:Date.now(),duration:3000,pick:()=>0}))]);
  if(results.filter(r=>r.status==='fulfilled').length!==1)throw Error('Expected one direct draw winner');
 });

 let rulesSequence=0;
 const screenState=async(visible,uid)=>({id:'screen-'+(++rulesSequence),previousId:(await get(ref(publisher,'rulesScreen/id'))).val()||'none',visible,roundOperation:(await get(ref(publisher,'round/operationId'))).val()||'none',uid,issuedAt:Date.now()});
 await check('both trusted Google hosts can show and close rules without taking control',async()=>{
  await seed('round',base());await seed('rulesScreen',null);
  for(const [db,uid] of [[host,'host'],[publisher,'publisher']]){await assertSucceeds(set(ref(db,'rulesScreen'),await screenState(true,uid)));await assertSucceeds(set(ref(db,'rulesScreen'),await screenState(false,uid)));}
 });
 await check('only currently approved anonymous stage hosts can control rules',async()=>{
  await assertSucceeds(set(ref(publisher,'host2Access'),accessFor({phone:grantFor()})));
  await assertSucceeds(set(ref(phone,'rulesScreen'),await screenState(true,'phone')));
  for(const [db,uid] of [[phone2,'phone2'],[display,'tv'],[guest,'guest'],[stranger,'stranger'],[unverified,'unverified'],[password,'password']])await assertFails(set(ref(db,'rulesScreen'),await screenState(false,uid)));
  await assertSucceeds(set(ref(phone,'rulesScreen'),await screenState(false,'phone')));
  await assertSucceeds(set(ref(publisher,'host2Access'),accessFor(null)));
  await assertFails(set(ref(phone,'rulesScreen'),await screenState(true,'phone')));
  await assertSucceeds(set(ref(publisher,'host2Access'),accessFor({phone:grantFor()})));
  await seed('host2Access/grants/phone/expiresAt',Date.now()-1);await assertFails(set(ref(phone,'rulesScreen'),await screenState(true,'phone')));
  await assertSucceeds(set(ref(publisher,'host2Access'),accessFor({phone:grantFor()})));
  await seed('control/issuedAt',Date.now()+1);await assertFails(set(ref(phone,'rulesScreen'),await screenState(true,'phone')));
  mainControl=(await get(ref(publisher,'control'))).val();await assertSucceeds(set(ref(publisher,'host2Access'),accessFor({phone:grantFor()})));
 });
 await check('rules validate state shape, identity, fresh time and compare-and-set revision',async()=>{
  const c=await screenState(true,'host');
  for(const patch of [{uid:'publisher'},{visible:'yes'},{roundOperation:'old'},{previousId:'old'},{issuedAt:Date.now()-20000},{extra:'x'}])await assertFails(set(ref(host,'rulesScreen'),{...c,...patch}));
  await assertFails(set(ref(host,'rulesScreen'),null));await assertFails(set(ref(host,'rulesScreen'),{id:'partial'}));
  await assertSucceeds(set(ref(host,'rulesScreen'),c));await assertFails(set(ref(host,'rulesScreen'),c));
 });
 await check('rules screen blocks every draw path but closing preserves the original game progress',async()=>{
  const r=(await get(ref(host,'round'))).val();
  for(const [db,client] of [[host,'host'],[publisher,'publisher-new'],[phone,'phone']])await assertFails(set(ref(db,'round'),drawRound(r,{operationId:'blocked-'+client,client,now:Date.now(),duration:3000,pick:()=>0})));
  await assertSucceeds(set(ref(phone,'rulesScreen'),await screenState(false,'phone')));
  if(JSON.stringify((await get(ref(host,'round'))).val())!==JSON.stringify(r))throw Error('Rules changed game progress');
  await assertSucceeds(set(ref(host,'round'),drawRound(r,{operationId:'after-hide',client:'host',now:Date.now(),duration:3000,pick:()=>0})));
  await assertFails(set(ref(host,'rulesScreen'),await screenState(true,'host')));
 });
 await check('concurrent show and draw accept exactly one and reject a stale screen close',async()=>{
  for(let i=0;i<3;i++){
   await seed('round',base());await seed('rulesScreen',null);const r=base();await seed('round',r);
   const show=await screenState(true,'host'),draw=drawRound(r,{operationId:'screen-race-'+i,client:'publisher-new',now:Date.now(),duration:3000,pick:()=>0});
   const results=await Promise.allSettled([set(ref(host,'rulesScreen'),show),set(ref(publisher,'round'),draw)]);
   if(results.filter(x=>x.status==='fulfilled').length!==1)throw Error('Show/draw race accepted both or neither');
  }
  await seed('round',base());await seed('rulesScreen',null);
  await assertSucceeds(set(ref(host,'rulesScreen'),await screenState(true,'host')));
  const stale=await screenState(false,'host');await assertSucceeds(set(ref(publisher,'rulesScreen'),await screenState(false,'publisher')));
  await assertSucceeds(set(ref(publisher,'rulesScreen'),await screenState(true,'publisher')));await assertFails(set(ref(host,'rulesScreen'),stale));
 });
 await check('new round dismisses old rules and permits drawing; rules can be shown before the first round',async()=>{
  const current=(await get(ref(publisher,'round'))).val();await assertSucceeds(set(ref(publisher,'roundArchives/'+current.id),archiveRecord(current,serverTimestamp(),'publisher')));
  const reset=newRound({id:'new-rules-round',operationId:'new-rules-op',client:'publisher-new',now:Date.now()});
  await assertSucceeds(set(ref(publisher,'round'),reset));await assertSucceeds(set(ref(host,'round'),drawRound(reset,{operationId:'new-rules-draw',client:'host',now:Date.now(),duration:3000,pick:()=>0})));
  await seed('round',null);await assertSucceeds(set(ref(host,'rulesScreen'),await screenState(true,'host')));
  await assertSucceeds(set(ref(publisher,'round'),reset));
 });
 await check('display acknowledgements validate types and stay scoped to their own device',async()=>{
  const d={seenAt:Date.now(),ready:true,version:'1.0.0',roundId:'r',count:0,audio:true,kind:'browser',rulesId:'screen-1',rulesVisible:true};
  await assertSucceeds(set(ref(display,'devices/tv/screen1'),d));
  await assertFails(set(ref(display,'devices/tv/screen1'),{...d,rulesVisible:'yes'}));await assertFails(set(ref(display,'devices/tv/screen1'),{...d,rulesId:1}));
  await assertFails(set(ref(display,'devices/other/screen1'),d));
 });

 await check('remote screen commands require the current main controller, never a stage grant',async()=>{
  await seed('round',base());
  for(const action of ['tv-close','tv-show']){
   const c={id:'remote-'+action,action,client:'publisher-new',issuedAt:Date.now()};
   await assertSucceeds(set(ref(publisher,'command'),c));
   for(const [db,client] of [[host,'host'],[phone,'phone'],[stranger,'stranger'],[display,'tv'],[guest,'guest']])await assertFails(set(ref(db,'command'),{...c,client}));
   await assertFails(set(ref(publisher,'command'),{...c,issuedAt:Date.now()-20000}));
  }
 });
 await check('closing during a draw is rejected while restore remains available',async()=>{
  await seed('round',{...base(),revealAt:Date.now()+5000});
  const c={id:'rolling-remote',action:'tv-close',client:'publisher-new',issuedAt:Date.now()};
  await assertFails(set(ref(publisher,'command'),c));await assertSucceeds(set(ref(publisher,'command'),{...c,action:'tv-show'}));
 });
 await check('EXE capabilities and visibility acknowledgements are typed and device-scoped',async()=>{
  const d={seenAt:Date.now(),ready:false,version:'1.0.0',roundId:'r',count:0,audio:false,kind:'exe',screenControl:true,screenVisible:false,screenCommandId:'close-1'};
  await assertSucceeds(set(ref(display,'devices/tv/native'),d));
  for(const patch of [{screenControl:'yes'},{screenVisible:1},{screenCommandId:3}])await assertFails(set(ref(display,'devices/tv/native'),{...d,...patch}));
  await assertFails(set(ref(display,'devices/other/native'),d));
 });
 console.log(`${passed} Firebase rules integration checks passed.`);
}finally{await env.cleanup();}
