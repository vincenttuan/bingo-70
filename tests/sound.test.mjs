import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';import {Sound} from '../js/sound.js';
function context(resumes=true){const starts=[],gains=[];return {state:'suspended',currentTime:10,destination:{},starts,gains,async resume(){if(resumes)this.state='running';this.onstatechange?.();},createBufferSource(){const source={buffer:null,connect(){return this;},start(t,offset){starts.push({t,offset,buffer:this.buffer});},stop(){source.stopped=true;}};return source;},createGain(){return{gain:{setValueAtTime(v){gains.push(v);}},connect(){return this;}};}};}
const loadClip=async(_ctx,name)=>{const wav=readFileSync(new URL(`../assets/audio/${name}.wav`,import.meta.url));return {name,duration:wav.readUInt32LE(40)/wav.readUInt32LE(28)};};
const make=(ctx=context())=>new Sound(()=>ctx,loadClip);
test('browser starts silent and explicit enable loads a complete retro preview',async()=>{const ctx=context(),sound=make(ctx);assert.equal(sound.play('test'),false);await sound.enable();assert.equal(sound.ready,true);assert.equal(sound.play('test'),true);assert.equal(ctx.starts[0].buffer.name,'retro-test');assert.equal(ctx.starts[0].buffer.duration,5.6);assert.ok(ctx.gains.every(v=>v>0));});
test('blocked resume fails instead of reporting audio enabled',async()=>{const sound=make(context(false));await assert.rejects(()=>sound.enable(),/暫停/);assert.equal(sound.ready,false);assert.equal(sound.play('test'),false);});
test('suspended context stays unavailable until resumed',async()=>{const ctx=context(),sound=make(ctx);await sound.enable();ctx.state='suspended';assert.equal(sound.ready,false);assert.equal(sound.play('reveal'),false);await sound.enable();assert.equal(sound.ready,true);});
test('closed audio context is recreated on next activation',async()=>{let count=0;const sound=new Sound(()=>{count++;return context();},loadClip);await sound.enable();sound.ctx.state='closed';await sound.enable();assert.equal(count,2);assert.equal(sound.ready,true);});
test('zero volume and local mute do not claim to play',async()=>{const sound=make();await sound.enable();sound.volume=0;assert.equal(sound.play('test'),false);sound.volume=.65;sound.disable();assert.equal(sound.ready,false);assert.equal(sound.play('test'),false);});
test('default autoplay plays after loading when browser allows it',async()=>{const sound=make();sound.autoStart();await sound.preload();assert.equal(sound.ready,true);assert.equal(sound.play('test'),true);});
test('blocked autoplay can be unlocked without reloading files',async()=>{const ctx=context(false),sound=make(ctx);assert.equal(sound.autoStart(),false);await sound.preload();assert.equal(sound.ready,false);ctx.resume=async()=>{ctx.state='running';};await sound.enable();assert.equal(sound.ready,true);});
test('autoplay does not block page when resume waits for gesture',()=>{const ctx=context(false);ctx.resume=()=>new Promise(()=>{});const sound=make(ctx);assert.equal(sound.autoStart(),false);assert.equal(sound.ready,false);});
test('missing audio asset is surfaced and retry can recover',async()=>{let broken=true;const sound=new Sound(()=>context(),(ctx,name)=>broken?Promise.reject(Error('missing WAV')):loadClip(ctx,name));await assert.rejects(()=>sound.enable(),/missing WAV/);assert.equal(sound.ready,false);assert.equal(sound.error,'missing WAV');broken=false;await sound.enable();assert.equal(sound.ready,true);assert.equal(sound.error,'');});
test('late display joins the last part of a roll and stops it at reveal',async()=>{const ctx=context(),sound=make(ctx);await sound.enable();sound.play('roll',2800);const roll=sound.nodes[0];assert.equal(ctx.starts[0].buffer.name,'retro-roll-3000');assert.ok(Math.abs(ctx.starts[0].offset-.2)<.001);sound.play('reveal');assert.equal(roll.stopped,true);assert.equal(ctx.starts[1].buffer.name,'retro-reveal');});
test('all retro assets are valid non-silent bounded PCM with expected duration',()=>{for(const [name,duration] of [['retro-roll-2000',2],['retro-roll-3000',3],['retro-roll-5000',5],['retro-reveal',3.6],['retro-test',5.6],['retro-celebrate',4.8]]){const wav=readFileSync(new URL(`../assets/audio/${name}.wav`,import.meta.url));assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.toString('ascii',8,16),'WAVEfmt ');assert.equal(wav.readUInt32LE(24),44100);assert.equal(wav.readUInt16LE(34),16);assert.equal(wav.readUInt32LE(40),wav.length-44);assert.equal((wav.length-44)/88200,duration);let energy=0,peak=0;for(let i=44;i<wav.length;i+=2){const value=wav.readInt16LE(i)/32768;energy+=value*value;peak=Math.max(peak,Math.abs(value));}assert.ok(peak>.35&&peak<.92,`${name} peak ${peak}`);assert.ok(Math.sqrt(energy/((wav.length-44)/2))>.02,`${name} is too quiet`);}});

test('draw schedules roll and reveal together and holds visuals until audible onset',async()=>{
 const ctx=context();ctx.baseLatency=.01;ctx.outputLatency=.12;const sound=make(ctx);await sound.enable();
 const plan=sound.scheduleDraw(3000,2800,1000);
 assert.ok(Math.abs(plan.visualAt-1150)<.001);assert.ok(Math.abs(plan.revealAt-3800)<.001);
 assert.equal(ctx.starts[0].buffer.name,'retro-roll-3000');assert.ok(Math.abs(ctx.starts[0].t-10.02)<.001);
 assert.ok(Math.abs(ctx.starts[0].offset-.35)<.001);
 const reveal=ctx.starts.at(-1);assert.equal(reveal.buffer.name,'retro-reveal');assert.ok(Math.abs(reveal.t+.13-12.8)<.001);
});
test('output timestamp maps audio time to the visual clock',async()=>{
 const ctx=context();ctx.getOutputTimestamp=()=>({contextTime:9.88,performanceTime:980});const sound=make(ctx);await sound.enable();
 assert.ok(Math.abs(sound.outputDelay(1000)-.1)<.001);
 assert.ok(Math.abs(sound.scheduleDraw(2000,1900,1000).visualAt-1120)<.001);
});
test('unsupported or stale timestamps fall back to bounded device latency',async()=>{
 const ctx=context();ctx.baseLatency=.02;ctx.outputLatency=.08;ctx.getOutputTimestamp=()=>({contextTime:0,performanceTime:0});const sound=make(ctx);await sound.enable();assert.ok(Math.abs(sound.outputDelay(5000)-.1)<.001);
 ctx.getOutputTimestamp=()=>({contextTime:1,performanceTime:100});assert.ok(Math.abs(sound.outputDelay(5000)-.1)<.001);ctx.outputLatency=20;assert.equal(sound.outputDelay(5000),.5);
});
test('late join retains the original 5 second clip and does not restart the draw',async()=>{
 const ctx=context(),sound=make(ctx);await sound.enable();const plan=sound.scheduleDraw(5000,1800,2000);
 assert.equal(ctx.starts[0].buffer.name,'retro-roll-5000');assert.ok(ctx.starts[0].offset>3.2);assert.ok(Math.abs(plan.revealAt-3800)<.001);
});
test('mute or reset cancels both queued roll and reveal; blocked audio never holds the visual',async()=>{
 const ctx=context(),sound=make(ctx);assert.equal(sound.scheduleDraw(3000,3000,0),null);await sound.enable();sound.scheduleDraw(3000,3000,0);
 const queued=[...sound.nodes];sound.disable();assert.ok(queued.every(n=>n.stopped));assert.equal(sound.nodes.length,0);assert.equal(sound.scheduleDraw(3000,3000,0),null);
});
test('nearly finished draw schedules no invalid negative-length roll',async()=>{
 const ctx=context();ctx.outputLatency=.2;const sound=make(ctx);await sound.enable();const plan=sound.scheduleDraw(3000,10,1000);
 assert.equal(ctx.starts.length,1);assert.equal(ctx.starts[0].buffer.name,'retro-reveal');assert.ok(plan.visualAt>=1000);assert.equal(sound.scheduleDraw(3000,0,1000),null);
});

test('provided recordings and generated assets match provenance and start without padding silence',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../assets/audio/sources.json',import.meta.url),'utf8'));
 for(const source of manifest.sources){const bytes=readFileSync(new URL(`../assets/audio/source/${source.source}`,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),source.sha256);}
 for(const output of manifest.outputs){const bytes=readFileSync(new URL(`../assets/audio/${output.file}`,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),output.sha256);
  let onset=-1;for(let i=44;i<bytes.length;i+=2){if(Math.abs(bytes.readInt16LE(i))>327){onset=(i-44)/2/44100;break;}}
  assert.ok(onset>=0&&onset<.015,`${output.file} delayed onset: ${onset}`);
  assert.equal(bytes.readInt16LE(bytes.length-2),0);
 }
});
