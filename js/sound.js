const CLIPS=['arcade-roll-2000','arcade-roll-3000','arcade-roll-5000','arcade-reveal','arcade-test','arcade-celebrate'];
export class Sound {
 constructor(createContext=()=>{const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context)throw Error('此瀏覽器不支援音效，請使用 Chrome、Edge 或 Safari。');return new Context({latencyHint:'interactive'});},loadClip=async(ctx,name)=>{const response=await fetch(new URL(`../assets/audio/${name}.wav`,import.meta.url));if(!response.ok)throw Error('音效檔案載入失敗，請檢查網路後重試。');return ctx.decodeAudioData(await response.arrayBuffer());}){this.ctx=null;this.nodes=[];this.enabled=false;this.volume=.65;this.createContext=createContext;this.loadClip=loadClip;this.buffers=new Map();this.loading=null;this.error='';this.onStateChange=()=>{};}
 get ready(){return this.enabled&&this.ctx?.state==='running'&&this.buffers.size===CLIPS.length;}
 prepare(){if(!this.ctx||this.ctx.state==='closed'){this.ctx=this.createContext();this.ctx.onstatechange=()=>this.onStateChange();}}
 preload(){if(this.buffers.size===CLIPS.length)return Promise.resolve();if(this.loading)return this.loading;this.error='';this.loading=Promise.all(CLIPS.map(async name=>this.buffers.set(name,await this.loadClip(this.ctx,name)))).then(()=>{this.onStateChange();}).catch(e=>{this.loading=null;this.error=e.message;this.onStateChange();throw e;});return this.loading;}
 autoStart(){this.prepare();this.enabled=true;this.preload().catch(()=>{});this.ctx.resume().then(()=>this.onStateChange()).catch(()=>this.onStateChange());return this.ready;}
 async enable(){this.prepare();await this.ctx.resume();this.enabled=this.ctx.state==='running';if(!this.enabled){this.onStateChange();throw Error('瀏覽器仍暫停音效，請再點一次啟用按鈕。');}await this.preload();this.onStateChange();return true;}
 disable(){this.enabled=false;this.stop();this.onStateChange();}
 stop(){for(const n of this.nodes){try{n.stop();}catch{}}this.nodes=[];}
 // Estimate when a scheduled sample reaches the device, rather than when JS queues it.
 outputDelay(now=performance.now()){
  const base=this.ctx?.baseLatency,output=this.ctx?.outputLatency;
  const fallback=(Number.isFinite(base)?base:0)+(Number.isFinite(output)?output:.04);
  const stamp=this.ctx?.getOutputTimestamp?.();
  const estimate=stamp?.contextTime>0&&stamp?.performanceTime>0&&Math.abs(now-stamp.performanceTime)<1000
   ?(stamp.performanceTime-now)/1000+this.ctx.currentTime-stamp.contextTime:fallback;
  return Math.max(0,Math.min(.5,Number.isFinite(estimate)?estimate:fallback));
 }
 queue(buffer,when,offset=0,length){
  const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();source.buffer=buffer;
  gain.gain.setValueAtTime(Math.max(0,Math.min(1,this.volume)),this.ctx.currentTime);source.connect(gain).connect(this.ctx.destination);
  source.start(when,offset);if(length!==undefined)source.stop(when+length);this.nodes.push(source);return source;
 }
 scheduleDraw(duration,remaining,now=performance.now()){
  if(!this.ready||this.volume<=0||remaining<=0)return null;
  const clipMs=duration<=2000?2000:duration<=3000?3000:5000,buffer=this.buffers.get(`arcade-roll-${clipMs}`);
  const latency=this.outputDelay(now),lead=.02,start=this.ctx.currentTime+lead;
  const reveal=Math.max(start,this.ctx.currentTime+remaining/1000-latency),length=reveal-start;
  this.stop();
  if(length>0){
   const offset=Math.max(0,buffer.duration-length);
   this.queue(buffer,start,offset,length);
   // Late joins can land between notes; a brief entry tick guarantees an audible onset.
   if(offset>.045)this.queue(buffer,start,0,Math.min(.035,length));
  }
  this.queue(this.buffers.get('arcade-reveal'),reveal);
  return {visualAt:now+(lead+latency)*1000,revealAt:now+(reveal-this.ctx.currentTime+latency)*1000};
 }
 play(kind,duration=3000){if(!this.ready||this.volume<=0)return false;this.stop();
 const milliseconds=Math.max(100,Math.min(5000,duration)),clipMs=milliseconds<=2000?2000:milliseconds<=3000?3000:5000;
 const name=kind==='roll'?`arcade-roll-${clipMs}`:`arcade-${kind}`,buffer=this.buffers.get(name);if(!buffer)return false;
 const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();source.buffer=buffer;gain.gain.setValueAtTime(Math.max(0,Math.min(1,this.volume)),this.ctx.currentTime);source.connect(gain).connect(this.ctx.destination);
 // Late displays join the tail of the roll, preserving the decelerating sequence at reveal.
 source.start(this.ctx.currentTime,kind==='roll'?Math.max(0,buffer.duration-milliseconds/1000):0);this.nodes.push(source);return true;
 }
}
