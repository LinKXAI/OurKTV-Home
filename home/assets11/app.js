
const artists=[],songs=[];
const S={tab:'home',query:'',artist:null,artistType:'全部',recentPicks:[],lang:'全部',now:null,queue:[],fav:new Set(),history:[],playing:false,mode:'默认',pitch:0,langGroup:'全部',score:false,elapsed:0,duration:1,sources:[]};
const $=id=>document.getElementById(id),art=n=>'background-image:var(--art'+n+',var(--art5))',song=id=>songs.find(s=>s.id===id),artist=id=>artists.find(a=>a.id===id),source=key=>S.sources.find(s=>s.key===key),esc=v=>String(v).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])),norm=v=>String(v).toLowerCase().replace(/\s/g,'');
const tabs=[['home','首页'],['artist','歌手'],['songs','歌曲'],['rank','热门榜单'],['category','分类'],['fav','收藏'],['history','历史'],['now','正在演唱']],langs=['全部','国语','粤语','英语','闽南语','客家话','潮汕话','四川话','上海话','日语','韩语','泰语','西班牙语','法语','俄语','其他','待分类'];
function setTab(t){S.rankView=t==='rank'?S.ranking:null;S.tab=t;S.artist=null;S.artistType='全部';S.query='';S.lang='全部';S.langGroup='全部';$('search').value='';render()}
function setArtistType(type){S.tab='artist';S.artist=null;S.artistType=type;S.query='';S.lang='全部';$('search').value='';render()}
function showArtist(id){S.tab='artist';S.artist=id;S.artistType=artist(id)?.type||'全部';S.query='';S.lang='全部';$('search').value='';render()}
const dialects=['粤语','闽南语','客家话','潮汕话','四川话','上海话','其他方言'],foreigns=['英语','日语','韩语','泰语','西班牙语','法语','俄语','其他外语'];
const ldisplay=x=>x==='英语'?'英语':x;
function dialect(x){return dialects.includes(x)}
function setGroup(g){S.tab='category';S.artist=null;S.query='';S.lang='全部';S.langGroup=g;$('search').value='';render()}
function filtered(){let rows=songs.filter(s=>S.lang==='全部'||s.lang===S.lang);
if(S.tab==='category'&&S.lang==='全部'&&S.langGroup==='方言')rows=rows.filter(s=>dialects.includes(s.lang));else if(S.tab==='category'&&S.lang==='全部'&&S.langGroup==='外语')rows=rows.filter(s=>foreigns.includes(s.lang));
if(S.query){let q=norm(S.query);rows=rows.filter(s=>queryMatches.has(s.id)||[s.title,s.py,s.credit].some(v=>norm(v).includes(q)))}
else if(S.artist)rows=rows.filter(s=>s.members.includes(S.artist));else if(S.tab==='fav')rows=rows.filter(s=>S.fav.has(s.id));else if(S.tab==='history')rows=S.history.map(song).filter(s=>s&&(S.lang==='全部'||s.lang===S.lang));else if(S.tab==='rank')rows=(S.rankView||S.ranking||[]).map(x=>song(x.id)).filter(s=>s&&(S.lang==='全部'||S.lang===s.lang));return rows}
const faceIcon='<svg width="30" height="30" viewBox="0 0 36 36" aria-hidden="true" fill="currentColor"><circle cx="18" cy="12" r="7"/><path d="M4 32a14 11 0 0 1 28 0Z"/></svg>'
const artistAvatar=(a,cls='artist-avatar')=>'<div class="'+cls+' face" data-person="'+a.id+'">'+faceIcon+'</div>'
let visibleLimit=100
function cards(rows,slide=false){
 if(!rows.length)return '<div class="empty">'+(S.tab==='rank'?'暂无点唱记录':'暂无匹配歌曲')+'</div>'
 return '<div class="tracks">'+rows.slice(0,visibleLimit).map(s=>{
 const ready=s.online&&source(s.source)?.online,has=S.queue.includes(s.id)||S.now===s.id
 let people=s.members.slice(0,2)
 const faces=(people.length?people:['']).map(id=>'<button class="face" data-person="'+id+'" aria-label="'+esc(artist(id)?.name||'待分类')+'" '+(id?'data-artist="'+id+'"':'disabled')+'>'+faceIcon+'</button>').join('')
 return '<article class="track"><div class="faces '+(people.length>1?'pair':'')+'">'+faces+'</div><button class="words" data-add="'+s.id+'" '+(!ready?'disabled':'')+'><strong><span>'+esc(s.title.replace(/[（(]演[）)]/g,""))+'</span>'+(s.version==="演唱会"?'<em>演唱会</em>':"")+'</strong><small>'+esc(s.credit)+' · '+esc(s.lang)+(!ready?' · 暂离线':'')+'</small></button><button class="favoriteTrack" aria-label="收藏 '+esc(s.title)+'" data-fav="'+s.id+'">'+(svg('fav').replace('fill="none"',S.fav.has(s.id)?'fill="currentColor"':'fill="none"'))+'</button><button class="add '+(has?'done':'')+'" aria-label="'+(has?'已点 ':'点歌 ')+esc(s.title)+'" data-add="'+s.id+'" '+(!ready?'disabled':'')+'>'+svg(has?'check':'plus')+'</button></article>'
 }).join('')+'</div>'+(rows.length>visibleLimit?'<button id="moreTracks">继续显示 · '+visibleLimit+' / '+rows.length+'</button>':'')
}
document.addEventListener('click',e=>{
 if(e.target.closest('#moreTracks')){visibleLimit+=150;render()}
 if(e.target.closest('#classify'))classify()
})
function classify(){
 const a=artist(S.artist)
 if(!a||!admin)return
 panel('歌手分类 · '+esc(a.name),['男歌手','女歌手','组合','待分类'].map((k,j)=>btn('kind'+j,k)).join(''))
 ;['男歌手','女歌手','组合','待分类'].forEach((k,j)=>$('kind'+j).onclick=async()=>{await act('classify',+a.id.slice(1),'已保存',{kind:k});close()})
}
function artistCards(rows=artists,all=false,slide=false){return '<div class="artist-grid '+(slide?'carousel':'')+'" '+(slide?'data-carousel="artists"':'')+'>'+rows.map(a=>'<button class="artist-card" data-artist="'+a.id+'">'+artistAvatar(a)+'<strong>'+esc(a.name)+'</strong></button>').join('')+(all?'<button class="artist-card" data-tab="artist"><div class="artist-avatar all-avatar"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M5 12h14M12 5v14"/></svg></div><strong>全部歌手</strong></button>':'')+'</div>'}
function artistPage(){let types=['全部','男歌手','女歌手','组合','待分类'], group=artists.filter(a=>S.artistType==='全部'||a.type===S.artistType);return '<div class="page-title"><div><h1>'+esc(S.artistType==='全部'?'全部歌手':S.artistType)+'</h1><p>点击头像查看歌单</p></div></div><div class="artist-type-tabs">'+types.map(t=>'<button class="'+(S.artistType===t?'on':'')+'" data-artist-type="'+t+'">'+(t==='全部'?'全部歌手':t)+'</button>').join('')+'</div>'+artistCards(group,false)}

const rowControls=id=>'<div class="row-nav"><span class="swipe-hint">左右滑动</span><button data-scroll="'+id+':-1" aria-label="向左滑动"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg></button><button data-scroll="'+id+':1" aria-label="向右滑动"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></button></div>';
const sections=(title,view,html,slide)=>'<section class="section"><div class="section-head"><h2>'+title+'</h2><div class="row-nav">'+(slide?rowControls(slide):'')+(view?'<button data-tab="'+view+'">查看全部 <svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></button>':'')+'</div></div>'+html+'</section>';
function groupPage(rows){let options=S.langGroup==='方言'?dialects:S.langGroup==='外语'?foreigns:['国语','粤语','英语','闽南语','日语','韩语'];
const cats=options.map((x,i)=>'<button class="lang-card '+(S.lang===x?'selected':'')+'" data-language="'+x+'" style="'+art([6,7,9,5,8,3,2,4][i%8])+'"><strong>'+ldisplay(x)+'</strong><small>'+songs.filter(s=>s.lang===x).length+' 首歌曲</small></button>').join('');
return '<div class="page-title"><div><h1>分类点歌</h1><p>挑选语言类型，或直接搜索全部曲库</p></div></div><div class="group-tabs"><button data-group="全部" class="'+(S.langGroup==='全部'?'on':'')+'">常用分类</button><button data-group="方言" class="'+(S.langGroup==='方言'?'on':'')+'">方言专区</button><button data-group="外语" class="'+(S.langGroup==='外语'?'on':'')+'">外语专区</button></div><div class="group-grid">'+cats+'</div><div style="height:23px"></div>'+sections(S.lang==='全部'?'推荐歌曲':ldisplay(S.lang)+'歌曲',null,cards(rows,false)) }
function formatTime(sec){return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')}
function nowPage(){let q=song(S.now),a=q?artist(q.artist):null,o=song(S.queue[0]);
return '<div class="page-title"><button class="back" data-tab="home"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg> 返回点歌</button><div><h1>正在演唱</h1><p>手机点歌，电视播放</p></div></div><div class="now-touch"><div class="now-mv" style="'+art(q?.art||6)+'"><button class="mv-action" id="tvOpen"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 4h18v13H3ZM8 21h8M12 17v4"/></svg> 播放设置</button><div><p>当前歌曲</p><h1>'+esc(q?.title||'等待点歌')+'</h1><p>'+esc(q?.credit||'')+'</p></div></div><div class="now-panel"><span class="statusline">'+(!S.now?'等待点歌':S.loading?'加载中':S.playing?'● 正在演唱':'已暂停')+'</span><h2>'+esc(q?.title||'等待点歌')+'</h2><p>'+esc(q?.credit||'') +'</p><div class="now-progress"><i id="nowProgress" style="width:'+Math.round(100*S.elapsed/S.duration)+'%"></i></div><div class="now-times"><span id="elapsedLabel">'+formatTime(S.elapsed)+'</span><span>'+formatTime(S.duration)+'</span></div><div class="now-big-actions"><button id="nowScore" class="'+(S.score?'on':'')+'">评分未实现</button><button id="nowMute">播放设置</button><button id="nowQueue">查看已点</button></div><div class="next-preview"><p>下一首</p><strong>'+esc(o?.title||'暂无下一首')+'</strong><p>'+esc(o?o.credit:'')+'</p></div></div></div>'}

function render(){const active=document.activeElement;const k=focusKey(active),scope=active?.closest('#main')?'#main':active?.closest('#nav')?'#nav':null;const view=S.tab+'|'+S.artist+'|'+S.artistType+'|'+S.query+'|'+S.lang+'|'+S.langGroup;const changed=render.last!==view;render.last=view;if(changed){visibleLimit=100;if(!S.query)window.scrollTo({top:0,behavior:'instant'})}const saved={};(document.querySelectorAll?.('[data-carousel]')||[]).forEach(r=>saved[r.dataset.carousel]=r.scrollLeft);const home=S.tab==='home'&&!S.query; $('layout').classList.toggle('secondary',!home);$('nav').classList.toggle('hidden',home);$('mobileBack').classList.toggle('hidden',home);const title=S.query?'搜索结果':S.artist?artist(S.artist).name:S.tab==='artist'&&S.artistType!=='全部'?S.artistType:(tabs.find(x=>x[0]===S.tab)?.[1]||'点歌');$('nav').innerHTML=home?'':tabs.map(([key,label])=>'<button data-tab="'+key+'" class="side-tile '+(key==='home'?'home ':'')+(S.tab===key&&!S.query?'active':'')+'" '+(S.tab===key&&!S.query?'aria-current="page"':'')+'><span aria-hidden="true" class="side-icon">'+svg(key)+'</span><span>'+ (key==='home'?'返回首页':label)+'</span></button>').join('');$('mobileBack').classList.remove('singerLine');$('mobileBack').innerHTML=home?'':'<button data-tab="home"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg> 返回首页</button><span>'+esc(title)+'</span>';
let m=$('main'),rows=filtered(),section='';
if(S.tab==='home'&&!S.query){
section=tileHome()+sections('常听歌手','artist',artistCards(artists.slice(0,16),false,true),'artists')+sections('点唱排行','rank',S.ranking?.length?cards(S.ranking.slice(0,8).map(x=>song(x.id)).filter(Boolean),true):'<div class="empty">暂无点唱记录</div>',null);
} else if(S.tab==='category'&&!S.query){section=groupPage(rows)} else if(S.tab==='now'&&!S.query){section=nowPage()} else if(S.tab==='artist'&&!S.artist&&!S.query) {section=artistPage()}
else {
let names={songs:'全部歌曲',rank:'热门榜单',category:'分类点歌',fav:'我的收藏',history:'最近演唱',artist:'歌手歌曲',home:'搜索结果'};
let a=S.artist?artist(S.artist):null;
section='<div class="page-title">'+(a?'<button class="back" data-artist-type="'+esc(S.artistType)+'">'+svg("left")+'返回歌手</button>'+artistAvatar(a,'avatar'):'')+'<div><h1>'+esc(S.query?'搜索结果':a?a.name:names[S.tab]||'歌曲')+'</h1><p>'+rows.length+' 首 · '+(S.query?'覆盖全部曲库':'点歌名或加号加入队列')+'</p></div></div>';if(a)section+='<button class="photoLink" data-profile="'+a.id+'">头像与来源</button>';if(a&&admin)section+='<button id="classify">'+esc(a.type)+' · 修改分类</button>';
if(a&&!admin){
 const back=$('mobileBack')
 back.classList.add('singerLine')
 back.innerHTML='<button data-tab="home">'+svg('left')+'返回首页</button><button data-tab="artist">'+svg('left')+'返回歌手</button><button class="headPic" aria-label="'+esc(a.name)+' · 头像与来源" data-profile="'+a.id+'"><span class="face" data-person="'+a.id+'">'+faceIcon+'</span></button><b class="who" title="'+esc(a.name)+'">'+esc(a.name)+'</b><small class="total">'+rows.length+' 首</small>'
 section=''
}
if(S.query){let q=norm(S.query),matches=artists.filter(a=>norm(a.name).includes(q)||norm(a.py).includes(q));if(matches.length)section+=sections('歌手',null,artistCards(matches,false))}
section+='<div class="chips">'+langs.map(x=>'<button class="'+(S.lang===x?'on':'')+'" data-filter="'+x+'">'+x+'</button>').join('')+'</div>'+cards(rows);
}m.innerHTML=section;if(changed)pop(m,'page-enter');renderPlayer();visibleArt();homeSlides();(document.querySelectorAll?.('[data-carousel]')||[]).forEach(r=>{if(saved[r.dataset.carousel]){r.style.scrollBehavior='auto';r.scrollLeft=saved[r.dataset.carousel];r.style.scrollBehavior=''}});
tilePager();restoreRemote(k,scope,0);if(remote&&changed&&(scope==='#main'||(home&&scope==='#nav'))&&!m.contains(document.activeElement)){const target=m.querySelector('button,[data-art-add]');if(target){target.focus({preventScroll:true});target.classList.add('remote-focus')}};if(S.tab==='now'&&!S.query){$('tvOpen').onclick=showTV;$('nowScore').disabled=true;$('nowMute').onclick=()=>$('pitch').click();$('nowQueue').onclick=()=>$('drawer').classList.remove('hidden')}
}
const compactSong=document.createElement('span'),compactText=document.createElement('i')
compactSong.id='phoneSong'
compactSong.append(compactText)
$('currentPlayer').append(compactSong)
function measurePhoneSong(){
 const dist=compactText.offsetWidth-compactSong.clientWidth
 if(!compactSong.clientWidth)return
 compactSong.style.setProperty('--end',-dist+'px')
 compactSong.style.setProperty('--travel',Math.max(4,dist/22+1.5)+'s')
 compactSong.classList.toggle('running',dist>1)
}
new ResizeObserver(measurePhoneSong).observe(compactSong)
document.fonts.ready.then(measurePhoneSong)
function updatePhoneSong(s){
 if(admin)return
 const text=s?[s.credit,s.title].filter(Boolean).join(' · '):'等待点歌'
 if(compactText.textContent===text)return
 compactSong.classList.remove('running')
 compactText.textContent=compactSong.title=text
 requestAnimationFrame(measurePhoneSong)
}
function renderPlayer(){let s=song(S.now),a=s?artist(s.artist):null;updatePhoneSong(s);$('nowTitle').textContent=s?s.title:'等待点歌';$('nowArtist').textContent=s?s.credit:'还没有开始演唱';$('state').textContent=S.loading?'加载中':s?(S.playing?'● 正在演唱':'已暂停'):'○ 空闲';$('preview').innerHTML='<span>'+svg(S.playing?'pause':'now')+'</span>';$('preview').setAttribute('aria-label',S.playing?'暂停':'播放');$('play').innerHTML='<span>'+(svg(S.playing?'pause':'now'))+'</span><small>'+(S.playing?'暂停':'继续')+'</small>';$('queueCount').textContent=S.queue.length;$('queueNow').textContent=s?'正在演唱 · '+s.title:'等待点歌';drawQueue()}

let timer,undo;
function toast(t,u){clearTimeout(timer);$('toast').classList.toggle('notice',/离线|暂不|已在|没有|填写/.test(t));$('toastText').textContent=t;$('toast').classList.remove('hidden');$('undo').classList.toggle('hidden',!u);undo=u;timer=setTimeout(()=>{$('toast').classList.add('hidden');undo=null},4400)}
$('undo').onclick=()=>{if(undo)undo();$('toast').classList.add('hidden');undo=null};
document.addEventListener('click',e=>{let b=e.target.closest('button');if(b){let d=b.dataset;if(d.tab)setTab(d.tab);if(d.artistType)setArtistType(d.artistType);if(d.artist)showArtist(d.artist);if(d.lang){setGroup(dialect(d.lang)?'方言':foreigns.includes(d.lang)?'外语':'全部');S.lang=d.lang;render()}if(d.group)setGroup(d.group);if(d.language){S.lang=d.language;render()}if(d.scroll){const [id,dir]=d.scroll.split(':');const row=document.querySelector('[data-carousel="'+id+'"]');if(row)row.scrollBy({left:Number(dir)*Math.max(150,row.clientWidth*.83),behavior:'smooth'})}if(d.filter){S.lang=d.filter;render()}if(d.add)enqueue(+d.add);if(d.fav)act('fav',+d.fav);if(d.top)act('top',+d.top);if(d.remove)act('remove',+d.remove)}else{let c=e.target.closest('[data-art-add]');if(c)enqueue(+c.dataset.artAdd)}});document.addEventListener('keydown',e=>{if(e.key==='Escape'){close();$('drawer').classList.add('hidden')}if(e.key==='Enter'&&e.target.dataset?.artAdd)enqueue(+e.target.dataset.artAdd)});
$('search').oninput=async e=>{let n=++lastSearch,v=e.target.value;let {q,hits}=await api('search',v);if(n===lastSearch&&$('search').value===v){queryMatches=new Set(hits);S.query=q;S.artist=null;S.lang='全部';render()}};$('clear').onclick=()=>{S.query='';$('search').value='';render();$('search').focus()};$('next').onclick=next;$('volume').oninput=e=>$('vol').textContent=e.target.value;$('queueButton').onclick=()=>$('drawer').classList.toggle('hidden');$('closeQueue').onclick=()=>$('drawer').classList.add('hidden');
function close(){$('overlay').classList.add('hidden');$('modal').className='dialog';$('modal').style.backgroundImage=''}
function modal(html){$('modal').innerHTML=html;$('modal').className='dialog';$('modal').style.backgroundImage='';$('overlay').classList.remove('hidden')}
$('overlay').onclick=e=>{if(e.target===$('overlay')||e.target.closest('[data-close]'))close()};
function mhead(t){return '<div class="dialog-header"><h2>'+t+'</h2><button aria-label="关闭" data-close><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M6 6l12 12M6 18L18 6"/></svg></button></div>'}
$('brandHome').onclick=()=>setTab('home');$('brandHome').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setTab('home')}};$('preview').onclick=()=>$('play').click();$('currentPlayer').onclick=e=>{if(!e.target.closest('button'))setTab('now')};
// Native touch scrolling; mouse drag is optional and does not turn a swipe into a tap.
let drag=null,suppressClick=false;document.addEventListener('pointerdown',e=>{const row=e.target.closest?.('[data-carousel]');if(!row||e.pointerType!=='mouse'||e.button!==0)return;drag={row,x:e.clientX,start:row.scrollLeft,moved:false};suppressClick=false});
document.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x;if(Math.abs(dx)>9){drag.moved=true;drag.row.style.scrollBehavior='auto';drag.row.scrollLeft=drag.start-dx;e.preventDefault()}},{passive:false});
document.addEventListener('pointerup',()=>{if(drag){if(drag.moved){suppressClick=true;drag.row.style.scrollBehavior='';setTimeout(()=>suppressClick=false,120)}drag=null}});
document.addEventListener('click',e=>{if(suppressClick&&e.target.closest?.('[data-carousel]')){e.preventDefault();e.stopImmediatePropagation();suppressClick=false}},true);
function recentArtist(type){const rows=artists.filter(a=>a.type===type),counts={};S.recentPicks.slice(0,24).forEach(id=>{counts[id]=(counts[id]||0)+1});return rows.sort((a,b)=>(counts[b.id]||0)-(counts[a.id]||0)||(S.recentPicks.indexOf(a.id)<0?999:S.recentPicks.indexOf(a.id))-(S.recentPicks.indexOf(b.id)<0?999:S.recentPicks.indexOf(b.id)))[0]}
function recordPick(id){const a=song(id)?.artist;if(a)S.recentPicks=[a,...S.recentPicks].slice(0,24)}
function artistTile(name,cls,en){const a=recentArtist(name);const portrait=a?.duo?'<span class="tile-photo duo-photo">'+a.duo.map(n=>'<i style="'+art(n)+'"></i>').join('')+'</span>':'<span class="tile-photo" style="'+art(0)+'">'+faceIcon+'</span>';return '<button class="tile artist-tile '+cls+'" data-artist-type="'+name+'" aria-label="'+name+'">'+portrait+'<span class="tile-kicker">'+en+'</span><div class="artist-label"><strong>'+name+'</strong><small>'+esc(a?.name||'')+'</small></div><span class="tile-arrow"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></span></button>'}
function tileHome(){
return '<div class="home-intro"><div><h1>今晚，唱什么？</h1></div><button id="allSongs" data-tab="songs">全部歌曲 · '+songs.length+'</button></div>'+
'<div class="tile-rail" data-carousel="tiles" aria-label="左右滑动更多点歌分类">'+
'<div class="tile-page first">'+artistTile('男歌手','male','MALE')+
artistTile('女歌手','female','FEMALE')+artistTile('组合','band','GROUPS')+
'<button class="tile rank" data-tab="rank"><span class="tile-icon"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M4 21V10h4v11M10 21V3h4v18M16 21v-7h4v7"/></svg></span><span class="rankStack" id="rankPreview" aria-hidden="true"><span class="rankEmpty"><span class="rankCaption">暂无点唱记录</span></span></span><strong class="rankHeading">热门榜单</strong><span class="tile-arrow"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></span></button>'+
'<button class="tile lang hk" data-lang="粤语"><span class="tile-kicker">CANTONESE</span><strong>粤语</strong></button><button class="tile lang cn" data-lang="国语"><span class="tile-kicker">MANDARIN</span><strong>国语</strong></button></div>'+
'<div class="tile-page"><button class="tile dial" data-group="方言"><span class="tile-kicker">DIALECTS</span><span class="big-symbol">乡</span><div><strong>方言专区</strong><small>闽南 · 客家 · 潮汕…</small></div><span class="tile-arrow"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></span></button>'+
'<button class="tile foreign" data-group="外语"><span class="tile-kicker">WORLD MUSIC</span><span class="big-symbol">Aa</span><div><strong>外语专区</strong><small>英语 · 日语 · 韩语…</small></div><span class="tile-arrow"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></span></button>'+
'<button class="tile favorite" data-tab="fav"><span class="tile-kicker">FAVORITES</span><strong><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M12 21L4 13C-2 6 6 0 12 6C18 0 26 6 20 13Z"/></svg> 我的收藏</strong><span class="tile-arrow"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></span></button><button class="tile history" data-tab="history"><span class="tile-kicker">RECENT</span><strong><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 5v6h6M3 11a9 9 0 1 1 1 6M12 7v5l3 2"/></svg> 最近演唱</strong><span class="tile-arrow"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></span></button><button class="tile all" data-tab="category"><span class="tile-kicker">EXPLORE</span><strong>全部分类</strong><span class="tile-arrow"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></span></button></div></div>'+
'<div class="tile-pagination"><button data-scroll="tiles:-1" aria-label="上一组磁贴"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg></button><button class="dot on" data-tile-page="0" aria-label="第一页磁贴"></button><button class="dot" data-tile-page="1" aria-label="第二页磁贴"></button><button data-scroll="tiles:1" aria-label="下一组磁贴"><svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg></button><span class="swipe-hint">滑动发现更多</span></div>';
}
function tilePager(){const rail=document.querySelector('.tile-rail');if(!rail)return;const update=()=>{let pages=[...rail.querySelectorAll('.tile-page')],i=pages.reduce((best,p,j)=>Math.abs(p.getBoundingClientRect().left-rail.getBoundingClientRect().left)<Math.abs(pages[best].getBoundingClientRect().left-rail.getBoundingClientRect().left)?j:best,0);document.querySelectorAll('[data-tile-page]').forEach(b=>{b.classList.toggle('on',+b.dataset.tilePage===i);b.setAttribute('aria-current',+b.dataset.tilePage===i?'page':'false')})};rail.addEventListener('scroll',update,{passive:true});update();document.querySelectorAll('[data-tile-page]').forEach(b=>b.onclick=()=>{const p=rail.children[+b.dataset.tilePage];rail.scrollTo({left:p.offsetLeft-rail.children[0].offsetLeft,behavior:'smooth'})});}
let remote=false;
function focusKey(el){if(!el||el===document.body)return null;if(el.id)return '#'+CSS.escape(el.id);let d=el.dataset;if(!d)return null;for(const k of ['artAdd','add','fav','artist','artistType','tilePage','group','language','lang','filter','top','remove','tab','scroll'])if(d[k]!==undefined)return '[data-'+k.replace(/[A-Z]/g,x=>'-'+x.toLowerCase())+'="'+CSS.escape(d[k])+'"]';return null}
function restoreRemote(key,scope,idx){if(!remote||!key)return;let els=[...document.querySelectorAll(key)].filter(x=>x.getClientRects().length);let target=els.find(x=>scope&&x.closest(scope))||els[idx]||els[0];if(target){target.focus({preventScroll:true});target.classList.add('remote-focus')}}
function pop(el,cls='tap-pop'){if(!el)return;el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);el.addEventListener('animationend',()=>el.classList.remove(cls),{once:true})}
function flight(el){if(!el||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const a=el.getBoundingClientRect(),b=$('queueButton').getBoundingClientRect();const x=document.createElement('div');x.textContent='♪';Object.assign(x.style,{position:'fixed',left:(a.left+a.width/2-18)+'px',top:(a.top+a.height/2-18)+'px',width:'36px',height:'36px',borderRadius:'50%',display:'grid',placeItems:'center',fontSize:'22px',background:'#e8fffa',color:'#288a89',boxShadow:'0 4px 16px #27636d40',zIndex:90,pointerEvents:'none'});document.body.append(x);const dx=b.left+b.width/2-(a.left+a.width/2),dy=b.top+b.height/2-(a.top+a.height/2);x.animate([{transform:'scale(.8)',opacity:1},{transform:'translate('+dx*.56+'px,'+(dy*.5-24)+'px) scale(1.1)',opacity:1,offset:.64},{transform:'translate('+dx+'px,'+dy+'px) scale(.3)',opacity:0}],{duration:370,easing:'cubic-bezier(.23,.8,.37,1)'}).onfinish=()=>x.remove()}
document.addEventListener('pointerdown',()=>{remote=false;document.querySelectorAll('.remote-focus').forEach(x=>x.classList.remove('remote-focus'))},{passive:true});
document.addEventListener('click',e=>{const el=e.target.closest('button,[data-art-add]');if(!el||el.disabled||suppressClick)return;let id=+(el.dataset.add||el.dataset.artAdd||0),qBefore=S.queue.length,nowBefore=S.now;if(id&&song(id)&&source(song(id).source)?.online&&!S.queue.includes(id))flight(el);const sel=focusKey(el),area=el.closest('#main')?'#main':el.closest('#nav')?'#nav':null;requestAnimationFrame(()=>{let same=el.isConnected?el:sel?[...document.querySelectorAll(sel)].find(x=>!area||x.closest(area)):null;if(same)pop(same);if(id&&(S.queue.length>qBefore||(!nowBefore&&S.now===id)))pop($('queueCount'),'queue-flash')})},true);
document.addEventListener('keydown',e=>{if((e.key==='Escape'||e.key==='Backspace'||e.key==='BrowserBack')&&!e.target.matches('input')&&$('overlay').classList.contains('hidden')&&$('drawer').classList.contains('hidden')&&(S.tab!=='home'||S.query)){e.preventDefault();remote=true;setTab('home');const first=document.querySelector('.tile');if(first){first.focus({preventScroll:true});first.classList.add('remote-focus')}e.stopImmediatePropagation();return}const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!d||e.target.matches('input,#queueButton.floating'))return;remote=true;e.preventDefault();let scope=$('overlay').classList.contains('hidden')?($('drawer').classList.contains('hidden')?document:$('drawer')):$('overlay');let els=[...scope.querySelectorAll('button:not([disabled]),[data-art-add],input')].filter(x=>x.getClientRects().length&&!(x.closest('[data-art-add]')&&x.matches('[data-add]')));const cur=document.activeElement;if(!els.includes(cur)){(els.find(x=>x.closest('.tile'))||els.find(x=>x.classList.contains('side-tile')&&x.classList.contains('active'))||els.find(x=>x.closest('#main')))?.focus();if(!els.includes(document.activeElement))els[0]?.focus();document.activeElement.classList.add('remote-focus');return}const r=cur.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let best=null,cost=Infinity;for(const el of els){if(el===cur)continue;let a=el.getBoundingClientRect(),dx=a.left+a.width/2-cx,dy=a.top+a.height/2-cy,forward=dx*d[0]+dy*d[1],cross=Math.abs(dx*d[1]+dy*d[0]);if(forward<=10)continue;let c=forward+cross*2.65+(cross>forward*1.5?180:0);if(c<cost){cost=c;best=el}}if(best){document.querySelectorAll('.remote-focus').forEach(x=>x.classList.remove('remote-focus'));best.focus({preventScroll:true});best.classList.add('remote-focus');best.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'})}},true);

const phoneClient=document.documentElement.hasAttribute('data-phone')
const grantKey='room08'
function savedGrant(){
 try{return localStorage.getItem(grantKey)||''}catch{return ''}
}
const fragment=location.hash.slice(1)
let token=phoneClient?savedGrant():fragment||sessionStorage.ourktv04
if(!phoneClient&&token)sessionStorage.ourktv04=token
history.replaceState(null,'','/')
let revision=-1,admin=false,busyPoll=false,lastError='',lastSearch=0
const headers={'Content-Type':'application/json',Authorization:'Bearer '+token}
let waiting=false
// Map the Home text protocol to the original Portable page's data model.
let favoriteRev='',queryMatches=new Set(),libraryRev='',localFav=new Set(),lastState=null,changing=false
async function sendHome(cmd){
 const rid=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
 const request=()=>fetch('/api',{method:'POST',headers:{'X-Key':token||'','X-OURKTV':'1','X-Request':rid},body:cmd})
 const r=await request().catch(()=>request())
 if(r.status===403&&!cmd.startsWith('scan ')){
  if(savedGrant()===token)try{localStorage.removeItem(grantKey)}catch{}
  token='';needCode();throw Error('手机需要重新配对')
 }
 if(!r.ok)throw Error('请检查电视连接或重新配对')
 return r.text()
}
function needCode(){
 if(waiting)return
 waiting=true
 const box=document.createElement('dialog')
 box.id='pairBox'
 box.innerHTML='<form><h2>扫码加入歌房</h2><p>在电视右栏打开「手机点歌」，用手机扫描新二维码即可加入，无需输入配对码。</p></form>'
 box.oncancel=e=>e.preventDefault()
 document.body.append(box);box.showModal()
}
async function startRoom(){
 const scanned=/^[A-Za-z0-9_-]{22}$/.test(fragment)
 if(scanned){
  try{
   const grant=await sendHome('scan '+fragment)
   if(!/^[0-9a-f]{64}$/.test(grant))throw Error()
   token=grant
   try{localStorage.setItem(grantKey,token)}catch{}
  }catch{if(!token)return needCode()}
 }
 if(!token)return needCode()
 await sync()
 if(scanned&&lastState&&!lastState.reminders)showInvite()
 setInterval(()=>{if(!document.hidden)sync()},900)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
}
function showInvite(){
 const n=document.createElement('div');n.id='remindInvite'
 n.innerHTML='<button>已加入歌房　<strong>开启轮唱提醒 ›</strong></button><button aria-label="关闭">×</button>'
 n.firstChild.onclick=()=>{n.remove();promptReminder()}
 n.lastChild.onclick=()=>n.remove()
 document.body.append(n);setTimeout(()=>n.remove(),10000)
}
function promptReminder(){
 $('remindInvite')?.remove()
 panel('轮唱提醒','<p>输入电视「手机点歌」上的 4 位提醒码。你的歌排到下一首时，本页会提醒一次。</p><form id="reminderForm"><input id="reminderPin" inputmode="numeric" autocomplete="off" aria-label="四位提醒码" maxlength="4" pattern="[0-9]{4}" required placeholder="4 位提醒码"><button class="big" type="submit">开启提醒</button></form><p id="reminderHelp">保持点歌页在前台即可。不开启也能使用全部点歌和播放功能。</p>')
 const form=$('reminderForm'),field=$('reminderPin'),help=$('reminderHelp'),submit=form.querySelector('button')
 form.onsubmit=async e=>{
  e.preventDefault()
  if(submit.disabled)return
  submit.disabled=true
  try{
   if(await sendHome('remind '+field.value)==='on'){
    if(form.isConnected)close()
    toast('已开启轮唱提醒');await sync();return
   }
   help.textContent='提醒码有误或已过期，请在电视上换码。';field.value='';field.focus()
  }catch{help.textContent='连接中断，请重新扫码。'}
  finally{submit.disabled=false}
 }
 field.focus()
}
const reminded=new Set()
function checkTurn(){
 const x=lastState,entry=x?.upcoming
 const old=$('turnNotice')
 if(old&&old.dataset.entry!==entry)old.remove()
 if(!entry||document.hidden||!x.reminders||!x.online||x.entries[0]!==entry||reminded.has(entry))return
 const track=song(Number(x.q[0]))
 if(!track)return
 try{
  const seen=JSON.parse(localStorage.getItem('home.turn.v1')||'[]')
  if(seen.includes(entry)){reminded.add(entry);return}
  localStorage.setItem('home.turn.v1',JSON.stringify([...seen.slice(-199),entry]))
 }catch{}
 reminded.add(entry)
 const notice=document.createElement('div')
 notice.id='turnNotice';notice.dataset.entry=entry;notice.setAttribute('role','alert')
 notice.innerHTML='<div><strong>下一首轮到你了</strong><span></span></div><button>知道了</button>'
 notice.querySelector('span').textContent=track.title+' · '+track.credit
 notice.lastChild.onclick=()=>notice.remove()
 document.body.append(notice);setTimeout(()=>notice.remove(),12000)
}
async function command(s){
 const result=JSON.parse(await sendHome(s))
 if(result.msg&&result.msg!=='操作已处理')throw Error(result.msg)
 return result
}
async function portableState(rev){
 const x=await command('state')
 const rows=x.q.map(Number),history=x.h.map(Number),counts=new Map()
 history.forEach(k=>counts.set(k,(counts.get(k)||0)+1))
 const out={admin:false,rev:x.rev,queue:rows,entries:x.entries.map((k,i)=>[k,rows[i]]),
  qversion:x.v,generation:x.id,now:Number(x.n)||null,elapsed:Math.floor(x.pos/1000),
  duration:Math.max(1,Math.floor(x.dur/1000)),playing:!!x.on,loading:!!(x.n&&x.run&&!x.on&&!x.error),
  mode:'音轨 '+x.track,volume:0,pitch:0,notice:x.error||(!x.online?'电视暂离线':''),track:x.track,channel:'ST',
  history,ranking:x.rank.map(k=>({id:Number(k),count:counts.get(Number(k))||0}))}
 if(rev!==x.rev){
  const list=JSON.parse(await sendHome('catalog')),people=new Map()
  libraryRev=x.rev;favoriteRev=x.baseRev||x.rev;localFav=new Set();homeCache.clear()
  try{localFav=new Set(JSON.parse(localStorage.getItem('home.fav.'+favoriteRev)||(['902d6bb64c8d7d5b739f6dca2c71dd147a4d7f0f5dc24a6b9745d1250d741ece','a0cb9ed99b441cc2b7f063770f981d7159681d5d24903a29488c0503434dd72f'].includes(favoriteRev)&&(localStorage.getItem('home.fav.902d6bb64c8d7d5b739f6dca2c71dd147a4d7f0f5dc24a6b9745d1250d741ece')||localStorage.getItem('home.fav.cbb4b1317e97c375be6d9ae145cd4cf07c9114e89198039e155523fab936a719')))||'[]'))}catch{}
  out.songs=list.map(([key,title,lang,py,cast])=>{
   const id=Number(key)
   const members=cast.map(([k,name,type,portrait,search])=>{
    const aid='a'+k
    if(!people.has(aid))people.set(aid,{id:aid,name,type,py:search||'',portrait,art:0})
    return aid
   })
   return {id,title,lang,py:py||'',members,online:true,source:1,artist:cast.map(a=>a[1]).join(' / '),
           fav:localFav.has(id),version:/[（(]演[）)]/.test(title)?'演唱会':''}
  })
  out.artists=Array.from(people.values())
  out.portraits=out.artists.filter(a=>a.portrait).map(a=>a.id)
  out.sources=[{key:1,online:true}]
  out.credits={}
 }
 lastState=x;updateScenes(x)
 return out
}
async function editHomeQueue(op,key,{version,index}){
 let x=lastState
 if(!x||x.v!==version)throw Error('队列已更新，请重试')
 if(op==='clear')return command('clear '+version)
 let at=x.entries.indexOf(key)
 if(at<0)throw Error('队列已更新，请重试')
 if(op==='remove')return command('remove '+version+' '+at)
 const dest=op==='top'?0:index
 if(!Number.isInteger(dest)||dest<0||dest>=x.q.length)throw Error('目标位置无效')
 while(at!==dest){
  const step=dest<at?-1:1
  x=await command((step<0?'up ':'down ')+x.v+' '+at)
  at+=step
  if(x.entries[at]!==key)throw Error('队列已更新，请核对')
 }
 return x
}
async function api(op,id,extra={}){
 if(op==='state')return portableState(extra.rev)
 if(op==='search'){
  const q=id.trim().slice(0,100)
  if(q.length<2)return {q:id,hits:[]}
  try{return {q:id,hits:JSON.parse(await sendHome('search '+encodeURIComponent(q))).map(Number)}}
  catch{return {q:id,hits:[]}}
 }
 if(op==='fav'){
  if(localFav.has(id))localFav.delete(id);else localFav.add(id)
  try{localStorage.setItem('home.fav.'+favoriteRev,JSON.stringify([...localFav]))}catch{}
  S.fav=new Set(localFav);render();return {}
 }
 if(op==='enqueue')return command('add '+libraryRev+' '+id)
 if(['clear','top','move','remove'].includes(op)){
  if(changing)throw Error('正在调整队列')
  changing=true
  try{return await editHomeQueue(op,id,extra)}finally{changing=false}
 }
 if(!S.now)throw Error('请先点歌')
 const action={next:'next',pause:'pause',restart:'again',mode:'cycle'}[op]
 if(!action)throw Error('此功能请在电视上操作')
 const x=await command(action+' '+(extra.generation||S.generation))
 return {track:x.track,channel:'ST'}
}
const scenes='<div class="scenes" role="group" aria-label="播放模式"><button id="singScene" aria-pressed="false">欢唱模式<small>优先第二轨</small></button><button id="listenScene" aria-pressed="false">听歌模式<small>优先第一轨</small></button></div>'
function updateScenes(x){
 if(!$('singScene')||!x)return
 for(const scene of ['sing','listen'])$(''+scene+'Scene').setAttribute('aria-pressed',String((x.scene||'sing')===scene))
 $('trackStatus').textContent=(x.tracks?'音轨 '+x.track+' / '+x.tracks:'等待播放')+' · '+(x.online?'电视已连接':'电视暂离线')
}
function tune(){
 const x=lastState
 $('remindInvite')?.remove()
 panel('电视播放',scenes+btn('notifySong',x?.reminders?'关闭轮唱提醒':'开启轮唱提醒')+'<p id="trackStatus"></p><p>音量请使用电视遥控器调节。收藏保存在这部手机的浏览器中。</p>'+btn('swapAudio','切换原唱 / 伴唱'))
 updateScenes(x)
 for(const scene of ['sing','listen'])$(scene+'Scene').onclick=async()=>{
  if(changing)return
  changing=true
  try{
   const result=await command('scene '+scene)
   updateScenes(result);toast(scene==='sing'?'已切换欢唱模式':'已切换听歌模式')
  }finally{changing=false}
 }
 $('notifySong').onclick=async()=>{
  if(!x?.reminders)return promptReminder()
  await sendHome('remind off');close();toast('已关闭轮唱提醒');await sync()
 }
 $('swapAudio').onclick=()=>{close();$('mode').click()}
}

window.onunhandledrejection=e=>toast(e.reason.message)
const paths={...{"home": "M3 10l9-7 9 7v11h-6v-7H9v7H3Z", "artist": "M4 21v-2a8 6 0 0 1 16 0v2M12 3a4 4 0 1 0 .01 0", "songs": "M9 18V6l11-3v12M9 18a3 3 0 1 1-3-3h3M20 15a3 3 0 1 1-3-3h3", "rank": "M4 21V10h4v11M10 21V3h4v18M16 21v-7h4v7", "category": "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z", "fav": "M12 21L4 13C-2 6 6 0 12 6C18 0 26 6 20 13Z", "history": "M3 5v6h6M3 11a9 9 0 1 1 1 6M12 7v5l3 2", "now": "M6 4l13 8-13 8Z", "pause": "M8 5v14M16 5v14", "skip": "M4 5l11 7-11 7ZM19 5v14", "queue": "M3 5h18M3 11h18M3 17h10M17 15l5 3-5 3Z", "restart": "M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7", "switch": "M3 8h17l-4-4M21 16H4l4 4", "pitch": "M3 7h5m4 0h9M3 17h10m4 0h4M8 4v6h4V4ZM13 14v6h4v-6Z", "search": "M10 3a7 7 0 1 0 .01 0M15 15l6 6", "volume": "M3 9h5l5-5v16l-5-5H3ZM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14", "tv": "M3 4h18v13H3ZM8 21h8M12 17v4", "keys": "M2 5h20v14H2ZM6 9h.3M10 9h.3M14 9h.3M18 9h.3M6 12h.3M10 12h.3M14 12h.3M18 12h.3M8 15h8", "erase": "M2 12l6-8h14v16H8ZM11 9l6 6M11 15l6-6"},left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',plus:'M5 12h14M12 5v14',minus:'M5 12h14',check:'M3 12l6 6 12-12',close:'M6 6l12 12M6 18L18 6',up:'M5 15l7-7 7 7'}
function svg(k){return '<svg width="22" height="22" style="vertical-align:middle;pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>'}
const pics=new Map();function updateCredits(r){
 const old=S.credits||{}
 S.credits=r.credits||{};S.portraits=r.portraits
 for(let k of new Set([...Object.keys(old),...Object.keys(S.credits)])){
  if(old[k]?.stamp!==S.credits[k]?.stamp){
   homeCache.get(k)?.then(u=>{if(u)URL.revokeObjectURL(u)})
   homeCache.delete(k)
  }
 }
}
const loader=new IntersectionObserver(entries=>{
 for(let e of entries)if(e.isIntersecting){
  const n=e.target;loader.unobserve(n)
  getPortrait(n.dataset.person).then(url=>{
   if(!url||!n.isConnected)return
   const img=new Image();img.src=url;img.alt='';n.replaceChildren(img)
  })
 }
},{rootMargin:'160px'})
function visibleArt(){
 loader.disconnect()
 for(const n of document.querySelectorAll('[data-person]'))if(S.portraits?.includes(n.dataset.person))loader.observe(n)
}
document.addEventListener('click',e=>{let id=e.target.closest('[data-profile]')?.dataset.profile;if(id)profile(id)})
function profiles(){
 const counts={},hits={}
 for(const s of songs)for(const k of s.members)counts[k]=(counts[k]||0)+1
 for(const sid of S.history)for(const k of song(sid)?.members||[])hits[k]=(hits[k]||0)+1
 const weight=k=>(counts[k]||0)+10*(hits[k]||0)
 const rows=[...artists].sort((a,b)=>Number(a.type==='待分类')-Number(b.type==='待分类')||weight(b.id)-weight(a.id))
 panel('歌手头像管理','<p>本地已缓存 '+S.portraits.length+' / '+rows.length+' · 已分类优先，按曲目和历史排序</p><input id="findArtist" placeholder="歌手名或拼音"><label><input type="checkbox" id="missingOnly" style="width:auto"> 只看待补齐</label><div id="directory"></div>')
 const refresh=()=>{$('directory').innerHTML=rows.filter(a=>(!$('missingOnly').checked||!S.portraits.includes(a.id))&&norm(a.name+a.py).includes(norm($('findArtist').value))).map(a=>'<button data-profile="'+a.id+'">'+esc(a.name)+' · '+esc(a.type)+' · '+counts[a.id]+' 首 · '+(S.portraits.includes(a.id)?'已缓存':'待核')+'</button>').join('')}
 $('findArtist').oninput=$('missingOnly').onchange=refresh;refresh()
}
function profile(id){
 const a=artist(id),m=S.credits[id],has=S.portraits.includes(id)
 if(!a)return
 const link=(u,t)=>u&&/^https:\/\//.test(u)?'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+t+'</a>':''
 const fields={identity:'身份核对依据或别名',source:'来源（本地照片或站点）',author:'摄影作者',license:'授权说明或许可名',photoPage:'公开照片页 https（如有）',terms:'许可链接 https（如有）'}
 panel('头像与来源','<div class="face" id="photoPreview" data-person="'+id+'">'+faceIcon+'</div><p id="creditInfo"><b>'+esc(a.name)+' · '+esc(a.type)+'</b><br>'+(m?[m.identity,m.source,m.author,m.license,m.crop].map(esc).join(' · ')+' '+link(m.photoPage,'照片页')+' '+link(m.terms,'许可'):has?'头像来源见曲库资料目录中的 credits.json':'暂无已核实照片')+'</p>'+(admin?btn('backDir','歌手名单')+'<form id="photoForm"><p>仅导入已核实身份且有权使用的照片。来源与署名对已配对设备可见，请勿填写私人信息。</p><input required type="file" accept="image/png,image/jpeg,image/webp" id="picture">'+Object.entries(fields).map(([k,label])=>'<label>'+label+'<input maxlength="500" name="'+k+'" '+(['photoPage','terms'].includes(k)?'type="url"':'required')+'></label>').join('')+'<label><input type="checkbox" required> 已核对人物或组合及使用许可</label><button class="big">保存到本机</button><p id="picError"></p></form>'+(m?btn('removePic','移除缓存头像'):''):''))
 visibleArt()
 if(!admin)return
 $('backDir').onclick=profiles
 const form=$('photoForm')
 const commit=async payload=>{
  try{await api('portrait',Number(id.slice(1)),payload);close();await sync();toast('头像缓存已更新')}
  catch(e){$('picError').textContent=e.message}
 }
 if(m)$('removePic').onclick=()=>{if(confirm('移除此头像缓存和署名记录？原图保持不变。'))commit({remove:true})}
 form.onsubmit=async e=>{
  e.preventDefault()
  try{
   const file=$('picture').files[0]
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15000000)throw Error('请选择 15 MB 以内的 JPG、PNG 或 WebP')
   const img=await createImageBitmap(file),c=document.createElement('canvas'),ctx=c.getContext('2d')
   const n=Math.min(img.width,img.height);c.width=c.height=Math.min(n,512)
   ctx.drawImage(img,(img.width-n)/2,(img.height-n)/2,n,n,0,0,c.width,c.width);img.close()
   const photo=c.toDataURL('image/jpeg',.86).split(',')[1]
   c.width=c.height=24
   const im=new Image();im.src='data:image/jpeg;base64,'+photo;await im.decode()
   ctx.drawImage(im,0,0,24,24)
   const p=ctx.getImageData(0,0,24,24).data,bins=new Map()
   for(let i=0;i<p.length;i+=4){
    const rgb=[p[i],p[i+1],p[i+2]],key=rgb.map(v=>v>>6).join('')
    let b=bins.get(key)||[0,0,0,0,0];bins.set(key,b)
    rgb.forEach((v,j)=>b[j]+=v);b[3]++;b[4]+=1+(Math.max(...rgb)-Math.min(...rgb))/45
   }
   const top=[...bins.values()].sort((a,b)=>b[4]-a[4])[0]
   const color='#'+top.slice(0,3).map(v=>Math.round(v/top[3]).toString(16).padStart(2,'0')).join('')
   await commit({...Object.fromEntries(new FormData(form)),photo,color,crop:'居中方裁 · JPEG 缩放 · 圆形展示',})
  }catch(e){$('picError').textContent=e.message}
 }
}
let finger=null,dragUntil=0
const touchTarget=e=>e.target.closest?.('.tracks,.artist-grid,.tile-rail')
document.addEventListener('keydown',()=>{document.body.classList.remove('touchUI');dragUntil=0},true)
document.addEventListener('pointerdown',e=>{
 document.body.classList.toggle('touchUI',e.pointerType==='touch')
 dragUntil=0;finger=e.pointerType==='touch'&&touchTarget(e)?[e.pointerId,e.clientX,e.clientY]:null
},{passive:true,capture:true})
for(const event of ['pointermove','pointercancel','pointerup'])document.addEventListener(event,e=>{
 if(finger?.[0]!==e.pointerId)return
 if(event==='pointercancel'||Math.hypot(finger[1]-e.clientX,finger[2]-e.clientY)>8)dragUntil=performance.now()+700
 if(event!=='pointermove')finger=null
},{passive:true,capture:true})
window.addEventListener('click',e=>{
 if(!touchTarget(e)||!e.detail)return
 if(performance.now()<dragUntil){e.preventDefault();e.stopImmediatePropagation();return}
 const b=e.target.closest('.words')
 if(b&&document.body.classList.contains('touchUI')){b.classList.add('tapped');setTimeout(()=>b.classList.remove('tapped'),160)}
},true)

async function sync(){
 if(motionAtRender!==reduced.matches)homeSlides()
 if(waiting||busyPoll)return
 busyPoll=true
 try{
 let r=await api('state',null,{rev:revision}),old=S.now
 admin=r.admin
 document.body.classList.toggle('console',admin)
 if(!admin&&!$('tools').dataset.mobile){
  window.initPhoneFloat?.()
  $('tools').dataset.mobile='1';$('tools').setAttribute('aria-label','播放设置')
  $('tools').innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-linecap="round" stroke-width="2"><path d="M3 6H21M3 12H21M3 18H21"/></svg>'
 }
 $('clearQueue').disabled=!r.queue.length
 if(guard.open&&!confirmClear.disabled&&askedVersion!==r.qversion)staleClear()
 S.entries=r.entries;S.qversion=r.qversion;S.generation=r.generation;S.track=r.track;S.channel=r.channel
 $('mode').dataset.active=String(r.track)+'/'+r.channel
 if(r.ranking){S.ranking=r.ranking;S.history=r.history;if(r.songs)updateCredits(r)}
 const queueChanged=S.lastQueue!==r.qversion;S.lastQueue=r.qversion
 let changed=queueChanged||!!r.songs||old!==r.now||r.playing!==S.playing||S.mode!==r.mode
 for(let k of ['queue','now','elapsed','duration','playing','mode','pitch','loading','volume'])S[k]=r[k]
 if(r.songs){
  S.sources=r.sources;S.history=r.history;S.fav=new Set(r.songs.filter(x=>x.fav).map(x=>x.id))
  const keep=S.tab!=='home'||S.query
  const order=new Map(songs.map((x,i)=>[x.id,i])), ao=new Map(artists.map((x,i)=>[x.id,i]))
  if(keep)r.songs.sort((a,b)=>(order.get(a.id)??1e9)-(order.get(b.id)??1e9))
  songs.length=artists.length=0
  artists.push(...r.artists)
  for(let x of r.songs){
   x.credit=x.artist
   x.artist=x.members[0]||null
   x.art=0
   songs.push(x)
  }
  S.recentPicks=S.history.flatMap(id=>song(id)?.members||[])
  artists.sort((a,b)=>((S.recentPicks.indexOf(a.id)+1)||999)-((S.recentPicks.indexOf(b.id)+1)||999)||a.name.localeCompare(b.name,'zh-Hans-CN'))
  if(keep)artists.sort((a,b)=>(ao.get(a.id)??1e9)-(ao.get(b.id)??1e9))
  if(S.artist&&!artist(S.artist))S.artist=null
  revision=r.rev
 }
 
 if(changed)render()
 
 if(document.activeElement!==$('volume'))$('volume').value=r.volume
 $('vol').textContent=r.volume
 if($('nowProgress')){$('nowProgress').style.width=(100*r.elapsed/Math.max(1,r.duration))+'%';$('elapsedLabel').textContent=formatTime(r.elapsed)}
 checkTurn();if(r.notice&&r.notice!==lastError)toast(r.notice)
 lastError=r.notice
 }catch(e){if(lastError!==e.message)toast(e.message);lastError=e.message;$('state').textContent='连接中断'}
 finally{busyPoll=false}
}
async function act(op,id,msg,extra){await api(op,id,extra);await sync();if(msg)toast(msg)}
function enqueue(id){act('enqueue',id,'已点 · '+song(id).title).then(()=>pop($('queueCount'),'queue-flash'))}
function next(){act('next')}
$('play').onclick=()=>act(S.now?'pause':'next')
$('restart').onclick=()=>act('restart')
$('mode').onclick=async()=>{
 const id=S.now,generation=S.generation
 try{
  const m=await api('mode',id,{generation})
  if(S.now===id&&S.generation===generation){S.track=m.track;S.channel=m.channel;toast('已发送切轨请求');setTimeout(()=>{if(lastState?.id===generation&&lastState.track)toast('音轨 '+lastState.track+' / '+lastState.tracks)},1650)}
 }catch(e){toast(e.message)}
 await sync()
}
$('volume').onchange=e=>act('volume',+e.target.value)
const guard=document.createElement('dialog')
guard.id='clearGuard'
guard.setAttribute('aria-labelledby','clearTitle')
guard.setAttribute('aria-describedby','clearNote')
guard.innerHTML='<header><h2 id="clearTitle"></h2><button aria-label="关闭" id="dismissClear">'+svg('close')+'</button></header><p id="clearNote"></p><div class="choice"><button autofocus id="cancelClear">取消</button><button id="confirmClear">确认清空</button></div>'
document.body.append(guard)
const cancelClear=$('cancelClear'),confirmClear=$('confirmClear')
let askedVersion=null
function staleClear(){
 if(!guard.open)return
 $('clearTitle').textContent='待播队列已变化'
 $('clearNote').textContent='未清空任何歌曲，请关闭后重新核对队列。'
 confirmClear.disabled=true
 cancelClear.textContent='知道了';cancelClear.focus()
}
$('clearQueue').onclick=()=>{
 if(!S.queue.length||guard.open)return
 askedVersion=S.qversion
 $('clearTitle').textContent='清空 '+S.queue.length+' 首待播歌曲？'
 $('clearNote').textContent='正在演唱的歌曲不受影响。'
 confirmClear.disabled=false;cancelClear.textContent='取消'
 guard.showModal();cancelClear.focus()
}
$('dismissClear').onclick=cancelClear.onclick=()=>guard.close()
guard.onclick=e=>{if(e.target===guard){const r=guard.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)guard.close()}}
window.addEventListener('keydown',e=>{
 if(!guard.open)return
 e.stopImmediatePropagation()
 if(['Escape','BrowserBack','Backspace','GoBack'].includes(e.key)){e.preventDefault();guard.close();return}
 if(e.key.startsWith('Arrow')){e.preventDefault();(e.key==='ArrowRight'&&!confirmClear.disabled?confirmClear:cancelClear).focus();return}
 if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat&&guard.contains(document.activeElement))document.activeElement.click()}
},true)
confirmClear.onclick=async()=>{
 if(!guard.open||confirmClear.disabled)return
 if(askedVersion!==S.qversion)return staleClear()
 const v=askedVersion
 confirmClear.disabled=true
 try{
  await api('clear',null,{version:v})
  if(guard.open&&askedVersion===v)guard.close()
  toast('已清空待播队列')
 }catch(e){
  if(guard.open&&askedVersion===v){
   staleClear()
   if(!e.message.includes('队列已更新')){$('clearTitle').textContent='暂时无法确认结果';$('clearNote').textContent='请重新核对待播队列。'}
  }
 }
 await sync()
}
const btn=(id,t)=>'<button class="big" id="'+id+'">'+t+'</button>'
function panel(title,html){modal(mhead(title)+'<div class="settings">'+html+'</div>')}
$('tools').onclick=$('pitch').onclick=tune
function showTV(){tune()}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let motionAtRender=reduced.matches,homeEpoch=0,homeTimers=[],homeCache=new Map()
function stopHome(){
 homeEpoch++
 for(let timer of homeTimers)clearTimeout(timer)
 homeTimers=[]
}
function shuffled(rows,prev){
 const a=[...rows]
 for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 if(a.length>1&&a[0].id===prev)a.push(a.shift())
 return a
}
async function getPortrait(id){
 if(!/^a[0-9]+$/.test(id))return null
 if(!homeCache.has(id)){
  const task=sendHome('img '+id.slice(1)).then(s=>s.startsWith('data:image/')?s:null).catch(()=>null)
  homeCache.set(id,task)
  task.then(s=>{if(!s&&homeCache.get(id)===task)homeCache.delete(id)})
 }
 return homeCache.get(id)
}
function homeSlides(){
 motionAtRender=reduced.matches
 stopHome()
 if(document.hidden||S.tab!=='home'||S.query)return
 const epoch=homeEpoch
 const live=()=>epoch===homeEpoch&&!document.hidden
 function loop(node,pool,slot,draw,ordered=false){
  if(!node||!pool.length)return
  let last=node.dataset.showing,list=ordered?[...pool]:shuffled(pool,last),first=true
  async function advance(){
   if(!first&&reduced.matches)return
   if(!live())return
   if(!list.length)list=ordered?[...pool]:shuffled(pool,last)
   let current
   while(list.length&&live()){
    let one=list.shift()
    if(one.id===last&&!first&&pool.length>1)continue
    const url=ordered?true:await getPortrait(one.id)
    if(!live())return
    if(!url){pool=pool.filter(x=>x.id!==one.id);continue}
    current=one
    if(ordered)await draw(one,url);else draw(one,url)
    if(!live())return
    node.dataset.showing=last=one.id
    break
   }
   if(!current||reduced.matches||pool.length<=1)return
   const delay=first?6050+slot*970+Math.random()*620:6100+Math.random()*3800
   first=false
   homeTimers[slot]=setTimeout(advance,delay)
  }
  advance()
 }
 document.querySelectorAll('.tile.artist-tile').forEach((node,slot)=>{
  let pool=artists.filter(a=>a.type===node.dataset.artistType&&S.portraits?.includes(a.id))
  loop(node,pool,slot,(one,url)=>{
   let img=document.createElement('img')
   img.alt='';img.className='portraitSlide';img.src=url
   let pane=node.querySelector('.tile-photo')
   let prev=pane.querySelector('img.active')
   pane.querySelectorAll('img:not(.active)').forEach(el=>el.remove())
   pane.append(img)
   img.getBoundingClientRect()
   img.classList.add('active')
   if(prev)prev.classList.remove('active')
   pane.classList.add('loaded')
   node.querySelector('.artist-label small').textContent=one.name
  })
 })
 const badge=$('rankPreview')
 const hot=(S.ranking||[]).slice(0,8).map((x,index)=>({...x,rank:index+1})).filter(x=>song(x.id))
 loop(badge,hot,3,async x=>{
  const s=song(x.id),members=s.members.filter(id=>S.portraits?.includes(id)).slice(0,2)
  const pictures=await Promise.all(members.map(async id=>{
   const url=await getPortrait(id)
   if(!url)return null
   const img=new Image()
   img.alt='';img.src=url;img.dataset.singer=id
   try{await img.decode();return img}catch{return null}
  }))
  if(!live()||!badge.isConnected)return
  const frame=document.createElement('span')
  frame.className='rankFrame';frame.dataset.song=x.id
  frame.innerHTML='<span class="rankArt"></span><span class="rankNo"></span><span class="rankCaption"></span>'
  const art=frame.firstChild,cap=frame.lastChild
  for(const img of pictures)if(img)art.append(img)
  if(!art.childElementCount)art.innerHTML=faceIcon
  frame.children[1].textContent='第 '+x.rank+' 名'
  cap.textContent=s.title+' · '+s.credit+' · '+x.count+' 次'
  badge.parentNode.setAttribute('aria-label','热门榜单，第 '+x.rank+' 名，'+cap.textContent+'，查看全部')
  const old=badge.querySelector('.on')
  badge.querySelectorAll('.rankFrame:not(.on),.rankEmpty').forEach(el=>el.remove())
  badge.append(frame);frame.getBoundingClientRect()
  frame.classList.add('on');old?.classList.remove('on')
 },true)
}
document.addEventListener('visibilitychange',homeSlides)
reduced.addEventListener('change',homeSlides)
function keyboard(){
 const deck=$('keypad'),input=$('search')
 deck.innerHTML=['QWERTYUIOP','ASDFGHJKL','ZXCVBNM'].map(row=>'<div>'+[...row].map(x=>'<button data-letter="'+x+'">'+x+'</button>').join('')+'</div>').join('')+'<div><button data-letter="del">'+svg('erase')+'退格</button><button data-letter="clear">'+svg('close')+'清空</button><button data-letter="hide">收起</button></div>'
 function show(v){deck.hidden=!v;$('keys').setAttribute('aria-expanded',String(v))}
 $('keys').onclick=()=>show(deck.hidden)
 deck.onclick=e=>{
  let c=e.target.closest('button')?.dataset.letter
  if(!c)return
  if(c==='hide'){show(false);return}
  input.value=c==='del'?[...input.value].slice(0,-1).join(''):c==='clear'?'':input.value+c
  input.dispatchEvent(new Event('input'))
 }
 document.addEventListener('keydown',e=>{if(e.key==='Escape')show(false)})
 $('brandHome').addEventListener('click',()=>show(false))
}
keyboard()

let swipeStart=null,swiped=null
document.addEventListener('pointerdown',e=>{
 swiped=null
 const rail=e.target.closest?.('[data-carousel]')
 swipeStart=rail&&e.pointerType==='touch'?{rail,x:e.clientX,id:e.pointerId}:null
},{capture:true,passive:true})
document.addEventListener('pointermove',e=>{
 if(swipeStart?.id===e.pointerId&&Math.abs(e.clientX-swipeStart.x)>9)swiped=swipeStart.rail
},{capture:true,passive:true})
document.addEventListener('click',e=>{
 if(swiped&&e.detail&&swiped.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();swiped=null}
},true)

let qDrag=null
const qhost=$('queueRows')
function drawQueue(){
 if(qDrag)return
 const focus=document.activeElement.closest('[data-entry]')?.dataset.entry,action=document.activeElement.dataset.q
 const control=(name,title,path,disabled=false)=>'<button data-q="'+name+'" aria-label="'+title+'" title="'+title+'" '+(disabled?'disabled':'')+'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg></button>'
 qhost.dataset.version=S.qversion
 qhost.innerHTML=S.entries?.length?S.entries.map(([key,id],i)=>{
  const s=song(id)
  return '<div class="waitRow" data-entry="'+key+'">'+control('grip','按住拖动或用方向键移动','M5 8h14M5 12h14M5 16h14')+'<div><b>'+esc(s?.title||'未加载')+'</b><small>'+esc(s?.credit||'')+'</small></div>'+control('top','置顶','M5 4h14M6 14l6-6 6 6M12 8v12',!i)+control('up','上移','M5 15l7-7 7 7',!i)+control('down','下移','M5 9l7 7 7-7',i===S.entries.length-1)+control('remove','移除','M6 6l12 12M6 18L18 6')+'</div>'
 }).join(''):'<div class="empty">还没有点歌</div>'
 if(focus&&action){let row=qhost.querySelector('[data-entry="'+focus+'"]');if(row)(row.querySelector('[data-q="'+action+'"]:enabled')||row.firstChild).focus({preventScroll:true})}
}
async function editQueue(op,id,index,version){
 try{await api(op,id,{version,index})}catch(e){toast(e.message)}
 await sync()
}
qhost.onclick=e=>{
 const b=e.target.closest('[data-q]');if(!b||b.disabled||b.dataset.q==='grip')return
 const row=b.parentNode,i=[...qhost.children].indexOf(row),a=b.dataset.q
 editQueue(a==='top'||a==='remove'?a:'move',row.dataset.entry,i+(a==='up'?-1:1),+qhost.dataset.version)
}
qhost.addEventListener('keydown',e=>{
 if(!e.target.matches('[data-q=grip]')||!['ArrowUp','ArrowDown'].includes(e.key))return
 e.preventDefault();e.stopPropagation();e.target.parentNode.querySelector(e.key==='ArrowUp'?'[data-q=up]':'[data-q=down]').click()
},true)
qhost.onpointerdown=e=>{
 const b=e.target.closest('[data-q=grip]');if(!b||qDrag||e.button!==0)return
 e.preventDefault();b.setPointerCapture(e.pointerId)
 const row=b.parentNode,i=[...qhost.children].indexOf(row)
 const d=qDrag={b,row,i,target:i,y:e.clientY,p:e.pointerId,v:+qhost.dataset.version}
 d.timer=setTimeout(()=>{if(d===qDrag){d.active=true;row.classList.add('held')}},e.pointerType==='touch'?300:0)
}
function finishDrag(e,commit){
 const d=qDrag;if(!d||d.p!==e.pointerId)return
 clearTimeout(d.timer);qDrag=null;drawQueue()
 if(commit&&d.active&&d.i!==d.target)editQueue('move',d.row.dataset.entry,d.target,d.v)
}
qhost.onpointermove=e=>{
 const d=qDrag;if(!d||d.p!==e.pointerId)return
 if(!d.active){if(Math.abs(e.clientY-d.y)>10)finishDrag(e,false);return}
 const r=qhost.getBoundingClientRect()
 if(e.clientY<r.top+30)qhost.scrollTop-=12
 if(e.clientY>r.bottom-30)qhost.scrollTop+=12
 let best=Infinity
 ;[...qhost.children].forEach((n,i)=>{
  let b=n.getBoundingClientRect(),dist=Math.abs(b.top+b.height/2-e.clientY)
  if(dist<best){d.target=i;best=dist}
  n.classList.remove('drop')
 })
 qhost.children[d.target].classList.add('drop')
}
qhost.onpointerup=e=>finishDrag(e,true)
qhost.onpointercancel=qhost.onlostpointercapture=e=>finishDrag(e,false)
startRoom()

render();
// Page visibility pauses drift without changing the phase.
;(function(){
 const room=$('rgbRoom')
 const fit=()=>room.style.setProperty('--fit',Math.hypot(room.clientWidth,room.clientHeight)/258)
 fit();window.addEventListener('resize',fit,{passive:true})
 const pause=()=>room.classList.toggle('sleeping',document.hidden)
 document.addEventListener('visibilitychange',pause)
 pause()
})();

;

(()=>{
 const b=$('queueButton'),drawer=$('drawer'),foot=b.parentElement,key='ourktv.float.v1'
 const clamp=(v,l,h)=>Math.max(l,Math.min(v,h))
 let side=1,ratio=1,drag=null,block=false
 try{const v=JSON.parse(localStorage.getItem(key));if(v&&Number.isFinite(v.y)){side=Number(v.right===true);ratio=clamp(v.y,0,1)}}catch{}
 const save=()=>{try{localStorage.setItem(key,JSON.stringify({right:!!side,y:ratio}))}catch{}}
 function bounds(){
  const css=getComputedStyle(foot),w=document.documentElement.clientWidth,v=window.visualViewport
  const left=Math.max(11,parseFloat(css.paddingLeft)+5)
  const right=Math.max(left,w-b.offsetWidth-Math.max(16,parseFloat(css.paddingRight)+9))
  const bottom=Math.min(foot.getBoundingClientRect().top,v?v.height+v.offsetTop:innerHeight)
  const high=Math.max(12,bottom-b.offsetHeight-14)
  const low=Math.min(high,Math.max(14,parseFloat(getComputedStyle(b).scrollMarginTop)||0,Math.min(innerHeight*.28,155)))
  return {left,right,high,low}
 }
 function place(x,y){b.style.left=Math.round(x)+'px';b.style.top=Math.round(y)+'px'}
 function snap(){
  if(!b.classList.contains('floating')||drag)return
  const {left,right,low,high}=bounds()
  const y=low+ratio*(high-low)
  const coversAdd=side&&document.elementsFromPoint(right+27,y+27).some(el=>el.closest('.track .add'))
  place(side&&!coversAdd?right:left,y)
 }
 function cover(){
  if(!b.classList.contains('floating'))return
  const opened=!drawer.classList.contains('hidden')
  b.classList.toggle('covered',opened);b.setAttribute('aria-expanded',String(opened))
  if(opened)$('closeQueue').focus({preventScroll:true})
  else if(document.activeElement===$('closeQueue')||drawer.contains(document.activeElement))b.focus({preventScroll:true})
 }
 function init(){
  if(document.body.classList.contains('console')||b.classList.contains('floating'))return
  document.body.append(b);b.classList.add('floating','placing')
  b.style.scrollMarginTop='calc(14px + env(safe-area-inset-top))'
  b.setAttribute('aria-controls','drawer');b.title='已点歌曲 · 拖动或用方向键移动'
  for(const [id,label] of [['next','切歌'],['mode','切换原唱/伴唱'],['restart','重唱']]){
   $(id).setAttribute('aria-label',label);$(id).title=label
  }
  function count(){b.setAttribute('aria-label','已点歌曲 '+$('queueCount').textContent+' 首')}
  count();new MutationObserver(count).observe($('queueCount'),{childList:true})
  new MutationObserver(cover).observe(drawer,{attributes:true,attributeFilter:['class']})
  cover();snap();b.getBoundingClientRect();b.classList.remove('placing')
  addEventListener('resize',snap);window.visualViewport?.addEventListener('resize',snap)
  b.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0)return
   block=false;const r=b.getBoundingClientRect()
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,l:r.left,t:r.top,box:bounds()}
   b.setPointerCapture(e.pointerId)
  })
  b.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId)return
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y,{left,right,low,high}=drag.box
   if(!block&&Math.hypot(dx,dy)<7)return
   block=true;b.classList.add('moving')
   place(clamp(drag.l+dx,left,right),clamp(drag.t+dy,low,high))
  })
  function end(e){
   if(!drag||drag.id!==e.pointerId)return
   if(block&&e.type==='pointerup'){
    const r=b.getBoundingClientRect(),{left,right,low,high}=drag.box
    side=Number(r.left>(left+right)/2);ratio=clamp((r.top-low)/Math.max(1,high-low),0,1);save()
   }
   drag=null;b.classList.remove('moving');snap()
  }
  for(const n of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,end)
  b.addEventListener('click',e=>{if(block&&e.detail){e.preventDefault();e.stopImmediatePropagation()}block=false},true)
  b.addEventListener('keydown',e=>{
   if(!e.key.startsWith('Arrow'))return
   e.stopPropagation();e.preventDefault()
   if(e.key==='ArrowLeft'||e.key==='ArrowRight')side=Number(e.key==='ArrowRight')
   else ratio=clamp(ratio+(e.key==='ArrowUp'?-.1:.1),0,1)
   snap();save()
  })
  $('closeQueue').addEventListener('click',()=>requestAnimationFrame(()=>b.focus({preventScroll:true})))
 }
 window.initPhoneFloat=init
 if($('tools').dataset.mobile)init()
})();
