import {bootHost,externalHostUrl} from './host-browser.js?v=1.0.10';
import {installHaptics} from './haptics.js?v=1.0.15';
installHaptics();
const $=id=>document.getElementById(id), url=externalHostUrl(location.href);
$('external-open').href=url;
$('external-url').value=url;
$('external-copy').onclick=async()=>{
  try {
    await navigator.clipboard.writeText(url);
    $('external-status').textContent='已複製。請開啟 Chrome 或 Safari，貼上網址後登入。';
  } catch {
    $('external-url').focus();$('external-url').select();
    $('external-url').setSelectionRange(0,url.length);
    $('external-status').textContent='請長按已選取的網址並複製，再貼到 Chrome 或 Safari。';
  }
};
try {
  await bootHost({userAgent:navigator.userAgent,href:location.href,
    showExternal(){
      $('login').hidden=true;
      $('login-title').textContent='請用外部瀏覽器登入';
      $('login-intro').textContent='目前在 LINE 內開啟，系統會先嘗試轉交外部瀏覽器，再進行 Google 登入。手機預設瀏覽器為 Chrome 時，就會用 Chrome 開啟。';
      $('browser-help').open=true;
      $('connection').textContent='請切換瀏覽器';
      $('external-status').textContent='若未自動開啟，請按「用外部瀏覽器開啟」，或複製網址貼到 Chrome／Safari。';
    },
    openExternal:href=>location.replace(href),
    loadHost:()=>import('./host.js?v=1.0.11')
  });
} catch {
  $('login-error').textContent='頁面載入失敗，請檢查網路並重新整理，或改用外部瀏覽器開啟。';
  $('connection').textContent='載入失敗';
  $('login').textContent='重新整理後重試';
  $('browser-help').open=true;
}
