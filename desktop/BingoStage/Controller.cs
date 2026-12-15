using Microsoft.Web.WebView2.Core;using Microsoft.Win32;using System.Runtime.InteropServices;using System.Text.Json;
namespace BingoStage;
internal sealed class Controller : Form
{
 [DllImport("kernel32.dll")]private static extern uint SetThreadExecutionState(uint flags);
 private readonly Settings settings=Settings.Load();private readonly Dictionary<string,TvForm> televisions=[];private readonly AudioEngine audio=new();
 private readonly Label status=new(){Dock=DockStyle.Fill,TextAlign=ContentAlignment.MiddleCenter,ForeColor=Color.FromArgb(255,215,123),Padding=new Padding(20),Font=new Font("Microsoft JhengHei UI",13)};
 private readonly System.Windows.Forms.Timer timer=new(){Interval=1000};private readonly SemaphoreSlim gate=new(1,1);private CoreWebView2Environment? environment;
 private readonly ScreenCommandGate screenCommands=new();private int heartbeatTicks;
 private bool audioEnabled=true,suspended,closing;private readonly Button audioToggle,testSound,closeScreens;private string topology="";
 public Controller(EventWaitHandle wake)
 {
  Text="基甸賓果 70｜電視控制 v"+Program.Version+(Program.Demo?"【示範】":"");Size=new Size(760,600);MinimumSize=new Size(720,560);StartPosition=FormStartPosition.CenterScreen;BackColor=Color.FromArgb(7,19,33);ForeColor=Color.White;Font=new Font("Microsoft JhengHei UI",11);KeyPreview=true;KeyDown+=(_,e)=>{if(e.KeyCode==Keys.Escape)Return();};
  var title=new Label{Text="基甸賓果 70",Dock=DockStyle.Top,Height=70,TextAlign=ContentAlignment.MiddleCenter,Font=new Font("Microsoft JhengHei UI",23,FontStyle.Bold)};
  var bar=new FlowLayoutPanel{Dock=DockStyle.Bottom,AutoSize=true,Padding=new Padding(16)};
  Button AddButton(string text,Func<Task> fn){var b=new Button{Text=text,AutoSize=true,Height=48,Padding=new Padding(8),BackColor=Color.FromArgb(26,44,64),ForeColor=Color.White,FlatStyle=FlatStyle.Flat};b.Click+=async(_,_)=>{try{await fn();}catch(Exception e){Program.Report(e);}};bar.Controls.Add(b);return b;}
  AddButton("顯示所有選定螢幕",ShowScreens);
  closeScreens=AddButton("關閉電視畫面",()=>{Return();return Task.CompletedTask;});
  closeScreens.AccessibleDescription="收起所有電視遊戲視窗、停止播放音效並保留控制台及開獎進度；可再顯示恢復。";
  AddButton("黑幕",()=>{audio.Stop();foreach(var tv in televisions.Values)tv.Black(true);return Task.CompletedTask;});
  AddButton("重新載入",()=>{audio.Stop();foreach(var tv in televisions.Values)tv.Reload();return Task.CompletedTask;});
  audioToggle=AddButton("關閉音效",()=>{SetAudioEnabled(!audioEnabled);return Task.CompletedTask;});
  testSound=AddButton("測試音效",()=>{if(audioEnabled)audio.Play("test");return Task.CompletedTask;});
  AddButton("螢幕設定",async()=>{Configure();await Reconcile();});
  AddButton("手機主持網址",()=>{MessageBox.Show(Program.Site+"host.html\n\n請在手機 Chrome 或 Safari 開啟。\n登入後按「接手主持」，即可開始新局。","手機主持網址");return Task.CompletedTask;});
  AddButton("結束程式",()=>{Close();return Task.CompletedTask;});
  Controls.Add(status);Controls.Add(title);Controls.Add(bar);
  Shown+=async(_,_)=>{try{environment=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.DataFolder,"WebView"),new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required"));await Reconcile();}catch(Exception e){Program.Report(e);}};
  timer.Tick+=async(_,_)=>{if(++heartbeatTicks%10==0)foreach(var tv in televisions.Values)tv.ReportVisibility();if(wake.WaitOne(0))BringControl();var key=Topology();if(key!=topology){topology=key;try{await Reconcile();}catch(Exception e){Program.Log(e.Message);}}RefreshStatus();};timer.Start();
  FormClosing+=(_,_)=>{closing=true;timer.Stop();audio.Dispose();foreach(var tv in televisions.Values.ToArray())tv.Close();televisions.Clear();SetThreadExecutionState(0x80000000);};
 }
 private static Screen[] Screens()=>Screen.AllScreens.OrderBy(s=>s.DeviceName,StringComparer.Ordinal).ToArray();
 private static string Topology()=>string.Join("|",Screens().Select(s=>$"{s.DeviceName}:{s.Primary}:{s.Bounds}"));
 private void BringControl(){Show();WindowState=FormWindowState.Normal;Activate();}
 private void Return(){suspended=true;audio.Stop();foreach(var tv in televisions.Values)tv.Hide();BringControl();RefreshStatus();}
 private async Task ShowScreens(){suspended=false;await Reconcile();if(suspended||closing)return;foreach(var tv in televisions.Values){tv.Show();tv.Black(false);}RefreshStatus();}
 private async Task Reconcile()
 {
  if(environment is null||closing)return;await gate.WaitAsync();try{
   var screens=Screens();var ids=MonitorPolicy.Select(screens.Select(s=>new MonitorInfo(s.DeviceName,s.Primary)).ToArray(),settings.Screens);
   foreach(var id in televisions.Keys.Except(ids).ToArray()){televisions[id].Close();televisions.Remove(id);}
   // If an external display disappears mid-event, do not unexpectedly cover the primary.
   if(screens.Length==1&&topology.Length>0&&!televisions.ContainsKey(screens[0].DeviceName))suspended=true;
   foreach(var id in ids){if(closing)break;var screen=screens.Single(s=>s.DeviceName==id);if(!televisions.TryGetValue(id,out var tv)){
    tv=new TvForm(screen);tv.Escape+=Return;tv.Message+=HandleMessage;tv.Changed+=RefreshStatus;televisions.Add(id,tv);if(!suspended)tv.Show();await tv.Initialize(environment,audioEnabled&&id==ids.FirstOrDefault());
   }else{tv.Bounds=screen.Bounds;tv.SetAudio(audioEnabled&&id==ids.FirstOrDefault());if(!suspended)tv.Show();}}
   topology=Topology();SetThreadExecutionState(0x80000003);RefreshStatus();
  }finally{gate.Release();}
 }
 private void SetAudioEnabled(bool enabled)
 {
  audioEnabled=enabled;if(!enabled)audio.Stop();
  var leader=televisions.Keys.OrderBy(id=>id,StringComparer.Ordinal).FirstOrDefault();
  foreach(var (id,tv) in televisions)tv.SetAudio(enabled&&id==leader);
  audioToggle.Text=enabled?"關閉音效":"啟動音效";testSound.Enabled=enabled;RefreshStatus();
 }
 private async void HandleMessage(TvForm tv,JsonElement m)
 {
  if(!m.TryGetProperty("type",out var type))return;
  if(type.GetString()=="screens"){
   if(!m.TryGetProperty("id",out var id)||id.ValueKind!=JsonValueKind.String||!m.TryGetProperty("action",out var action)||action.ValueKind!=JsonValueKind.String||!m.TryGetProperty("issuedAt",out var at)||!at.TryGetInt64(out var issuedAt))return;
   string commandId=id.GetString()??"",kind=action.GetString()??"";
   if(!screenCommands.TryAccept(commandId,kind,issuedAt))return;
   try{if(kind=="tv-close")Return();else await ShowScreens();if(screenCommands.LastId==commandId)foreach(var output in televisions.Values)output.ReportVisibility(commandId);}catch(Exception e){Program.Log("Remote screens: "+e.Message);}return;
  }
  if(type.GetString()=="escape"){Return();return;}
  if(type.GetString()=="sound"&&audioEnabled&&tv.AudioLeader&&!suspended){string kind=m.GetProperty("kind").GetString()??"stop";if(!new[]{"stop","roll","reveal","celebrate","test"}.Contains(kind))return;double volume=m.TryGetProperty("volume",out var v)?v.GetDouble():.65;int duration=m.TryGetProperty("duration",out var d)?(int)d.GetDouble():3000;audio.Play(kind,volume,duration);}
 }
 private void RefreshStatus(){if(closing||IsDisposed)return;var visible=televisions.Values.Count(t=>t.Visible);closeScreens.Enabled=visible>0;status.Text=$"{visible} 個電視畫面顯示中 · {televisions.Values.Count(t=>t.Ready)} 個已連線\n\n"+(suspended?"電視畫面已關閉，控制台與開獎進度保留。\n按「顯示所有選定螢幕」即可恢復。":"手機登入主持頁後，可開始新局與抽號。")+$"\n\n音效：{(audioEnabled?"已啟動":"已關閉")}（本次啟動預設開啟）"+"\n「關閉電視畫面」或 Esc 可收起畫面，返回桌面。\n聲音使用 Windows 目前選定的音訊輸出。";}
 private void Configure()
 {
  var screens=Screens();using var dialog=new Form{Text="賓果輸出螢幕",Size=new Size(530,400),StartPosition=FormStartPosition.CenterParent,Font=Font};
  var all=new CheckBox{Text="自動使用所有延伸螢幕（建議）",Checked=settings.Screens is null,Dock=DockStyle.Top,Height=50};
  var list=new CheckedListBox{Dock=DockStyle.Fill,CheckOnClick=true};var selected=MonitorPolicy.Select(screens.Select(s=>new MonitorInfo(s.DeviceName,s.Primary)).ToArray(),settings.Screens);
  foreach(var s in screens)list.Items.Add($"{s.DeviceName}　{s.Bounds.Width} × {s.Bounds.Height}"+(s.Primary?"（主螢幕）":""),selected.Contains(s.DeviceName));list.Enabled=!all.Checked;all.CheckedChanged+=(_,_)=>list.Enabled=!all.Checked;
  var save=new Button{Text="套用",Dock=DockStyle.Bottom,Height=48};save.Click+=(_,_)=>{if(!all.Checked&&list.CheckedIndices.Count==0){MessageBox.Show("請至少選一個螢幕。");return;}settings.Screens=all.Checked?null:list.CheckedIndices.Cast<int>().Select(i=>screens[i].DeviceName).ToArray();settings.Save();dialog.DialogResult=DialogResult.OK;};dialog.Controls.Add(list);dialog.Controls.Add(all);dialog.Controls.Add(save);dialog.ShowDialog(this);
 }
}
