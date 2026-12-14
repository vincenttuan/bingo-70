import {readFileSync,readdirSync} from 'node:fs';import {execFileSync} from 'node:child_process';import assert from 'node:assert/strict';
for(const file of readdirSync('js').filter(n=>n.endsWith('.js')))execFileSync(process.execPath,['--check','js/'+file]);
for(const f of ['index.html','host.html','host2.html','display.html']){const html=readFileSync(f,'utf8');assert.ok(html.includes('lang="zh-Hant"'));for(const [,p] of html.matchAll(/(?:src|href)="([^"?#]+)(?:[^\"]*)"/g)){if(!p.startsWith('http'))readFileSync(p);}}
assert.equal(JSON.parse(readFileSync('.firebaserc','utf8')).projects.default,'gideon-bingo-70');
const cfg=readFileSync('js/config.js','utf8');assert.ok(cfg.includes("projectId:'gideon-bingo-70'"));assert.ok(!cfg.includes('gideon-bible-quiz'));
const rules=JSON.parse(readFileSync('firebase/database.rules.json','utf8'));assert.equal(rules.rules['.write'],false);assert.equal(rules.rules['.read'],false);
console.log('JavaScript syntax, local links, project isolation and default-deny rules checked.');
