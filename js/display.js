import {nativeScreenCommand} from './tv-control.js?v=1.0.20';
import {rulesVisible} from './rules-screen.js?v=1.0.17';
import {connect,explain} from './backend.js';
import {visibleNumbers,VERSION} from './core.js';
import {wheelPosition} from './wheel.js?v=1.0.8';
import {Sound} from './sound.js?v=1.0.8';
const $=id=>document.getElementById(id), params=new URLSearchParams(location.search), native=!!window.chrome?.webview&&params.get('native')==='1',webAudio=!native||params.get('sound')==='web', sound=new Sound(), client=crypto.randomUUID();
let nativeScreenControl=false,screenCommandId='none',backend,screen=null,rulesShown=false,round=null,drawAudio=null,settings={sound:true,volume:65},operation='',paintKey='',rollingStarted=false,lastCommand='',black=false,stageActive=true,celebrationTimer,reportedCount=-1,nativeAudio=params.get('audio')==='1',devicePath,heartbeat,enablingAudio=false;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const wheelCells=[];let lit=-1;
for(let n=1;n<=70;n++){const c=document.createElement('div');c.className='wheel-cell';c.textContent=n;const angle=((n-1)%35)*Math.PI*2/35-Math.PI/2,r=n<=35?46:35;c.style.left=(50+Math.cos(angle)*r)+'%';c.style.top=(50+Math.sin(angle)*r)+'%';wheelCells.push(c);$('wheel-track').append(c);}
function light(index,chasing=false){if(index===lit)return;wheelCells.forEach((c,i)=>{c.classList.toggle('active',i===index);c.classList.toggle('trail',chasing&&index!==null&&[1,2].includes((index-i+70)%70));});lit=index;}
const cells=[];for(let n=1;n<=70;n++){const c=document.createElement('div');c.className='cell';c.textContent=n;cells.push(c);$('grid').append(c);}
function post(message){if(native)window.chrome.webview.postMessage(message);}
function audio(kind,duration){if(rulesShown||!settings.sound||settings.volume<=0||black||!stageActive)return false;if(!webAudio){post({type:'sound',kind,duration:duration||0,volume:settings.volume/100});return true;}sound.volume=settings.volume/100;drawAudio=null;return sound.play(kind,duration);}
function audioStatus(){if(!webAudio)return;$('enable-sound').textContent=sound.ready?'關閉本機音效':'啟用音效';$('audio-notice').hidden=false;
 const message=native&&!nativeAudio?'這個顯示視窗目前靜音；可在電視控制視窗啟動音效，多螢幕只由一個視窗發聲。':sound.error?sound.error:!settings.sound?'主持人已關閉音效，請在手機「抽號與音效設定」開啟。':settings.volume<=0?'主持人設定的音量為 0，請在手機提高音量。':!sound.enabled?'本機音效已關閉，按「啟用音效」可恢復。':sound.ready?'小瑪莉音效已啟用 · 可按「試聽音效」。若聽不到，請檢查分頁靜音與電腦音訊輸出。':sound.ctx?.state==='running'?'正在載入小瑪莉音效…':'音效預設開啟；瀏覽器需要你在這台螢幕點一下，即可啟用。';
 $('audio-status').textContent=message;$('audio-notice').classList.toggle('audio-ready',!!sound.ready&&settings.sound&&settings.volume>0&&(!native||nativeAudio));$('test-sound').textContent=sound.ready?'試聽音效':'點一下啟用音效';$('test-sound').disabled=!settings.sound||settings.volume<=0;
}
async function enableAudio(preview=true){if(enablingAudio)return;enablingAudio=true;try{await sound.enable();sound.error='';if(round&&backend.now()<round.revealAt)startDrawAudio();else if(preview)audio('test');}catch(e){sound.error=e.message;}finally{enablingAudio=false;audioStatus();report();}}
function stop(){drawAudio=null;sound.stop();post({type:'sound',kind:'stop'});}
async function report(){if(!backend?.connected()||!devicePath)return;const numbers=visibleNumbers(round,backend.now());try{await backend.set(devicePath,{seenAt:backend.timestamp(),ready:stageActive&&!black,version:VERSION,roundId:round?.id||'waiting',count:numbers.length,audio:settings.sound&&settings.volume>0&&(native?(nativeAudio&&(!webAudio||sound.ready)):sound.ready),kind:native?'exe':'browser',rulesId:screen?.id||'none',rulesVisible:rulesShown,screenControl:nativeScreenControl,screenVisible:stageActive,screenCommandId});}catch(e){$('warning').hidden=false;$('warning').textContent='顯示端回報失敗：'+explain(e);}}
function syncRules(){const visible=rulesVisible(screen,round);if(visible!==rulesShown){rulesShown=visible;$('game-rules').hidden=!visible;if(visible){stop();clearTimeout(celebrationTimer);$('celebration').hidden=true;}}report();}
function celebrate(){clearTimeout(celebrationTimer);$('celebration').hidden=false;audio('celebrate');celebrationTimer=setTimeout(()=>$('celebration').hidden=true,5000);}
for(let i=0;i<45;i++){const c=document.createElement('i');c.className='confetti';c.style.setProperty('--x',(i*37%100)+'%');c.style.setProperty('--delay',-(i%10)/4+'s');c.style.setProperty('--c',['#ffd77b','#82ead0','#c5adff','#fff'][i%4]);$('celebration').append(c);}
function setBlack(value){black=value;$('blackout').hidden=value===false;if(value)stop();post({type:'black',value});report();}
function startDrawAudio(){
 if(!round||backend.now()>=round.revealAt||!settings.sound||settings.volume<=0||black||!stageActive)return;
 if(webAudio){sound.volume=settings.volume/100;drawAudio=sound.scheduleDraw(round.revealAt-round.issuedAt,round.revealAt-backend.now());if(drawAudio)$('stage').dataset.audioStartAt=String(drawAudio.visualAt);}
 else audio('roll',round.revealAt-backend.now());
}
function animate(time){
 if(backend){const now=backend.now(),rolling=round&&now<round.revealAt,numbers=visibleNumbers(round,now),current=numbers.at(-1),key=JSON.stringify([round?.id,numbers,!!rolling]);
 if(rolling){if(!rollingStarted){rollingStarted=true;}if(!drawAudio||performance.now()>=drawAudio.visualAt){if(!$('stage').dataset.animationStartAt)$('stage').dataset.animationStartAt=String(performance.now());$('stage').className='stage rolling';const cursor=wheelPosition(round,now);light(reducedMotion.matches?null:cursor,true);$('number').textContent=reducedMotion.matches?'…':cursor+1;$('number').className='number';$('caption').textContent='幸運跑燈 · 即將揭曉';$('wheel-label').textContent='幸運跑燈中';}}
 if(key!==paintKey){paintKey=key;if(!rolling){light(current?current-1:null);$('wheel-label').textContent=current?'本次開獎號碼':'等待主持人開獎';$('number').textContent=current||'—';$('number').className='number'+(current?'':' wait');$('caption').textContent=current?(numbers.length===70?'本局號碼已全部開出':`第 ${numbers.length} 個號碼，記得劃記！`):'準備好你的賓果卡';$('stage').className='stage';if(rollingStarted){rollingStarted=false;$('stage').classList.add('reveal');if(!drawAudio)audio('reveal');drawAudio=null;}}
 wheelCells.forEach((c,i)=>c.classList.toggle('drawn',numbers.includes(i+1)));$('count').textContent=numbers.length;$('remaining').textContent=70-numbers.length;for(let i=0;i<70;i++){cells[i].className='cell'+(numbers.includes(i+1)?' hit':'')+(current===i+1?' latest':'');cells[i].setAttribute('aria-label',`${i+1} 號${numbers.includes(i+1)?' 已開出':''}`);}
 $('recent').replaceChildren();const label=document.createElement('span');label.className='recent-label';label.textContent=numbers.length?'最近開出':'一起期待幸運號碼';$('recent').append(label);for(const n of numbers.slice(-5)){const span=document.createElement('span');span.textContent=n;$('recent').append(span);}}
 if(numbers.length!==reportedCount){reportedCount=numbers.length;report();}
 }
 requestAnimationFrame(animate);
}
$('enable-sound').onclick=async()=>{if(sound.ready){sound.disable();audioStatus();report();}else await enableAudio();};
$('test-sound').onclick=()=>{if(!sound.ready){void enableAudio();return;}audio('test');audioStatus();};
sound.onStateChange=()=>{audioStatus();report();};
if(webAudio){
 try{sound.autoStart();}catch(e){sound.error=e.message;}audioStatus();
 // A real click (including Full screen) unlocks browser audio without a setup dialog.
 // Exclude audio buttons so their own action runs once; respect an intentional mute.
 document.addEventListener('click',e=>{if(!e.isTrusted||e.target.closest?.('#enable-sound,#test-sound'))return;if(sound.enabled&&!sound.ready&&settings.sound&&settings.volume>0)void enableAudio(false);},true);
}
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{}};
if(native){$('test-sound').hidden=true;$('enable-sound').hidden=true;$('fullscreen').hidden=true;document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();post({type:'escape'});}});window.chrome.webview.addEventListener('message',e=>{if(e.data?.type==='audio'){nativeAudio=!!e.data.enabled;audioStatus();report();}if(e.data?.type==='visibility'){stageActive=!!e.data.visible;nativeScreenControl=e.data.screenControl===true;screenCommandId=e.data.screenCommandId||'none';if(!stageActive)stop();report();}if(e.data?.type==='black')setBlack(!!e.data.value);});}
try{
 backend=await connect('display');if(backend.demo){$('footer-note').textContent='操作示範 · 只同步此瀏覽器';$('round-label').textContent='DEMO · 示範場次';}
 devicePath=`devices/${backend.user().uid}/${client}`;
 backend.watch('round',value=>{if(value?.operationId!==operation){const oldId=round?.id;operation=value?.operationId||'';rollingStarted=false;stop();if(oldId!==value?.id){$('celebration').hidden=true;clearTimeout(celebrationTimer);setBlack(false);}round=value;delete $('stage').dataset.audioStartAt;delete $('stage').dataset.animationStartAt;paintKey='';reportedCount=-1;syncRules();startDrawAudio();}},e=>{$('warning').hidden=false;$('warning').textContent=explain(e);});
 backend.watch('rulesScreen',value=>{screen=value;syncRules();},e=>{$('warning').hidden=false;$('warning').textContent='規則畫面同步失敗：'+explain(e);});
 backend.watch('settings',value=>{settings={sound:true,volume:65,...value};if(!settings.sound||settings.volume<=0)stop();audioStatus();report();});
 backend.watch('command',c=>{if(!c||c.id===lastCommand)return;lastCommand=c.id;if(backend.now()-c.issuedAt>8000||backend.now()<c.issuedAt-2000)return;const screenCommand=nativeScreenCommand(c,{native,supported:nativeScreenControl,now:backend.now()});if(screenCommand)post(screenCommand);if(c.action==='celebrate')celebrate();if(c.action==='test')audio('test');if(c.action==='black')setBlack(true);if(c.action==='show')setBlack(false);});
 backend.connection(async online=>{$('connection').textContent=online?'已連線 · 等待主持人':'連線中斷';$('connection').className='pill '+(online?'online':'offline');$('warning').hidden=online;if(!online)$('warning').textContent='連線中斷 · 保留最後進度，正在重新連線';else{await backend.disconnectRemove(devicePath);await report();post({type:'ready',version:VERSION});}});
 heartbeat=setInterval(()=>{if(!nativeScreenControl)report();},10000);requestAnimationFrame(animate);
 window.addEventListener('pagehide',()=>{clearInterval(heartbeat);backend.set(devicePath,null).catch(()=>{});});
}catch(e){$('warning').hidden=false;$('warning').textContent=explain(e);$('caption').textContent='連線失敗，請重新載入';$('connection').textContent='尚未就緒';post({type:'error',message:explain(e)});}
