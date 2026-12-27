// Served with ui.js. The paired app uses the same endpoints as in 0.7.0.
const pocketChat=(()=>{
 let catalog=[], status='checking', problem='', page='chat', refreshId=0;
 let task=null, refreshing=false, history=[], thread='', notebookId=0;
 const ai=$('assistantTab'), question=$('promptAI'), scope=$('context');
 const model=$('model'), provider=$('provider'), scroll=$('chatScroll');
 const service=()=>provider.selectedOptions[0].textContent;
 const current=()=>catalog.find(m=>m.name===model.value);
 const identity=()=>JSON.stringify([provider.value,model.value]);
 const isOllama=()=>provider.value==='ollama';
 const views=[...ai.querySelectorAll('[data-view]')];
 const feedback=(message='',kind='info')=>{
  const el=$('aiFeedback');
  el.textContent=message;el.dataset.kind=kind;el.hidden=!message;
 };
 const plainIcon=(parent,kind)=>{
  const i=node(parent,'i');i.dataset.icon=kind;return i
 };
 function smallAction(parent,label,icon,handler,css=''){
  const b=node(parent,'button');b.className=css;
  if(icon)plainIcon(b,icon);
  node(b,'span',label);b.onclick=handler;return b
 }
 function autoSize(){
  question.style.height='auto';
  question.style.height=Math.max(46,question.scrollHeight)+'px';
 }
 function bottom(){scroll.scrollTop=scroll.scrollHeight;$('jumpBottom').hidden=true}
 const nearBottom=()=>scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<56;
 scroll.onscroll=()=>{$('jumpBottom').hidden=nearBottom()||!$('conversation').childElementCount};
 $('jumpBottom').onclick=bottom;

 function showView(next){
  if(task&&next!==page)return;
  page=next;
  for(const b of views){
   const active=b.dataset.view===next;
   b.setAttribute('aria-pressed',String(active));
   $(b.dataset.view+'Page').hidden=!active;
  }
  if(!task)feedback();
  if(next==='chat'){autoSize();requestAnimationFrame(bottom)}
  if(next==='models')renderModels();
 }
 for(const b of views)b.onclick=()=>showView(b.dataset.view==='settings'&&page==='settings'?'chat':b.dataset.view);
 $('backToChat').onclick=()=>showView('chat');
 $('expandAI').onclick=()=>{
  const expanded=document.body.classList.toggle('chatWide');
  const b=$('expandAI');
  b.setAttribute('aria-pressed',String(expanded));
  b.setAttribute('aria-label',b.title=expanded?'Narrow chat':'Expand chat');
  b.firstElementChild.hidden=expanded;b.lastElementChild.hidden=!expanded;
  const follow=nearBottom();
  requestAnimationFrame(()=>{window.dispatchEvent(new Event('resize'));autoSize();if(follow)bottom()});
 };
 function options(){
  return {temperature:Number($('temperature').value),maxTokens:Number($('maxTokens').value),keepAlive:$('keepAlive').value}
 }
 $('temperature').oninput=()=>{$('tempValue').value=Number($('temperature').value).toFixed(1)};
 $('restoreAI').onclick=()=>{
  $('temperature').value='0.2';$('temperature').oninput();
  $('maxTokens').value='1024';$('keepAlive').value='2m'
 };
 function syncButtons(){
  const locked=!!task, ready=!!current()&&status==='online'&&!refreshing;
  for(const b of views)b.disabled=locked;
  for(const id of ['clearAI','provider','temperature','maxTokens','keepAlive','restoreAI','context','backToChat'])$(id).disabled=locked;
  for(const b of ai.querySelectorAll('[data-prompt],#modelList button,#fillModel'))b.disabled=locked;
  $('reloadModels').disabled=locked||refreshing;
  $('fixConnection').disabled=locked||refreshing;
  model.disabled=locked||!ready;
  $('pullModel').disabled=locked||refreshing||status!=='online'||!isOllama()||!$('newModel').value.trim();
  $('sendAI').disabled=locked||!ready||!question.value.trim();
  $('sendAI').hidden=task?.action==='chat';
  $('stopAI').hidden=task?.action!=='chat';
  $('downloadState').hidden=task?.action!=='pull';
  $('stopAI').disabled=$('stopDownload').disabled=!!task?.stopping;
  // Leave the textbox editable so a follow-up can be drafted while streaming.
  question.placeholder=locked?'Draft your next question…':'Ask a question or write Python…';
 }
 function welcome(){
  const empty=!$('conversation').childElementCount;
  $('aiWelcome').hidden=!empty;
  const online=status==='online', ready=online&&current();
  $('starters').hidden=!ready;
  $('fixConnection').hidden=!!ready||status==='checking';
  $('fixConnection').textContent='Retry connection';
  $('fixConnection').onclick=()=>refresh();
  if(ready){
   $('helloAI').textContent='What are you working on?';
   $('hintAI').textContent='Ask '+service()+' a question or start with the selected cell.';
  }else if(status==='offline'){
   $('helloAI').textContent=service()+' is offline';
   $('hintAI').textContent=isOllama()?
    (onPhone?'Start Ollama on your paired PC, then retry.':'Start Ollama on this PC. For local-only mode, quit the tray app and open Start → PocketLab → Launch Local AI.'):problem;
  }else if(online){
   $('helloAI').textContent=isOllama()?'Choose your first model':'No models available';
   $('hintAI').textContent=!isOllama()?'Load a model on your local service, then refresh.':
    (onPhone?'Download a model from the Models tab on your PC, then refresh.':'Download a model on this PC to chat with your notebook.');
   if(isOllama()&&!onPhone){
    $('fixConnection').textContent='Browse local models';
    $('fixConnection').onclick=()=>{showView('models');$('newModel').focus()};
   }
  }else{
   $('helloAI').textContent='Connecting to '+service()+'…';$('hintAI').textContent='';
  }
 }
 const resident=m=>m.loaded==null?'':m.loaded?
  ['Loaded',Number.isFinite(m.vram)?m.vram?sizeText(m.vram)+' VRAM':'CPU only':''].filter(Boolean).join(' · '):'On disk';
 function modelInfo(){
  const m=current();
  $('connection').dataset.state=status;
  $('connection').title=service()+' · '+status;
  $('modelState').textContent=[service(),status==='online'?(isOllama()?'Local':'Connected'):status==='offline'?'Offline':'Connecting',m&&resident(m)].filter(Boolean).join(' · ');
  $('modelState').title=problem||'';
  $('modelTools').hidden=!isOllama()||onPhone;
  $('generationOptions').hidden=!isOllama();
  $('inventoryTitle').textContent=isOllama()?'Local models':'Available models';
  $('modelFoot').textContent=isOllama()?(onPhone?'Download and delete models on the paired PC.':'Unloading frees memory and keeps the model on disk. Ollama chooses how much GPU memory to use.'):'Manage models on the local '+service()+' server.';
  welcome();if(page==='models')renderModels();syncButtons();
 }
 function renderModels(){
  const list=$('modelList'), query=$('filterModels').value.trim().toLowerCase();
  const entries=catalog.filter(m=>m.name.toLowerCase().includes(query));
  list.replaceChildren();$('filterModels').hidden=catalog.length<2&&!query;
  $('modelCount').textContent=catalog.length?String(catalog.length):'';
  $('modelsEmpty').hidden=!!entries.length;
  $('modelsEmpty').textContent=problem||(status==='checking'?'Checking service…':catalog.length?'No matches. Try another name.':'No local models found.');
  for(const m of entries){
   const active=m.name===model.value;
   const card=node(list,'div');card.className='modelCard'+(active?' current':'');
   const title=node(card,'div',m.name);title.className='modelName';
   if(active)node(title,'span','Selected');
   const details=[m.parameters?m.parameters+' parameters':'',m.quantization,Number.isFinite(m.size)?sizeText(m.size)+' on disk':''].filter(Boolean);
   if(details.length)node(card,'small',details.join(' · '));
   if(m.loaded){
    node(card,'small',[resident(m),m.context?Number(m.context).toLocaleString()+' context tokens':''].filter(Boolean).join(' · ')).className='loaded'
   }
   const row=node(card,'div');row.className='modelActions';
   smallAction(row,active?'Chat':'Use model','chat',()=>{choose(m.name);showView('chat');question.focus()},'use');
   if(isOllama()){
    if(m.loaded!==false)smallAction(row,'Unload','',()=>manageModel(m.name,false));
    if(!onPhone)smallAction(row,'Delete','trash',()=>manageModel(m.name,true),'risk');
   }
  }
  drawIcons(list);
 }
 function choose(name){
  model.value=name;
  if(thread&&thread!==identity())separateHistory();
  modelInfo()
 }
 async function refresh(preferred='',quiet=false){
  if(task)return;
  const seq=++refreshId,selectedBefore=model.value,serviceName=provider.value;
  if(!quiet){refreshing=true;syncButtons()}
  let rows=[],port='';
  try{
   const r=await api('ai-models',{provider:serviceName});
   if(seq!==refreshId||task)return;
   rows=r.models;port=r.port;
   if(quiet&&status==='online'&&JSON.stringify(rows)===JSON.stringify(catalog))return;
   status='online';problem='';
  }catch(e){
   if(seq!==refreshId||task)return;
   problem=e.message;status='offline';
  }finally{
   if(seq===refreshId)refreshing=false;
  }
  catalog=rows;
  $('endpoint').textContent=port?'127.0.0.1 · Port '+port:problem;
  model.replaceChildren(...rows.map(m=>new Option(m.name,m.name)));
  if(!rows.length)model.append(new Option(status==='offline'?'Service offline':'No models installed',''));
  const match=rows.find(m=>m.name===preferred||m.name===preferred+':latest')||
    rows.find(m=>m.name===selectedBefore)||rows.find(m=>m.loaded)||rows[0];
  // A transient disconnection must not send a conversation to a different model.
  if(match)choose(match.name);
  else modelInfo();
 }
 $('filterModels').oninput=()=>{renderModels();syncButtons()};
 $('reloadModels').onclick=()=>{feedback();refresh()};
 model.onchange=()=>{choose(model.value);feedback()};
 provider.onchange=()=>{
  separateHistory();status='checking';problem='';catalog=[];model.replaceChildren(new Option('Checking models…',''));
  $('endpoint').textContent='Checking service…';$('filterModels').value='';modelInfo();refresh();
 };
 $('newModel').oninput=syncButtons;
 $('newModel').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!$('pullModel').disabled){e.preventDefault();submit('pull')}};
 $('fillModel').onclick=()=>{$('newModel').value='qwen2.5-coder:0.5b';syncButtons();$('newModel').focus()};
 $('pullModel').onclick=()=>submit('pull');
 async function manageModel(name,remove){
  if(task)return;
  if(remove&&!await ask('Delete '+name+'?','Remove this model from the PC. You will need to download it again to use it.','Delete',{risk:true,icon:'delete'}))return;
  task={action:'manage'};++refreshId;refreshing=false;syncButtons();
  feedback(remove?'Deleting…':'Unloading…');
  try{
   await api(remove?'ai-delete':'ai-unload',{provider:'ollama',model:name,confirm:remove?name:undefined});
   if(remove&&model.value===name)separateHistory();
   feedback(remove?'Model deleted.':'Model unloaded.','success')
  }catch(e){feedback(e.message,'error')}
  finally{task=null;await refresh()}
 }

 function context(){
  const c=doc.cells[selected],mode=scope.value,codeOnly=mode==='all';
  const label=codeOnly?'Notebook code':'Cell '+(selected+1)+(mode==='error'?' + output':'');
  let text='',shortened=false;
  if(codeOnly){
   for(const cell of doc.cells){
    if(cell.cell_type!=='code')continue;
    text+=(text?'\n\n':'')+cell.source;
    if(text.length>16000){text=text.slice(0,16000);shortened=true;break}
   }
  }else if(c&&mode!=='none'){
   const output=mode==='error'?(c.outputs||[]).map(o=>o.traceback?.join('\n')||[o.text||o.data?.['text/plain']||''].flat().join('')).join('\n'):'';
   text=c.source.slice(0,12000)+(output?'\nText output\n'+output.slice(-4000):'');
   shortened=c.source.length>12000||output.length>4000;
  }
  return {text,label:text?label:'',shortened}
 }
 window.contextChanged=()=>{
  const data=context(),attach=scope.value!=='none';
  $('contextPreview').hidden=!attach;
  scope.parentElement.classList.toggle('included',attach);
  $('contextSize').textContent=data.label?data.label+' · '+data.text.length.toLocaleString()+' chars'+(data.shortened?' · truncated':'')+' · Preview':'Nothing to attach';
  $('contextText').textContent=data.text;
  $('contextHint').textContent=attach?'Review the preview for secrets before sending.':history.length?'Includes up to three recent exchanges. New chat clears them.':'Only your question is sent. Attach code if needed.';
 };
 scope.onchange=window.contextChanged;
 $('cells').addEventListener('input',window.contextChanged);
 function separateHistory(){
  if(!thread)return;
  const divider=node($('conversation'),'small','Model changed. Earlier messages stay out of the new chat.');
  divider.className='chatBoundary';thread='';history=[];
  scope.value='none';$('contextPreview').open=false;window.contextChanged();
 }
 function clearThread(){
  $('conversation').replaceChildren();history=[];thread='';
  question.value='';
  scope.value='none';$('contextPreview').open=false;
  $('jumpBottom').hidden=true;window.contextChanged();welcome();autoSize();syncButtons()
 }
 $('clearAI').onclick=async()=>{
  if(task)return;
  if(($('conversation').childElementCount||question.value.trim())&&
     !await ask('Start a new chat?','This clears the conversation and draft question in this tab. Notebook cells stay as they are.','New chat',{icon:'clear'}))return;
  clearThread();showView('chat');question.focus()
 };
 function prepare(prompt,mode){
  showPanel('assistant');
  if(task)return;
  showView('chat');question.value=prompt;scope.value=mode;
  window.contextChanged();autoSize();syncButtons();question.focus()
 }
 for(const b of ai.querySelectorAll('[data-prompt]'))b.onclick=()=>prepare(b.dataset.prompt,b.dataset.scope);
 question.oninput=()=>{autoSize();syncButtons()};
 question.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&(!onPhone||e.ctrlKey||e.metaKey)){
   e.preventDefault();if(!$('sendAI').disabled)submit('chat')
  }
 };
 $('sendAI').onclick=()=>submit('chat');

 async function copyText(text,b){
  let ok=false;
  try{await navigator.clipboard.writeText(text);ok=true}
  catch{
   const a=node(ai,'textarea');a.value=text;a.style.cssText='position:fixed;left:-9999px;top:0';a.readOnly=true;a.select();
   try{ok=document.execCommand('copy')}catch{}finally{a.remove();b.focus()}
  }
  if(!ok){feedback('Select the text and copy it manually. Clipboard access is unavailable.','error');return}
  const label=b.lastElementChild,original=label.textContent;
  label.textContent='Copied';b.disabled=true;
  setTimeout(()=>{b.disabled=false;label.textContent=original},1400);
 }
 function copyButton(parent,content,label='Copy'){
  const b=smallAction(parent,label,'copy',()=>copyText(content,b));
  return b
 }
 function prose(parent,text){
  if(!text)return;
  // Model output stays text. Do not render HTML, external links or remote images.
  const re=/\*\*([^*\n]{1,500})\*\*|\x60([^\x60\n]{1,1000})\x60/g;
  let last=0;
  for(const m of text.matchAll(re)){
   parent.append(text.slice(last,m.index));
   node(parent,m[1]?'strong':'code',m[1]||m[2]);last=m.index+m[0].length;
  }
  parent.append(text.slice(last));
 }
 function renderAnswer(el,text,canInsert){
  el.replaceChildren();
  const re=/^[ \t]*\x60{3}([^\n\x60]*)\n([\s\S]*?)^[ \t]*\x60{3}[ \t]*\r?$/gm;
  let last=0;
  for(const match of text.matchAll(re)){
   prose(el,text.slice(last,match.index).trim());
   const lang=match[1].trim().toLowerCase(),python=['python','py','python3'].includes(lang);
   const code=match[2].trimEnd(),block=node(el,'div');block.className='codeBox';
   const tools=node(block,'div');tools.className='codeTools';
   node(tools,'span',python?'Python':lang.slice(0,22)||'Code');
   copyButton(tools,code);
   if(python&&code&&canInsert){
    const b=smallAction(tools,'Insert cell','plus',async()=>{
     const book=doc,index=selected;
     if(busy||!await ask('Insert suggested Python?','This adds a new cell below the selection. Review the code before running it.','Insert',{icon:'folder'}))return;
     if(busy||doc!==book||!el.isConnected)return;
     if(!wide.matches)hidePanel();
     insert('code',index+1,{cell_type:'code',source:code})
    },'insertAI');
    b.disabled=busy;
   }
   const pre=node(block,'pre',code);
   if(python){pre.className='paint';paintCode(pre,code,false)}
   last=match.index+match[0].length;
  }
  prose(el,text.slice(last).trim());drawIcons(el)
 }
 function addTurn(prompt,label,name){
  $('aiWelcome').hidden=true;
  const bubble=node($('conversation'),'div');bubble.className='question';
  if(label)node(bubble,'small',label);
  bubble.append(prompt);
  const answer=node($('conversation'),'div');answer.className='answer';
  const heading=node(answer,'div');heading.className='responseTitle';
  plainIcon(heading,'spark');node(heading,'span',name);drawIcons(heading);
  const text=node(answer,'div');text.className='answerText streaming';
  bottom();
  return {answer,text}
 }
 function finishTurn(turn,r,interrupted=false){
  const {answer,text}=turn,follow=nearBottom();
  text.classList.remove('streaming');
  renderAnswer(text,r.text||'',!interrupted&&!r.truncated);
  if(interrupted||r.truncated){
   const warning=node(answer,'small',interrupted?'Reply interrupted. This exchange is excluded from follow-ups.':'Reply limit reached. Increase it in Settings for a longer response.');
   warning.className='incomplete';
  }
  if(r.text){
   const stats=node(answer,'div');stats.className='answerStats';
   const detail=node(stats,'small');
   if(r.tps)node(detail,'span',r.tps+' tok/s · ').className='metricTime';
   detail.append([r.tokens?r.tokens+' tokens':'',Number.isFinite(r.elapsed)?duration(r.elapsed):''].filter(Boolean).join(' · '));
   detail.title=[r.prompt_tokens?r.prompt_tokens+' input tokens':'',r.timing?r.timing+' speed':''].filter(Boolean).join(' · ');
   copyButton(stats,r.text,'Copy reply');drawIcons(stats);
  }
  if(follow)bottom();
  scroll.onscroll()
 }
 async function stop(){
  if(!task||task.stopping)return;
  const running=task;running.stopping=true;syncButtons();feedback('Stopping…');
  if(!running.id)return;
  try{await api('ai-cancel',{id:running.id})}
  catch(e){if(task===running){running.stopping=false;syncButtons();feedback(e.message,'error')}}
 }
 $('stopAI').onclick=stop;$('stopDownload').onclick=stop;
 function updateDownload(r){
  const progress=$('aiProgress');
  const label=(r.message||'Connecting…').replace(/^pulling [0-9a-f]{8,}.*$/i,'Downloading');
  if(r.total){
   progress.max=r.total;progress.value=r.completed||0;
   const percent=Math.min(100,Math.round(100*(r.completed||0)/r.total));
   $('pullLabel').textContent=label+' · '+percent+'% · '+sizeText(r.completed||0)+' / '+sizeText(r.total)
  }else{progress.removeAttribute('value');$('pullLabel').textContent=label}
 }
 async function submit(action){
  const chat=action==='chat',name=chat?model.value:$('newModel').value.trim();
  if(task||!name||refreshing||status!=='online')return;
  const prompt=question.value.trim(),attachment=context();
  const version=notebookId;
  if(chat){
   if(!prompt||!current())return;
   if(scope.value!=='none'&&!attachment.text){feedback('Choose a cell with content or select No context.','error');return}
  }else{
   if(onPhone||!isOllama())return;
   if(!await ask('Download '+name+'?','Ollama will contact its registry. A model can take several gigabytes of disk space.','Download'))return;
   if(task||!isOllama())return;
  }
  const payload={action,model:name,provider:provider.value};
  if(chat){
   Object.assign(payload,{prompt,context:attachment.text,history:history.map(m=>({...m,content:m.content.slice(0,2500)}))});
   if(isOllama())payload.settings=options()
  }
  const job={action};task=job;++refreshId;refreshing=false;
  syncButtons();feedback(chat?'Connecting…':'');if(!chat)updateDownload({});
  let turn,r,preferred='';
  try{
   r=await api('ai-start',payload);
   if(r.lowMemory){
    if(job.stopping||!await ask('Low free GPU memory','An accelerator has less than 1 GiB free. Unload another model or finish GPU work first. Continuing could exhaust memory.','Continue',{risk:true})){feedback('Cancelled.');return}
    r=await api('ai-start',{...payload,allowLowMemory:true});
   }
   job.id=r.id;
   if(job.stopping&&job.id)await api('ai-cancel',{id:job.id});
   if(chat&&version===notebookId){
    thread=identity();turn=addTurn(prompt,attachment.label,name);
    if(question.value.trim()===prompt)question.value='';
    autoSize()
   }
   let retries=0;
   while(true){
    if(chat&&turn&&version===notebookId){
     if(!job.stopping)feedback(r.message||'Working…');
     if(turn.text.textContent!==r.text){
      const follow=nearBottom();
      turn.text.textContent=r.text||'';
      if(follow)bottom();else scroll.onscroll()
     }
    }else if(!chat)updateDownload(r);
    if(!r.running)break;
    await new Promise(resolve=>setTimeout(resolve,chat?180:650));
    try{r=await api('ai-status',{id:job.id});retries=0}
    catch(e){
     if(!(e instanceof TypeError)||++retries>5)throw e;
     feedback('Reconnecting to the PC…');await new Promise(resolve=>setTimeout(resolve,1100))
    }
   }
   if(chat&&version!==notebookId)return;
   if(r.error)throw Error(r.error);
   if(chat){
    finishTurn(turn,r);
    history.push({role:'user',content:prompt},{role:'assistant',content:r.text});
    history=history.slice(-6);
    scope.value='none';$('contextPreview').open=false;window.contextChanged();feedback();
   }else{
    preferred=name;if($('newModel').value.trim()===name)$('newModel').value='';$('filterModels').value='';
    feedback('Download complete. Select Chat to use the model.','success')
   }
  }catch(e){
   if(chat&&version!==notebookId)return;
   if(turn)finishTurn(turn,r||{},true);
   feedback(job.stopping?'Stopped.':e.message,job.stopping?'info':'error');
   if(chat&&!question.value.trim()){question.value=prompt;autoSize()}
  }finally{
   task=null;await refresh(preferred);syncButtons();
   if(chat&&page==='chat'&&wide.matches&&currentPanel==='assistant'&&dock.open&&version===notebookId&&
      (document.activeElement===document.body||ai.contains(document.activeElement)))question.focus({preventScroll:true});
  }
 }
 function open(){
  if(!task)refresh();
  if(page==='chat')requestAnimationFrame(autoSize)
 }
 function resetNotebook(){
  notebookId++;
  if(task?.action==='chat')stop();
  clearThread();if(!task)feedback()
 }
 // Keep residency current when a model's keep-alive timer expires.
 setInterval(()=>{
  if(!document.hidden&&dock.open&&currentPanel==='assistant'&&!task&&!refreshing&&isOllama()&&
      status==='online'&&catalog.some(m=>m.loaded)&&!$('ask').open)refresh('',true);
 },12000);
 window.contextChanged();
 return {open,prepare,resetNotebook}
})();
