const dateFormatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
export function archiveRecord(round, savedAt, savedBy) {
  if (!round?.id || !round.operationId) throw Error('沒有可保存的場次');
  return {round: JSON.parse(JSON.stringify(round)), savedAt, savedBy};
}

// Archive first, then compare the exact revision in the reset transaction.
// A failed save or concurrent draw must never erase an unarchived number.
export async function resetWithArchive(backend, current, makeNext) {
  if (current) await backend.set('roundArchives/'+current.id,
    archiveRecord(current, backend.timestamp(), backend.user().uid));
  return backend.transact('round', actual => {
    if ((actual?.operationId || null) !== (current?.operationId || null)) return;
    return makeNext(actual);
  });
}

export function dateBounds(from, to) {
  const start = from ? Date.parse(from+'T00:00:00+08:00') : 0;
  const end = to ? Date.parse(to+'T23:59:59.999+08:00') : 8640000000000000;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) throw Error('請確認開始與結束日期');
  return {start,end};
}
export function archiveRows(records, current, bounds) {
  const rows = Object.values(records).filter(r=>r.round.id!==current?.id)
    .map(r=>({...r,status:'已保存'}));
  if(current) rows.push({round:current,savedAt:null,savedBy:'',status:'目前場次'});
  return rows.filter(r=>r.round.startedAt>=bounds.start && r.round.startedAt<=bounds.end)
    .sort((a,b)=>b.round.startedAt-a.round.startedAt || b.round.id.localeCompare(a.round.id));
}
export function localTime(time) {
  return time == null ? '—' : dateFormatter.format(time);
}
export function numbers(round) {
  return Object.entries(round.history||{}).sort(([a],[b])=>Number(a)-Number(b)).map(([,n])=>n);
}
function cell(value) {
  let text=String(value??'');
  if (/^[=+\-@\t\r\n]/.test(text)) text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
export function archiveCsv(rows) {
  const data=[['場次代碼','狀態','開始時間（台北）','保存時間（台北）','已開數量','最新號碼','完整開出順序'],
    ...rows.map(({round:r,status,savedAt})=>[r.id,status,localTime(r.startedAt),localTime(savedAt),r.count,r.last||'',numbers(r).join(' → ')])];
  return '\uFEFF'+data.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}
