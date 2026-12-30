'use strict'
const $=s=>document.querySelector(s),tv=!!window.Room,M=$('main'),N=$('nav'),F=$('footer'),Q=$('#query'),B=$('#float'),D=$('#shade'),P=$('section')
const paths={play:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 8l6 4-6 4z',pause:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9v6m6-6v6',cycle:'M3 8h17l-4-4M21 16H4l4 4',again:'M4 4v6h6M4 10a8 8 0 1 1 1 7',next:'M5 5l10 7-10 7zM19 5v14',queue:'M3 5h18M3 12h12M3 19h10M18 15l4 3-4 3z',add:'M5 12h14M12 5v14',yes:'M4 12l5 5L20 6',up:'M5 16l7-8 7 8',down:'M5 8l7 8 7-8',remove:'M6 6l12 12M18 6L6 18',home:'M3 11l9-8 9 8v10H3z',mic:'M9 6a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4',person:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',group:'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20a7 6 0 0 1 14 0M17 5q6 4 0 7M18 15q4 1 4 5',rank:'M5 20v-7M12 20V4M19 20V9',lang:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',phone:'M6 2h12v20H6zM11 18h2',back:'M15 5l-7 7 7 7'}
const svg=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>'
function el(tag,parent,cls='',text=''){let x=document.createElement(tag);x.className=cls;x.textContent=text;parent.appendChild(x);return x}
function btn(p,t,i,f,c=''){let b=el('button',p,c);if(i)b.innerHTML=svg(i);if(t)el('span',b,'',t);b.onclick=f;return b}
let st={q:[],h:[]},songs=[],map=new Map(),key=tv?'':localStorage.getItem('room')||'',modal='',prev,view='',offset=0,filter='',timer,serial=0,marquee,online=false
if(tv)document.body.className='tv'
function toast(t){$('#toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',2800)}
async function send(cmd){
 if(tv)return Room.command(cmd)
 let r=await fetch('/api',{method:'POST',headers:{'X-Key':key,'X-OURKTV':'1'},body:cmd})
 if(!r.ok){if(r.status===403&&cmd.indexOf('pair ')!==0){key='';login()}throw Error()}
 return r.text()
}
function dialog(name){if(!modal)prev=document.activeElement;modal=name;D.hidden=false;P.textContent='';$('#shell').inert=true;B.hidden=true}
function closeBox(){modal='';D.hidden=true;P.textContent='';$('#shell').inert=false;B.hidden=false;if(prev&&prev.isConnected){if(tv)focusTV(prev);else prev.focus()}}
function login(){
 if(modal==='login')return
 dialog('login');el('h2',P,'','连接电视歌房');el('p',P,'','电视上打开「手机点歌」，输入六位配对码')
 let x=el('input',P);x.style.width='85%';x.inputMode='numeric';x.maxLength=6;x.placeholder='六位配对码';el('p',P)
 btn(P,'连接','phone',async()=>{if(!/^\d{6}$/.test(x.value))return toast('请输入六位数字')
 try{key=await send('pair '+x.value);if(!/^[0-9a-f]{64}$/.test(key))throw Error();localStorage.setItem('room',key);closeBox();load()}catch(e){toast('配对失败，请检查网络或更新配对码')}})
}
async function pairing(){
 dialog('pair');el('h2',P,'','手机扫码点歌')
 try{let a=JSON.parse(await send('pairing')),m=qr(a.url),c=el('canvas',P);c.width=c.height=231;c.style.height='32vh';let g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,231,231);g.fillStyle='black';m.forEach((r,y)=>r.forEach((v,x)=>{if(v)g.fillRect(28+7*x,28+7*y,7,7)}));el('h2',P,'',a.pin);el('p',P,'','同一可信局域网 · 一次有效 · 2 分钟内输入')}catch(e){el('p',P,'','请连接家庭 Wi-Fi 或有线局域网，再重试')}
 btn(P,'返回','back',closeBox).focus();btn(P,'换码','cycle',pairing);btn(P,'关闭并撤销授权',null,()=>{send('off');closeBox()})
}
let cache=new Map(),busy=0,pending=[]
async function pump(){while(busy<2&&pending.length){let [img,id]=pending.shift();if(!img.isConnected)continue;busy++
 try{let src=cache.get(id)||await send('img '+id);if(cache.size>24)cache.delete(cache.keys().next().value);cache.set(id,src);if(src.startsWith('data:image/')){img.src=src;img.hidden=false;if(img.parentNode.className==='face')img.parentNode.firstChild.remove()}}catch(e){}busy--;pump()}}
function photo(p,a){if(!a||!a[3]||!/^\d+$/.test(a[0]))return;let img=el('img',p);img.hidden=true;pending.push([img,a[0]]);pump()}
function face(p,a){let x=el('div',p,'face');x.innerHTML=svg('person');photo(x,a)}
function artist(s){return s[4].map(a=>a[1]).join(' / ')}
function show(v='',f='',o=0){
 if(tv){lastContent=lastTile=lastNav=null;if(!v)trail.length=0}
 view=v;filter=f;offset=o;N.textContent=M.textContent='';if(v!=='搜索')Q.value=''
 if(!tv)btn(N,st.scene==='listen'?'听歌模式':'欢唱模式','mic',()=>sync(st.scene==='listen'?'scene sing':'scene listen')).id='sceneButton'
 if(v)btn(N,'首页','home',()=>show())
 if(tv){btn(N,'手机点歌','phone',pairing);btn(N,'已点 '+st.q.length,'queue',()=>queueBox()).id='qn';btn(N,st.n?'全屏演唱':'更换 USB',st.n?'play':'cycle',()=>send(st.n?'movie':'usb')).id='mv'}
 if(tv&&st.q.length&&!st.n)btn(N,'继续队列','play',()=>sync('resume')).id='resume'
 let list=songs
 if(!v){
 let t=el('div',M);t.id='tiles'
 ;['男歌手','女歌手','组合','点唱排行','语种','全部歌曲'].forEach((n,i)=>{
 let x=btn(t,n,['person','mic','group','rank','lang','queue'][i],()=>enter(n),'tile')
 if(i<3){let a=artists.find(a=>a[2]===n&&a[3]);if(a)photo(x,a)}
 })
 el('h2',M,'','曲库精选 · '+songs.length+' 首');list=songs.slice(0,12)
 }else if(v==='搜索'){
 let q=Q.value.trim().toLowerCase();list=songs.filter(s=>[s[1],s[2],s[3],artist(s)].join(' ').toLowerCase().includes(q))
 }else if(v==='点唱排行'){
 let count=new Map();st.h.forEach(k=>count.set(k,(count.get(k)||0)+1));list=Array.from(count.keys()).sort((a,b)=>count.get(b)-count.get(a)).map(x=>map.get(x)).filter(Boolean)
 }else if(v==='语种')list=Array.from(new Set(songs.map(s=>s[2]||'其他')))
 else if(v==='语言')list=songs.filter(s=>(s[2]||'其他')===f)
 else if(v==='歌手')list=songs.filter(s=>s[4].some(a=>a[0]===f))
 else if(v!=='全部歌曲')list=artists.filter(a=>a[2]===v)
 if(v)el('h2',M,'',(v==='语言'?f:v==='歌手'?(artists.find(a=>a[0]===f)||[])[1]:v)+' · '+list.length)
 if(!list.length)el('p',M,'',v==='点唱排行'?'暂无点唱记录':'暂无匹配，试试全部歌曲')
 if(o)btn(M,'上一页','up',()=>enter(v,f,o-30))
 list.slice(o,o+30).forEach(s=>{
 if(v==='语种')return btn(M,s,'lang',()=>enter('语言',s),'row')
 if(['男歌手','女歌手','组合'].includes(v)){let b=btn(M,'',null,()=>enter('歌手',s[0]),'row');face(b,s);el('span',b,'label',s[1]);return}
 let b=btn(M,'',null,()=>sync('add '+st.rev+' '+s[0]),'row');face(b,s[4][0]);let x=el('span',b,'label',s[1]);el('small',x,'',[artist(s),s[2]].filter(Boolean).join(' · '));let mark=el('span',b,'mark');mark.dataset.id=s[0]
 })
 if(list.length>o+30)btn(M,'下一页','down',()=>enter(v,f,o+30))
 M.scrollTop=0;paint();if(tv&&v!=='搜索')(M.querySelector('button')||N.querySelector('button')).focus()
}
let artists=[]
Q.oninput=()=>{if(tv&&view!=='搜索'){let s=snapshot();s.input='';s.i=buttons(M).indexOf(lastContent);trail.push(s)}show('搜索')}
function queueBox(focus=1){
 dialog('queue');el('h2',P,'','已点歌曲 · '+st.q.length)
 btn(P,'关闭','remove',closeBox)
 if(st.q.length)btn(P,'清空待播',null,()=>{let v=st.v;dialog('confirm');el('h2',P,'','清空 '+st.q.length+' 首待播？');el('p',P,'','正在演唱的歌曲不受影响');btn(P,'取消',null,()=>queueBox()).focus();btn(P,'确认清空',null,()=>{closeBox();sync('clear '+v)}).style.color='#ffac96'})
 if(st.n)el('p',P,'','演唱中 · '+map.get(st.n)[1])
 st.q.forEach((id,i)=>{let r=el('div',P,'row'),v=st.v;el('span',r,'label',map.get(id)[1]);['up','down','remove'].forEach((k,j)=>btn(r,'',k,()=>sync(k+' '+v+' '+i)).setAttribute('aria-label',['上移','下移','删除'][j]))})
 let a=P.querySelectorAll('button');a[Math.min(a.length-1,Math.max(0,focus-1))].focus()
}

const play=btn(F,'','play',()=>sync('pause '+st.id));play.id='play';play.setAttribute('aria-label','播放或暂停')
let track=el('span',el('div',F,'label'));track.id='track'
;['next','cycle','again'].forEach((k,i)=>btn(F,['切歌','原唱/伴唱','重唱'][i],k,()=>sync(k+' '+st.id)))
function scrollText(){
 if(marquee)marquee.cancel()
 let d=track.offsetWidth-track.parentNode.clientWidth
 if(d>0&&track.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)marquee=track.animate([{transform:'translateX(0)',offset:.12},{transform:'translateX(-'+d+'px)',offset:.9}],{duration:3000+d*35,direction:'alternate',iterations:Infinity})
}
function paint(){
 if($('#qn'))$('#qn span').textContent='已点 '+st.q.length
 if($('#mv'))$('#mv span').textContent=st.n?'全屏演唱':'更换 USB'
 B.innerHTML=svg('queue')+' 已点 <b>'+st.q.length+'</b>'
 play.innerHTML=svg(st.on?'pause':'play')
 let s=map.get(st.n),t=s?artist(s)+' · '+s[1]:'等待点歌'
 if(track.textContent!==t){track.textContent=t;scrollText()}
 $('#progress').style.width=(st.dur?100*st.pos/st.dur:0)+'%'
 for(let x of document.querySelectorAll('.mark'))x.innerHTML=svg(st.q.includes(x.dataset.id)||st.n===x.dataset.id?'yes':'add')
}
let drag,moved=false,side=1,y=.73
if(!tv)try{[side,y]=JSON.parse(localStorage.getItem('float')||'[1,0.73]')}catch(e){}
function place(){if(tv)return;B.style.left=(side?innerWidth-B.offsetWidth-8:8)+'px';B.style.top=Math.max(8,Math.min(y*innerHeight,F.getBoundingClientRect().top-62))+'px'}
B.onpointerdown=e=>{drag=[e.clientX,e.clientY];moved=false;B.setPointerCapture(e.pointerId)}
B.onpointermove=e=>{if(!drag||Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<8)return;moved=true;side=+(e.clientX>innerWidth/2);y=e.clientY/innerHeight;place();B.style.left=Math.max(0,Math.min(innerWidth-B.offsetWidth,e.clientX-B.offsetWidth/2))+'px'}
B.onpointercancel=B.onpointerup=()=>{drag=null;place();localStorage.setItem('float',JSON.stringify([side,y]))}
B.onclick=e=>{if(!moved||!e.detail)queueBox()}
onresize=()=>{place();scrollText()}
// TV navigation uses adjacent visual rows within a region, even off screen.
const trail=[]
let lastContent=null, lastTile=null, lastNav=null, lastZone=null
function snapshot(){
 const a=document.activeElement
 return {view,filter,offset,scroll:M.scrollTop,input:Q.value,i:buttons(M).indexOf(a),tile:buttons(M).indexOf(lastTile)}
}
function enter(v,f='',o=0){
 if(tv)trail.push(snapshot())
 show(v,f,o)
}
function buttons(root){return Array.from(root.querySelectorAll('button:not(:disabled),input')).filter(b=>b.offsetWidth&&b.offsetHeight)}
function focusTV(b){
 if(!b)return
 b.focus({preventScroll:true})
 const scroller=b.closest('main,section')
 if(!scroller)return
 const r=b.getBoundingClientRect(),s=scroller.getBoundingClientRect()
 if(r.top<s.top+6)scroller.scrollTop+=Math.floor(r.top-s.top-6)
 else if(r.bottom>s.bottom-6)scroller.scrollTop+=Math.ceil(r.bottom-s.bottom+6)
}
if(tv)document.addEventListener('focusin',e=>{
 const b=e.target
 if(M.contains(b)){lastContent=b;if(b.classList.contains('tile'))lastTile=b}
 if(N.contains(b))lastNav=b
 if(!modal&&b!==Q)lastZone=b
})
function back(){
 if(modal){if(modal!=='login')closeBox();return}
 if(tv&&view&&trail.length){
  const s=trail.pop()
  Q.value=s.input;show(s.view,s.filter,s.offset)
  const list=buttons(M)
  lastTile=list[s.tile];M.scrollTop=s.scroll
  focusTV(list[s.i]||list[0]||Q)
 }else if(view)show()
 else if(tv&&document.activeElement===Q)focusTV(lastZone&&lastZone.isConnected?lastZone:lastContent)
 else if(tv)send(st.n?'movie':'exit')
}
function rows(root){
 const out=[]
 for(const b of buttons(root)){
  const r=b.getBoundingClientRect(), y=r.top+r.height/2
  let row=out[out.length-1]
  if(!row||Math.abs(y-row.y)>Math.min(row.height,r.height)*.45){
   row={y,height:r.height,items:[]};out.push(row)
  }
  row.items.push({b,x:r.left+r.width/2})
 }
 for(const r of out)r.items.sort((a,b)=>a.x-b.x)
 return out
}
function move(dir,repeat){
 const a=document.activeElement,step=dir%2?1:-1
 if(!modal&&a===Q){
  if(step>0)focusTV(view==='搜索'?buttons(M)[0]:buttons(N)[0])
  return
 }
 const root=modal?P:a.closest('main,footer,nav')
 if(!root)return focusTV(lastContent&&lastContent.isConnected?lastContent:buttons(M)[0])
 const grid=rows(root),i=grid.findIndex(r=>r.items.some(t=>t.b===a))
 if(i<0)return focusTV(buttons(root)[0])
 const row=grid[i].items,j=row.findIndex(t=>t.b===a)
 if(dir<2){if(row[j+step])focusTV(row[j+step].b);return}
 const target=grid[i+step]
 if(target){
  if(root===M&&row.length===1&&target.items.some(t=>t.b===lastTile))return focusTV(lastTile)
  const dist=t=>Math.abs(t.x-row[j].x)
  return focusTV(target.items.reduce((l,r)=>dist(l)<=dist(r)?l:r).b)
 }
 if(modal)return
 if(root===F){
  if(step<0)focusTV(lastContent&&lastContent.isConnected?lastContent:buttons(M).pop()||buttons(N)[0])
 }else if(root===M){
  if(step<0)focusTV(view==='搜索'?Q:lastNav&&lastNav.isConnected?lastNav:buttons(N)[0])
  else if(!repeat)focusTV(play)
 }else if(root===N)focusTV(step<0?Q:buttons(M)[0]||Q)
}
document.onkeydown=e=>{
 if(e.key==='Escape'){e.preventDefault();back();return}
 if(!tv||e.isComposing)return
 const dir=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key)
 if(dir<0||(!modal&&document.activeElement===Q&&dir<2))return
 e.preventDefault();e.stopPropagation()
 move(dir,e.repeat)
}
let loading=false
async function load(){
 if(loading)return
 loading=true
 try{
 if(!tv&&!key)return login()
 let state=JSON.parse(await send('state'))
 songs=JSON.parse(await send('catalog'));map=new Map(songs.map(s=>[s[0],s]));artists=Array.from(new Map([].concat.apply([],songs.map(s=>s[4])).map(a=>[a[0],a])).values());st=state;online=true;show();place()
 }catch(e){toast('连接失败，请在电视打开手机点歌')}finally{loading=false}
}
async function sync(cmd='state'){
 if(!online||modal==='login')return
 let n=++serial
 try{
 let next=JSON.parse(await send(cmd))
 if(n!==serial||!next.rev)return
 if(next.rev!==st.rev){cache.clear();closeBox();return load()}
 let changed=next.v!==st.v
 if(next.msg)toast(next.msg)
 else if(next.error&&next.error!==st.error)toast(next.error)
 else if(cmd.startsWith('cycle'))setTimeout(()=>toast('音轨 '+(st.track||'—')+' / '+(st.tracks||0)),1300)
 st=next;paint()
 const sceneBtn=$('#sceneButton')
 if(sceneBtn)sceneBtn.querySelector('span').textContent=st.scene==='listen'?'听歌模式':'欢唱模式'
 if(tv&&changed){
  let resume=$('#resume')
  if(!st.n&&st.q.length&&!resume)btn(N,'继续队列','play',()=>sync('resume')).id='resume'
  if((st.n||!st.q.length)&&resume){if(document.activeElement===resume)focusTV($('#mv'));resume.remove()}
 }
 if(changed&&modal==='queue')queueBox(Array.from(P.querySelectorAll('button')).indexOf(document.activeElement)+1)
 }catch(e){if(!tv&&modal!=='login')toast('电视暂离线，请检查局域网')}
}
document.onvisibilitychange=()=>{document.body.classList.toggle('sleep',document.hidden);if(!document.hidden)sync()}
setInterval(()=>{if(!document.hidden&&modal!=='login'){if(online)sync();else load()}},1100)
load()