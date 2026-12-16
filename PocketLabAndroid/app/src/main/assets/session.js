(()=>{
 if(window.pocketSessionReady)return;
 window.pocketSessionReady=true;
 const header=document.querySelector('header');
 const logOut=document.createElement('button');
 logOut.textContent='Log out';
 logOut.id='phoneLogout';
 logOut.style.cssText='font:600 13px system-ui;flex:none;padding:0 9px;color:#ffb8aa;background:#30232a;min-height:44px';
 header.append(logOut);
 const fit=()=>{
  header.querySelector('b').style.display=innerWidth<392?'none':'';
  logOut.style.padding=innerWidth<340?'0 5px':'0 9px';
 };
 fit();window.addEventListener('resize',fit);
 logOut.onclick=()=>PocketSession.logout();
 let pending=false, last='',checking=false;
 async function probe(){
  if(pending||document.hidden)return;
  pending=true;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
  let state;
  try{
   const r=await fetch('/progress',{cache:'no-store',signal:controller.signal});
   if(r.status===403)state='revoked';
   else if(!r.ok)state='lost';
   else{
    const info=await r.json();
    const stopped=info.alive===false || (info.alive==null&&document.getElementById('status').textContent.includes('Offline'));
    state=stopped&&!changing?'stopped':'online';
   }
  }catch{state='lost'}
  finally{clearTimeout(timer);pending=false}
  if(checking||document.hidden)return;
  if(state==='online' && last!=='online' && !busy)inspect();
  last=state;
  PocketSession.state(state);
 }
 window.pocketCheck=probe;
 window.pocketResume=async()=>{
  if(checking)return;
  checking=true;
  try{await manage('reconnect')}finally{checking=false;probe()}
 };
 document.addEventListener('visibilitychange',probe);
 setInterval(probe,3500);
 probe();
})();
