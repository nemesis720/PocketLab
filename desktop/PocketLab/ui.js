'use strict';
const $=id=>document.getElementById(id), key='pocketlab-v1';
const sample={title:'Signal lab',cells:[
'import platform\nprint(platform.node())\nprint("Python", platform.python_version())',
'import numpy as np\nimport matplotlib.pyplot as plt\nx = np.linspace(0, 10, 500)\ny = np.sin(4*x) * np.exp(-x/4)',
'plt.style.use("dark_background")\nplt.figure(figsize=(6, 3))\nplt.plot(x, y, color="#bafa88")\nplt.fill_between(x, y, alpha=.2)\nplt.title("Damped oscillation")\nplt.show()'
].map(source=>({source,cell_type:'code'}))};
const keywords='False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case'.split(' ');
const builtin='abs all any bool bytes callable chr complex dict dir enumerate eval exec filter float format frozenset getattr globals hasattr hash help hex id input int isinstance issubclass iter len list locals map max min next object open ord pow print property range repr reversed round set slice sorted str sum super tuple type vars zip Exception RuntimeError ValueError TypeError IndexError KeyError'.split(' ');
const commonMembers={
 np:'array arange asarray cos concatenate exp linspace load mean ones random reshape save sin sqrt std sum zeros',
 torch:'arange cat cuda device float32 load manual_seed matmul nn ones optim rand randn save tensor zeros',
 plt:'axis figure grid imshow legend plot scatter show subplots title xlabel ylabel',
 pd:'DataFrame Series concat read_csv read_excel read_json'
};
let members={}, knownNames=[];
function paintCode(pre,source){
 const tokens=/#.*|(?:[rubf]{0,2})(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|\b(?:0x[\da-f_]+|\d[\d_]*(?:\.[\d_]*)?(?:e[+-]?\d+)?)\b|[A-Za-z_]\w*/gi;
 const part=document.createDocumentFragment();
 let start=0;
 for(const m of source.matchAll(tokens)){
  const t=m[0],kind=t[0]==='#'?'comment':/["']/.test(t)?'str':/^\d/.test(t)?'num':keywords.includes(t)?'kw':builtin.includes(t)||source[m.index+t.length]==='('?'fn':'';
  if(!kind)continue;
  part.append(source.slice(start,m.index));
  const span=document.createElement('span');span.className=kind;span.textContent=t;part.append(span);
  start=m.index+t.length;
 }
 part.append(source.slice(start)+'\n');pre.replaceChildren(part);
}
function editor(ta,c){
 const holder=document.createElement('div'),pre=document.createElement('pre'),bar=document.createElement('div');
 holder.className='editor';pre.className='paint';pre.setAttribute('aria-hidden','true');
 bar.className='suggest';bar.setAttribute('aria-label','Code suggestions');
 ta.before(holder);holder.append(pre,ta);holder.after(bar);
 ta.autocomplete='off';ta.wrap='soft';
 const sync=()=>{pre.style.width=ta.clientWidth?ta.clientWidth+'px':'100%';pre.scrollTop=ta.scrollTop;pre.scrollLeft=ta.scrollLeft};
 ta.onscroll=sync;
 const refresh=()=>{paintCode(pre,ta.value);sync()};
 let choices=[],active=0,begin=0,end=0;
 function close(){bar.replaceChildren();choices=[];active=0}
 function accept(i){
  const word=choices[i];if(!word)return;
  ta.focus();ta.setRangeText(word,begin,end,'end');close();ta.oninput();close();
 }
 function suggest(force=false){
  close();
  if(ta.selectionStart!==ta.selectionEnd||ta.disabled||document.activeElement!==ta)return;
  end=ta.selectionStart;
  const left=ta.value.slice(0,end);
  const m=left.match(/(?:([A-Za-z_]\w*)\.)?([A-Za-z_]\w*|)$/);
  if(!m)return;
  const prefix=m[2],base=m[1];
  if(!force&&!base&&prefix.length<2)return;
  begin=end-prefix.length;
  const options=base?(Object.hasOwn(members,base)?members[base]:Object.hasOwn(commonMembers,base)?commonMembers[base].split(' '):[]):
    [...knownNames,...builtin,...keywords,'device','numpy','torch','matplotlib','pandas',...doc.cells.flatMap(cell=>cell.source.match(/[A-Za-z_]\w*/g)||[])];
  choices=[...new Set(options)].filter(w=>w.startsWith(prefix)&&w!==prefix).slice(0,12);
  choices.forEach((w,i)=>{
   const b=document.createElement('button');b.textContent=w;b.type='button';
   if(!i)b.className='choiceNow';b.onmousedown=e=>e.preventDefault();
   b.onclick=()=>accept(i);bar.append(b)
  });
 }
 const input=ta.oninput,keydown=ta.onkeydown;
 ta.oninput=e=>{input();refresh();if(!e?.isComposing)suggest()};
 ta.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.ctrlKey&&e.code==='Space'){e.preventDefault();suggest(true);return}
  if(choices.length){
   if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();accept(active);return}
   if(['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault();bar.children[active].className='';
    active=(active+(e.key==='ArrowUp'?-1:1)+choices.length)%choices.length;
    const b=bar.children[active];b.className='choiceNow';bar.scrollLeft=Math.max(0,b.offsetLeft-bar.offsetLeft-30);return
   }
   if(!['Shift','Control'].includes(e.key))close()
  }
  keydown(e)
 };
 ta.addEventListener('pointerdown',close);
 ta.addEventListener('blur',()=>setTimeout(()=>{if(!bar.contains(document.activeElement))close()},150));
 refresh();
}
let activeBook=null,writing=false,editVersion=0;
function duration(t){return t<1?Math.round(t*1000)+' ms':t.toFixed(2)+' s'}
function showTime(cell,el){
 const t=cell.metadata?.pocketlab?.seconds;
 el.querySelector('.elapsed').textContent=Number.isFinite(t)?'Execution time · '+duration(t):'';
}
async function savePC(asCopy=false){
 if(writing||busy)return;
 const previous=activeBook,source=doc;
 let name=previous?.name;
 if(!name||asCopy){
  const suggested=doc.title.trim()||'Untitled';
  const input=await ask(asCopy?'Save a copy':'Save to PC','Your notebook will be saved in workspace/notebooks.','Save',{label:'Notebook name',value:suggested+(asCopy&&previous?' copy':''),icon:'save'});
  if(!input?.trim())return;
  name=input.trim().replace(/\.ipynb$/i,'')+'.ipynb'
 }
 const version=editVersion;
 writing=true;$('note').textContent='Saving to PC…';
 try{
  const answer=await api('save-book',{name,book:notebook(),revision:name===previous?.name&&!asCopy?previous.revision:null});
  if(doc!==source)return;
  activeBook={name,revision:answer.revision};
  $('note').textContent=name+(version===editVersion?' · Saved on PC':' · Newer changes in browser draft')
 }catch(err){if(doc===source)$('note').textContent='PC save failed. '+err.message}
 finally{writing=false}
}
async function showShelf(){
 const shelf=$('shelf'),box=$('libraryList');
 if(!shelf.open)shelf.showModal();
 box.textContent='Loading…';
 try{
  const r=await api('books');box.replaceChildren();
  if(!r.books.length)box.textContent='No saved notebooks yet. Use File → Save to PC.';
  for(const f of r.books){
   const b=node(box,'button',f.name);
   node(b,'small',sizeText(f.size)+' · '+new Date(f.modified*1000).toLocaleString());
   b.onclick=async()=>{
    try{
     const r=await api('book',{name:f.name});
     const next=readNotebook(r.book,f.name.slice(0,-6));
     if(await replaceDraft(next)){
      activeBook={name:f.name,revision:r.revision};shelf.close();
      $('note').textContent=f.name+' · Opened from PC'
     }
    }catch(err){box.textContent=err.message}
   }
  }
 }catch(err){box.textContent=err.message}
}
let sampling=false,peakCPU=null,peakGPU=null;
function showUsage(data){
 const [used,total]=data.ram;
 if(!Number.isFinite(used)||!Number.isFinite(total)||total<=0)throw Error('No RAM reading from server');
 const rows=(Array.isArray(data.gpu)?data.gpu:data.gpu?[data.gpu]:[]).filter(g=>g&&typeof g==='object');
 $('metrics').replaceChildren();
 metric('System RAM',sizeText(used)+' / '+sizeText(total),100*used/total);
 if(Number.isFinite(data.cpu)){
  if(busy&&!changing)peakCPU=Math.max(peakCPU||0,data.cpu);
  metric('CPU load',data.cpu.toFixed(1)+'%',data.cpu)
 }
 rows.forEach((g,i)=>{
  if(Number.isFinite(g.load)&&busy&&!changing)peakGPU=Math.max(peakGPU||0,g.load);
  metric('GPU counter '+(i+1)+' · dedicated memory',
         (Number.isFinite(g.used)?sizeText(g.used):'Memory unavailable')+' · '+
         (Number.isFinite(g.load)?g.load.toFixed(1)+'% busiest engine':'Load unavailable'),g.load)
 });
 if(!rows.length)metric('GPU load','Unavailable');
 const peaks=[];
 if(peakCPU!=null)peaks.push('CPU '+peakCPU.toFixed(1)+'%');
 if(peakGPU!=null)peaks.push('GPU '+peakGPU.toFixed(1)+'%');
 $('peaks').textContent=peaks.length?'Sampled peak during run · '+peaks.join(' · '):'';
 $('sampleStatus').textContent=new Date().toLocaleTimeString()+' · '+(data.monitor||'Restart PocketLab with the updated app.py');
}
async function pollUsage(){
 if(sampling||document.hidden||(!busy&&!(drawer.open&&pane===3)))return;
 sampling=true;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3500);
 try{
  const response=await fetch('/resources',{method:'POST',headers:{'X-Key':document.querySelector('meta[name=key]').content,'Content-Type':'application/json'},body:'{}',signal:controller.signal});
  if(response.status===403)throw Error('Reload this tab to reconnect.');
  if(!response.ok)throw Error('HTTP '+response.status+' · Restart the updated app.py.');
  showUsage(await response.json());
 }catch(e){$('sampleStatus').textContent='Readings paused · '+e.message}
 finally{clearTimeout(timer);sampling=false}
}
function readNotebook(nb,title){
 if(nb.nbformat!==4||!Array.isArray(nb.cells))throw Error('Choose a version 4 notebook.');
 const cells=nb.cells.map(c=>{
 const source=Array.isArray(c.source)?c.source.join(''):c.source;
 if(typeof source!=='string'||!['code','markdown'].includes(c.cell_type)||!Array.isArray(c.outputs||[])||(c.outputs||[]).some(o=>!o||typeof o!=='object'||(o.traceback&&!Array.isArray(o.traceback))))throw Error('Invalid cell. Only code and Markdown are supported.');
 return {...c,source}
 });
 return {title,cells,metadata:nb.metadata,minor:Math.min(4,nb.nbformat_minor??4)}
}
let connected=false;
let selected=0, deleted=null;
let doc, busy=false, epoch=0, count=0;
try{doc=JSON.parse(localStorage.getItem(key))}catch{}
doc ||= sample;
function persist(){
 editVersion++;doc.title=$('title').value;
 try{localStorage.setItem(key,JSON.stringify({...doc,cells:doc.cells.map(({cell_type,source})=>({cell_type,source})),metadata:undefined}));$('note').textContent=activeBook?activeBook.name+' · Draft on device · Save to PC to update':'Python · Source saved on this device'}
 catch{$('note').textContent='Storage unavailable. Export to keep changes.'}
}
$('title').oninput=persist;
async function api(path,data={}){
 const res=await fetch('/'+path,{method:'POST',headers:{'X-Key':document.querySelector('meta[name=key]').content,'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(res.status===403)throw Error(window.PocketTransport?'Access ended. Pair your phone again.':'Reload to reconnect to Python.');
 if(res.status===503)throw new TypeError('PC unreachable');
 const val=await res.json(); if(!res.ok)throw Error(val.error||'Request failed');return val;
}
function toggle(active){
 busy=active;
 document.querySelectorAll('.run,.del,textarea,#add,#open,#all').forEach(e=>e.disabled=active);
 setStatus(active?'Running':connected?'Ready':'Offline');
}
function setStatus(label){
 $('status').textContent='● '+label;
 $('mode').dataset.state=['Offline','Check PC'].includes(label)?'offline':label==='Ready'?'ready':'busy';
}
function fail(err){toggle(false);setStatus('Check PC');$('msg').textContent=err.message;inspect()}
function build(c){
 const el=document.createElement('section');
 el.innerHTML='<div class="row"><button class="run" aria-label="Run cell">▶</button><span class="label"></span><button class="del" aria-label="Delete cell">×</button></div><textarea aria-label="Cell source" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea><div class="result"></div><small class="elapsed"></small>';
 const ta=el.querySelector('textarea'),run=el.querySelector('.run'),label=el.querySelector('.label');
 const code=c.cell_type==='code';
 run.hidden=!code;label.textContent=code?'[ ]  Python':'Markdown · source';
 ta.value=c.source;
 el.onpointerdown=ta.onfocus=()=>select(doc.cells.indexOf(c));
 const printed=document.createElement('pre');printed.className='printSource';printed.textContent=c.source;
 el.insertBefore(printed,ta);
 showOutput(c,el);showTime(c,el);
 function resize(){ta.style.height='auto';ta.style.height=Math.min(550,ta.scrollHeight+4)+'px'}
 ta.oninput=()=>{c.source=printed.textContent=ta.value;clearCell(c);showTime(c,el);el.querySelector('.result').replaceChildren();resize();persist();if(code)label.textContent='[ ]  Edited'};
 ta.onkeydown=e=>{
 if(e.key==='Tab'){e.preventDefault();ta.setRangeText('    ',ta.selectionStart,ta.selectionEnd,'end');ta.oninput()}
 if(e.shiftKey&&e.key==='Enter'&&code){e.preventDefault();execute([c])}
 };
 el.querySelector('.del').onclick=async()=>{if(!c.source||await ask('Delete cell?','This removes the cell and its output. Use Edit → Undo delete to restore it.','Delete',{icon:'delete',risk:true})){selected=doc.cells.indexOf(c);deleted={index:selected,c};doc.cells.splice(selected,1);render()}};
 run.onclick=()=>execute([c]);
 if(code)editor(ta,c);
 $('cells').append(el);resize();if(code)ta.onscroll();return ta;
}
function render(){$('title').value=doc.title;$('cells').replaceChildren();doc.cells.forEach(build);select(selected);persist()}
render();
$('closeBooks').onclick=()=>$('shelf').close();
window.addEventListener('resize',()=>document.querySelectorAll('textarea').forEach(ta=>{
 const y=ta.scrollTop;ta.style.height='auto';ta.style.height=Math.min(550,ta.scrollHeight+4)+'px';ta.scrollTop=y;if(ta.onscroll)ta.onscroll();
}));
async function execute(list){
 if(busy)return;
 if(!connected){$('msg').textContent='Use Runtime → Reconnect to start Python.';return}
 const current=++epoch;peakCPU=peakGPU=null;toggle(true);pollUsage();$('msg').textContent='';
 try{
 for(const cell of list){
 if(cell.cell_type!=='code')continue;
 const el=$('cells').children[doc.cells.indexOf(cell)],label=el.querySelector('.label'),out=el.querySelector('.result');
 clearCell(cell);showTime(cell,el);const started=performance.now();label.textContent='[*]  Running';out.replaceChildren();
 let r=await api('run',{code:cell.source});const id=r.id;
 if(navigator.userAgent.includes('PocketLabAndroid'))prompt('__pocketlab_watch__',id);
 while(r.running&&current===epoch){await new Promise(done=>setTimeout(done,220));if(current!==epoch)return;el.querySelector('.elapsed').textContent='Running · '+duration((performance.now()-started)/1000);try{r=await api('status')}catch(err){
 if(!(err instanceof TypeError)||!window.PocketTransport)throw err;
 label.textContent='Reconnecting…';await new Promise(done=>setTimeout(done,2400));continue
 }label.textContent='[*]  Running'}
 if(current!==epoch)return;
 if(r.id!==id)throw Error('Session changed. Use one tab at a time.');
 cell.execution_count=++count;
 cell.outputs=[];
 if(r.text)cell.outputs.push({output_type:'stream',name:r.failed?'stderr':'stdout',text:r.text});
 for(const png of r.images)cell.outputs.push({output_type:'display_data',metadata:{},data:{'image/png':png}});
 showOutput(cell,el);
 cell.metadata={...cell.metadata,pocketlab:{seconds:r.elapsed}};
 showTime(cell,el);editVersion++;
 if(activeBook)$('note').textContent=activeBook.name+' · Save to PC to update outputs';
 if(r.failed){el.scrollIntoView({block:'nearest'});break}
 }
 toggle(false);inspect()
 }catch(e){if(current===epoch)fail(e)}
}
async function manage(action){
 if(changing||busy&&action==='reconnect')return;
 if(action==='reset'&&!(await ask('Restart Python?','Running code will stop. Variables and outputs will clear. Your code stays.','Restart',{risk:true,icon:'restart'})))return;
 if(action==='disconnect'&&!(await ask('Disconnect runtime?','Running code will stop and variables will clear. Your notebook, outputs and files are kept.','Disconnect',{risk:true,icon:'stop'})))return;
 changing=true;++epoch;++infoSeq;toggle(true);
 setStatus(action==='disconnect'?'Stopping':'Connecting');
 try{
  await api(action);
  connected=action!=='disconnect';
  if(action!=='reconnect'){count=0;deleted=null}
  if(action==='reset')doc.cells.forEach(clearCell);
  render();
  $('msg').textContent=connected?'':'Runtime disconnected. Choose Runtime → Reconnect to start Python.';
 }catch(e){$('msg').textContent=e.message}
 finally{changing=false;toggle(false);await inspect()}
}
$('add').onclick=()=>insert('code',doc.cells.length);
$('all').onclick=()=>execute(doc.cells);
function clearCell(c){
 if(c.cell_type==='code'){c.outputs=[];c.execution_count=null;if(c.metadata?.pocketlab)delete c.metadata.pocketlab}
}
function select(i){
 selected=Math.max(0,Math.min(i,doc.cells.length-1));
 [...$('cells').children].forEach((el,j)=>el.classList.toggle('selected',j===selected));
}
function showOutput(c,el){
 if(c.cell_type!=='code')return;
 const out=el.querySelector('.result');out.replaceChildren();
 let failed=false;
 for(const o of c.outputs||[]){
 const data=o.data||{};
 if(o.output_type==='error'||o.name==='stderr')failed=true;
 const value=o.traceback?.join('\n')||o.text||data['text/plain'];
 if(value){const pre=document.createElement('pre');pre.textContent=Array.isArray(value)?value.join(''):value;out.append(pre)}
 if(data['image/png']){const img=new Image();img.alt='Figure from Python';img.src='data:image/png;base64,'+[data['image/png']].flat().join('');out.append(img)}
 }
 out.classList.toggle('error',failed);
 el.querySelector('.label').textContent='['+(c.execution_count??' ')+']  '+(failed?'Error':c.execution_count!=null?'Done':'Python');
}
function insert(type,index,cell){
 doc.cells.splice(index,0,cell||{cell_type:type,source:''});
 selected=index;render();focusCell();
}
function focusCell(){
 const el=$('cells').children[selected];if(!el)return;
 el.querySelector('textarea').focus();el.scrollIntoView({block:'center'});
}
function move(delta){
 const i=selected+delta;
 if(i<0||i>=doc.cells.length)return;
 doc.cells.splice(i,0,doc.cells.splice(selected,1)[0]);selected=i;render();focusCell()
}
function notebook(){
 return {nbformat:4,nbformat_minor:4,metadata:doc.metadata||{kernelspec:{display_name:'Python 3',language:'python',name:'python3'}},
 cells:doc.cells.map(({id,...c})=>({metadata:{},...(c.cell_type==='code'?{outputs:[],execution_count:null}:{}),...c}))}
}
function pythonSource(){
 return doc.cells.map(c=>c.cell_type==='code'?'# %%\n'+c.source:'# %% [markdown]\n'+c.source.split(/\r?\n/).map(line=>'# '+line).join('\n')).join('\n\n')+'\n'
}
function download(blob,ext){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);
 a.download=(doc.title.trim()||'Notebook').replace(/[\\/:*?"<>|]/g,'_')+'.'+ext;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('save').onclick=()=>download(new Blob([JSON.stringify(notebook(),null,2)],{type:'application/octet-stream'}),'ipynb');
async function pdf(){
 $('msg').textContent='Creating PDF…';
 try{
 const reply=await fetch('/pdf',{method:'POST',headers:{'X-Key':document.querySelector('meta[name=key]').content,'Content-Type':'application/json'},body:JSON.stringify({title:doc.title,cells:doc.cells})});
 if(!reply.ok)throw Error((await reply.json()).error||'Reload to reconnect.');
 download(await reply.blob(),'pdf');$('msg').textContent=''
 }catch(err){$('msg').textContent=err.message+' Try File → Print.'}
}
$('open').onclick=()=>$('file').click();
async function replaceDraft(next){
 if(busy||!(await ask('Replace this draft?','Save first to keep your current work. Python variables stay until restart. Only run code you trust.','Replace',{risk:true,icon:'switch'})))return;
 activeBook=null;doc=next;deleted=null;selected=0;render();$('msg').textContent='';window.scrollTo(0,0);return true
}
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;e.target.value='';
 try{
 const title=f.name.replace(/\.(ipynb|py)$/i,''),text=await f.text();
 if(/\.py$/i.test(f.name))return replaceDraft({title,cells:[{source:text,cell_type:'code'}]});
 const nb=JSON.parse(text);
 replaceDraft(readNotebook(nb,title));
 }catch(err){$('msg').textContent=err.message}
};
const panel=$('panel'),tabs=[...document.querySelectorAll('nav > button')];
function closeMenu(){
 panel.hidden=true;tabs.forEach(t=>t.setAttribute('aria-expanded','false'))
}
function menu(tab,name){
 const c=doc.cells[selected],none=!c;
 const entries={
 File:[
 ['New notebook',()=>replaceDraft({title:'Untitled',cells:[{cell_type:'code',source:''}]})],
 ['Open from PC…',showShelf],['Save to PC',()=>savePC()],['Save as…',()=>savePC(true)],null,
 ['Open from device…',()=>$('open').click()],
 ['Rename…',()=>{$('title').focus();$('title').select()}],
 ['Save draft',()=>{persist();if($('note').textContent.includes('Source saved'))$('note').textContent+=' · '+new Date().toLocaleTimeString()}],
 null,['Download  ›',()=>menu(tab,'Download')],['Print…',()=>window.print()]],
 Download:[['‹  File',()=>menu(tab,'File')],null,['Notebook  (.ipynb)',()=>$('save').click()],['Python script  (.py)',()=>download(new Blob([pythonSource()],{type:'text/plain'}),'py')],['Download as PDF  (.pdf)',pdf]],
 Edit:[['Duplicate cell',()=>insert(c.cell_type,selected+1,{cell_type:c.cell_type,source:c.source}),none],
 ['Move cell up',()=>move(-1),!selected],['Move cell down',()=>move(1),selected>=doc.cells.length-1],
 ['Delete cell',()=>$('cells').children[selected].querySelector('.del').click(),none],
 ['Undo delete',()=>{insert(deleted.c.cell_type,deleted.index,deleted.c);deleted=null},!deleted],
 null,['Clear all outputs',async()=>{if(await ask('Clear all outputs?','This removes results from every cell. Your code and variables stay.','Clear outputs',{risk:true,icon:'clear'})){doc.cells.forEach(clearCell);render()}}]],
 View:[['Notebook sidebar',()=>openDrawer(0)],['Find in notebook',()=>openDrawer(2)],null,[document.body.classList.contains('hideOutputs')?'Show outputs':'Hide outputs',()=>document.body.classList.toggle('hideOutputs')],
 [document.body.classList.contains('large')?'Standard text':'Larger text',()=>{document.body.classList.toggle('large');render()}],
 ['Go to top',()=>window.scrollTo(0,0)],['Go to bottom',()=>window.scrollTo(0,document.body.scrollHeight)]],
 Insert:[['Code cell above',()=>insert('code',selected)],['Code cell below',()=>insert('code',none?0:selected+1)],['Markdown cell below',()=>insert('markdown',none?0:selected+1)]],
 Runtime:[...(document.querySelector('meta[name=key]').content==='phone'||navigator.userAgent.includes('PocketLabAndroid')?[]:[['Pair phone',pairPhone,false,true]]),['Resource usage',()=>{openDrawer(3);$('metrics').scrollIntoView({block:'center'})},false,true],['Insert CPU/GPU test',()=>insert('code',doc.cells.length,{cell_type:'code',source:"# Run this same cell once per runtime. Change repeats for longer testing.\ndef pocketlab_benchmark(repeats=10):\n    import sys, time, statistics\n    import numpy as np\n    print(\"Python:\", sys.executable)\n    print(\"Selected device:\", device)\n    a, b = np.random.default_rng(42).standard_normal((2,2048,2048), dtype=np.float32)\n    expected = a[:4].astype(float) @ b[:, :4].astype(float)\n    try:\n        import torch\n    except ModuleNotFoundError as err:\n        if err.name != 'torch' or str(device) != 'cpu':\n            raise\n        print('NumPy CPU fallback. Compare like for like using PyTorch on both.')\n        def batch(n):\n            for _ in range(n):\n                result = a @ b\n            return result[:4,:4], 'cpu'\n    else:\n        print('PyTorch:', torch.__version__)\n        if torch.device(device).type == 'privateuseone':\n            import torch_directml\n            print('GPU:', torch_directml.device_name(torch.device(device).index or 0))\n        x, y = torch.from_numpy(a).to(device), torch.from_numpy(b).to(device)\n        def batch(n):\n            for _ in range(n):\n                result = x @ y\n            # Read back one result per batch to wait for the device.\n            return result.cpu().numpy()[:4,:4], str(result.device)\n    batch(2)\n    times=[]\n    for _ in range(5):\n        start=time.perf_counter()\n        actual, label=batch(repeats)\n        times.append(1000*(time.perf_counter()-start)/repeats)\n    print('Result device:',label)\n    print('Products timed:',5*repeats)\n    print('Median ms per product:',round(statistics.median(times),3))\n    print('Timed seconds:',round(sum(times)*repeats/1000,3))\n    print('16 reference values match:',np.allclose(actual,expected,atol=0.01,rtol=0.001))\npocketlab_benchmark()\n"})],['Change runtime type…',()=>openDrawer(3)],['Insert device test',()=>insert('code',doc.cells.length,{cell_type:'code',source:"import sys\nimport torch\nprint(\"Python\", sys.executable)\nprint(\"PyTorch\", torch.__version__)\nx = torch.tensor([2., 3.]).to(device)\ny = x * x\nprint(\"Device\", y.device)\nprint(\"Result\", y.cpu().tolist())\nassert y.cpu().tolist() == [4.0, 9.0]\n"})],null,['Run selected cell',()=>execute([c]),c?.cell_type!=='code'],['Run all',()=>$('all').click()],['Run from selected cell',()=>execute(doc.cells.slice(selected)),none],null,['Reconnect',()=>manage('reconnect')],[busy?'Stop and restart':'Restart Python',()=>manage('reset'),changing||!connected,true],['Disconnect and delete runtime',()=>manage('disconnect'),changing||!connected,true]]
 };
 closeMenu();tab.setAttribute('aria-expanded','true');panel.replaceChildren();
 for(const item of entries[name]){
 if(!item){panel.append(document.createElement('hr'));continue}
 const [label,action,disabled,allowBusy]=item,btn=document.createElement('button');
 if(['Delete cell','Clear all outputs','Disconnect and delete runtime'].includes(label))btn.dataset.risk='';
 btn.textContent=label;btn.disabled=!!disabled||(busy&&!allowBusy);
 btn.onclick=()=>{closeMenu();action()};panel.append(btn)
 }
 panel.style.left=tab.offsetLeft+'px';panel.hidden=false;
 panel.style.left=Math.max(5,Math.min(tab.offsetLeft,tab.parentElement.clientWidth-panel.offsetWidth-6))+'px'
}
tabs.forEach(t=>{t.setAttribute('aria-expanded','false');t.onclick=()=>t.getAttribute('aria-expanded')==='true'?closeMenu():menu(t,t.textContent)});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('nav'))closeMenu()});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')closeMenu();
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(!document.querySelector('dialog[open]'))savePC(e.shiftKey)}
});
// Workspace drawer
let pane=0,folder='',folderEntries=[],changing=false,infoSeq=0;
const drawer=$('drawer'),drawerTabs=[...$('drawerTabs').children];
const note=text=>$('notice').textContent=text;
const node=(parent,tag,text='')=>{
 const el=document.createElement(tag);el.textContent=text;parent.append(el);return el
};
function button(parent,label,fn){
 const b=node(parent,'button',label);
 b.onclick=async()=>{try{await fn()}catch(e){note(e.message)}};
 return b
}
function sizeText(n){
 return n>=1073741824?(n/1073741824).toFixed(2)+' GiB':n>=1048576?(n/1048576).toFixed(1)+' MiB':n>=1024?(n/1024).toFixed(1)+' KiB':n+' B'
}
function openDrawer(i){
 pane=i;note('');
 if(!drawer.open)drawer.showModal();
 drawerTabs.forEach((t,j)=>{t.classList.toggle('active',j===i);$('pane'+j).hidden=i!==j});
 if(i===0)listFiles(folder);
 if(i===3){drawer.scrollTop=0;pollUsage()}
 if(i===1||i===3)inspect();
 if(i===2){search();$('find').focus()}
}
drawerTabs.forEach((t,i)=>t.onclick=()=>openDrawer(i));
$('tools').onclick=()=>openDrawer(0);
$('mode').onclick=()=>openDrawer(3);
$('drawerClose').onclick=()=>drawer.close();
drawer.onclick=e=>{if(e.clientX>drawer.getBoundingClientRect().right)drawer.close()};
function search(){
 const q=$('find').value.toLowerCase(),box=$('matches');box.replaceChildren();
 if(!q)return;
 doc.cells.forEach((c,i)=>{
 const out=$('cells').children[i].querySelector('.result').textContent;
 for(const [name,text] of [['Source',c.source],['Output',out]]){
 const at=text.toLowerCase().indexOf(q);if(at<0)continue;
 button(box,'Cell '+(i+1)+' · '+name+'\n'+text.slice(Math.max(0,at-32),at+72),()=>{
 drawer.close();select(i);focusCell();
 if(name==='Source')$('cells').children[i].querySelector('textarea').setSelectionRange(at,at+q.length);
 else{document.body.classList.remove('hideOutputs');$('cells').children[i].querySelector('.result').scrollIntoView({block:'center'})}
 })
 }
 });
 if(!box.children.length)node(box,'p','No matches')
}
$('find').oninput=search;
const joinPath=name=>folder?folder+'/'+name:name;
async function listFiles(path){
 try{
 const r=await api('files',{path});folderEntries=r.files;folder=path;
 $('path').textContent='workspace / '+folder;$('up').disabled=!folder;
 $('filter').value='';showFiles()
 }catch(e){note(e.message);if(path)await listFiles('')}
}
function showFiles(){
 const box=$('listing');box.replaceChildren();
 for(const f of folderEntries){
 if(!f.name.toLowerCase().includes($('filter').value.toLowerCase()))continue;
 const path=joinPath(f.name),line=node(box,'div');
 node(line,'code',f.name);node(line,'small',f.folder?'Folder':sizeText(f.size));
 const actions=node(line,'div');actions.className='row';
 if(f.folder)button(actions,'Open',()=>listFiles(path));
 else button(actions,'Download',async()=>{
 const blob=await transfer('download',path);
 const a=node(document.body,'a');a.href=URL.createObjectURL(blob);a.download=f.name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 });
 button(actions,'Copy path',async()=>{try{await navigator.clipboard.writeText(path);note('Copied '+path)}catch{await ask('Copy path','Select the path and copy it.','Done',{value:path,readOnly:true,label:'Relative path'})}})
 }
 if(!box.children.length)node(box,'p',folderEntries.length?'No matches':'Empty folder')
}
$('filter').oninput=showFiles;
$('up').onclick=()=>listFiles(folder.split('/').slice(0,-1).join('/'));
$('refresh').onclick=()=>listFiles(folder);
$('mkdir').onclick=async()=>{
 const name=(await ask('New folder','Create a folder in '+(folder||'your workspace')+'.','Create',{value:'',label:'Folder name',icon:'folder'}))?.trim();if(!name)return;
 try{await api('folder',{path:joinPath(name)});await listFiles(folder)}catch(e){note(e.message)}
};
async function transfer(action,path,file){
 const res=await fetch('/'+action,{method:'POST',headers:{'X-Key':document.querySelector('meta[name=key]').content,'X-Path':encodeURIComponent(path)},body:file||''});
 if(!res.ok)throw Error((await res.json()).error||'Transfer failed');
 return res.blob()
}
$('upload').onclick=()=>$('pick').click();
$('pick').onchange=async e=>{
 const batch=[...e.target.files],dest=folder;e.target.value='';$('upload').disabled=true;
 let done=0,errors=[];
 for(const f of batch){
 note('Uploading '+f.name+' · '+sizeText(f.size));
 try{
 if(f.size>2147483648)throw Error('Maximum 2 GiB per file');
 await transfer('upload',dest?dest+'/'+f.name:f.name,f);done++
 }catch(err){errors.push(f.name+' · '+err.message)}
 }
 $('upload').disabled=false;note(['Uploaded '+done+' of '+batch.length,...errors].join('\n'));await listFiles(folder)
};
function metric(label,value,percent){
 const row=node($('metrics'),'div');row.className='metric';node(row,'small',label);node(row,'div',value);
 if(Number.isFinite(percent)){const bar=node(row,'meter');bar.max=100;bar.value=percent}
}
async function inspect(){
 const seq=++infoSeq;
 try{
 const r=await api('info');if(seq!==infoSeq||changing)return;
 connected=r.alive;members=r.alive?r.members||{}:{};knownNames=r.alive?(r.variables||[]).map(v=>v.name):[];
 $('deviceName').textContent=r.mode.toUpperCase();
 if(!busy)setStatus(!connected?'Offline':r.running?'Busy':'Ready');
 for(const m of ['cpu','gpu']){
 $(m).classList.toggle('active',r.mode===m&&r.alive);$(m).disabled=busy||changing||(r.mode===m&&r.alive)
 }
 $('details').textContent=r.alive?r.adapter+' · Python '+r.version:'Disconnected. Select a runtime or use Runtime → Reconnect.';
 if(r.alive)node($('details'),'small',r.python);
 const box=$('vars');box.replaceChildren();
 for(const v of r.variables||[]){
 if(!(v.name+' '+v.type).toLowerCase().includes($('varQuery').value.toLowerCase()))continue;
 const row=node(box,'div');node(row,'code',v.name+' · '+v.type);node(row,'small',v.preview)
 }
 if(!box.children.length)node(box,'p','No matching variables')
 }catch(e){if(seq===infoSeq&&!changing&&drawer.open)note('Runtime details: '+e.message)}
}
$('varQuery').oninput=inspect;
async function switchTo(mode){
 if(busy||changing||!(await ask('Switch to '+mode.toUpperCase()+'?','Python variables will clear. Run cells again to refresh their outputs.','Switch',{icon:'switch'})))return;
 changing=true;++epoch;toggle(true);setStatus('Starting');$('cpu').disabled=$('gpu').disabled=true;note('Starting and checking '+mode.toUpperCase()+'…');
 try{
 await api('switch',{mode});count=0;deleted=null;
 note('Runtime changed. Rerun cells to refresh outputs.');
 $('msg').textContent='Runtime changed. Rerun cells to refresh outputs.';
 }catch(e){note('Could not switch. '+e.message)}
 finally{changing=false;toggle(false);inspect()}
}
$('cpu').onclick=()=>switchTo('cpu');$('gpu').onclick=()=>switchTo('gpu');
inspect();
setInterval(pollUsage,1000);
setInterval(()=>{if(drawer.open&&!changing&&pane===1)inspect()},3500);
; // PocketLab compact 0.6.5

(()=>{
 const icon=$('saveIndicator'),detail=$('note');
 let pinned=false,hover=false;
 function refresh(){
  const text=detail.textContent;
  const error=/^(PC save failed\.|Storage unavailable\.)/.test(text);
  const state=error?'error':text==='Saving to PC…'?'pending':
   / · (Draft on device · Save to PC to update|Newer changes in browser draft|Save to PC to update outputs)$/.test(text)?'draft':'saved';
  icon.dataset.state=state;
  icon.textContent={saved:'✓',draft:'✎',pending:'…',error:'⚠'}[state];
  icon.setAttribute('aria-label','Save status. '+text);
  detail.dataset.error=String(error);
  detail.hidden=!(error||pinned||hover);
  icon.setAttribute('aria-expanded',String(!detail.hidden));
 }
 icon.onclick=()=>{pinned=!pinned;hover=false;refresh()};
 icon.onpointerenter=e=>{if(e.pointerType==='mouse'){hover=true;refresh()}};
 icon.onpointerleave=()=>{hover=false;refresh()};
 document.addEventListener('pointerdown',e=>{if(pinned&&!icon.contains(e.target)){pinned=false;refresh()}});
 icon.onkeydown=e=>{if(e.key==='Escape'){pinned=hover=false;refresh()}};
 new MutationObserver(refresh).observe(detail,{childList:true,characterData:true,subtree:true});
 refresh();
})();

let pairPoll;
async function pairPhone(){
 const box=$('pairBox'),ip=$('localIP'),qr=$('qr'),label=$('linkState');
 if(!box.open)box.showModal();
 let pending=false,deadline=0;
 async function update(action){
  if(pending)return;
  pending=true;
  try{
   const v=await api('wireless',{action,ip:ip.value});
   if(!box.open)return;
   if(action!=='poll'){
    const keep=v.ip||ip.value;
    ip.replaceChildren(...v.addresses.map(a=>new Option(a,a,false,a===keep)));
    $('newQR').disabled=!ip.value;
   }
   if(v.image){qr.src='data:image/png;base64,'+v.image;qr.hidden=false;deadline=Date.now()+120000}
   if(!v.pending){qr.hidden=true;qr.removeAttribute('src')}
   $('revoke').hidden=!v.paired&&!v.pending;
   $('newQR').textContent=v.pending?'New code':'Show QR code';
   label.dataset.state=(v.paired&&v.ip)||v.pending?'live':'idle';
   label.textContent=!v.addresses.length?'Connect your PC to a private network first.':
    !qr.hidden?'Scan within '+Math.max(0,Math.ceil((deadline-Date.now())/1000))+' seconds':
    v.paired&&v.ip?'Phone paired · '+v.ip:v.pending?'A code is active. Show a new code to replace it.':'Wi-Fi inactive. Choose your PC address.';
  }catch(e){label.dataset.state='error';label.textContent=e.message}finally{pending=false}
 }
 $('newQR').onclick=()=>update('create');
 $('revoke').onclick=async()=>{
  if(!await ask('Stop Wi-Fi access?','Your phone will need a new code to connect again. Running cells will continue on your PC.','Stop Wi-Fi',{risk:true,icon:'stop'}))return;
  while(pending&&box.open)await new Promise(done=>setTimeout(done,50));
  if(box.open)await update('revoke');
 };
 $('endPair').onclick=()=>box.close();
 box.onclose=()=>{clearInterval(pairPoll);api('wireless',{action:'cancel'}).catch(()=>{});qr.hidden=true;qr.removeAttribute('src')};
 await update('state');
 if(box.open)pairPoll=setInterval(()=>update('poll'),1500);
}
if(navigator.userAgent.includes('PocketLabAndroid')){
 const keys=$('keys');let input;
 document.addEventListener('focusin',e=>{
  if(e.target.matches('#cells textarea')){input=e.target;keys.hidden=false}
 });
 document.addEventListener('focusout',e=>{if(e.target===input)keys.hidden=true});
 for(const k of ['Tab','←','→',':','(',')','[',']','{','}',"'",'"','=','_','.',',','#','+','-','*','/','%','<','>','!','|','&','@','\\']){
  const b=node(keys,'button',k);
  b.onmousedown=e=>e.preventDefault();
  b.onclick=()=>{
   if(!input||input.disabled)return;
   input.focus();
   if(k==='←'||k==='→'){
    const at=Math.max(0,k==='←'?input.selectionStart-1:input.selectionEnd+1);
    input.setSelectionRange(at,at);
   }else{
    input.setRangeText(k==='Tab'?'    ':k,input.selectionStart,input.selectionEnd,'end');
    input.dispatchEvent(new Event('input',{bubbles:true}));
   }
  }
 }
 let probing=false;
 setInterval(async()=>{
  if(document.hidden||busy||probing)return;
  probing=true;
  try{
   const r=await fetch('/progress',{cache:'no-store'});
   if(!r.ok){setStatus(r.status===403?'Pair again':'Reconnecting');return}
   if(!connected||/Reconnecting|Busy|Check PC/.test($('status').textContent))await inspect();
  }catch{setStatus('Reconnecting')}finally{probing=false}
 },5000);
}

// The first open dialog in document order also receives Android Back.
function ask(title,description,action,options={}){
 const box=$('ask'),field=$('askField'),ok=$('askOK'),cancel=$('askCancel');
 if(box.open)return Promise.resolve(null);
 const input=options.value!==undefined;
 $('askTitle').textContent=title;
 $('askText').textContent=description;
 $('askIcon').setAttribute('d',({
  delete:'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
  folder:'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10H3Z M12 10v6 M9 13h6',
  save:'M4 3h12l5 5v13H4Z M8 3v6h8V3 M8 21v-8h9v8',
  restart:'M3 11a9 9 0 1 1 2 7 M3 4v7h7',
  switch:'M3 7h17l-4-4 M21 17H4l4 4',
  stop:'M12 2v10 M6 5a9 9 0 1 0 12 0',
  clear:'M3 14l11-11 7 7-11 11H8Z M7 10l7 7 M10 21h11'
 })[options.icon]||'M12 3v12 M6 9l6 6 6-6 M4 16v5h16v-5');
 box.toggleAttribute('data-risk',!!options.risk);
 $('askInput').hidden=!input;
 $('askLabel').textContent=options.label||'Name';
 field.value=options.value||'';
 field.readOnly=!!options.readOnly;
 field.disabled=!input;
 ok.textContent=action;
 cancel.hidden=!!options.readOnly;
 const validate=()=>{ok.disabled=input&&!field.value.trim()};
 field.oninput=validate;validate();
 return new Promise(resolve=>{
  let result=null;
  const dismiss=()=>box.close();
  $('askClose').onclick=cancel.onclick=dismiss;
  $('askForm').onsubmit=e=>{
   e.preventDefault();
   if(ok.disabled)return;
   result=input?field.value:true;
   dismiss();
  };
  box.onclose=()=>{box.onclose=null;field.value='';resolve(result)};
  box.showModal();
  if(input){field.focus();field.select()}else (options.risk?cancel:ok).focus();
 });
}
