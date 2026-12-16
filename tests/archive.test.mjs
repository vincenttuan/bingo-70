import test from 'node:test';
import assert from 'node:assert/strict';
import {newRound,drawRound} from '../js/core.js';
import {archiveRecord,resetWithArchive,archiveRows,dateBounds,archiveCsv} from '../js/round-archive.js';
const round=()=>drawRound(newRound({id:'r',operationId:'start',client:'host',now:1000}),{operationId:'draw',client:'host',now:2000,pick:()=>0});
test('reset saves exact current round before replacing it',async()=>{
 const current=round(),events=[];
 const backend={user:()=>({uid:'u'}),timestamp:()=>123,async set(path,value){events.push(['save',path,value]);},async transact(path,fn){events.push(['reset']);return fn(current);}};
 const next=await resetWithArchive(backend,current,()=>({id:'next'}));
 assert.equal(next.id,'next');assert.deepEqual(events[0],['save','roundArchives/r',archiveRecord(current,123,'u')]);assert.equal(events[1][0],'reset');
});
test('failed archive cannot reset; concurrent draw cannot be lost',async()=>{
 const current=round();let called=false;
 const backend={user:()=>({uid:'u'}),timestamp:()=>1,set:async()=>{throw Error('offline');},transact:async()=>{called=true;}};
 await assert.rejects(resetWithArchive(backend,current,()=>({})),/offline/);assert.equal(called,false);
 backend.set=async()=>{};backend.transact=async(path,fn)=>fn({...current,operationId:'newer',count:2});
 assert.equal(await resetWithArchive(backend,current,()=>{throw Error('must not reset');}),undefined);
});
test('first start needs no archive and retries use the same archive key',async()=>{
 let saves=0;const current=round(),records={};const b={user:()=>({uid:'u'}),timestamp:()=>1,set:async(p,v)=>{saves++;records[p]=v;},transact:async(p,f)=>f(current)};
 await resetWithArchive(b,null,()=>({}));assert.equal(saves,0);
 await resetWithArchive(b,current,()=>({}));await resetWithArchive(b,current,()=>({}));assert.equal(Object.keys(records).length,1);
});
test('query replaces pending archive with live progress and filters Taipei dates',()=>{
 const current={...round(),startedAt:Date.parse('2026-12-24T00:00:00+08:00')},old={...current,id:'old',startedAt:current.startedAt-1};
 const rows=archiveRows({r:archiveRecord(current,1,'u'),old:archiveRecord(old,1,'u')},current,dateBounds('2026-12-24','2026-12-24'));
 assert.equal(rows.length,1);assert.equal(rows[0].status,'目前場次');assert.throws(()=>dateBounds('2026-12-25','2026-12-24'));
});
test('CSV uses BOM, CRLF, numeric draw order, quotation and formula protection',()=>{
 const r={...round(),id:'=SUM(1,2)"',history:{10:10,2:2,1:1}};
 const csv=archiveCsv([{round:r,status:'已保存',savedAt:1000}]);
 assert.ok(csv.startsWith('\uFEFF'));assert.ok(csv.endsWith('\r\n'));assert.ok(csv.includes("'=SUM(1,2)\"\""));assert.ok(csv.includes('1 → 2 → 10'));
});
