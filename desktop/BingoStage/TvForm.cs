using Microsoft.Web.WebView2.Core;using Microsoft.Web.WebView2.WinForms;using System.Text.Json;
namespace BingoStage;
internal sealed class TvForm : Form
{
 public readonly string MonitorId;private readonly WebView2 web=new(){Dock=DockStyle.Fill,DefaultBackgroundColor=Color.FromArgb(7,19,33)};
 private readonly Label loading=new(){Dock=DockStyle.Fill,Text="正在連接賓果舞台…",TextAlign=ContentAlignment.MiddleCenter,ForeColor=Color.White,BackColor=Color.FromArgb(7,19,33),Font=new Font("Microsoft JhengHei UI",24)};
 private string screenCommandId="none";
 public bool Ready{get;private set;}public bool AudioLeader{get;private set;}
 public event Action? Escape;public event Action<TvForm,JsonElement>? Message;public event Action? Changed;
 public TvForm(Screen screen){MonitorId=screen.DeviceName;Text="基甸賓果 70 — "+MonitorId;FormBorderStyle=FormBorderStyle.None;StartPosition=FormStartPosition.Manual;Bounds=screen.Bounds;BackColor=Color.Black;KeyPreview=true;ShowInTaskbar=false;Controls.Add(web);Controls.Add(loading);loading.BringToFront();KeyDown+=(_,e)=>{if(e.KeyCode==Keys.Escape)Escape?.Invoke();};VisibleChanged+=(_,_)=>ReportVisibility();}
 public async Task Initialize(CoreWebView2Environment environment,bool audio)
 {
  AudioLeader=audio;await web.EnsureCoreWebView2Async(environment);if(IsDisposed)return;
  web.CoreWebView2.IsMuted=!AudioLeader;web.CoreWebView2.Settings.AreDefaultContextMenusEnabled=false;web.CoreWebView2.Settings.IsStatusBarEnabled=false;web.CoreWebView2.Settings.AreDevToolsEnabled=false;web.CoreWebView2.Settings.AreBrowserAcceleratorKeysEnabled=false;
  web.KeyDown+=(_,e)=>{if(e.KeyCode==Keys.Escape){e.Handled=true;e.SuppressKeyPress=true;BeginInvoke(()=>Escape?.Invoke());}};
  web.CoreWebView2.NavigationStarting+=(_,e)=>{if(!Allowed(e.Uri)){e.Cancel=true;return;}Ready=false;loading.Text="正在載入賓果舞台…";loading.Visible=true;Changed?.Invoke();};
  web.CoreWebView2.NewWindowRequested+=(_,e)=>e.Handled=true;
  web.CoreWebView2.NavigationCompleted+=(_,e)=>{if(e.IsSuccess)loading.Visible=false;else{loading.Text="無法載入網頁。請檢查網路。\n按 Esc 返回控制視窗，然後重新載入。";Ready=false;}Changed?.Invoke();};
  web.CoreWebView2.ProcessFailed+=(_,e)=>{Ready=false;loading.Text="顯示程序中斷，請按 Esc 後重新載入。";loading.Visible=true;Program.Log("WebView process failed: "+e.ProcessFailedKind);Changed?.Invoke();};
  web.CoreWebView2.WebMessageReceived+=(_,e)=>{if(!Allowed(e.Source))return;try{using var doc=JsonDocument.Parse(e.WebMessageAsJson);var msg=doc.RootElement.Clone();if(msg.TryGetProperty("type",out var type)&&type.GetString()=="ready"){Ready=true;SetAudio(AudioLeader);ReportVisibility();}Message?.Invoke(this,msg);Changed?.Invoke();}catch(JsonException){}};
  web.CoreWebView2.Navigate(Program.Site+"display.html?native=1&sound=web&audio="+(AudioLeader?"1":"0")+"&app="+Program.Version+(Program.Demo?"&mode=demo":""));
 }
 private static bool Allowed(string url)=>Uri.TryCreate(url,UriKind.Absolute,out var u)&&u.Scheme=="https"&&u.Host=="vincenttuan.github.io"&&u.AbsolutePath.StartsWith("/bingo-70/",StringComparison.Ordinal);
 public void SetAudio(bool value){AudioLeader=value;if(web.CoreWebView2 is not null)web.CoreWebView2.IsMuted=!value;Post(new{type="audio",enabled=value});}
 public void Black(bool value)=>Post(new{type="black",value});
 private void Post(object value){if(web.CoreWebView2 is not null)web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(value));}
 public void ReportVisibility(string? commandId=null){if(commandId is not null)screenCommandId=commandId;Post(new{type="visibility",visible=Visible,screenControl=true,screenCommandId});}
 public void Reload(){Ready=false;if(web.CoreWebView2 is not null)web.CoreWebView2.Reload();}
}
