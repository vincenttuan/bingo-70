// Original retro arcade sounds. No external recordings or game soundtrack.
import {mkdirSync,writeFileSync} from 'node:fs';
const rate=44100, root=new URL('../assets/audio/',import.meta.url);
mkdirSync(root,{recursive:true});
function track(seconds){return new Float64Array(Math.round(seconds*rate));}
// Original retro square-wave notes, with softened edges and a decelerating chase.
function note(out,start,frequency,length=.065,strength=.7){
 const first=Math.round(start*rate),samples=Math.min(out.length-first,Math.round(length*rate));
 for(let i=0;i<samples;i++){const t=i/rate,envelope=Math.min(1,t/.003)*Math.min(1,(length-t)/.018)*Math.exp(-t*5);
  const phase=2*Math.PI*frequency*t;
  const tone=(Math.sin(phase)+Math.sin(phase*3)/3+Math.sin(phase*5)/5)*.58;
  out[first+i]+=tone*envelope*strength;
 }
}
function roll(seconds){const out=track(seconds);const notes=[659.25,783.99,987.77,1174.66];
 for(let i=0;i<64;i++){const t=seconds*(1-Math.pow(1-i/64,1/3));note(out,t,notes[i%4],.045,.6);}
 return out;
}
function finish(){const out=track(1.2);[783.99,987.77,1174.66,1567.98].forEach((hz,i)=>note(out,i*.12,hz,i===3?.65:.16,.9));return out;}
function wav(pcm){const buffer=Buffer.alloc(44+pcm.length*2);buffer.write('RIFF');buffer.writeUInt32LE(buffer.length-8,4);buffer.write('WAVEfmt ',8);buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);buffer.writeUInt32LE(rate,24);buffer.writeUInt32LE(rate*2,28);buffer.writeUInt16LE(2,32);buffer.writeUInt16LE(16,34);buffer.write('data',36);buffer.writeUInt32LE(pcm.length*2,40);for(let i=0;i<pcm.length;i++)buffer.writeInt16LE(Math.round(Math.tanh(pcm[i]*1.15)*.91*32767),44+i*2);return buffer;}
for(const ms of [2000,3000,5000])writeFileSync(new URL(`arcade-roll-${ms}.wav`,root),wav(roll(ms/1000)));
const hit=finish();writeFileSync(new URL('arcade-reveal.wav',root),wav(hit));
const test=track(3.2);test.set(roll(2));test.set(hit,2*rate);writeFileSync(new URL('arcade-test.wav',root),wav(test));
const cheer=track(2.8);[523.25,659.25,783.99,1046.5,783.99,1046.5,1318.51,1567.98].forEach((hz,i)=>note(cheer,i*.23,hz,i===7?.9:.20,.9));writeFileSync(new URL('arcade-celebrate.wav',root),wav(cheer));
console.log('Generated original arcade chase, reveal, preview and celebration WAV assets.');
