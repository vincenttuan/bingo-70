// LINE's documented URL option requests the user's external browser.
// It is not proof that the current page has left LINE; inspect the UA each time.
export function externalHostUrl(href,page='host.html') {
  const current=new URL(href), url=new URL(page==='host2.html'?'host2.html':'host.html',current);
  if(current.searchParams.get('mode')==='demo')url.searchParams.set('mode','demo');
  url.searchParams.set('openExternalBrowser','1');
  return url.href;
}

export async function bootHost({userAgent,href,showExternal,openExternal,loadHost,page='host.html'}) {
  const params=new URL(href).searchParams, demo=params.get('mode')==='demo';
  if(!demo&&/\bLine\//i.test(userAgent)) {
    showExternal();
    // One navigation only. If LINE keeps the parameterized URL in its webview,
    // leave the manual controls visible instead of looping or starting OAuth.
    if(params.get('openExternalBrowser')!=='1') {
      try { openExternal(externalHostUrl(href,page)); } catch { /* Manual fallback stays visible. */ }
    }
    return;
  }
  await loadHost();
}
