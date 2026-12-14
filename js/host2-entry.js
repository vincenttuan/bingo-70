import {bootHost,externalHostUrl} from './host-browser.js?v=1.0.16';
import {installHaptics} from './haptics.js?v=1.0.15';
installHaptics();
const $=id=>document.getElementById(id),url=externalHostUrl(location.href,'host2.html');
$('external-open').href=url;$('external-url').value=url;
$('external-copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(url);$('external-status').textContent='已複製，請貼到 Chrome 或 Safari。';}
 catch{$('external-url').focus();$('external-url').select();$('external-url').setSelectionRange(0,url.length);$('external-status').textContent='請長按已選取的網址並複製。';}
};
try{
 await bootHost({userAgent:navigator.userAgent,href:location.href,page:'host2.html',
  showExternal(){for(const id of ['google-panel','access-panel','workspace'])$(id).hidden=true;$('external-panel').hidden=false;$('connection').textContent='請切換瀏覽器';},
  openExternal:href=>location.replace(href),loadHost:()=>import('./host2.js?v=1.0.16')});
}catch{$('notice').textContent='頁面載入失敗，請檢查網路並重新整理。';$('connection').textContent='載入失敗';}
