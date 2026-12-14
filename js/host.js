import {connect,explain} from './backend.js';
import {newRound,drawRound,visibleNumbers,onlineDevices,canDraw} from './core.js';
const $=id=>document.getElementById(id), client=crypto.randomUUID();
let backend, round=null, control=null, devices={}, settings={duration:3000,sound:true,volume:65}, busy=false, authorized=false, unsub=[], lastPaint='', toastTimer;
const controlling=()=>authorized&&control?.uid===backend.user()?.uid&&control?.client===client;
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,6500);}
function confirmAction(title,text){$('confirm-title').textContent=title;$('confirm-text').textContent=text;$('confirm').showModal();return new Promise(resolve=>{const done=v=>{$('confirm').close();$('accept').onclick=null;$('cancel').onclick=null;resolve(v);};$('accept').onclick=()=>done(true);$('cancel').onclick=()=>done(false);$('confirm').oncancel=e=>{e.preventDefault();done(false);};});}
async function action(fn){if(busy)return;busy=true;paint();try{await fn();}catch(e){toast(explain(e));}finally{busy=false;paint();}}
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
 requireControl();const issuedAt=backend.now(), operationId=crypto.randomUUID(), oldId=round?.id, oldCount=round?.count, id=crypto.randomUUID();let failure='操作狀態已改變，請查看最新進度';
 const result=await backend.transact('round',current=>{
   if(!controlling()||backend.now()-issuedAt>8000){failure='操作已過期，請核對進度後重試';return;}
   if(current?.operationId===operationId)return current;
   if(current?.id!==oldId||current?.count!==oldCount)return;
   try{return reset?newRound({id,operationId,client,now:issuedAt}):drawRound(current,{operationId,client,now:issuedAt,duration:settings.duration});}catch(e){failure=e.message;return;}
 });
 if(!result.committed)throw Error(failure);
}
async function command(action){requireControl();await backend.set('command',{id:crypto.randomUUID(),action,client,issuedAt:backend.now()});}
function paint(){
 if(!backend)return;const now=backend.now(), online=backend.connected(), mine=controlling(), visible=visibleNumbers(round,now), rolling=round&&now<round.revealAt;
 $('connection').textContent=backend.demo?'示範模式':online?'已連線':'連線中斷';$('connection').className='pill '+(online?'online':'offline');
 $('control-status').textContent=mine?'你正在主持本場遊戲':control?`目前由 ${control.email} 的另一個裝置主持。你可以查看進度或接手。`:'目前尚無主持人，請接手主持。';
 $('takeover').hidden=mine;$('takeover').disabled=busy||!online;
 $('current').textContent=rolling?'…':visible.at(-1)||'—';$('count').textContent=visible.length;$('remaining').textContent=70-visible.length;
 const active=onlineDevices(devices,now), drawingAllowed=canDraw({round,connected:online,controlling:mine,devices,now});
 $('draw').disabled=busy||!drawingAllowed;$('draw').textContent=rolling?'正在揭曉…':round?.count===70?'本局已抽完':'抽下一號';
 $('draw-hint').textContent=!online?'連線中斷，暫停抽號':!mine?'請先取得主持權':!round?'請點「開始新局」':!active.length?'等待電視顯示端就緒':rolling?'請等待動畫完成，再抽下一號':round.count===70?'70 個號碼已全部開出':'確認大家已劃記，再抽下一個號碼';
 for(const id of ['reset','celebrate','sound-test','black','show','duration','sound','volume'])$(id).disabled=busy||!mine||!online;
 $('reset').textContent=round?'重新開局':'開始新局';
 const key=JSON.stringify([visible,active.map(d=>[d.id,d.count,d.roundId,d.audio,d.kind]),round?.id]);
 if(key!==lastPaint){lastPaint=key;$('history').replaceChildren();if(!visible.length){const p=document.createElement('p');p.className='muted';p.textContent='等待第一個號碼';$('history').append(p);}else for(const n of visible){const e=document.createElement('span');e.textContent=n;$('history').append(e);}
 $('devices').replaceChildren();if(!active.length)$('devices').textContent='尚無顯示端就緒';active.forEach((d,i)=>{const e=document.createElement('div');e.className='device-row';const a=document.createElement('span');a.textContent=`${d.kind==='exe'?'EXE 螢幕':'瀏覽器'} ${i+1}`;const b=document.createElement('span');b.textContent=`${d.roundId===round?.id&&d.count===visible.length?'進度已同步':'等待同步'} · ${d.audio?'音效可用':'靜音'}`;e.append(a,b);$('devices').append(e);});}
}
async function session(){
 unsub.forEach(fn=>fn());unsub=[];authorized=false;control=null;devices={};round=null;
 if(backend.user()){
   if(!await backend.allowed()){$('login-error').textContent='此 Google 帳號沒有主持權限。請改用已授權帳號。';await backend.logout();return;}
   authorized=true;$('account').textContent=backend.user().email;
   for(const [path,fn] of [['round',v=>round=v],['control',v=>control=v],['devices',v=>devices=v||{}],['settings',v=>{settings={duration:3000,sound:true,volume:65,...v};$('duration').value=settings.duration;$('sound').checked=settings.sound;$('volume').value=settings.volume;}]])unsub.push(backend.watch(path,v=>{fn(v);paint();},e=>toast(explain(e))));
 }
 $('login-panel').hidden=authorized;$('controls').hidden=!authorized;paint();
}
$('login').onclick=()=>action(async()=>{$('login-error').textContent='';await backend.login();});
$('logout').onclick=()=>action(async()=>{if(controlling()&&backend.connected())await backend.transact('control',c=>c?.client===client?null:undefined);await backend.logout();});
$('takeover').onclick=()=>action(async()=>{if(!control||await confirmAction('接手主持','原裝置將停止操作。已開出的號碼與本局進度會保留。'))await claim(true);});
$('draw').onclick=()=>action(()=>changeRound(false));
$('reset').onclick=()=>action(async()=>{if(!round||await confirmAction('重新開局','將清除本局所有開出紀錄，電視同步回到等待畫面。請確認玩家已準備好新的一局。'))await changeRound(true);});
for(const [id,cmd] of [['celebrate','celebrate'],['sound-test','test'],['black','black'],['show','show']])$(id).onclick=()=>action(()=>command(cmd));
for(const id of ['duration','sound','volume'])$(id).onchange=()=>action(async()=>{requireControl();await backend.set('settings',{duration:+$('duration').value,sound:$('sound').checked,volume:+$('volume').value,client,issuedAt:backend.now()});});
try{
 backend=await connect('host');$('demo-banner').hidden=!backend.demo;if(backend.demo)$('display-link').href='display.html?mode=demo';
 $('login').disabled=false;$('login').textContent='使用 Google 登入';backend.authChanged(()=>session().catch(e=>toast(explain(e))));backend.connection(()=>paint());setInterval(paint,200);
}catch(e){$('login-error').textContent=explain(e);$('connection').textContent='連線失敗';$('login').textContent='重新整理後重試';}
