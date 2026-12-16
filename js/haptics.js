// One short pulse for an intentional action; unsupported devices stay fully usable.
const installedRoots=new WeakSet();
export function installHaptics(root=document,device=navigator){
 if(typeof device.vibrate!=='function'||installedRoots.has(root))return;
 installedRoots.add(root);
 const clickControls='button,summary,a[href],[role="button"],input[type="button"],input[type="submit"],input[type="reset"]';
 const changedControls='select,input[type="checkbox"],input[type="radio"],input[type="range"]';
 function feedback(event,selector){
  if(!event.isTrusted)return;
  const control=event.target?.closest?.(selector);
  if(!control||control.matches(':disabled')||control.closest('[inert],[aria-disabled="true"]'))return;
  try{device.vibrate(30);}catch{/* Haptics must never interrupt login or game actions. */}
 }
 // Capture before draw/approval handlers disable their button. Dynamic controls are included.
 root.addEventListener('click',event=>feedback(event,clickControls),{capture:true,passive:true});
 // Use change once, rather than vibrating repeatedly while a slider is being dragged.
 root.addEventListener('change',event=>feedback(event,changedControls),{capture:true,passive:true});
}
