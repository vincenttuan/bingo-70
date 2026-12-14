using System.Media;
namespace BingoStage;
internal sealed class AudioEngine : IDisposable
{
 private SoundPlayer? player;private MemoryStream? stream;
 public void Stop(){player?.Stop();player?.Dispose();stream?.Dispose();player=null;stream=null;}
 public void Play(string kind,double volume=0.65,int duration=3000)
 {
  Stop();if(kind=="stop"||volume<=0)return;
  stream=new MemoryStream(ArcadeAudio.Render(kind,volume,duration));player=new SoundPlayer(stream);player.Load();player.Play();
 }
 public void Dispose()=>Stop();
}
