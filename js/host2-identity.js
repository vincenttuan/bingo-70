// Recheck verified token claims on every sign-in/out and token refresh.
// A slower check for an old account must never restore its access after sign-out.
export function watchStageIdentity(backend,{pending,ready,error}){
 let revision=0;
 const stop=backend.authChanged(async()=>{
  const current=++revision,user=backend.user();pending();
  try{
   const authorized=!!user&&await backend.allowed();
   if(current!==revision)return;
   ready({uid:user?.uid||null,email:user?.email||'',authorized});
  }catch(e){if(current===revision)error(e);}
 });
 return()=>{++revision;stop();};
}
