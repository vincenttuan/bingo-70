export const LIMIT=70;
const snapshots=new WeakMap();
const emptyNumbers=Object.freeze([]);
const emptyView=Object.freeze({numbers:emptyNumbers,count:0,current:undefined,hasNumber:()=>false});

// Firebase snapshots are immutable. Cache by object identity, not a global
// operation ID: distinct/repaired snapshots must never share stale numbers.
export function roundIndex(round){
  if(!round)return null;
  const cached=snapshots.get(round);
  if(cached&&cached.history===round.history&&cached.operationId===round.operationId&&cached.count===round.count)return cached;
  const positions=new Uint8Array(LIMIT+1),ordered=[];
  for(let i=1;i<=Math.min(round.count,LIMIT);i++){
    const n=round.history?.[i];
    if(Number.isInteger(n)&&n>=1&&n<=LIMIT){ordered.push(n);positions[n]=i;}
  }
  const makeView=count=>{
    const numbers=Object.freeze(ordered.slice(0,count));
    return Object.freeze({numbers,count:numbers.length,current:numbers.at(-1),
      hasNumber:n=>Number.isInteger(n)&&n>=1&&n<=LIMIT&&positions[n]>0&&positions[n]<=count});
  };
  const available=[];
  for(let n=1;n<=LIMIT;n++)if(!positions[n])available.push(n);
  const index={history:round.history,operationId:round.operationId,count:round.count,
    settled:makeView(ordered.length),rolling:makeView(Math.max(0,ordered.length-1)),remaining:Object.freeze(available)};
  snapshots.set(round,index);return index;
}
export function visibleRoundView(round,now){
  const index=roundIndex(round);
  return index?(now<round.revealAt?index.rolling:index.settled):emptyView;
}
