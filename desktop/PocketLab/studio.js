// Concatenated with ui.js for compatibility with the existing Android transport.
function drawIcons(root){
 const paths={
  chat:'M21 12a8.5 8.5 0 0 1-9 8.5 10 10 0 0 1-4.2-1L3 21l1.5-4.9A8.5 8.5 0 0 1 3 12a9 9 0 1 1 18 0ZM8 10h8m-8 4h5',
  write:'M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7m-2-10 4 4-11 11-5 1 1-5Z',
  tune:'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h3m4 0h11M7 4h4v4H7zm7 6h4v4h-4zm-8 6h4v4H6z',
  expand:'M4 10V4h6m4 16h6v-6M4 4l6 6m4 4 6 6',
  shrink:'M10 4v6H4m10 10v-6h6M4 4l6 6m4 4 6 6',
  diagonal:'M6 18 18 6m-10 0h10v10',
  clip:'M21 10 11 20a6 6 0 0 1-8-9l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l8-8',
  stop:'M6 6h12v12H6z',
  copy:'M8 8h12v13H8zM15 5V3H3v12h2',
  check:'M4 12l5 5L20 6',

  cpu:'M6 5h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  chip:'M2 6h20v11H2zM6 17v2h9v-2M7 11.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M16 10h2m-2 3h2',
  files:'M3 7V5h6l2 2h10v12H3zM3 10h18',
  book:'M5 5a2 2 0 0 1 2-2h12v18H7a2 2 0 0 1-2-2ZM5 17h14M9 7h6M9 10h4',
  code:'m7 7-5 5 5 5m10-10 5 5-5 5m-3-14-4 18',
  vars:'M8 3H6v7l-3 2 3 2v7h2M16 3h2v7l3 2-3 2v7h-2M10 14l4-4m-4 0 4 4',
  box:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10M7 5l9 5',
  phone:'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm4 17h2',
  spark:'m10 3 2.3 6.7L19 12l-6.7 2.3L10 21l-2.3-6.7L1 12l6.7-2.3ZM19 2v5m-2.5-2.5h5M20 17v4m-2-2h4',
  bug:'M6 11a6 6 0 0 1 12 0v4a6 6 0 0 1-12 0zM8 6 5 3m11 3 3-3M3 9l3 2m12 0 3-2M3 15h3m12 0h3m-9 0v5M9 11h6',
  speed:'M3 17a10 10 0 1 1 18 0H3Zm9-3 5-6',
  plus:'M5 12h14M12 5v14', run:'M7 4v16l13-8Z', trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  reset:'M3 5v6h6M3.5 11a8.5 8.5 0 1 1 2 7',down:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  up:'M12 20V4m-7 7 7-7 7 7',search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5'
 };
 root.querySelectorAll('i[data-icon]:empty').forEach(e=>{
  const shape=e.dataset.icon;
  e.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" stroke-width="1.7" stroke="currentColor" fill="'+(shape==='run'?'currentColor':'none')+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[shape]+'"/></svg>';
 });
}
drawIcons(document);
const dock=$('dock'), wide=matchMedia('(min-width: 1010px)');
let currentPanel='runtime',isDockOpen=wide.matches;
function layoutDock(){
 if(dock.open)dock.close();
 document.body.classList.toggle('docked',wide.matches&&isDockOpen);
 if(isDockOpen){if(wide.matches){dock.show();if(dock.contains(document.activeElement))document.activeElement.blur()}else dock.showModal()}
 requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
}
function hidePanel(){isDockOpen=false;layoutDock()}
function showPanel(which){
 if(onPhone&&which==='projects')return;
 currentPanel=which;
 for(const b of dock.querySelectorAll('[data-panel]')){
  $(b.dataset.panel+'Tab').hidden=b.dataset.panel!==which;
  b.setAttribute('aria-pressed',String(b.dataset.panel===which))
 }
 if(!dock.open){isDockOpen=true;layoutDock()}
 if(which==='runtime'){inspect();pollUsage()}
 document.body.classList.toggle('aiOpen',which==='assistant');
 if(which==='assistant')pocketChat.open();
 requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
}
dock.oncancel=()=>{isDockOpen=false};
dock.addEventListener('close',()=>{if(!dock.open){isDockOpen=false;document.body.classList.remove('docked')}});
dock.onclick=e=>{if(e.target===dock&&e.clientX<dock.getBoundingClientRect().left)hidePanel()};
$('dockClose').onclick=hidePanel;
wide.onchange=()=>{isDockOpen=wide.matches;layoutDock()};
for(const b of dock.querySelectorAll('[data-panel]'))b.onclick=()=>showPanel(b.dataset.panel);
for(const b of $('rail').querySelectorAll('[data-pane]'))b.onclick=()=>openDrawer(+b.dataset.pane);
$('railProjects').onclick=()=>showPanel('projects');
$('linkPhone').onclick=pairPhone;
$('quickAI').onclick=()=>showPanel('assistant');
$('addText').onclick=()=>{if(!busy)insert('markdown',doc.cells.length)};
$('restart').onclick=()=>manage(connected?'reset':'reconnect');
$('deviceTest').onclick=()=>{
 if(busy)return;
 if(!wide.matches)hidePanel();
 const lines=['import torch','x = torch.tensor([[1., 2.], [3., 4.]]).to(device)','y = x @ x'];
 if(liveMode==='cuda')lines.push('assert y.is_cuda, "CUDA required"','torch.cuda.synchronize(device)','print(torch.cuda.get_device_name(device), torch.version.cuda)');
 lines.push('assert y.device.type == torch.device(device).type','assert y.cpu().tolist() == [[7., 10.], [15., 22.]]','print("Verified", y.device, y.cpu().tolist())');
 insert('code',selected+1,{cell_type:'code',source:lines.join('\n')});
};
function renderRuntime(r){
 for(const m of Object.keys(runtimeNames)){
  const b=$(m),active=r.mode===m&&r.alive,exists=r.available?.[m]||active;
  b.classList.toggle('on',active);b.setAttribute('aria-pressed',String(active));
  b.disabled=busy||changing||active||!exists||r.running;
  if(m==='container'||m==='project')b.hidden=!exists;
  b.querySelector('em').textContent=active?'Active':exists?'Select':'Not set up';
  if(m==='cpu')b.querySelector('small').textContent=active?'Python '+r.version:'Python';
  if(m==='cuda')b.querySelector('small').textContent=active&&r.proof?'PyTorch · CUDA '+r.proof.cuda:'PyTorch';
 }
 $('details').textContent=r.alive?(r.proof?.passed?r.adapter+' · Matrix check passed':r.mode==='cpu'?'Switching clears Python variables.':'Using '+r.adapter):'Python is disconnected. Reconnect to run a cell.';
 $('details').title=r.python||'';
 $('restart').title=connected?'Restart Python':'Reconnect';
 $('restart').setAttribute('aria-label',$('restart').title);
}
const historySamples=new Map();
function metric(label,value,pct,color,id){
 const entry=node($('metrics'),'div');entry.className='reading';
 const line=node(entry,'div');line.className='bar';
 node(line,'span',label);node(line,'strong',value);
 if(!Number.isFinite(pct))return;
 const bounded=Math.min(100,Math.max(0,pct));
 const meter=node(entry,'div');meter.className='track';
 const fill=node(meter,'div');fill.style.width=bounded+'%';fill.style.background=color;
 if(id){
  const series=historySamples.get(id)||[];series.push(bounded);
  if(series.length>48)series.shift();historySamples.set(id,series);
  if(series.length<2)return;
  const canvas=node(entry,'canvas');canvas.width=576;canvas.height=66;canvas.setAttribute('aria-hidden','true');
  const g=canvas.getContext('2d');g.strokeStyle=color;g.lineWidth=2.6;g.lineJoin='round';g.beginPath();
  series.forEach((v,i)=>g.lineTo(576*i/(series.length-1),63-.6*v));
  g.stroke();g.lineTo(576,66);g.lineTo(0,66);g.closePath();
  g.fillStyle=color+'20';g.fill();
 }
}
function showUsage(data){
 const [used,total]=data.ram,rows=Array.isArray(data.gpu)?data.gpu:[];
 $('metrics').replaceChildren();
 if(Number.isFinite(data.cpu)){
  if(busy&&!changing)peakCPU=Math.max(peakCPU||0,data.cpu);
  metric('CPU',data.cpu.toFixed(1)+'%',data.cpu,'#baf594','cpu')
 }
 metric('Memory',sizeText(used)+' / '+sizeText(total),100*used/total,'#9abaff');
 rows.forEach((g,i)=>{
  const heading=node($('metrics'),'div',g.name||'Windows GPU '+(i+1));heading.className='gpuTitle';
  if(g.driver)node(heading,'small','Driver '+g.driver);
  if(Number.isFinite(g.load)&&busy&&!changing)peakGPU=Math.max(peakGPU||0,g.load);
  metric('VRAM',(Number.isFinite(g.used)?sizeText(g.used):'—')+(g.total?' / '+sizeText(g.total):''),g.total&&Number.isFinite(g.used)?100*g.used/g.total:null,'#bd9dff');
  metric('GPU load',Number.isFinite(g.load)?g.load.toFixed(0)+'%':'—',g.load,'#7cded3',g.id||'gpu'+i);
  if(Number.isFinite(g.temp))metric('Temperature',g.temp+' °C',null,'');
 });
 if(!rows.length)node($('metrics'),'small','No GPU telemetry available.');
 const peaks=[];
 if(peakCPU!=null)peaks.push('CPU '+peakCPU.toFixed(1)+'%');
 if(peakGPU!=null)peaks.push('GPU '+peakGPU.toFixed(1)+'%');
 $('peaks').textContent=peaks.length?'Run peak · '+peaks.join(' · '):'';
 $('sampleStatus').textContent=new Date().toLocaleTimeString();
}
async function workbench(file,save){
 if(!file||file.size>32*1024*1024)throw Error('Choose a ZIP up to 32 MiB.');
 const r=await fetch(save?'/workbench-import':'/workbench-review',{method:'POST',headers:{'X-Key':document.querySelector('meta[name=key]').content,'Content-Type':'application/zip'},body:file});
 const result=await r.json();if(!r.ok)throw Error(result.error||'Could not read project.');return result
}
$('chooseArchive').onclick=()=>$('archive').click();
$('archive').onchange=async()=>{
 const file=$('archive').files[0];if(!file)return;
 $('archive').value='';const box=$('review');box.replaceChildren();$('reviewError').textContent='Reviewing…';$('chooseArchive').disabled=true;
 try{
  const r=await workbench(file,false);
  $('reviewError').textContent='';node(box,'h3',r.name);node(box,'small','Base image · '+r.image);
  for(const [label,values] of [['Notebooks',r.notebooks],['Python packages',r.requirements],['System packages',r.system_packages],['Manual review',r.manual_review.concat(r.execution_fields)]]){
   if(!values.length)continue;
   const group=node(box,'details');node(group,'summary',label+' ('+values.length+')');node(group,'pre',values.join('\n'));
   group.open=label==='Notebooks';
  }
  if(r.skipped)node(box,'small',r.skipped+' requirement lines need manual review.');
  node(box,'p','Only source cells and a review report will be saved. No packages or scripts will run.');
  const b=node(box,'button','Import copies');b.className='primary';
  b.onclick=async()=>{
   b.disabled=true;$('chooseArchive').disabled=true;
   try{
    const saved=await workbench(file,true);
    box.replaceChildren();node(box,'h3','Imported '+saved.saved.length+' notebooks');
    node(box,'p','Report saved in workspace/'+saved.folder+'. Inspect each notebook before running it.');
    if(saved.saved.length)node(box,'button','Open saved notebooks').onclick=()=>{if(!wide.matches)hidePanel();showShelf()};
   }catch(e){$('reviewError').textContent=e.message;b.disabled=false}
   finally{$('chooseArchive').disabled=false}
  }
 }catch(e){$('reviewError').textContent=e.message}
 finally{$('chooseArchive').disabled=false}
};
$('saveLock').onclick=async()=>{
 $('saveLock').disabled=true;$('lockFeedback').textContent='Reading versions…';
 try{
  const data=await api('environment');download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'pocketlab.json');
  $('lockFeedback').textContent=data.packages.length+' versions exported for '+data.system+'.'
 }catch(e){$('lockFeedback').textContent=e.message}
 finally{$('saveLock').disabled=false}
};
layoutDock();inspect();pollUsage();
setInterval(()=>{if(!busy&&!changing&&!document.hidden&&dock.open&&currentPanel==='runtime')inspect()},7000);
