import {rulesVisible,rulesUpdate,rulesFeedback} from './rules-screen.js?v=1.0.23';
import {explain} from './backend.js?v=1.0.23';

export function initRulesControls({backend,getState,onChange,onError,confirmShow=true}){
  const $=id=>document.getElementById(id);let pending=false;
  function paint(){
    const {screen,round,devices,authorized,busy}=getState(),now=backend.now(),online=backend.connected();
    const state=rulesFeedback(screen,round,devices,now),locked=pending||busy||!online||!authorized,rolling=round&&now<round.revealAt;
    $('rules-show').disabled=!!(locked||state.visible||rolling||!state.total);
    $('rules-hide').disabled=!!(locked||!state.visible);
    $('rules-confirm-accept').disabled=$('rules-show').disabled;
    $('rules-status').textContent=!online?'網路中斷，無法確認電視畫面。恢復連線後再操作。':!authorized?'尚未取得操作權限。':pending?'正在傳送，請勿重複點擊…':
      `${state.visible?'規則已開啟 · 抽號暫停':'規則已關閉'} · ${state.total?`電視確認 ${state.confirmed}/${state.total}`:'尚無電視就緒'}${state.confirmed<state.total?'。若遲未確認，請重新載入電視顯示頁。':''}${rolling?' · 開獎中，請等待揭曉。':''}`;
    if((!authorized||!online)&&$('rules-confirm').open)$('rules-confirm').close();
  }
  async function change(visible){
    const button=$(visible?'rules-show':'rules-hide');if(button.disabled||pending)return;
    const expected=getState().screen?.id||'none',id=crypto.randomUUID(),issuedAt=backend.now();
    pending=true;$('rules-confirm').close();onChange();
    try{
      const result=await backend.transact('rulesScreen',current=>{
        const s=getState();return rulesUpdate(current,{expected,visible,round:s.round,devices:s.devices,authorized:s.authorized,connected:backend.connected(),uid:backend.user()?.uid,id,issuedAt,now:backend.now()});
      });
      if(!result.committed)throw Error('畫面或權限已變更，請查看最新狀態再操作。');
    }catch(e){onError('遊戲規則操作未完成：'+explain(e));}
    finally{pending=false;onChange();}
  }
  $('rules-show').onclick=()=>{if($('rules-show').disabled)return;if(confirmShow)$('rules-confirm').showModal();else void change(true);};
  $('rules-confirm-cancel').onclick=()=>$('rules-confirm').close();
  $('rules-confirm-accept').onclick=()=>change(true);
  $('rules-hide').onclick=()=>change(false);
  return {paint,get pending(){return pending;},visible:()=>rulesVisible(getState().screen,getState().round),waitingForTv:()=>{const s=getState(),f=rulesFeedback(s.screen,s.round,s.devices,backend.now());return !!s.screen?.id&&!f.visible&&f.confirmed<f.total;}};
}
