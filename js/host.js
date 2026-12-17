import {initArchiveControls} from './archive-controls.js?v=1.0.23';
import {resetWithArchive} from './round-archive.js?v=1.0.23';
import {tvFeedback} from './tv-control.js?v=1.0.23';
import {initRulesControls} from './rules-controls.js?v=1.0.23';
import {initHost2Approvals} from './host2-approvals.js?v=1.0.23';
import {connect,explain} from './backend.js?v=1.0.23';
import {newRound,drawRound,repairRound,visibleNumbers,onlineDevices,canDraw} from './core.js?v=1.0.23';
const $=id=>document.getElementById(id), client=crypto.randomUUID();
let archives=null,screenRequest=null,rulesControls,screen=null,approvals=null, backend, round=null, control=null, devices={}, settings={duration:3000,sound:true,volume:65}, busy=false, authorized=false, unsub=[], lastPaint='', toastTimer, repairBase=null, repairSelection=[], repairError='';
const controlling=()=>authorized&&control?.uid===backend.user()?.uid&&control?.client===client;
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,6500);}
function confirmAction(title,text){$('confirm-title').textContent=title;$('confirm-text').textContent=text;$('confirm').showModal();return new Promise(resolve=>{const done=v=>{$('confirm').close();$('accept').onclick=null;$('cancel').onclick=null;resolve(v);};$('accept').onclick=()=>done(true);$('cancel').onclick=()=>done(false);$('confirm').oncancel=e=>{e.preventDefault();done(false);};});}
async function action(fn){if(busy)return;busy=true;paint();try{await fn();}catch(e){if($('repair-dialog').open)repairError=explain(e);toast(explain(e));}finally{busy=false;paint();}}
function requireControl(){if(!backend.connected())throw Error('網路已中斷，請恢復連線後操作。');if(!controlling())throw Error('請先接手主持。');}
async function claim(force=false){
 if(!backend.connected())throw Error('請等待連線恢復');
 const issuedAt=backend.now();
 const result=await backend.transact('control',c=>{
   if(backend.now()-issuedAt>8000)return;
   if(c&&!force&&c.client!==client)return;
   return {uid:backend.user().uid,email:backend.user().email,client,issuedAt};
 });
 if(force&&!result.committed)throw Error('接手未完成，請重新確認主持權');
}
async function changeRound(reset=false){
 requireControl();if(!reset&&(rulesControls?.visible()||rulesControls?.pending))throw Error('請先關閉遊戲規則，再抽下一號。');const issuedAt=backend.now(), operationId=crypto.randomUUID(), oldId=round?.id, oldCount=round?.count, id=crypto.randomUUID();let failure='操作狀態已改變，請查看最新進度';
 const apply=current=>{
   if(!controlling()||backend.now()-issuedAt>8000){failure='操作已過期，請核對進度後重試';return;}
   if(!reset&&(rulesControls?.visible()||rulesControls?.waitingForTv())){failure='請等待規則關閉並確認電視恢復號碼畫面';return;}
   if(current?.operationId===operationId)return current;
   if(current?.id!==oldId||current?.count!==oldCount)return;
   try{return reset?newRound({id,operationId,client,now:issuedAt}):drawRound(current,{operationId,client,now:issuedAt,duration:settings.duration});}catch(e){failure=e.message;return;}
 };
 const result=reset?await resetWithArchive(backend,round,apply):await backend.transact('round',apply);
 if(!result.committed)throw Error(failure);
 if(reset)archives?.refresh();
}
async function command(action){
 requireControl();const c={id:crypto.randomUUID(),action,client,issuedAt:backend.now()};
 if(action==='tv-close'||action==='tv-show'){
  if(action==='tv-close'&&round&&backend.now()<round.revealAt)throw Error('請等待開獎完成，再關閉電視畫面。');
  const targets=tvFeedback(devices,backend.now()).supported.map(d=>d.key);
  if(!targets.length)throw Error('請先開啟 v1.0.20 以上的電視 EXE。');
  await backend.set('command',c);screenRequest={...c,targets};toast('指令已送出，正在等待 EXE 回報。');return;
 }
 await backend.set('command',c);
}
const repairButtons=[];
for(let n=1;n<=70;n++){
 const b=document.createElement('button');b.type='button';b.textContent=n;b.setAttribute('aria-label',`${n} 號`);b.setAttribute('aria-pressed','false');
 b.onclick=()=>{repairError='';const i=repairSelection.indexOf(n);if(i<0)repairSelection.push(n);else repairSelection.splice(i,1);paintRepair();};
 repairButtons.push(b);$('repair-grid').append(b);
}
function loadRepair(){repairError='';repairBase=round?.operationId||null;repairSelection=visibleNumbers(round,backend.now());paintRepair();}
function paintRepair(){
 if(!$('repair-dialog').open)return;
 const stale=repairBase!==(round?.operationId||null), rolling=round&&backend.now()<round.revealAt, locked=busy||!backend.connected()||!controlling()||rolling;
 $('repair-status').textContent=!controlling()?'主持權已變更，請關閉後重新接手主持。':!backend.connected()?'連線中斷，恢復連線後才能儲存。':stale?'雲端進度已改變，請重新載入紀錄後再設定。':rolling?'請等待號碼揭曉。':repairError||`已選 ${repairSelection.length} 個號碼 · 剩餘 ${70-repairSelection.length} 個`;
 const selected=new Set(repairSelection);
 for(let i=0;i<70;i++){repairButtons[i].disabled=!!locked||stale;repairButtons[i].setAttribute('aria-pressed',String(selected.has(i+1)));}
 $('repair-save').disabled=!!locked||stale;$('repair-reload').disabled=!!locked;
 $('repair-selected').textContent=repairSelection.length?'開出順序：'+repairSelection.join(' → '):'尚未選取號碼。儲存後將清空本局開獎紀錄。';
}
async function saveRepair(){
 repairError='';requireControl();const expected=repairBase,numbers=[...repairSelection];
 if(expected!==(round?.operationId||null))throw Error('進度已改變，請重新載入紀錄');
 const before=visibleNumbers(round,backend.now()),beforeSet=new Set(before),afterSet=new Set(numbers),added=numbers.filter(n=>!beforeSet.has(n)),removed=before.filter(n=>!afterSet.has(n));
 const description=`儲存後共 ${numbers.length} 個已開號碼。補登：${added.join('、')||'無'}；取消：${removed.join('、')||'無'}。電視會立即更新，後續抽號會排除已選號碼。`;
 if(!await confirmAction('確認修復開獎紀錄',description))return;
 requireControl();const issuedAt=backend.now(),operationId=crypto.randomUUID(),id=crypto.randomUUID();let failure='進度已改變，請重新載入紀錄後再修復';
 const result=await backend.transact('round',current=>{
  if(!controlling()||backend.now()-issuedAt>8000){failure='主持權已變更或操作已過期';return;}
  if(current?.operationId===operationId)return current;
  if((current?.operationId||null)!==expected)return;
  try{return repairRound(current,numbers,{id,operationId,client,now:issuedAt});}catch(e){failure=e.message;return;}
 });
 if(!result.committed)throw Error(failure);
 $('repair-dialog').close();toast(`已儲存 ${numbers.length} 個已開號碼，電視將同步更新。`);
}
function paint(){
 if(!backend)return;rulesControls?.paint();approvals?.paint();const now=backend.now(), online=backend.connected(), mine=controlling(), visible=visibleNumbers(round,now), rolling=round&&now<round.revealAt;
 $('connection').textContent=backend.demo?'示範模式':online?'已連線':'連線中斷';$('connection').className='pill '+(online?'online':'offline');
 $('control-status').textContent=mine?'你正在主持本場遊戲':control?`目前由 ${control.email} 的另一個裝置主持。你可以查看進度或接手。`:'目前尚無主持人，請接手主持。';
 $('takeover').hidden=mine;$('takeover').disabled=busy||!online;
 $('current').textContent=rolling?'…':visible.at(-1)||'—';$('count').textContent=visible.length;$('remaining').textContent=70-visible.length;
 const tv=tvFeedback(devices,now,screenRequest);
 $('tv-close').disabled=busy||!mine||!online||!!rolling||!tv.visible;
 $('tv-restore').disabled=busy||!mine||!online||!tv.supported.length;
 $('tv-screen-status').textContent=!online?'網路中斷，無法控制電視。':!tv.supported.length?(tv.legacy?'請將電視 EXE 更新至 v1.0.20 以上，再重新開啟。':'請先開啟 v1.0.20 以上的電視 EXE。'): `EXE 最近回報：${tv.visible} 個畫面顯示中、${tv.hidden} 個已收起。`+(screenRequest&&now-screenRequest.issuedAt<15000?` 上次指令確認 ${tv.confirmed}/${screenRequest.targets.length}。`+(tv.confirmed<screenRequest.targets.length?'尚未確認的電腦請檢查 EXE 與網路。':''):'')+(tv.supported.some(d=>!d.online)?' 部分 EXE 回報逾時；可嘗試恢復，程式已結束時需在電腦重新開啟。':'')+(tv.legacy?' 另有舊版 EXE 無法遠端收起，請更新。':'');
 const active=onlineDevices(devices,now), drawingAllowed=canDraw({round,connected:online,controlling:mine,devices,now,screen});
 $('draw').disabled=busy||rulesControls?.pending||!drawingAllowed;$('draw').textContent=rolling?'正在揭曉…':round?.count===70?'本局已抽完':'抽下一號';
 $('draw-hint').textContent=rulesControls?.visible()?'規則顯示中，請先關閉遊戲規則再抽號':rulesControls?.waitingForTv()?'等待電視返回號碼畫面，再繼續抽號':!online?'連線中斷，暫停抽號':!mine?'請先取得主持權':!round?'請點「開始新局」':!active.length?'等待電視顯示端就緒':rolling?'請等待動畫完成，再抽下一號':round.count===70?'70 個號碼已全部開出':'確認大家已劃記，再抽下一個號碼';
 for(const id of ['reset','celebrate','sound-test','black','show','duration','sound','volume'])$(id).disabled=busy||!mine||!online;
 $('reset').textContent=round?'重新開局':'開始新局';$('repair-open').disabled=busy||!mine||!online||!!rolling;paintRepair();
 const key=JSON.stringify([visible,active.map(d=>[d.id,d.count,d.roundId,d.audio,d.kind]),round?.id]);
 if(key!==lastPaint){lastPaint=key;$('history').replaceChildren();if(!visible.length){const p=document.createElement('p');p.className='muted';p.textContent='等待第一個號碼';$('history').append(p);}else for(const n of visible){const e=document.createElement('span');e.textContent=n;$('history').append(e);}
 $('devices').replaceChildren();if(!active.length)$('devices').textContent='尚無顯示端就緒';active.forEach((d,i)=>{const e=document.createElement('div');e.className='device-row';const a=document.createElement('span');a.textContent=`${d.kind==='exe'?'EXE 螢幕':'瀏覽器'} ${i+1}`;const b=document.createElement('span');b.textContent=`${d.roundId===round?.id&&d.count===visible.length?'進度已同步':'等待同步'} · ${d.audio?'音效可用':'靜音'}`;e.append(a,b);$('devices').append(e);});}
}
async function session(){
 archives?.close();archives=null;
 approvals?.close();approvals=null;
 $('repair-dialog').close();
 unsub.forEach(fn=>fn());unsub=[];authorized=false;control=null;devices={};round=null;screen=null;
 if(backend.user()){
   if(!await backend.allowed()){$('login-error').textContent='此 Google 帳號沒有主持權限。請改用已授權帳號。';await backend.logout();return;}
   authorized=true;$('account').textContent=backend.user().email;
   archives=initArchiveControls({backend,getRound:()=>round,onError:e=>toast(explain(e))});
   approvals=initHost2Approvals({backend,client,controlling,getControl:()=>control,runAction:action,onError:e=>toast(explain(e))});
   for(const [path,fn] of [['rulesScreen',v=>screen=v],['round',v=>{round=v;archives?.paint();}],['control',v=>control=v],['devices',v=>devices=v||{}],['settings',v=>{settings={duration:3000,sound:true,volume:65,...v};$('duration').value=settings.duration;$('sound').checked=settings.sound;$('volume').value=settings.volume;}]])unsub.push(backend.watch(path,v=>{fn(v);paint();},e=>toast(explain(e))));
 }
 $('login-panel').hidden=authorized;$('controls').hidden=!authorized;paint();
}
$('repair-open').onclick=()=>{try{requireControl();if(round&&backend.now()<round.revealAt)throw Error('請等待號碼揭曉');$('repair-dialog').showModal();loadRepair();}catch(e){toast(explain(e));}};
$('repair-reload').onclick=()=>{try{requireControl();loadRepair();}catch(e){toast(explain(e));}};
$('repair-cancel').onclick=()=>$('repair-dialog').close();
$('repair-save').onclick=()=>action(saveRepair);
$('login').onclick=()=>action(async()=>{$('login-error').textContent='';try{await backend.login();}catch(e){$('login-error').textContent=explain(e);$('browser-help').open=true;throw e;}});
$('logout').onclick=()=>action(async()=>{if(controlling()&&backend.connected())await backend.transact('control',c=>c?.client===client?null:undefined);await backend.logout();});
$('takeover').onclick=()=>action(async()=>{if(!control||await confirmAction('接手主持','原裝置將停止操作。已開出的號碼與本局進度會保留。'))await claim(true);});
$('draw').onclick=()=>action(()=>changeRound(false));
$('reset').onclick=()=>action(async()=>{if(!round||await confirmAction('重新開局','會先自動保存本局完整紀錄，再開始新局。保存失敗時不會清除進度。請確認玩家已準備好新的一局。'))await changeRound(true);});
for(const [id,cmd] of [['celebrate','celebrate'],['sound-test','test'],['black','black'],['show','show'],['tv-close','tv-close'],['tv-restore','tv-show']])$(id).onclick=()=>action(()=>command(cmd));
for(const id of ['duration','sound','volume'])$(id).onchange=()=>action(async()=>{requireControl();await backend.set('settings',{duration:+$('duration').value,sound:$('sound').checked,volume:+$('volume').value,client,issuedAt:backend.now()});});
try{
 backend=await connect('host');rulesControls=initRulesControls({backend,confirmShow:false,getState:()=>({screen,round,devices,authorized:authorized,busy}),onChange:paint,onError:toast});$('demo-banner').hidden=!backend.demo;if(backend.demo){$('display-link').href='display.html?mode=demo';$('host2-link').href='host2.html?mode=demo';}
 $('login').disabled=false;$('login').textContent='使用 Google 登入';backend.authChanged(()=>session().catch(e=>toast(explain(e))));backend.connection(()=>paint());setInterval(paint,200);
}catch(e){$('login-error').textContent=explain(e);$('connection').textContent='連線失敗';$('login').textContent='重新整理後重試';}
