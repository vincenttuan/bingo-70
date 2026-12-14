// Absolute server time keeps all screens on the same decelerating path.
export function wheelPosition(round, now) {
 if(!round?.count)return null;
 if(now>=round.revealAt)return round.last-1;
 const duration=Math.max(1,round.revealAt-round.issuedAt);
 const progress=Math.max(0,Math.min(1,(now-round.issuedAt)/duration));
 const steps=140+round.last-1;
 return Math.min(steps-1,Math.floor(steps*(1-(1-progress)**3)))%70;
}
