import test from 'node:test';
import assert from 'node:assert/strict';
import {bootHost,externalHostUrl} from '../js/host-browser.js';
const href='https://vincenttuan.github.io/bingo-70/host.html';
const android='Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Line/14.21.1';
const ios='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1 Line/14.21.0';
async function route(userAgent,url=href){const calls=[];await bootHost({userAgent,href:url,showExternal:()=>calls.push('external'),loadHost:async()=>calls.push('host')});return calls;}
test('LINE on Android and iPhone never loads the host authentication flow',async()=>{
  for(const ua of [android,ios])assert.deepEqual(await route(ua),['external']);
});
test('external query flag cannot bypass LINE detection or cause redirect loops',async()=>{
  assert.deepEqual(await route(android,href+'?openExternalBrowser=1'),['external']);
});
test('Chrome and Safari load the normal host even with a LINE sharing parameter',async()=>{
  for(const ua of [android.replace(' Line/14.21.1',''),ios.replace(' Line/14.21.0','')])assert.deepEqual(await route(ua,href+'?openExternalBrowser=1'),['host']);
});
test('local demo remains available inside LINE without Google authentication',async()=>{
  assert.deepEqual(await route(android,href+'?mode=demo'),['host']);
});
test('external link points to this host only, retains demo, and drops unrelated query and fragment',()=>{
  assert.equal(externalHostUrl(href+'?openExternalBrowser=0&next=https://example.com#token'),href+'?openExternalBrowser=1');
  assert.equal(externalHostUrl(href+'?mode=demo&x=1'),href+'?mode=demo&openExternalBrowser=1');
});
