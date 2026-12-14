namespace BingoStage;
public record MonitorInfo(string Id, bool Primary);
public static class MonitorPolicy
{
 public static string[] Select(IReadOnlyList<MonitorInfo> monitors, string[]? selected)
 {
  if(monitors.Count==0)return [];
  if(monitors.Count==1)return [monitors[0].Id];
  return selected is null ? monitors.Where(m=>!m.Primary).Select(m=>m.Id).ToArray() : selected.Where(id=>monitors.Any(m=>m.Id==id)).Distinct().ToArray();
 }
}
