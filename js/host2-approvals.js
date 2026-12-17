import {grantActive,onlineRequests,accessUpdate} from './host2-core.js?v=1.0.23';
export function initHost2Approvals({backend,client,controlling,getControl,runAction,onError}){
  const $=id=>document.getElementById(id);
  let requests={},presence={},access=null,last='',entries=[],onlineIds=new Set();
  const stops=[];
  async function change(uid,allow){
    if(!controlling()||!backend.connected())throw Error('請先連線並接手主持');
    const now=backend.now(),control={...getControl()};
    const result=await backend.transact('host2Access',current=>{
      if(!controlling()||backend.now()-now>8000||getControl()?.issuedAt!==control.issuedAt)return;
      return accessUpdate(current,{uid,allow,control,client,now});
    });
    if(!result.committed)throw Error('授權未更新，請重新確認主持權');
    $('host2-status').textContent=allow?'已開放台上手機抽號，有效約 12 小時。':uid?'已關閉這支台上手機。':'已關閉所有台上手機。';
  }
  function paint(){
    const now=backend.now(),control=getControl(),locked=!backend.connected()||!controlling();
    const grants=access?.grants||{};
    const active=Object.entries(grants).filter(([,g])=>grantActive(g,control,now));
    const ids=[...new Set([...entries.map(([uid])=>uid),...active.map(([uid])=>uid)])];
    const key=JSON.stringify([locked,ids.map(uid=>[uid,requests[uid]?.name,onlineIds.has(uid),grantActive(grants[uid],control,now)])]);
    $('host2-close-all').disabled=locked||!active.length;
    if(key===last)return;last=key;
    $('host2-requests').replaceChildren();
    if(!ids.length){$('host2-requests').textContent='台上手機開啟第二主持頁並申請後，會出現在這裡。';return;}
    for(const uid of ids){
      const row=document.createElement('div'),name=document.createElement('p'),button=document.createElement('button');
      const approved=grantActive(grants[uid],control,now),online=onlineIds.has(uid);
      row.className='host2-request';name.textContent=`${requests[uid]?.name||'台上手機'} · 核對碼 ${uid.slice(0,6)} · ${online?'在線':'離線'} · ${approved?'已開放':'等待核准'}`;
      button.textContent=approved?'關閉此手機':'核准開放';button.className=approved?'danger':'gold';button.disabled=locked||(!approved&&!online);
      button.onclick=()=>{button.disabled=true;runAction(()=>change(uid,!approved)).finally(()=>{last='';paint();});};
      row.append(name,button);$('host2-requests').append(row);
    }
  }
  $('host2-close-all').onclick=()=>runAction(()=>change(null,false));
  for(const [path,fn] of [['host2Requests',v=>requests=v||{}],['host2Presence',v=>presence=v||{}],['host2Access',v=>access=v]])stops.push(backend.watch(path,v=>{fn(v);if(path!=='host2Access'){entries=onlineRequests(requests,presence);onlineIds=new Set(entries.map(([uid])=>uid));}paint();},onError));
  return {paint,close(){stops.forEach(stop=>stop());$('host2-close-all').onclick=null;}};
}
