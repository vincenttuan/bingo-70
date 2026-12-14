using System.Media;
namespace BingoStage;
internal sealed class AudioEngine : IDisposable
{
 private SoundPlayer? player;private MemoryStream? stream;
 public void Stop(){player?.Stop();player?.Dispose();stream?.Dispose();player=null;stream=null;}
 public void Play(string kind,double volume=0.65,int duration=3000)
 {
  Stop();if(kind=="stop")return;volume=Math.Clamp(volume,0,1);
  int rate=22050;double seconds=kind=="roll"?Math.Clamp(duration,100,5000)/1000.0:kind=="celebrate"?1.65:1.0;
  int samples=(int)(seconds*rate);var pcm=new short[samples];
  void Note(double frequency,double start,double length,double strength){int first=(int)(start*rate),last=Math.Min(samples,(int)((start+length)*rate));for(int i=first;i<last;i++){double t=(i-first)/(double)rate;double envelope=Math.Min(1,t/.008)*Math.Exp(-5*t/length);int sample=pcm[i]+(int)(Math.Sin(2*Math.PI*frequency*t)*envelope*volume*strength*short.MaxValue);pcm[i]=(short)Math.Clamp(sample,short.MinValue,short.MaxValue);}}
  if(kind=="roll"){for(double t=0;t<seconds;t+=.11)Note(330+(t*700)%450,t,.07,.15);}else if(kind=="celebrate"){double[] notes=[523,659,784,1047,784,1047];for(int i=0;i<notes.Length;i++)Note(notes[i],i*.17,.55,.23);}else{double[] notes=[523.25,659.25,783.99];for(int i=0;i<notes.Length;i++)Note(notes[i],i*.08,.7,.22);}
  stream=new MemoryStream();using(var w=new BinaryWriter(stream,System.Text.Encoding.ASCII,true)){w.Write("RIFF"u8.ToArray());w.Write(36+samples*2);w.Write("WAVEfmt "u8.ToArray());w.Write(16);w.Write((short)1);w.Write((short)1);w.Write(rate);w.Write(rate*2);w.Write((short)2);w.Write((short)16);w.Write("data"u8.ToArray());w.Write(samples*2);foreach(var s in pcm)w.Write(s);}stream.Position=0;player=new SoundPlayer(stream);player.Play();
 }
 public void Dispose()=>Stop();
}
