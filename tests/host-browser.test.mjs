import test from 'node:test';
import assert from 'node:assert/strict';
import {bootHost,externalHostUrl} from '../js/host-browser.js';
const href='https://vincenttuan.github.io/bingo-70/host.html';
const android='Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Line/14.21.1';
const ios='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1 Line/14.21.0';
async function route(userAgent,url=href){const calls=[];await bootHost({userAgent,href:url,showExternal:()=>calls.push('external'),openExternal:target=>calls.push(target),loadHost:async()=>calls.push('host')});return calls;}
test('plain host URL in Android and iPhone LINE automatically requests external browsing before authentication',async()=>{
  for(const ua of [android,ios])assert.deepEqual(await route(ua),['external',href+'?openExternalBrowser=1']);
});
test('external query flag cannot bypass LINE detection or cause redirect loops',async()=>{
  for(const ua of [android,ios])assert.deepEqual(await route(ua,href+'?openExternalBrowser=1'),['external']);
});
test('Chrome and Safari load the normal host with both plain and parameterized URLs',async()=>{
  for(const ua of [android.replace(' Line/14.21.1',''),ios.replace(' Line/14.21.0','')])for(const url of [href,href+'?openExternalBrowser=1'])assert.deepEqual(await route(ua,url),['host']);
});
test('blocked external navigation keeps manual fallback and never starts OAuth',async()=>{
  const calls=[];
  await bootHost({userAgent:android,href,showExternal:()=>calls.push('external'),openExternal:()=>{calls.push('attempt');throw Error('blocked');},loadHost:async()=>calls.push('host')});
  assert.deepEqual(calls,['external','attempt']);
});
test('local demo remains available inside LINE without Google authentication',async()=>{
  assert.deepEqual(await route(android,href+'?mode=demo'),['host']);
});
test('external link points to this host only, retains demo, and drops unrelated query and fragment',()=>{
  assert.equal(externalHostUrl(href+'?openExternalBrowser=0&next=https://example.com#token'),href+'?openExternalBrowser=1');
  assert.equal(externalHostUrl(href+'?mode=demo&x=1'),href+'?mode=demo&openExternalBrowser=1');
});
test('stage Google login leaves LINE for host2 without starting authentication or looping',async()=>{
 const url=href.replace('host.html','host2.html');
 for(const suffix of ['', '?openExternalBrowser=1']){
  const calls=[];await bootHost({userAgent:android,href:url+suffix,page:'host2.html',showExternal:()=>calls.push('external'),openExternal:target=>calls.push(target),loadHost:()=>calls.push('loaded')});
  assert.deepEqual(calls,suffix?['external']:['external',url+'?openExternalBrowser=1']);
 }
 assert.equal(externalHostUrl(url,'https://evil.test/'),href+'?openExternalBrowser=1');
});
