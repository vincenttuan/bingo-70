import {canDraw,drawRound} from './core.js?v=1.0.17';
export const GRANT_MS=43100000;
export function grantActive(grant,control,now){
  return !!(grant&&control&&grant.expiresAt>now&&grant.controllerUid===control.uid&&grant.controllerClient===control.client&&grant.controllerIssuedAt===control.issuedAt);
}
export function onlineRequests(requests,presence){
  return Object.entries(requests||{}).filter(([uid])=>Object.values(presence?.[uid]||{}).some(v=>v===1)).sort((a,b)=>b[1].requestedAt-a[1].requestedAt);
}
export function accessUpdate(current,{uid,allow,control,client,now}){
  if(!control||control.client!==client)throw Error('主持權已變更，請重新接手主持');
  const grants=Object.fromEntries(Object.entries(current?.grants||{}).filter(([,g])=>grantActive(g,control,now)));
  if(uid){if(allow)grants[uid]={expiresAt:now+GRANT_MS,controllerUid:control.uid,controllerClient:client,controllerIssuedAt:control.issuedAt};else delete grants[uid];}
  else for(const key of Object.keys(grants))delete grants[key];
  return {client,issuedAt:now,...(Object.keys(grants).length?{grants}:{})};
}
export function secondaryDraw(round,{expected,grant,control,devices,connected,uid,operationId,issuedAt,now,duration,screen,authorizedHost=false}){
  if(!connected||(!authorizedHost&&!grantActive(grant,control,now))||now-issuedAt>8000||round?.operationId!==expected)return;
  if(!canDraw({round,connected,controlling:true,devices,now,screen}))return;
  return drawRound(round,{operationId,client:uid,now:issuedAt,duration});
}

export function trackHost2Presence(backend,client,lifecycle=globalThis,onError=()=>{}){
  let stopConnection=null,path=null,generation=0,serial=0;
  const remove=p=>{if(p)backend.set(p,null).catch(onError);};
  const leave=()=>{generation++;stopConnection?.();stopConnection=null;const old=path;path=null;remove(old);};
  const start=()=>{
    if(stopConnection)return;
    stopConnection=backend.connection(online=>{
      const gen=++generation;const old=path;path=null;remove(old);
      if(!online)return;
      const next=`host2Presence/${backend.user().uid}/${client}-${++serial}`;path=next;
      (async()=>{
        await backend.disconnectRemove(next);
        if(gen!==generation)return;
        await backend.set(next,1);
        if(gen!==generation)remove(next);
      })().catch(onError);
    });
  };
  lifecycle.addEventListener('pagehide',leave);lifecycle.addEventListener('pageshow',start);start();
  return()=>{leave();lifecycle.removeEventListener('pagehide',leave);lifecycle.removeEventListener('pageshow',start);};
}
