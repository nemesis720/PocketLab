(function(){
  if (window.pocketDownloads) return;
  window.pocketDownloads = true;
  // PocketLab exports use object URLs. Capture the blob before the page revokes it.
  const objects=new Map();
  const create=URL.createObjectURL.bind(URL), revoke=URL.revokeObjectURL.bind(URL);
  URL.createObjectURL=function(blob){const url=create(blob);objects.set(url,blob);return url};
  URL.revokeObjectURL=function(url){objects.delete(url);revoke(url)};
  document.addEventListener('click',async function(event){
    const link=event.target.closest('a[download]');
    if(!link || !link.href.startsWith('blob:'))return;
    event.preventDefault();
    if(window.pendingPocketFile){ alert('Finish the current export first.'); return; }
    try{
      const blob=objects.get(link.href);
      if(!blob)throw Error('Export expired. Try again.');
      if(blob.size>32*1024*1024)throw Error('Use Save to PC for files over 32 MiB.');
      const reader=new FileReader();
      reader.onload=function(){
        window.pendingPocketFile=String(reader.result).split(',')[1]||'';
        if(prompt('__pocketlab_export__',link.download)!=='accepted') delete window.pendingPocketFile;
      };
      reader.onerror=()=>alert('Could not read the export.');
      reader.readAsDataURL(blob);
    }catch(e){alert(e.message)}
  },true);
})();
