export class Sound {
 constructor(){this.ctx=null;this.nodes=[];this.enabled=false;this.volume=.65;}
 async enable(){this.ctx??=new AudioContext();await this.ctx.resume();this.enabled=this.ctx.state==='running';return this.enabled;}
 stop(){for(const n of this.nodes){try{n.stop();}catch{}}this.nodes=[];}
 play(kind,duration=3000){if(!this.enabled||!this.ctx||this.ctx.state!=='running')return;this.stop();const t=this.ctx.currentTime;
 const note=(frequency,start,length,gain=.25)=>{const o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type='sine';o.frequency.value=frequency;g.gain.setValueAtTime(0,t+start);g.gain.linearRampToValueAtTime(this.volume*gain,t+start+.01);g.gain.exponentialRampToValueAtTime(.001,t+start+length);o.connect(g).connect(this.ctx.destination);o.start(t+start);o.stop(t+start+length+.02);this.nodes.push(o);};
 if(kind==='roll'){for(let s=0;s<duration/1000;s+=.11)note(330+(s*700)%450,s,.07,.12);}
 else if(kind==='reveal'||kind==='test'){[523.25,659.25,783.99].forEach((f,i)=>note(f,i*.08,.7,.22));}
 else if(kind==='celebrate'){[523,659,784,1047,784,1047].forEach((f,i)=>note(f,i*.17,.5,.23));}
 }
}
