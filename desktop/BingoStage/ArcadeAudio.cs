namespace BingoStage;
public static class ArcadeAudio
{
 public static byte[] Render(string kind,double volume=.65,int duration=3000)
 {
  if(!new[]{"roll","reveal","test","celebrate"}.Contains(kind))throw new ArgumentException("Unknown sound",nameof(kind));
  duration=Math.Clamp(duration,100,5000);int clipMs=duration<=2000?2000:duration<=3000?3000:5000;
  string name=kind=="roll"?$"arcade-roll-{clipMs}":$"arcade-{kind}";
  using var source=typeof(ArcadeAudio).Assembly.GetManifestResourceStream($"BingoStage.Audio.{name}.wav")??throw new InvalidOperationException("Missing arcade audio asset");
  using var memory=new MemoryStream();source.CopyTo(memory);byte[] input=memory.ToArray();int rate=BitConverter.ToInt32(input,24),total=(input.Length-44)/2;
  int samples=kind=="roll"?Math.Min(total,(int)Math.Round(duration/1000.0*rate)):total,offset=kind=="roll"?total-samples:0;
  byte[] result=new byte[44+samples*2];Array.Copy(input,result,44);BitConverter.GetBytes(result.Length-8).CopyTo(result,4);BitConverter.GetBytes(samples*2).CopyTo(result,40);volume=Math.Clamp(double.IsFinite(volume)?volume:0,0,1);
  for(int i=0;i<samples;i++){short value=(short)Math.Round(BitConverter.ToInt16(input,44+(offset+i)*2)*volume);BitConverter.GetBytes(value).CopyTo(result,44+i*2);}
  return result;
 }
}
