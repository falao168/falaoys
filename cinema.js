(() => {
'use strict';
const $=s=>document.querySelector(s), view=$('#view'), root=new URL('./',location.href), prefix='falao:'+root.pathname;
const api='https://taopianapi.com/cjapi/mc/vod/json.html';
const icons={home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',search:'M17 17l5 5 M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0',saved:'M5 3h14v18l-7-5-7 5Z',history:'M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v6l4 2',offline:'M4 3h16v18H4zM12 6v9m-4-4 4 4 4-4M9 18h6',play:'M6 4l14 8-14 8Z'};
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`;
const pages={home:'首页',search:'搜索',saved:'收藏',history:'历史',offline:'离线'};
const nav=Object.entries(pages).map(([k,v])=>`<a href="#${k}">${icon(k)}${v}</a>`).join('');$('#desktop').innerHTML=$('#dock').innerHTML=nav;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=v=>String(v||'').replace(/<[^>]*>|&nbsp;|\s+/g,' ').trim();
function safe(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
const time=t=>[Math.floor(t/3600)||null,Math.floor(t/60)%60,Math.floor(t)%60].filter(x=>x!==null).map(x=>('0'+x).slice(-2)).join(':');
let timer;function toast(s){const n=$('#notice');n.textContent=s;n.hidden=false;clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,3400)}
function load(k){try{let v=JSON.parse(localStorage.getItem(prefix+k));return Array.isArray(v)?v:[]}catch{return []}}
function store(k,a){try{localStorage.setItem(prefix+k,JSON.stringify(a));return true}catch{toast('设备存储空间不足，请清理后重试');return false}}
const list=load('catalog'), saved=load('saved'), records=load('records'), offline=load('offline'),terms=load('terms');
const library=new Map([...records,...saved,...offline,...list].map(x=>[x.id,x]));
const videos=new Map(), cacheName='falao-videos-'+root.pathname;
let gen=0,video=null,engine=null,session=null,transfer=null,pg=0,hlsScript,tab='推荐',portraitIndex=0;
const channels=['推荐','电影','电视剧','动漫','综艺','纪录片'];
function compact(m){return {id:m.id,name:m.name,pic:m.pic,kind:m.kind,year:m.year,area:m.area,note:m.note,desc:m.desc?.slice(0,260)}}
function convert(r){
 const id=String(r.vod_id),name=text(r.vod_name),type=String(r.type_name||'');
 if(!/^\d+$/.test(id)||!name||/伦理|情色|成人|福利|解说|预告|写真/.test(type))return;
 const kind=type.includes('纪录')?'纪录片':type.split('/')[0];if(!channels.includes(kind))return;
 const lines=String(r.vod_play_url||'').split('$$$').map(l=>l.split('#').map((e,i)=>{
  const x=e.indexOf('$'),url=safe(e.slice(x+1));if(!url||!/(?:\.mp4|\.m3u8)(?:[?#]|$)/i.test(url))return null;
  return {label:x>0?text(e.slice(0,x)):`第${i+1}集`,url};
 }).filter(Boolean)).filter(l=>l.length);
 const m={id,name,pic:safe(r.vod_pic),year:text(r.vod_year),area:text(r.vod_area),kind,note:text(r.vod_remarks).replace(/^连载中\s*连载到/,'更新至'),desc:text(r.vod_content).slice(0,500),actors:text(r.vod_actor).slice(0,160),lines};
 if(lines.length)videos.set(id,m);library.set(id,m);return m;
}
async function request(params){
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),14000);
 try{const u=new URL(api);u.search=new URLSearchParams({ac:'detail',...params});const r=await fetch(u,{signal:ctrl.signal,credentials:'omit'});if(!r.ok)throw Error('network');const data=await r.json();if(!Array.isArray(data.list))throw Error('format');return data.list.map(convert).filter(Boolean)}finally{clearTimeout(timeout)}
}
function newest(a,key='id'){const seen=new Set();return a.filter(x=>!seen.has(x[key])&&seen.add(x[key]))}
function url(m){return `#watch/${m.id}`}
function meta(m){return [m.year,m.area,m.kind].filter(Boolean).map(esc).join(' · ')}
function card(m,history=false){return `<a class="card" href="${url(m)}"><div class="cover"><span>${esc(m.name)}</span>${localPic(m)?`<img loading="lazy" alt="" src="${esc(localPic(m))}">`:''}${m.note?`<em>${esc(m.note)}</em>`:''}</div><b>${esc(m.name)}</b><small>${history?esc(m.label)+' · '+(m.done?'已看完':time(m.pos)):meta(m)}</small></a>`}
function grid(a,empty='还没有影片'){return a.length?`<div class="grid">${a.map(m=>card(m)).join('')}</div>`:`<div class="empty">${empty}</div>`}
function heading(s,right=''){return `<div class="heading"><h2>${esc(s)}</h2>${right}</div>`}
const btn=(k,s,v='')=>`<button class="soft" data-x="${k}" data-v="${esc(v)}">${s}</button>`;
function blank(msg){return `<div class="empty">${esc(msg)}${btn('retry','重新加载')}</div>`}
function favorite(m){return `<button class="soft ${saved.some(v=>v.id===m.id)?'on':''}" data-x="save" data-v="${m.id}">${icon('saved')}${saved.some(v=>v.id===m.id)?'已收藏':'收藏'}</button>`}
const wide=matchMedia('(min-width:851px)'),reduced=matchMedia('(prefers-reduced-motion:reduce)');
const featureData=[
 ['1498484','沙丘2','hero9','dune','DUNE : PART TWO','2024','科幻 · 冒险','2 小时 46 分钟','在厄拉科斯的漫天黄沙中，保罗与契妮并肩作战。','一边是爱人的命运，一边是整个宇宙的未来。'],
 ['1415781','星际穿越','star','star','INTERSTELLAR','2014','科幻 · 冒险','2 小时 49 分钟','当家园日渐荒芜，库珀踏上一场穿越虫洞的远行。','他要找到人类的明天，也要兑现给女儿的承诺。'],
 ['1535491','F1：狂飙飞车','f1','f1','F1 THE MOVIE','2025','运动 · 剧情','2 小时 35 分钟','一位老将重返赛道，和年轻队友一起面对最后的机会。','当引擎再次轰鸣，胜负就在毫秒之间。'],
 ['1531691','荒野机器人','robot','robot','THE WILD ROBOT','2024','动画 · 冒险','1 小时 42 分钟','一台机器人流落荒岛，意外成了一只小雁的妈妈。','在迁徙季到来之前，她得教会它飞翔。'],
 ['86569','银翼杀手 2049','blade','blade','BLADE RUNNER 2049','2017','科幻 · 悬疑','2 小时 44 分钟','洛杉矶的霓虹雨夜里，警官 K 发现了一个被深埋的秘密。','一段模糊的记忆，指引他寻找失踪多年的银翼杀手。'],
 ['1450035','奥本海默','op','op','','2023','传记 · 历史'],['1435420','爱乐之城','lala','lala','','2016','爱情 · 歌舞'],['65425','新蝙蝠侠','bat','bat','','2022','动作 · 犯罪'],['89424','布达佩斯大饭店','hotel','hotel','','2014','喜剧 · 冒险'],['82515','千与千寻','wave','wave','','2001','动画 · 奇幻'],['1419638','蜘蛛侠：纵横宇宙','spider','spider','','2023','动画 · 动作'],['1414487','壮志凌云2：独行侠','top','top','','2022','动作 · 冒险']
];
const picks=featureData.map(([id,name,art,poster,en,year,genre,duration,first,second])=>({id,name,art,poster,en,year,genre,duration,first,second,kind:'电影',pic:'posters/'+poster+'.webp'}));
const artById=new Map(picks.map(m=>[m.id,m]));
const localPic=m=>artById.get(m.id)?.pic||safe(m.pic);
const pcNav=['推荐','电影','电视剧','综艺','动漫','纪录片'];
let slide=0,rotation=0,paused=false;
const desktop=$('#desktop');
const topNav=`<div class="genres">${pcNav.map((v,i)=>`<a href="${i?'#channel/'+encodeURIComponent(v):'#home'}">${i?v:'首页'}</a>`).join('')}</div><form id="topSearch">${icon('search')}<input type="search" placeholder="搜索电影、剧集、动漫" aria-label="搜索影片" maxlength="60" required><kbd>/</kbd></form><div class="shortcuts">${['history','saved','offline'].map(k=>`<a href="#${k}" title="${pages[k]}" aria-label="${pages[k]}">${icon(k)}</a>`).join('')}</div>`;
function setupNav(){desktop.innerHTML=wide.matches?topNav:nav}
setupNav();
function feature(){const m=picks[slide];return `<div class="panorama scene${slide}"><img src="art/${m.art}.webp" fetchpriority="high" alt=""></div><article><div class="stamp">今日精选 <small>EDITOR’S PICK</small></div><h1 class="${m.name.length>4?'long':''}">${slide?esc(m.name):'沙丘<span>2</span>'}</h1><div class="en">${m.en}</div><div class="facts">${m.year}<i></i>${m.genre}<i></i>${m.duration}</div><p>${m.first}<br>${m.second}</p><div class="actions"><a class="primary" href="${url(m)}">${icon('play')}立即播放</a>${favorite(m)}</div></article><div class="pager"><strong>0${slide+1}</strong><span style="--at:${(slide+1)*20}%"></span>05<button data-x="prevSlide" aria-label="上一部">‹</button><button data-x="nextSlide" aria-label="下一部">›</button><button data-x="pauseSlide" aria-label="${paused?'继续轮播':'暂停轮播'}">${paused?'▶':'Ⅱ'}</button></div>`}
function advance(n){const panel=$('.marquee');if(!panel)return;slide=(slide+n+5)%5;const x=panel.contains(document.activeElement)?document.activeElement.dataset.x:null;panel.innerHTML=feature();if(x)panel.querySelector(`[data-x="${x}"]`)?.focus({preventScroll:true})}
function startSlides(){clearInterval(rotation);if(!paused&&!reduced.matches)rotation=setInterval(()=>{const el=$('.marquee');if(el&&!document.hidden&&scrollY<150&&!el.matches(':hover,:focus-within'))advance(1)},9500)}
function rowCard(m,continuing){const a=artById.get(m.id),pic=a?`art/${a.art}.webp`:safe(m.pic);const progress=m.duration?Math.max(0,Math.min(100,100*m.pos/m.duration)):0;
 return `<a class="card" href="${url(m)}"><div class="landscape"><img src="${esc(pic)}" alt="">${continuing?`<div class="elapsed">${icon('play')} ${esc(m.label)} · ${time(m.pos)}</div><i style="--at:${progress}%"></i>`:''}</div><b>${esc(m.name)}</b>${continuing?'':`<small>${esc(m.genre)}</small>`}</a>`}
function goldHome(cards,busy,error){
 const recent=newest(records).filter(m=>!m.done).slice(0,4),has=recent.length>0;
 const hero=tab==='推荐';document.body.classList.toggle('immersive',hero);
 const videosRow=hero?`<div class="marquee"></div>${heading(has?'继续观看':'精选推荐',has?'<a href="#history">观看历史　›</a>':'<a href="#channel/电影">更多电影　›</a>')}<div class="landrow">${(has?recent:picks.slice(1,5)).map(m=>rowCard(m,has)).join('')}</div>${heading('热门电影','<a href="#channel/电影">全部电影　›</a>')}<div class="grid">${picks.slice(5).map(m=>card(m)).join('')}</div>`:'';
 const visible=tab==='电影'?newest([...cards,...picks]):cards;
 const banner=$('.marquee');
 const rest=heading(hero?'最近更新':tab,btn('retry','刷新'))+(visible.length?grid(visible):busy?'<div class="loading"></div>':blank(error?'暂时无法加载，请检查网络或查看离线影片':'本批暂无匹配内容，可继续加载'))+(error&&visible.length?'<p class="info">片库更新失败，正在显示本机已有的内容。</p>':'')+`<button class="more" data-x="more" ${busy?'disabled':''}>${busy?'加载中…':'加载更多'}</button>`;
 if(hero&&banner&&$('#latest')){$('#latest').innerHTML=rest;return}
 view.innerHTML=videosRow+`<div id="latest">${rest}</div>`;if(hero){advance(0);startSlides()}
}
function drawHome(busy=false,error=false){
  const cards=tab==='推荐'?list:list.filter(x=>x.kind===tab),m=cards[portraitIndex%Math.max(cards.length,1)];
  if(wide.matches)return goldHome(cards,busy,error);
 const chips=`<div class="chips">${channels.map(c=>`<button class="${tab===c?'on':''}" data-x="tab" data-v="${c}">${c}</button>`).join('')}</div>`;
 const hero=m?`<section class="hero"><img class="blur" src="${esc(m.pic)}" alt=""><img class="still" src="${esc(m.pic)}" alt=""><article><div class="kicker">FALAO　/　今日精选</div><h1>${esc(m.name)}</h1><p class="meta">${meta(m)}　${esc(m.note)}</p><p class="desc">${esc(m.desc)}</p><div class="actions"><a class="primary" href="${url(m)}">${icon('play')}立即播放</a>${favorite(m)}${cards.length>1?btn('hero','换一部'):''}</div></article></section>`:'';
 const recent=newest(records).slice(0,8);
 view.innerHTML=chips+hero+(recent.length&&tab==='推荐'?heading('继续观看','<a href="#history">全部记录 ›</a>')+`<div class="shelf">${recent.map(a=>card(a,true)).join('')}</div>`:'')+
 (cards.length?heading(tab==='推荐'?'最近更新':tab,btn('retry','刷新'))+grid(cards):busy?'<div class="loading"></div>':blank(error?'片库暂时不可用，请检查网络或查看离线影片':'这一页暂无此类影片，可继续加载或搜索片名'))+
 (error&&cards.length?'<p class="tip">暂时无法更新，正在展示上次保存的片库。</p>':'')+
 `<button class="more" data-x="more" ${busy?'disabled':''}>${busy?'加载中…':'加载更多'}</button>`;
 if(tab!=='推荐')$('.chips .on')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
async function home(g,reset=false){
 drawHome(true);let error=false;
 try{
  let next=reset?1:pg+1;
  for(let n=0;n<3;n++){
   const rows=await request({pg:next});if(g!==gen)return;
   if(rows.length){const merged=newest(next===1?[...rows,...list]:[...list,...rows]);list.splice(0,list.length,...merged.map(compact));store('catalog',list.slice(0,120))}
   pg=next++;if(tab==='推荐'||rows.some(x=>x.kind===tab)||!rows.length)break;
  }
 }catch{error=true}if(g===gen)drawHome(false,error)
}
async function search(q,g){
 view.innerHTML=`<form id="find"><input type="search" maxlength="60" placeholder="输入电影或剧名" aria-label="搜索片名" value="${esc(q)}" required><button class="primary">搜索</button></form><div id="found"></div>`;
 const found=$('#found');if(!q){found.innerHTML=(terms.length?heading('搜索历史',btn('clearTerms','清空'))+`<div class="tools">${terms.map(x=>btn('term',esc(x),x)).join('')}</div>`:'')+heading('最近更新')+grid(list.slice(0,12));return}
 terms.splice(0,terms.length,...Array.from(new Set([q,...terms])).slice(0,12));store('terms',terms);
 const local=[...library.values()].filter(m=>m.name.toLowerCase().includes(q.toLowerCase()));found.innerHTML=local.length?grid(local):'<div class="loading"></div>';
 try{const rows=await request({wd:q});if(g===gen)found.innerHTML=grid(newest([...rows,...local]),'没有找到相关影片，试试其他片名')}catch{if(g===gen)found.innerHTML=local.length?grid(local):blank('搜索暂时不可用，请稍后重试')}
}
function record(done=false){
 if(!session||!video||!Number.isFinite(video.currentTime)||(!done&&video.currentTime<1))return;
 const {m,ep}=session,item={...compact(m),key:m.id+':'+ep.label,label:ep.label,pos:Math.floor(video.currentTime),duration:Math.floor(video.duration)||0,at:Date.now(),done};
 records.splice(0,records.length,...newest([item,...records],'key').slice(0,250));store('records',records);
}
function stop(){if(video){record(video.ended);session=null;video.pause();engine?.destroy();engine=null;video.removeAttribute('src');video.load();video=null}}
function hls(){return hlsScript ||= new Promise((ok,fail)=>{const s=document.createElement('script');s.src='hls.min.js';s.onload=ok;s.onerror=()=>{hlsScript=null;fail()};document.head.append(s)})}
function epTitle(label){let m=label.match(/^(\d{8}期?|第\d+[期集])(.+)$/);return m?`<span>${esc(m[1])}</span>${esc(m[2])}`:esc(label)}
function localURL(k,file='index.m3u8'){return new URL('local-video/'+k+'/'+file,root).href}
async function watch(id,label,g,line=0,offlineOnly=false){
 const cached=offline.filter(m=>m.id===id),last=records.find(m=>m.id===id);
 view.innerHTML=heading('播放',btn('back','‹ 返回'))+'<div class="loading"></div>';
 let m=videos.get(id);
 if(!offlineOnly&&!m&&navigator.onLine)try{m=(await request({ids:id})).find(v=>v.id===id)}catch{}
 if(g!==gen)return;
 if(!m?.lines?.length||offlineOnly||!navigator.onLine){
  if(!cached.length){view.innerHTML=heading('播放',btn('back','‹ 返回'))+blank('这部影片暂时无法播放，请检查网络或选择其他影片');return}
  m={...cached[0],lines:[cached.map(item=>({label:item.label,url:localURL(item.token)}))]};offlineOnly=true;line=0;
 }
 const eps=m.lines[line]||m.lines[0];let i=eps.findIndex(e=>e.label===(label||last?.label));if(i<0)i=0;
 const ep=eps[i],key=id+':'+ep.label,historyItem=records.find(x=>x.key===key),file=cached.find(x=>x.key===key);
 const long=eps.some(e=>e.label.length>5);
 view.innerHTML=heading(offlineOnly?'离线播放':'正在播放',btn('back','‹ 返回'))+`<div class="player"><div><video id="viewer" controls playsinline webkit-playsinline preload="metadata" poster="${esc(localPic(m))}"></video><p class="status" id="error"></p><h1>${esc(m.name)}</h1><p class="meta">${meta(m)}　${esc(ep.label)}</p><div class="tools">${favorite(m)}${i+1<eps.length?btn('next','下一集'):''}${file?'<a class="soft on" href="#offline">已缓存</a>':btn('cache','缓存本集')}${m.lines.length>1?m.lines.map((l,j)=>btn('line','线路 '+(j+1),j)).join(''):''}</div>${historyItem?.pos&&!historyItem.done?`<small>上次看到 ${time(historyItem.pos)}　${btn('restart','从头播放')}</small>`:''}${m.desc?`<details class="info"><summary>影片简介</summary><p>${esc(m.actors)}</p><p>${esc(m.desc)}</p></details>`:''}</div><aside><h3>选集 · ${eps.length}</h3><div class="episodes ${long?'long':''}">${eps.map((e,j)=>`<button class="${j===i?'on':''}" data-x="ep" data-v="${j}">${epTitle(e.label)}</button>`).join('')}</div></aside></div>`;
 session={m,ep,eps,i,line,offlineOnly};video=$('#viewer');const v=video;let written=0;
 const fail=()=>{if(video===v)$('#error').textContent=offlineOnly?'离线内容不可用，请重新缓存或尝试在线播放。':'此片源暂时无法在浏览器中播放，请重试或换一部影片。'};
 v.addEventListener('loadedmetadata',()=>{if(video!==v)return;if(historyItem&&!historyItem.done&&historyItem.pos>2&&historyItem.pos<v.duration-3)v.currentTime=historyItem.pos;v.play().catch(()=>{})},{once:true});
 v.ontimeupdate=()=>{if(video===v&&Date.now()-written>3500){record();written=Date.now()}};
 v.onseeked=()=>{if(video===v)record(v.ended)};
 v.onpause=()=>{if(video===v)record(v.ended)};v.onended=()=>{if(video!==v)return;record(true);if(i+1<eps.length)playEpisode(i+1)};v.onerror=fail;
 if(offlineOnly&&(!navigator.serviceWorker?.controller)){fail();return}
 if(!offlineOnly && file){const a=document.createElement('a');a.href=`#local/${id}/${encodeURIComponent(ep.label)}`;a.className='soft';a.textContent='播放缓存';$('.player .tools').append(a)}
 const nativeHls=!!v.canPlayType('application/vnd.apple.mpegurl');
 const offlineMedia=offlineOnly && (window.ManagedMediaSource||window.MediaSource);
 if((nativeHls&&!offlineMedia)||/\.mp4(?:[?#]|$)/i.test(ep.url))v.src=ep.url;
 else try{await hls();if(video!==v)return;if(!Hls.isSupported()){if(nativeHls)v.src=ep.url;else fail();return}if(offlineOnly)v.disableRemotePlayback=true;engine=new Hls({maxBufferLength:26,enableWorker:true});engine.on(Hls.Events.ERROR,(_,e)=>{if(e.fatal)fail()});engine.loadSource(ep.url);engine.attachMedia(v)}catch{fail()}
}
function playEpisode(i){const s=session;if(!s?.eps[i])return;stop();watch(s.m.id,s.eps[i].label,++gen,s.line,s.offlineOnly)}
function rows(a,local=false){return a.map(m=>`<div class="progress"><a href="#${local?'local':'watch'}/${m.id}/${encodeURIComponent(m.label)}">${esc(m.name)}<small>${esc(m.label)} · ${local?(m.bytes/1048576).toFixed(1)+' MB':(m.done?'已看完':time(m.pos)+' / '+time(m.duration))+' · '+new Date(m.at).toLocaleDateString()}</small></a>${btn(local?'remove':'forget','删除',m.key)}</div>`).join('')}
function route(){stop();clearInterval(rotation);document.body.classList.remove('immersive');const g=++gen;scrollTo(0,0);let [k,value='',v='']=location.hash.slice(1).split('/');k=k||'home';try{value=decodeURIComponent(value);v=decodeURIComponent(v)}catch{k='home'}
 if(k==='home'||k==='channel'){tab=k==='channel'&&channels.includes(value)?value:'推荐';portraitIndex=0}
 if(wide.matches)$('#topSearch input').value=k==='search'?value:'';
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('on',a.hash==='#'+k || k==='channel' && (a.hash==='#channel/'+encodeURIComponent(tab)||a.closest('#dock')&&a.hash==='#home')));
 if(k==='watch'||k==='local'){if(/^\d+$/.test(value))return watch(value,v,g,0,k==='local');k='home'}
 if(k==='search')return search(value.slice(0,60),g);
 if(k==='saved'){view.innerHTML=heading('我的收藏')+grid(saved,'在影片页面点「收藏」，下次来这里找。');return}
 if(k==='history'){view.innerHTML=heading('观看历史',records.length?btn('clear','清空'): '')+(records.length?rows(records):'<div class="empty">还没有观看记录</div>')+'<p class="info">历史按集保存在当前浏览器或主屏幕应用中，点击影片可续播。</p>';return}
 if(k==='offline'){view.innerHTML=heading('离线缓存')+(offline.length?rows(offline,true):'<div class="empty">还没有离线影片</div>')+'<div class="panel"><h3>离线观看</h3><p>在播放器点「缓存本集」，保存完成后可在这里观看。仅支持可直接读取的未加密 HLS 点播。请保持页面在前台。系统清理网站数据时，缓存和记录可能被移除。</p></div>';return}
 if(list.length){drawHome();if(!pg&&navigator.onLine)home(g,true);else if(tab!=='推荐'&&!list.some(m=>m.kind===tab)&&navigator.onLine)home(g)}else home(g,true);
}
function navigate(h){if(location.hash===h)route();else location.hash=h}
document.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.hidden=true},true);
document.addEventListener('submit',e=>{if(['find','topSearch'].includes(e.target.id)){e.preventDefault();const v=e.target.querySelector('input').value.trim();if(v)navigate('#search/'+encodeURIComponent(v))}});
document.addEventListener('keydown',e=>{if(wide.matches&&e.key==='/'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.target.matches('input,textarea,select')){e.preventDefault();$('#topSearch input').focus()}});
window.addEventListener('scroll',()=>document.body.classList.toggle('scrolled',scrollY>32),{passive:true});
wide.addEventListener?.('change',()=>{setupNav();if(!location.hash||/^#(channel|home)/.test(location.hash))route();else if(wide.matches&&$('#find input'))$('#topSearch input').value=$('#find input').value});
document.addEventListener('click',e=>{const b=e.target.closest('[data-x]');if(!b)return;const {x,v}=b.dataset;
 if(x==='save'){const movie=library.get(v)||artById.get(v);if(!movie)return;const i=saved.findIndex(m=>m.id===v);if(i>=0)saved.splice(i,1);else saved.unshift(compact(movie));if(store('saved',saved)){b.outerHTML=favorite(movie);toast(i>=0?'已取消收藏':'已收藏')}}
 if(x==='nextSlide'||x==='prevSlide'){advance(x==='nextSlide'?1:-1);startSlides()}
 if(x==='pauseSlide'){paused=!paused;advance(0);startSlides()}
 if(x==='back'){if(history.length>1&&document.referrer!==location.href&&entered)history.back();else navigate('#home')}
 if(x==='hero'){portraitIndex++;drawHome()}
 if(x==='tab'){navigate(v==='推荐'?'#home':'#channel/'+encodeURIComponent(v))}
 if(x==='retry'){if(location.hash==='#home'||location.hash.startsWith('#channel/')||!location.hash)home(++gen,true);else route()}
 if(x==='more')home(++gen);
 if(x==='ep')playEpisode(+v);if(x==='next')playEpisode(session.i+1);if(x==='restart'){video.currentTime=0;video.play().catch(()=>{})}
 if(x==='line'){const s=session;stop();watch(s.m.id,s.ep.label,++gen,+v)}
 if(x==='term')navigate('#search/'+encodeURIComponent(v));
 if(x==='clearTerms'){terms.length=0;store('terms',terms);route()}
 if(x==='clear'&&confirm('清空本机观看历史？')){records.length=0;store('records',records);route()}
 if(x==='forget'){const i=records.findIndex(r=>r.key===v);if(i>=0)records.splice(i,1);store('records',records);route()}
 if(x==='cache')cacheEpisode(session);if(x==='remove')removeOffline(v);
});
let entered=false;window.addEventListener('hashchange',()=>{entered=true;route()});window.addEventListener('pagehide',()=>record(video?.ended));document.addEventListener('visibilitychange',()=>{if(document.hidden)record(video?.ended)});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(async()=>{
 const c=await caches.open(cacheName),known=new Set(offline.map(x=>x.token));
 for(const k of await c.keys()){
  const id=k.url.slice(new URL('local-video/',root).href.length).split('/')[0];
  if(!known.has(id)&&Date.now()-parseInt(id.slice(0,8),36)>86400000)await c.delete(k);
 }
}).catch(()=>{});
async function purge(token){const c=await caches.open(cacheName);const prefix=localURL(token,'');const files=(await c.keys()).filter(k=>k.url.startsWith(prefix));for(const file of files)await c.delete(file)}
async function removeOffline(key){const i=offline.findIndex(v=>v.key===key);if(i<0||!confirm('删除这一集的离线缓存？'))return;try{await purge(offline[i].token);offline.splice(i,1);store('offline',offline);if(location.hash==='#offline')route()}catch{toast('删除失败，请重试')}}
async function cacheEpisode(s){
 if(!s||transfer)return toast('请等待当前缓存结束');
 if(!window.caches||!navigator.serviceWorker?.controller)return toast('离线功能尚未就绪，请在 HTTPS 页面刷新后再试');
 if(!/\.m3u8(?:[?#]|$)/i.test(s.ep.url))return toast('此视频暂不支持离线缓存');
 if(!confirm('将本集保存到当前设备，可能消耗较多流量和空间。请保持页面在前台，继续吗？'))return;
 const token=Date.now().toString(36)+Math.random().toString(36).slice(2),ctrl=new AbortController();transfer=ctrl;
 const bar=$('#transfer'),status=$('#transfer span');bar.hidden=false;status.textContent='准备缓存…';$('#cancel').onclick=()=>ctrl.abort();
 const get=async url=>{const r=await fetch(url,{signal:ctrl.signal,credentials:'omit'});if(!r.ok)throw Error();return r};
 try{
  const c=await caches.open(cacheName);let u=s.ep.url,manifest;
  for(let j=0;j<2;j++){
   const r=await get(u);u=r.url;manifest=(await r.text()).trim().split(/\r?\n/);
   if(manifest[0]!=='#EXTM3U')throw Error();const master=manifest.findIndex(l=>l.startsWith('#EXT-X-STREAM-INF:'));if(master<0)break;
   u=safe(new URL(manifest[master+1],u).href);if(!u)throw Error();
  }
  if(!manifest.includes('#EXT-X-ENDLIST')||manifest.some(l=>/^#EXT-X-(KEY|MAP|BYTERANGE|MEDIA:|STREAM-INF|SESSION-KEY|I-FRAME|PART|GAP)/.test(l)||l.startsWith('#')&&/URI\s*=/i.test(l)))throw Error('format');
  const segments=manifest.map((l,i)=>l.trim()&&!l.trim().startsWith('#')?i:-1).filter(i=>i>=0);if(!segments.length||segments.length>5000)throw Error('format');
  let bytes=0,done=0;
  for(const i of segments){const link=safe(new URL(manifest[i],u).href);if(!link)throw Error('format');const r=await get(link);const part=await r.arrayBuffer();if(!part.byteLength||new Uint8Array(part)[0]!==71)throw Error('format');bytes+=part.byteLength;
   const file=done+'.ts';await c.put(localURL(token,file),new Response(part,{headers:{'Content-Type':'video/mp2t'}}));manifest[i]=file;done++;status.textContent=`缓存 ${Math.floor(100*done/segments.length)}% · ${(bytes/1048576).toFixed(1)} MB`;
  }
  if(ctrl.signal.aborted)throw Error();await c.put(localURL(token),new Response(manifest.join('\n')+'\n',{headers:{'Content-Type':'application/vnd.apple.mpegurl'}}));
  const m={...compact(s.m),label:s.ep.label,key:s.m.id+':'+s.ep.label,token,bytes};if(!store('offline',[m,...offline]))throw Error();offline.unshift(m);toast('缓存完成，可在「离线」中观看');if(location.hash==='#offline')route();else if(session===s){const button=$('[data-x=cache]');if(button)button.outerHTML='<a class="soft on" href="#offline">已缓存</a>'}
 }catch(e){toast(ctrl.signal.aborted?'已取消缓存':e.message==='format'?'此片源不支持离线缓存':e.name==='QuotaExceededError'?'设备存储空间不足':'缓存失败，请检查网络和剩余空间');await purge(token).catch(()=>{})}finally{transfer=null;bar.hidden=true}
}
route();
})();
