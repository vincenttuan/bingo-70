using BingoStage;
int passed=0;void Check(string name,MonitorInfo[] screens,string[]? selected,params string[] expected){var result=MonitorPolicy.Select(screens,selected);if(!result.SequenceEqual(expected))throw new Exception(name+": "+string.Join(",",result));passed++;Console.WriteLine("PASS "+name);}
var a=new MonitorInfo("a",true);var b=new MonitorInfo("b",false);var c=new MonitorInfo("c",false);var d=new MonitorInfo("d",false);
Check("no displays",[],null);Check("primary fallback",[a],null,"a");Check("one extended display",[a,b],null,"b");Check("all three extended displays",[a,b,c,d],null,"b","c","d");Check("primary need not be first",[b,c,a,d],null,"b","c","d");Check("manual selection",[a,b,c,d],["c","d"],"c","d");Check("missing selection excluded",[a,b],["c"]);Check("duplicate selection removed",[a,b],["b","b"],"b");Check("single monitor ignores old selection",[a],["b"],"a");Console.WriteLine($"{passed} monitor policy tests passed.");

var gate=new ScreenCommandGate();int screenChecks=0;
void ScreenCheck(string name,bool actual,bool expected){if(actual!=expected)throw new Exception(name);screenChecks++;Console.WriteLine("PASS "+name);}
ScreenCheck("accept remote close",gate.TryAccept("one","tv-close",1000),true);
ScreenCheck("duplicate from another monitor rejected",gate.TryAccept("one","tv-close",1000),false);
ScreenCheck("restore accepted",gate.TryAccept("two","tv-show",2000),true);
ScreenCheck("delayed close cannot override restore",gate.TryAccept("late","tv-close",1500),false);
ScreenCheck("unknown command rejected",gate.TryAccept("bad","execute",3000),false);
ScreenCheck("empty identity rejected",gate.TryAccept("","tv-show",3000),false);
ScreenCheck("negative timestamp rejected",gate.TryAccept("negative","tv-show",-1),false);
ScreenCheck("invalid command does not consume a later valid identity",gate.TryAccept("bad","tv-close",3000),true);
if(gate.LastId!="bad")throw new Exception("Wrong acknowledgement identity");
Console.WriteLine($"{screenChecks} screen command policy tests passed.");
