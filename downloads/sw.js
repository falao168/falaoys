const ROOT=new URL('./',self.location.href), SHELL='falao-shell-'+ROOT.pathname+'-daily2',MEDIA='falao-videos-'+ROOT.pathname;
const entries=['./','index.html','assets/logo.svg','icon180.png','icon192.png','icon512.png','manifest.webmanifest','hls.min.js'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const c=await caches.open(SHELL);await c.addAll(entries.map(p=>new Request(new URL(p,ROOT),{cache:'reload'})));await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([self.clients.claim(),caches.delete('falao-shell-'+ROOT.pathname+'-daily1'),caches.delete('falao-shell-'+ROOT.pathname+'-r5'),caches.delete('falao-shell-'+ROOT.pathname+'-r4'),caches.delete('falao-shell-'+ROOT.pathname+'-fast3'),caches.delete('falao-shell-'+ROOT.pathname+'-1'),caches.delete('falao-shell-'+ROOT.pathname+'-gold1'),caches.delete('falao-shell-'+ROOT.pathname+'-gold2')])));
async function local(request){
 const cache=await caches.open(MEDIA),r=await cache.match(request.url);
 if(!r)return new Response('Not cached',{status:404});
 const range=request.headers.get('Range'), blob=await r.blob(),n=blob.size;
 const headers={'Content-Type':r.headers.get('Content-Type'),'Content-Length':String(n),'Accept-Ranges':'bytes','Cache-Control':'no-store'};
 if(request.method==='HEAD')return new Response(null,{headers});
 if(!range)return new Response(blob,{headers});
 const m=/^bytes=(\d*)-(\d*)$/.exec(range);
 const a=m&&m[1]?Number(m[1]):Math.max(0,n-Number(m?.[2])),b=m&&m[1]&&m[2]?Math.min(Number(m[2]),n-1):n-1;
 if(!m||a>b||a>=n)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${n}`}});
 return new Response(blob.slice(a,b+1),{status:206,headers:{...headers,'Content-Range':`bytes ${a}-${b}/${n}`,'Content-Length':String(b-a+1)}});
}
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);if(u.origin!==ROOT.origin)return;
 if(u.pathname.startsWith(ROOT.pathname+'local-video/')){event.respondWith(local(r));return}
 if(r.method!=='GET'||!entries.some(e=>new URL(e,ROOT).pathname===u.pathname))return;
 event.respondWith((async()=>{
   const c=await caches.open(SHELL),cached=await c.match(u.origin+u.pathname);
   if(cached && (r.mode!=='navigate'||!self.navigator.onLine))return cached;
   try {const res=await fetch(r,{cache:'no-cache'});if(res.ok){if(r.mode==='navigate'){await c.put(u.origin+u.pathname,res.clone()).catch(()=>{});}return res;}return cached||res}catch{return cached||Response.error()}
 })());
});
