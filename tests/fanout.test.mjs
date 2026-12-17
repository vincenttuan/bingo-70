import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {ref,set,get,onValue} from 'firebase/database';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {newRound,drawRound} from '../js/core.js';
const env=await initializeTestEnvironment({projectId:'demo-bingo-70',database:{host:'127.0.0.1',port:9010,rules:await readFile(new URL('../firebase/database.rules.json',import.meta.url),'utf8')}});
const claims=email=>({email,email_verified:true,firebase:{sign_in_provider:'google.com'}});
const host=env.authenticatedContext('host',claims('vincenttuan@gmail.com')).database();
const stage=env.authenticatedContext('stage',claims('gideonwarriors.publisher@gmail.com')).database();
const stops=[];let timer;
const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('50-client synchronization timed out')),25000);});
const seed=(path,value)=>env.withSecurityRulesDisabled(c=>set(ref(c.database(),path),value));
try{
 await env.clearDatabase();const now=Date.now();
 await seed('control',{uid:'host',email:'vincenttuan@gmail.com',client:'main',issuedAt:now});
 const initial=newRound({id:'load',operationId:'start',client:'main',now:now-1000});await seed('round',initial);
 const ready=[],updated=[],results=[];let sentAt;
 for(let i=0;i<50;i++){
  const db=env.authenticatedContext('tv-'+i,{firebase:{sign_in_provider:'anonymous'}}).database();
  let readyResolve,updateResolve,rejectReady,rejectUpdate;
  ready.push(new Promise((resolve,reject)=>{readyResolve=resolve;rejectReady=reject;}));
  updated.push(new Promise((resolve,reject)=>{updateResolve=resolve;rejectUpdate=reject;}));
  stops.push(onValue(ref(db,'round'),snapshot=>{
   const r=snapshot.val();if(r?.count===0)readyResolve();
   if(r?.count===1){results[i]={operationId:r.operationId,last:r.last,history:r.history,latencyMs:performance.now()-sentAt};updateResolve();}
  },e=>{rejectReady(e);rejectUpdate(e);}));
 }
 await Promise.race([Promise.all(ready),timeout]);sentAt=performance.now();
 const a=drawRound(initial,{operationId:'host-draw',client:'main',now:Date.now(),pick:()=>0});
 const b=drawRound(initial,{operationId:'stage-draw',client:'stage',now:Date.now(),pick:()=>1});
 const race=await Promise.allSettled([set(ref(host,'round'),a),set(ref(stage,'round'),b)]);
 assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
 await Promise.race([Promise.all(updated),timeout]);
 const actual=(await get(ref(host,'round'))).val();
 for(const result of results){assert.equal(result.operationId,actual.operationId);assert.equal(result.last,actual.last);assert.deepEqual(result.history,actual.history);}
 const reader=env.authenticatedContext('read-only-tv',{firebase:{sign_in_provider:'anonymous'}}).database();
 await assertFails(set(ref(reader,'round'),actual));
 console.log(JSON.stringify({clients:50,allReceived:true,competingWriters:2,successfulDraws:1,maxLocalEmulatorLatencyMs:Math.round(Math.max(...results.map(r=>r.latencyMs)))}));
}finally{clearTimeout(timer);stops.forEach(stop=>stop());await env.cleanup();}
