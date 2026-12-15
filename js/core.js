export const VERSION = '1.0.0';
export const ALLOWED = ['vincenttuan@gmail.com', 'gideonwarriors.publisher@gmail.com'];
export const LIMIT = 70;
export function isHostClaims(c) { return !!c && ALLOWED.includes(c.email) && c.email_verified === true && c.firebase?.sign_in_provider === 'google.com'; }
export function randomIndex(length, cryptoApi = globalThis.crypto) {
  if (!Number.isInteger(length) || length < 1) throw new Error('沒有剩餘號碼');
  const ceiling = Math.floor(4294967296 / length) * length;
  const values = new Uint32Array(1);
  do { cryptoApi.getRandomValues(values); } while (values[0] >= ceiling);
  return values[0] % length;
}
export function remaining(round) {
  const drawn = new Set(Object.values(round?.history || {}));
  return Array.from({length: LIMIT}, (_, i) => i + 1).filter(n => !drawn.has(n));
}
export function newRound({id, operationId, client, now}) {
  return {id, operationId, client, count: 0, last: 0, startedAt: now, issuedAt: now, revealAt: now};
}
export function drawRound(round, {operationId, client, now, duration = 3000, pick = randomIndex}) {
  if (!round) throw new Error('請先開始新局');
  if (round.operationId === operationId) return round;
  if (now < round.revealAt) throw new Error('請等待號碼揭曉');
  const pool = remaining(round);
  if (!pool.length) throw new Error('70 個號碼已全部開出');
  const n = pool[pick(pool.length)], count = round.count + 1;
  return {...round, operationId, client, issuedAt: now, revealAt: now + duration, count, last: n,
    history: {...round.history, [count]: n}};
}
export function visibleNumbers(round, now) {
  if (!round) return [];
  const max = round.count - (now < round.revealAt ? 1 : 0);
  return Object.entries(round.history || {}).filter(([i]) => +i <= max).sort((a,b)=>+a[0]-+b[0]).map(([,n])=>n);
}
export function repairRound(round, numbers, {id, operationId, client, now}) {
  if (round?.operationId === operationId) return round;
  if (round && now < round.revealAt) throw new Error('請等待號碼揭曉，再修復紀錄');
  if (round?.id === id) throw new Error('修復必須建立新的進度版本');
  if (!Array.isArray(numbers) || numbers.length > LIMIT || numbers.some(n => !Number.isInteger(n) || n < 1 || n > LIMIT) || new Set(numbers).size !== numbers.length) throw new Error('請選擇不重複的 1–70 號碼');
  const restored = {...newRound({id, operationId, client, now}), repairFrom: round?.operationId || 'none', count: numbers.length, last: numbers.at(-1) || 0};
  if (numbers.length) restored.history = Object.fromEntries(numbers.map((n, i) => [i + 1, n]));
  return restored;
}
export function onlineDevices(devices, now) {
  return Object.entries(devices || {}).flatMap(([uid, clients]) => Object.entries(clients || {}).filter(([,d]) => d.ready && d.version === VERSION && now-d.seenAt < 25000 && now>=d.seenAt-10000).map(([id,d])=>({...d,uid,id})));
}
export function canDraw({round, connected, controlling, devices, now, screen}) {
  const active=onlineDevices(devices,now);
  const screensReady=!screen?.id||active.every(d=>d.rulesId===screen.id&&d.rulesVisible===false);
  return !!(screensReady && !(screen?.visible && screen.roundOperation === (round?.operationId || 'none')) && connected && controlling && round && round.count < LIMIT && now >= round.revealAt && active.length);
}
