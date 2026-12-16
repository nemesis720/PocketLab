;(()=>{
 const nativeFetch=window.fetch.bind(window);
 window.fetch=async(url,options={})=>{
  if(options.method!=='POST')return nativeFetch(url,options);
  const data=options.body||'';
  const id=PocketTransport.begin(url,options.headers?.['X-Path']||'');
  if(!id)throw Error('Request unavailable');
  try{
   if(typeof data==='string')PocketTransport.text(id,data);
   else{
    if(data.size>32*1024*1024)throw Error('Wi-Fi uploads are limited to 32 MiB.');
    for(let i=0;i<data.size;i+=98304){
     const bytes=new Uint8Array(await data.slice(i,i+98304).arrayBuffer());
     let part='';
     for(let j=0;j<bytes.length;j+=8192)part+=String.fromCharCode(...bytes.subarray(j,j+8192));
     PocketTransport.chunk(id,btoa(part));
    }
   }
   return await nativeFetch('/_rpc/'+id,{cache:'no-store',signal:options.signal});
  }finally{PocketTransport.drop(id)}
 };
})();
