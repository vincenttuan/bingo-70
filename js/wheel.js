// Absolute server time keeps all screens on the same decelerating path.
export function paintWheelLights(cells,previous,index,chasing=false){
 if(previous?.index===index&&previous.chasing===chasing)return previous;
 const affected=new Set(),size=cells.length;
 for(const state of [previous,{index,chasing}]){
  if(state?.index==null)continue;
  affected.add(state.index);
  if(state.chasing){affected.add((state.index-1+size)%size);affected.add((state.index-2+size)%size);}
 }
 // At most the old three and new three cells change, independent of wheel size.
 for(const i of affected){
  cells[i].classList.toggle('active',i===index);
  const distance=index==null?0:(index-i+size)%size;
  cells[i].classList.toggle('trail',chasing&&index!=null&&(distance===1||distance===2));
 }
 return {index,chasing};
}
export function wheelPosition(round, now) {
 if(!round?.count)return null;
 if(now>=round.revealAt)return round.last-1;
 const duration=Math.max(1,round.revealAt-round.issuedAt);
 const progress=Math.max(0,Math.min(1,(now-round.issuedAt)/duration));
 const steps=140+round.last-1;
 return Math.min(steps-1,Math.floor(steps*(1-(1-progress)**3)))%70;
}
