import {VERSION, isHostClaims} from './core.js';
import {firebaseConfig} from './config.js';
const sdk = 'https://www.gstatic.com/firebasejs/11.10.0/';
export async function connect(role) {
  if (new URLSearchParams(location.search).get('mode') === 'demo') return demo(role);
  const [appSdk, a, d] = await Promise.all(['firebase-app.js','firebase-auth.js','firebase-database.js'].map(n=>import(sdk+n)));
  const app = appSdk.initializeApp(firebaseConfig, 'bingo70-'+role);
  const auth = a.getAuth(app), db = d.getDatabase(app);
  await auth.authStateReady();
  let offset = 0, connected = false;
  d.onValue(d.ref(db,'.info/serverTimeOffset'),s=>offset=s.val()||0);
  d.onValue(d.ref(db,'.info/connected'),s=>connected=!!s.val());
  if (['display','host2'].includes(role) && !auth.currentUser) await a.signInAnonymously(auth);
  return {
    demo:false, version:VERSION, now:()=>Date.now()+offset, connected:()=>connected,
    user:()=>auth.currentUser,
    async allowed() { return !!auth.currentUser && isHostClaims((await auth.currentUser.getIdTokenResult()).claims); },
    async login() { const p = new a.GoogleAuthProvider(); p.setCustomParameters({prompt:'select_account'}); await a.signInWithPopup(auth,p); },
    logout:()=>a.signOut(auth),
    authChanged:fn=>a.onIdTokenChanged(auth,fn),
    watch:(path,fn,error)=>d.onValue(d.ref(db,path),s=>fn(s.val()),error),
    async transact(path, fn) { return d.runTransaction(d.ref(db,path),fn,{applyLocally:false}); },
    set:(path,value)=>d.set(d.ref(db,path),value),
    timestamp:()=>d.serverTimestamp(),
    disconnectRemove:path=>d.onDisconnect(d.ref(db,path)).remove(),
    connection:fn=>d.onValue(d.ref(db,'.info/connected'),s=>fn(!!s.val()))
  };
}
function demo(role) {
  const key='bingo70-demo-v1', channel=new BroadcastChannel(key), listeners=new Map(), snapshots=new Map();
  let secondary=localStorage.getItem('bingo70-demo-host2-uid');if(role==='host2'&&!secondary){secondary=crypto.randomUUID();localStorage.setItem('bingo70-demo-host2-uid',secondary);}
  let user=role==='host'?{uid:'demo-host',email:'操作示範'}:{uid:role==='host2'?secondary:'demo-display'};
  const read=()=>JSON.parse(localStorage.getItem(key)||'{}');
  const value=(path)=>path.split('/').reduce((v,k)=>v?.[k],read())??null;
  function emit(){for(const [path,fns] of listeners){const v=value(path),s=JSON.stringify(v);if(snapshots.get(path)===s)continue;snapshots.set(path,s);for(const fn of fns)fn(v);}}
  function save(path,val){const data=read(), parts=path.split('/'); let p=data; for(const k of parts.slice(0,-1))p=p[k]??={};if(val===null)delete p[parts.at(-1)];else p[parts.at(-1)]=val;localStorage.setItem(key,JSON.stringify(data));emit();channel.postMessage('change');}
  channel.onmessage=emit;
  return {demo:true,version:VERSION,now:()=>Date.now(),connected:()=>true,user:()=>user,allowed:async()=>!!user,
    login:async()=>{user={uid:'demo-host',email:'操作示範'};},logout:async()=>{user=null;location.reload();},authChanged:fn=>{queueMicrotask(()=>fn(user));return()=>{};},
    watch(path,fn){if(!listeners.has(path))listeners.set(path,new Set());listeners.get(path).add(fn);queueMicrotask(()=>{const v=value(path);snapshots.set(path,JSON.stringify(v));fn(v);});return()=>listeners.get(path).delete(fn);},
    async transact(path,fn){return navigator.locks.request(key,()=>{const next=fn(value(path));if(next===undefined)return{committed:false};save(path,next);return{committed:true,snapshot:{val:()=>next}};});},
    set:async(path,val)=>save(path,val),timestamp:()=>Date.now(),disconnectRemove:async()=>{},connection:fn=>{queueMicrotask(()=>fn(true));return()=>{};}};
}
export function explain(error) {
  const messages={'auth/popup-closed-by-user':'已取消 Google 登入。','auth/popup-blocked':'登入視窗遭阻擋，請用 Chrome 或 Safari 開啟並允許彈出視窗。','auth/unauthorized-domain':'網站尚未獲授權登入，請聯絡管理者。','auth/network-request-failed':'連線失敗，請檢查網路。','PERMISSION_DENIED':'操作未獲授權或已過期。請確認主持權並重新整理進度。'};
  return messages[error?.code] || error?.message || '操作未完成，請重試。';
}
