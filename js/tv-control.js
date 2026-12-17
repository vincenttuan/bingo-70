export function exeScreens(devices,now){
  return Object.entries(devices||{}).flatMap(([uid,clients])=>Object.entries(clients||{}).filter(([,d])=>d.kind==='exe').map(([id,d])=>({...d,key:uid+'/'+id,online:now-d.seenAt<25000&&now>=d.seenAt-10000})));
}
export function tvFeedback(devices,now,request){
  const all=exeScreens(devices,now),supported=all.filter(d=>d.screenControl===true),online=supported.filter(d=>d.online);
  const byKey=new Map(online.map(d=>[d.key,d]));
  const confirmed=request?request.targets.filter(key=>{const d=byKey.get(key);return d&&d.screenCommandId===request.id&&d.screenVisible===(request.action==='tv-show');}).length:0;
  return {supported,visible:online.filter(d=>d.screenVisible===true).length,hidden:online.filter(d=>d.screenVisible===false).length,legacy:all.filter(d=>d.online&&!d.screenControl).length,confirmed};
}
export function nativeScreenCommand(command,{native,supported,now}){
  if(!native||!supported||!['tv-close','tv-show'].includes(command?.action)||typeof command.id!=='string'||!command.id||!Number.isFinite(command.issuedAt)||now-command.issuedAt>8000||now<command.issuedAt-2000)return null;
  return {type:'screens',action:command.action,id:command.id,issuedAt:command.issuedAt};
}
