import {initRulesControls} from './rules-controls.js?v=1.0.19';
import {connect,explain} from './backend.js?v=1.0.16';
import {visibleNumbers,canDraw,onlineDevices} from './core.js?v=1.0.17';
import {grantActive,secondaryDraw,trackHost2Presence} from './host2-core.js?v=1.0.17';
import {watchStageIdentity} from './host2-identity.js?v=1.0.16';
const $=id=>document.getElementById(id),client=crypto.randomUUID();
let rulesControls,screen=null,backend,hostBackend,authorizedHost=false,checkingIdentity=true,identityKey=null,identityEmail='',grant=null,control=null,round=null,devices={},settings={duration:3000},busy=false,requested=false,protectedStops=[],watching=false,epoch=0;
const fail=e=>{$('notice').textContent=explain(e);};
const approved=()=>!checkingIdentity&&backend?.connected()&&(authorizedHost||grantActive(grant,control,backend.now()));
function syncAccess(){
  const valid=backend.connected()&&!checkingIdentity&&(authorizedHost||grant?.expiresAt>backend.now());
  if(valid&&!watching){
    watching=true;const current=++epoch;
    for(const [path,fn] of [['control',v=>control=v],['devices',v=>devices=v||{}]])protectedStops.push(backend.watch(path,v=>{if(current!==epoch)return;fn(v);paint();},e=>{if(current!==epoch)return;control=null;devices={};fail(e);paint();}));
  }else if(!valid&&watching){watching=false;++epoch;protectedStops.forEach(stop=>stop());protectedStops=[];control=null;devices={};}
  paint();
}
function paint(){
  if(!backend)return;rulesControls?.paint();
  const now=backend.now(),online=backend.connected(),allowed=approved(),visible=visibleNumbers(round,now),rolling=round&&now<round.revealAt;
  $('connection').textContent=backend.demo?'示範模式':online?'已連線':'連線中斷';
  $('access-panel').hidden=allowed;$('workspace').hidden=!allowed;
  $('google-panel').classList.toggle('authorized-account',authorizedHost);
  $('google-login').hidden=authorizedHost;$('google-login').disabled=busy||checkingIdentity;
  $('google-logout').hidden=!hostBackend?.user();$('google-logout').disabled=busy||checkingIdentity;
  $('google-help').hidden=authorizedHost;
  $('google-status').textContent=checkingIdentity?'正在確認網站登入狀態…':authorizedHost?`${identityEmail} · 已授權，可直接抽號`:hostBackend?.user()?'此帳號不在直接使用名單，請換帳號，或使用下方申請核准。':'已授權 Google 帳號可直接抽號，其他人請在下方申請。';
  $('request-access').disabled=busy||checkingIdentity||!online;
  $('request-access').textContent=requested?'重新申請':'申請使用';
  $('access-status').textContent=!online?'連線中斷，請等待恢復。':grant&&grant.expiresAt<=now?'授權已到期，請主主持人重新開放。':requested?'等待主主持人核准；已關閉或換手後需重新核准。':'輸入手機名稱並申請，請主主持人核對下方六碼。';
  $('draw').disabled=busy||rulesControls?.pending||!canDraw({round,connected:online,controlling:allowed,devices,now,screen});
  $('draw-label').textContent=busy?'傳送中':rolling?'開獎中':round?.count===70?'已抽完':'抽下一號';
  $('current').textContent=rolling?'…':visible.at(-1)||'—';$('count').textContent=visible.length;$('remaining').textContent=70-visible.length;
  $('draw-hint').textContent=rulesControls?.visible()?'規則顯示中，請先關閉遊戲規則再抽號':rulesControls?.waitingForTv()?'等待電視返回號碼畫面，再繼續抽號':!round?'請主主持人先開始新局':!online?'網路中斷，暫停抽號':!onlineDevices(devices,now).length?'等待電視顯示端就緒':rolling?'請等待號碼揭曉':round.count===70?'70 個號碼已全部開出':'確認大家已劃記，再按一下抽號';
}
$('request-access').onclick=async()=>{
  if(busy||checkingIdentity||authorizedHost||!backend?.connected())return;busy=true;$('notice').textContent='';paint();
  try{await backend.set('host2Requests/'+backend.user().uid,{name:$('device-name').value.trim()||'台上手機',requestedAt:backend.timestamp()});requested=true;}
  catch(e){fail(e);}finally{busy=false;paint();}
};
$('draw').onclick=async()=>{
  if($('draw').disabled||busy)return;
  const issuedAt=backend.now(),expected=round?.operationId,operationId=crypto.randomUUID(),uid=backend.user().uid;
  busy=true;$('notice').textContent='';paint();
  try{
    const result=await backend.transact('round',current=>secondaryDraw(current,{expected,grant,control,devices,connected:backend.connected()&&!checkingIdentity,uid,operationId,issuedAt,now:backend.now(),duration:settings.duration,screen,authorizedHost}));
    if(!result.committed)throw Error('抽號未送出：進度或授權已變更，請查看目前號碼後再操作。');
  }catch(e){fail(e);}finally{busy=false;paint();}
};
for(const [id,method] of [['google-login','login'],['google-logout','logout']])$(id).onclick=async()=>{
 if(busy||checkingIdentity||!hostBackend)return;busy=true;$('notice').textContent='';paint();
 try{await hostBackend[method]();}catch(e){fail(e);}finally{busy=false;paint();}
};
try{
  hostBackend=await connect('host2-auth');
  const identity=await new Promise((resolve,reject)=>watchStageIdentity(hostBackend,{
   pending(){checkingIdentity=true;if(backend)syncAccess();},
   ready(identity){
    const key=JSON.stringify([identity.uid,identity.authorized]);
    if(identityKey===null){identityKey=key;resolve(identity);}
    else if(key!==identityKey){authorizedHost=false;checkingIdentity=true;paint();location.reload();return;}
    checkingIdentity=false;if(backend)syncAccess();
   },
   error(e){checkingIdentity=true;if(identityKey===null)reject(e);else{fail(e);paint();}}
  }));
  authorizedHost=identity.authorized;identityEmail=identity.email;
  backend=authorizedHost?hostBackend:await connect('host2');const uid=backend.user().uid;
  rulesControls=initRulesControls({backend,confirmShow:false,getState:()=>({screen,round,devices,authorized:approved(),busy}),onChange:paint,onError:message=>{$('notice').textContent=message;}});
  backend.watch('rulesScreen',v=>{screen=v;paint();},fail);
  $('access-code').textContent=uid.slice(0,6);$('demo-banner').hidden=!backend.demo;
  if(!authorizedHost){
   trackHost2Presence(backend,client,globalThis,fail);
   backend.watch('host2Access/grants/'+uid,v=>{grant=v;syncAccess();},e=>{grant=null;syncAccess();fail(e);});
   backend.watch('host2Requests/'+uid,v=>{requested=!!v;if(v&&!$('device-name').matches(':focus'))$('device-name').value=v.name;paint();},fail);
  }
  backend.watch('round',v=>{round=v;paint();},fail);
  backend.watch('settings',v=>{settings={duration:3000,...v};paint();},fail);
  backend.connection(syncAccess);setInterval(syncAccess,200);
}catch(e){fail(e);$('connection').textContent='連線失敗';$('access-status').textContent='請檢查網路並重新整理。';}
