import {onlineDevices} from './core.js?v=1.0.23';

export const roundRevision=round=>round?.operationId||'none';
export function rulesVisible(screen,round){
  return screen?.visible===true&&screen.roundOperation===roundRevision(round);
}
export function rulesUpdate(current,{expected,visible,round,connected,authorized,devices,uid,id,issuedAt,now}){
  if(!connected||!authorized||now-issuedAt>8000||now<issuedAt-2000)return;
  if((current?.id||'none')!==expected||rulesVisible(current,round)===visible)return;
  if(visible&&((round&&now<round.revealAt)||!onlineDevices(devices,now).length))return;
  return {id,previousId:expected,visible,roundOperation:roundRevision(round),uid,issuedAt};
}
export function rulesFeedback(screen,round,devices,now){
  const active=onlineDevices(devices,now),visible=rulesVisible(screen,round);
  const confirmed=active.filter(d=>d.rulesId===(screen?.id||'none')&&d.rulesVisible===visible).length;
  return {visible,total:active.length,confirmed};
}
