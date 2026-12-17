import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {visibleRoundView} from '../js/core.js';
import {paintWheelLights} from '../js/wheel.js';
const clients=50,frames=1800;
const rounds=Array.from({length:clients},(_,i)=>({id:'client-'+i,operationId:'draw-60',count:60,last:60,revealAt:1000,
 history:Object.fromEntries(Array.from({length:60},(_,j)=>[j+1,j+1]))}));
// Exact hot-path logic before v1.0.23. This benchmark measures computation,
// not browser paint time, network latency, or real-device frame rate.
function legacyView(round,now){
 const max=round.count-(now<round.revealAt?1:0);
 const numbers=Object.entries(round.history||{}).filter(([i])=>+i<=max).sort((a,b)=>+a[0]-+b[0]).map(([,n])=>n);
 const key=JSON.stringify([round.id,numbers,false]);return numbers.length+key.length;
}
let sink=0;
function median(fn){
 fn();const times=[];
 for(let run=0;run<5;run++){const start=performance.now();fn();times.push(performance.now()-start);}
 return +times.sort((a,b)=>a-b)[2].toFixed(2);
}
const legacyMs=median(()=>{for(let f=0;f<frames;f++)for(const r of rounds)sink+=legacyView(r,2000);});
const indexedMs=median(()=>{for(let f=0;f<frames;f++)for(const r of rounds){const v=visibleRoundView(r,2000);sink+=v.count+Number(v.hasNumber(60));}});
let oldWrites=0,newWrites=0;
const cells=Array.from({length:70},()=>({classList:{toggle(){newWrites++;}}}));let previous=null;
for(let i=0;i<1000;i++){
 oldWrites+=70*2;
 previous=paintWheelLights(cells,previous,i%70,true);
}
assert.ok(newWrites<=12000);
console.log(JSON.stringify({clients,framesPerClient:frames,viewQueries:clients*frames,medianOfRuns:5,
 legacyFramePreparationMs:legacyMs,indexedFramePreparationMs:indexedMs,
 computationSpeedup:+(legacyMs/indexedMs).toFixed(1),wheelTransitions:1000,
 legacyClassToggleCalls:oldWrites,indexedClassToggleCalls:newWrites,sink},null,2));
