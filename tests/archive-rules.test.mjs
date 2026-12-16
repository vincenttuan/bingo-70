import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {ref,set,get,serverTimestamp,query,orderByChild,limitToLast} from 'firebase/database';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {newRound,drawRound,repairRound} from '../js/core.js';
import {archiveRecord} from '../js/round-archive.js';
const env=await initializeTestEnvironment({projectId:'demo-bingo-70',database:{host:'127.0.0.1',port:9010,rules:await readFile(new URL('../firebase/database.rules.json',import.meta.url),'utf8')}});
const claims=email=>({email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
const host=env.authenticatedContext('host',claims('vincenttuan@gmail.com')).database();
const publisher=env.authenticatedContext('publisher',claims('gideonwarriors.publisher@gmail.com')).database();
const denied=[env.unauthenticatedContext(),env.authenticatedContext('phone',{firebase:{sign_in_provider:'anonymous'}}),env.authenticatedContext('stranger',claims('other@gmail.com')),env.authenticatedContext('unverified',{...claims('vincenttuan@gmail.com'),email_verified:false}),env.authenticatedContext('password',{...claims('vincenttuan@gmail.com'),firebase:{sign_in_provider:'password'}})].map(c=>c.database());
const seed=(path,data)=>env.withSecurityRulesDisabled(c=>set(ref(c.database(),path),data));
let passed=0;async function check(name,fn){await fn();console.log('PASS '+name);passed++;}
try{
 await env.clearDatabase();const now=Date.now();
 await seed('control',{uid:'host',email:'vincenttuan@gmail.com',client:'main',issuedAt:now});
 let r=drawRound(newRound({id:'first',operationId:'s',client:'main',now:now-6000}),{operationId:'d',client:'main',now:now-5000,pick:()=>0});
 await seed('round',r);
 const next=()=>newRound({id:'second',operationId:'s2',client:'main',now:Date.now()});
 const record=uid=>archiveRecord(r,serverTimestamp(),uid);
 await check('unarchived reset is rejected even for primary host',()=>assertFails(set(ref(host,'round'),next())));
 await check('both trusted accounts save exact live snapshot without taking control',async()=>{
  await assertSucceeds(set(ref(host,'roundArchives/first'),record('host')));
  await assertSucceeds(set(ref(publisher,'roundArchives/first'),record('publisher')));
 });
 await check('only two verified Google identities can read history and query it',async()=>{
  for(const db of [host,publisher])await assertSucceeds(get(query(ref(db,'roundArchives'),orderByChild('round/startedAt'),limitToLast(51))));
  for(const db of denied){await assertFails(get(ref(db,'roundArchives')));await assertFails(get(ref(db,'roundArchives/first')));await assertFails(set(ref(db,'roundArchives/first'),record('phone')));}
 });
 await check('forged, partial, injected and deleted snapshots are rejected',async()=>{
  const valid=record('host');
  for(const bad of [null,{...valid,savedBy:'publisher'},{...valid,savedAt:1},{...valid,extra:true},{...valid,round:{...r,history:{1:70}}},{...valid,round:{...r,history:null}},{...valid,round:{...r,count:0}},{...valid,round:{...r,extra:true}}])await assertFails(set(ref(host,'roundArchives/first'),bad));
  await assertFails(set(ref(host,'roundArchives/fake'),valid));
 });
 await check('concurrent newer draw invalidates saved snapshot until re-saved',async()=>{
  r=drawRound(r,{operationId:'d2',client:'main',now:Date.now(),pick:()=>0});await assertSucceeds(set(ref(host,'round'),r));
  await assertFails(set(ref(host,'round'),next()));
  await assertSucceeds(set(ref(host,'roundArchives/first'),record('host')));
  await assertSucceeds(set(ref(host,'round'),next()));
  assert.equal((await get(ref(host,'roundArchives/first/round/count'))).val(),2);
 });
 await check('saved past rounds cannot be changed, removed, or reused',async()=>{
  await assertFails(set(ref(host,'roundArchives/first'),record('host')));
  await assertFails(set(ref(publisher,'roundArchives/first'),null));
  await assertFails(set(ref(host,'roundArchives/first/round/history/1'),70));
  await assertFails(set(ref(host,'roundArchives'),null));
  const current=(await get(ref(host,'round'))).val();
  await assertFails(set(ref(host,'round'),repairRound(current,[7],{id:'first',operationId:'revive-old',client:'main',now:Date.now()}))); 
 });
 console.log(`${passed} archive security checks passed.`);
}finally{await env.cleanup();}
