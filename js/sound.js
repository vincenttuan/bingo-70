export class Sound {
 constructor(createContext=()=>{const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context)throw Error('此瀏覽器不支援音效，請使用 Chrome、Edge 或 Safari。');return new Context();}){this.ctx=null;this.nodes=[];this.enabled=false;this.volume=.65;this.createContext=createContext;this.onStateChange=()=>{};}
 get ready(){return this.enabled&&this.ctx?.state==='running';}
 prepare(){if(!this.ctx||this.ctx.state==='closed'){this.ctx=this.createContext();this.ctx.onstatechange=()=>this.onStateChange();}}
 autoStart(){this.prepare();this.enabled=true;this.ctx.resume().then(()=>this.onStateChange()).catch(()=>this.onStateChange());return this.ready;}
 async enable(){this.prepare();await this.ctx.resume();this.enabled=this.ctx.state==='running';this.onStateChange();if(!this.enabled)throw Error('瀏覽器仍暫停音效，請再點一次啟用按鈕。');return true;}
 disable(){this.enabled=false;this.stop();this.onStateChange();}
 stop(){for(const n of this.nodes){try{n.stop();}catch{}}this.nodes=[];}
 play(kind,duration=3000){if(!this.ready||this.volume<=0)return false;this.stop();const t=this.ctx.currentTime;
 const note=(frequency,start,length,gain=.25)=>{const o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type='sine';o.frequency.value=frequency;g.gain.setValueAtTime(0,t+start);g.gain.linearRampToValueAtTime(this.volume*gain,t+start+.01);g.gain.exponentialRampToValueAtTime(.001,t+start+length);o.connect(g).connect(this.ctx.destination);o.start(t+start);o.stop(t+start+length+.02);this.nodes.push(o);};
 if(kind==='roll'){for(let s=0;s<duration/1000;s+=.11)note(330+(s*700)%450,s,.07,.12);}
 else if(kind==='reveal'||kind==='test'){[523.25,659.25,783.99].forEach((f,i)=>note(f,i*.08,.7,.22));}
 else if(kind==='celebrate'){[523,659,784,1047,784,1047].forEach((f,i)=>note(f,i*.17,.5,.23));}
 return this.nodes.length>0;
 }
}
