import {archiveRows,archiveCsv,dateBounds,localTime,numbers} from './round-archive.js?v=1.0.21';
export function initArchiveControls({backend,getRound,onError}) {
  const $=id=>document.getElementById(id);
  let failure='',records={},cursor=null,hasMore=false,loading=false,closed=false,generation=0,rows=[];
  let bounds=dateBounds('','');
  function paint(){
    rows=archiveRows(records,getRound(),bounds);
    $('archive-list').replaceChildren();
    for(const entry of rows){
      const detail=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('p');
      summary.textContent=`${localTime(entry.round.startedAt)} · ${entry.status} · 已開 ${entry.round.count} 號`;
      body.textContent=`場次：${entry.round.id}\n保存時間：${localTime(entry.savedAt)}\n開出順序：${numbers(entry.round).join(' → ')||'尚未開號'}`;
      body.style.whiteSpace='pre-wrap';body.style.overflowWrap='anywhere';
      detail.append(summary,body);$('archive-list').append(detail);
    }
    $('archive-status').textContent=loading?'正在查詢…':failure||`目前列出 ${rows.length} 場。${hasMore?'可繼續載入較早場次。':''}`;
    $('archive-search').disabled=loading;$('archive-more').disabled=loading;
    $('archive-more').hidden=!hasMore;$('archive-export').disabled=loading||!rows.length;
  }
  async function load(more=false){
    if(loading||closed)return;
    let nextBounds;try{nextBounds=dateBounds($('archive-from').value,$('archive-to').value);}catch(e){onError(e);return;}
    const revision=++generation;loading=true;failure='';
    if(!more){records={};cursor=null;hasMore=false;bounds=nextBounds;}
    paint();
    try{
      if(!backend.connected())throw Error('網路已中斷，請連線後再查詢');
      const page=await backend.listArchives({start:bounds.start,end:bounds.end,cursor,limit:50});
      if(closed||revision!==generation)return;
      Object.assign(records,page.records);cursor=page.cursor;hasMore=page.hasMore;
    }catch(e){if(!closed&&revision===generation){onError(e);failure='查詢失敗，請重新查詢；下列僅為已取得的資料。';}}
    finally{if(!closed&&revision===generation){loading=false;paint();}}
  }
  $('archive-search').onclick=()=>load();$('archive-more').onclick=()=>load(true);
  $('archive-export').onclick=()=>{
    if(closed||loading||!rows.length)return;
    const blob=new Blob([archiveCsv(rows)],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='基甸Bingo場次紀錄_'+localTime(Date.now()).replace(/[: ]/g,'-')+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  };
  paint();
  return {paint,refresh:()=>load(),close(){closed=true;++generation;records={};rows=[];$('archive-list').replaceChildren();$('archive-status').textContent='登入後可查詢';$('archive-export').disabled=true;for(const id of ['archive-search','archive-more','archive-export'])$(id).onclick=null;}};
}
