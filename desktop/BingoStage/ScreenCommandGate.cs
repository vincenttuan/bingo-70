namespace BingoStage;
internal sealed class ScreenCommandGate
{
 public string LastId{get;private set;}="";
 private long latest=-1;
 private readonly HashSet<string> seen=[];
 private readonly Queue<string> order=[];
 public bool TryAccept(string id,string action,long issuedAt)
 {
  if(string.IsNullOrWhiteSpace(id)||id.Length>100||(action!="tv-close"&&action!="tv-show")||issuedAt<0||issuedAt<latest||seen.Contains(id))return false;
  latest=issuedAt;LastId=id;seen.Add(id);order.Enqueue(id);
  if(order.Count>100)seen.Remove(order.Dequeue());
  return true;
 }
}
