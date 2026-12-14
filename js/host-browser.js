// LINE's documented URL option requests the user's external browser.
// It is not proof that the current page has left LINE; inspect the UA each time.
export function externalHostUrl(href) {
  const current=new URL(href), url=new URL('host.html',current);
  if(current.searchParams.get('mode')==='demo')url.searchParams.set('mode','demo');
  url.searchParams.set('openExternalBrowser','1');
  return url.href;
}

export async function bootHost({userAgent,href,showExternal,loadHost}) {
  const demo=new URL(href).searchParams.get('mode')==='demo';
  if(!demo&&/\bLine\//i.test(userAgent)) {
    showExternal();
    return;
  }
  await loadHost();
}
