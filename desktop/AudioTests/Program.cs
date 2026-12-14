using BingoStage;
int passed=0;void Check(string name,Action test){test();passed++;Console.WriteLine("PASS "+name);}
void Expect(bool result){if(!result)throw new Exception("Audio assertion failed");}
foreach(int ms in new[]{2000,3000,5000})Check($"shared {ms}ms arcade roll",()=>Expect(ArcadeAudio.Render("roll",1,ms).SequenceEqual(File.ReadAllBytes($"assets/audio/arcade-roll-{ms}.wav"))));
foreach(string kind in new[]{"reveal","test","celebrate"})Check("shared "+kind,()=>Expect(ArcadeAudio.Render(kind,1).SequenceEqual(File.ReadAllBytes($"assets/audio/arcade-{kind}.wav"))));
Check("zero volume produces silence",()=>{var wav=ArcadeAudio.Render("test",0);Expect(wav.Skip(44).All(b=>b==0));});
Check("half volume scales PCM",()=>{var full=ArcadeAudio.Render("reveal",1);var half=ArcadeAudio.Render("reveal",.5);for(int i=44;i<full.Length;i+=2)Expect(Math.Abs(BitConverter.ToInt16(half,i)-BitConverter.ToInt16(full,i)*.5)<=.5);});
Check("late start preserves end of decelerating sequence",()=>{var full=ArcadeAudio.Render("roll",1,3000);var trimmed=ArcadeAudio.Render("roll",1,2800);Expect(trimmed.Length==44+2800*44100/1000*2);Expect(trimmed.Skip(44).SequenceEqual(full.Skip(full.Length-(trimmed.Length-44))));Expect(BitConverter.ToInt32(trimmed,40)==trimmed.Length-44);});
Check("invalid sound rejected",()=>{try{ArcadeAudio.Render("invalid");throw new Exception("Expected argument exception");}catch(ArgumentException){}});
Console.WriteLine($"{passed} native audio tests passed.");
