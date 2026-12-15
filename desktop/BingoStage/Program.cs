using System.Text.Json;
using Microsoft.Web.WebView2.Core;
namespace BingoStage;
internal static class Program
{
 public const string Site="https://vincenttuan.github.io/bingo-70/";
 public const string Version="1.0.20";
 public static bool Demo;
 public static string DataFolder="";
 [STAThread] static void Main(string[] args)
 {
  Demo=args.Contains("--demo");
  DataFolder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GideonBingo70",Demo?"Demo":"Stage");Directory.CreateDirectory(DataFolder);
  using var mutex=new Mutex(true,"Local\\GideonBingo70"+(Demo?"-Demo":""),out bool first);
  using var wake=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\GideonBingo70-Wake"+(Demo?"-Demo":""));
  if(!first){wake.Set();return;}
  ApplicationConfiguration.Initialize();
  Application.ThreadException+=(_,e)=>Report(e.Exception);
  try{CoreWebView2Environment.GetAvailableBrowserVersionString();}catch(WebView2RuntimeNotFoundException){MessageBox.Show("需要 Microsoft Edge WebView2 Runtime 才能顯示遊戲。請安裝後重新開啟。\n\n按確定開啟 Microsoft 官方下載頁。","基甸賓果 70");System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("https://developer.microsoft.com/microsoft-edge/webview2/"){UseShellExecute=true});return;}
  Application.Run(new Controller(wake));
 }
 public static void Log(string text){try{File.AppendAllText(Path.Combine(DataFolder,"stage.log"),DateTimeOffset.Now.ToString("O")+" "+text+Environment.NewLine);}catch{}}
 public static void Report(Exception e){Log(e.GetType().Name+": "+e.Message);MessageBox.Show("操作未完成："+e.Message,"基甸賓果 70",MessageBoxButtons.OK,MessageBoxIcon.Warning);}
}
internal sealed class Settings
{
 public string[]? Screens{get;set;}
 public static Settings Load(){try{return JsonSerializer.Deserialize<Settings>(File.ReadAllText(Path.Combine(Program.DataFolder,"settings.json")))??new();}catch{return new();}}
 public void Save(){var p=Path.Combine(Program.DataFolder,"settings.json");File.WriteAllText(p+".tmp",JsonSerializer.Serialize(this));File.Move(p+".tmp",p,true);}
}
