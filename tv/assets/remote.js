const $=s=>document.querySelector(s),stageEl=$('#stage'),menuEl=$('aside'),pageEl=$('main'),dialogEl=$('#dialog'),box=$('article')
const usb=location.search.includes('usb=1'),types=['男歌手','女歌手','组合'],waiting=new Map(),cache=new Map()
let serial=0,st,view='full',origin='',cat=null,queryText='',offset=0,groups=[],saved,notifyTimer,menuFocus
let songs=[],lookup,artists=[],queue=[],recent=[],ready=false,working=false,autoId=0,prior='',suppress=0
paths.search='M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6';paths.right='M9 5l7 7-7 7'
function fit(){
 const w=stageEl.classList.contains('full')?1920:480
 const scale=Math.min(innerWidth/w,innerHeight/1080)
 stageEl.style.transform='scale('+scale+')'
 stageEl.style.left=Math.round((innerWidth-w*scale)*(w===1920 ? 0.5 : 1))+'px'
 stageEl.style.top=Math.round((innerHeight-1080*scale)/2)+'px'
 window.scrollTo(0,0)
}
onresize=fit;fit()
function receive(i,s){if(waiting.has(i)){waiting.get(i)(s);waiting.delete(i)}}
function ask(s){return new Promise((resolve,reject)=>{let i=++serial,t=setTimeout(()=>{waiting.delete(i);reject(Error())},15000);waiting.set(i,x=>{clearTimeout(t);if(x)resolve(x);else reject(Error())});Room.request(i,s)})}
const api=async s=>JSON.parse(await ask(s)),name=s=>s[4].map(a=>a[1]).join(' / ')
function avatar(p,a){
 let f=el('div',p,'fallback');f.innerHTML=svg(a&&a[2]==='组合'?'group':'person')
 if(!a||!a[3]||!/^[a-zA-Z0-9_-]{1,100}$/.test(a[0]))return
 let id=a[0]
 if(!cache.has(id)){if(cache.size>=28)cache.delete(cache.keys().next().value);cache.set(id,ask('img '+id).catch(()=>'-'))}
 cache.get(id).then(src=>{if(!src.startsWith('data:image/')||!f.isConnected)return;let img=new Image();img.onload=()=>f.replaceWith(img);img.src=src})
}
let lastSong,pendingScene=''
function info(){
 const s=lookup.get(st.n)
 if(lastSong!==st.n){
  const a=s&&s[4][0]
  Room.nowPlaying(s?s[1]:'',s?name(s):'',a&&a[3]?String(a[0]):'')
  lastSong=st.n
 }
 $('.hint').textContent=st.error||(s?(autoId===st.id?'随机 · ':'')+s[1]+' · '+name(s):'等待点歌')
 $('.queue b').textContent=queue.length
 let on=st.run===undefined?st.on:st.run
 stageEl.classList.toggle('playing',!!on)
 $('.controls button').innerHTML=svg(on?'pause':'play')+'<span>'+(on?'暂停':'播放')+'</span>'
 for(let b of pageEl.querySelectorAll('button[data-song]'))b.lastElementChild.outerHTML=svg(queue.includes(b.dataset.song)?'yes':'add')
}
function accept(s){
 if(!s||!Array.isArray(s.q)||s.rev!==st.rev)throw Error()
 let changed=s.v!==st.v;st=s;queue=s.q
 if(st.id!==autoId)autoId=0
 info();if(s.msg)toast(s.msg)
 if(changed&&view==='sub'&&origin==='已点歌曲'&&dialogEl.hidden)render(Math.max(0,left.findIndex(r=>r.includes(document.activeElement))))
}
async function sync(cmd='state'){
 if(working&&cmd.startsWith('scene ')){pendingScene=cmd;return}
 if(!ready||working){if(cmd!=='state')toast('正在同步，请稍候');return}
 working=true
 try{
 let s=await api(cmd)
 if(!usb&&s.catalogRev&&s.catalogRev!==st.catalogRev){
  const fresh=await api('catalog')
  if(Array.isArray(fresh)&&fresh.length){
   songs=fresh;cache.clear();indexSongs(s)
   if(view==='sub'&&dialogEl.hidden)render()
  }
 }
 const old=st.scene;accept(s)
 if(old!==st.scene&&!veil.hidden)openMore(Math.max(0,groups.findIndex(row=>row.includes(document.activeElement))))
 if(cmd.startsWith('scene ')&&!s.msg)toast(st.scene==='listen'?'听歌模式 · 优先第一轨':'欢唱模式 · 优先第二轨')
 if(cmd.startsWith('cycle')&&!s.msg)setTimeout(()=>toast('音轨 '+(st.track||'—')+' / '+(st.tracks||0)),1350)
 if(cmd!=='state'||document.hidden||Date.now()<suppress)return
 if(autoId&&st.id===autoId&&queue.length){accept(await api('next '+autoId));return}
 if(!st.n&&!st.error&&songs.length){
 if(queue.length){if(usb)accept(await api('resume'));return}
 let pick=songs[Math.floor(Math.random()*songs.length)]
 if(pick[0]===prior&&songs.length>1)pick=songs[(songs.indexOf(pick)+1)%songs.length]
 let before=st,next=await api('add '+st.rev+' '+pick[0])
 if(!next.msg&&next.n===pick[0]&&!next.q.length&&next.id===before.id+1&&next.v===before.v+2){autoId=next.id;prior=next.n}
 accept(next)
 }
 }catch(e){suppress=Date.now()+4000;toast('暂时无法同步，正在重连')}
 finally{working=false;if(pendingScene){const next=pendingScene;pendingScene='';sync(next)}}
}
function indexSongs(model){
 lookup=new Map(songs.map(s=>[s[0],s]))
 let unique=new Map()
 for(let s of songs){for(let a of s[4])unique.set(a[0],a);s.match=[s[1],s[2],s[3],name(s),...s[4].map(a=>a[4])].join(' ').toLowerCase().replace(/\s/g,'')}
 artists=Array.from(unique.values())
 let seen=new Set()
 for(let id of model.h||[]){let s=lookup.get(id);if(s)for(let a of s[4])seen.add(a[0]);if(seen.size>=4)break}
 recent=Array.from(seen).slice(0,4).map(id=>unique.get(id)).filter(Boolean)
}
async function boot(){
 try{
 st=await api('state');songs=await api('catalog')
 if(!Array.isArray(songs)||!st.rev||!songs.length)throw Error()
 indexSongs(st)
 queue=st.q;menuEl.textContent='';init();decorate();mode('full');info();ready=true;sync()
 }catch(e){toast('曲库连接失败，正在重试');setTimeout(boot,4000)}
}
function init(){
 logo(menuEl)
 btn(menuEl,'搜索点歌','search',()=>openPage('搜索点歌'),'search')
 let r=row(menuEl)
 types.forEach((s,i)=>portraitButton(r,s,i))
 r=row(menuEl);btn(r,'热门榜单','rank',()=>openPage('热门榜单'),'hot');btn(r,'全部歌曲','mic',()=>openPage('全部歌曲'),'all')
 el('b',btn(menuEl,'已点歌曲','queue',()=>openPage('已点歌曲'),'queue'))
 btn(menuEl,'手机点歌','phone',pair,'pair').insertAdjacentHTML('beforeend',svg('right'))
 let sub=el('div',menuEl,'recent',recent.length?'常听歌手':'歌手点歌')
 btn(sub,'更多','right',()=>modal('更多功能','设置背景动效或按分类点歌。',[['全部歌手','group',()=>openPage('全部歌手')],['语种','lang',()=>openPage('语种')],[ambient?'关闭流光与轮播':'开启流光与轮播','rank',toggleMotion]]),'settings')
 r=row(menuEl,'friends')
 for(let a of recent.length?recent:artists.slice(0,4)){let b=btn(r,'',null,()=>openPage('歌手',a),'friend');avatar(b,a);el('span',b,'',a[1])}
 r=row(menuEl,'controls')
 ;['pause','next','cycle','again'].forEach((k,i)=>btn(r,['暂停','切歌','原唱/伴唱','重唱'][i],k,()=>sync(k+' '+st.id)))
 el('div',menuEl,'hint')
}
async function pair(){
 modal('手机扫码点歌','正在生成配对码…',[['换码','cycle',pair],['撤销手机授权','remove',()=>ask('off').catch(()=>toast('撤销失败'))]])
 let p=box.querySelector('p')
 try{let a=await api('pairing'),m=qr(a.url)
 if(!p.isConnected||dialogEl.hidden)return
 let c=document.createElement('canvas');c.dataset.matrix=m.map(r=>r.map(Number).join('')).join('');p.before(c);c.width=c.height=(m.length+8)*7
 let g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.fillStyle='black';m.forEach((r,y)=>r.forEach((v,x)=>{if(v)g.fillRect(28+7*x,28+7*y,7,7)}))
 p.textContent=m.length===29?'扫码点歌 · 提醒码 '+a.pin+' · 2 分钟':'配对码  '+a.pin+'  ·  两分钟内有效'
 }catch(e){p.textContent='无法配对，请检查家庭网络'}
}
function side(restore=false){
 mode('side')
 groups=Array.from(menuEl.children).map(b=>b.tagName==='BUTTON'?[b]:buttons(b)).filter(g=>g.length)
 focus(restore&&menuFocus?menuFocus:groups[0][0])
}
let matches=new Set(),searchSeq=0
let catIndex=0
function openPage(s,a=null){
 menuFocus=document.activeElement;mode('sub');origin=s;offset=0;queryText='';matches.clear();searchSeq++;cat=a;lastKey=0;render()
}
function edit(i){
 let v=st.v,options=[]
 for(let [k,t] of [['up','上移'],['down','下移'],['remove','移除']]){
 if(k==='up'&&!i||k==='down'&&i===queue.length-1)continue
 options.push([t,k,()=>sync(k+' '+v+' '+i)])
 }
 modal(lookup.get(queue[i])[1],'调整待播顺序，当前演唱不受影响',options)
}
function clearQueue(){
 const v=st.v
 modal('清空 '+queue.length+' 首待播？','当前演唱不受影响。',[['确认清空','remove',()=>sync('clear '+v)]])
}
function sleep(){ refreshMotion();$('#rgbRoom').classList.toggle('sleeping',document.hidden||view==='full') }
document.onvisibilitychange=sleep
function toast(t){clearTimeout(notifyTimer);$('output').textContent=t;notifyTimer=setTimeout(()=>$('output').textContent='',1350)}
function logo(p){let l=el('img',p,'logo');l.src='logo.png';l.alt='OURKTV'}
function row(p,c=''){return el('div',p,'row '+c)}
function focus(b){if(b){b.focus({preventScroll:true});publishMenu()}}
const buttons=p=>[...p.querySelectorAll('button')]
function paintMode(m){
 stageEl.className=m+(stageEl.classList.contains('playing')?' playing':'')
 fit()
}
function panelClosed(){
 if(view==='full')paintMode('full')
}
function mode(m){
 const closing=m==='full'&&view!=='full'
 view=m
 // Keep drawing the last menu until Android finishes sliding it out.
 if(!closing)paintMode(m)
 Room.panel(m!=='full')
 sleep();$('output').textContent='';menuEl.inert=m!=='side';pageEl.inert=m!=='sub'
}

// The native text view mirrors the same focus groups as the graphical menu.
let lastMenu='',lastDepth=0
function publishMenu(force=false){
 if(view==='full'||!groups.length||!window.Room||!Room.menu)return
 const popup=veil&&!veil.hidden,dialog=!dialogEl.hidden,side=view==='side',canvas=dialog&&box.querySelector('canvas')
 const text=s=>{let e=$(s);return e?e.textContent:''}
 const depth=dialog?3:popup?1:side?0:cat&&origin!=='歌手'?2:1
 if(depth!==lastDepth){
  stageEl.dataset.motion=depth>lastDepth?'forward':'back'
  stageEl.dataset.depth=depth
  lastDepth=depth
 }
 const model={
  depth,ambient:ambient&&rotationVisible(),
  playing:stageEl.classList.contains('playing'),
  title:popup?'更多选项':dialog?text('article h2'):side?'点歌台':text('header h1')+'  '+text('header small'),
  desc:popup?(st.scene==='listen'?'听歌模式 · 优先第一轨':'欢唱模式 · 优先第二轨'):dialog?text('article p'):side?text('.hint'):text('.keyboard strong')||text('.body p'),
  qr:canvas?canvas.dataset.matrix:'',
  footer:text('output')||(dialog?'确定选择 · 返回取消':side?'方向键移动 · 确定选择 · 返回全屏':text('.bottom')),
  rows:groups.map(row=>row.map(b=>{
   const entry=b.querySelector('.details'),active=b===document.activeElement
   if(entry)return {active,text:entry.querySelector('b').textContent,detail:entry.querySelector('small').textContent+(b.querySelector('.pill')?' · 下一首':b.dataset.song&&queue.includes(b.dataset.song)?' · 已点':'')}
   return {active,text:b===more?'⋮  更多':b.dataset.checked==='yes'?'✓ '+b.textContent:b.classList.contains('queue')?'已点歌曲  '+queue.length:b.textContent||'返回'}
  }))
 }
 const json=JSON.stringify(model)
 if(force||json!==lastMenu){lastMenu=json;Room.menu(json)}
}
new MutationObserver(()=>publishMenu()).observe(stageEl,{subtree:true,childList:true,characterData:true})

function closeModal(){dialogEl.hidden=true;if(cancelLeave){let cancel=cancelLeave;cancelLeave=null;cancel();return}refreshMotion();groups=saved.groups;focus(saved.focus);if(view==="sub"&&origin==="已点歌曲")render(Math.max(0,left.findIndex(r=>r.includes(saved.focus))))}
function modal(title,desc,actions){
 saved={groups,focus:document.activeElement};box.textContent='';dialogEl.hidden=false;refreshMotion()
 el('h2',box,'',title);el('p',box,'',desc)
 let r=row(box);btn(r,actions.length?'取消':'返回','back',closeModal)
 actions.forEach(([label,icon,f])=>btn(r,label,icon,()=>{closeModal();f()}))
 groups=buttons(r).map(b=>[b]);focus(groups[0][0])
}
let left=[],keys=[],results=[],limit=10,lastKey=0
function render(idx=0,keyIndex=-1){
 pageEl.textContent=''
 const q=origin==='已点歌曲',search=origin==='搜索点歌',grid=(types.includes(origin)||origin==='全部歌手'||origin==='语种')&&!cat
 limit=grid?10:search?6:q?9:10
 const header=el('header',pageEl),exit=btn(header,'','back',back)
 exit.ariaLabel='返回';el('h1',header,'',cat?cat[1]:origin)
 const sec=el('section',pageEl)
 groups=[[exit]];keys=[];left=[]
 if(search){
 let k=el('div',sec,'keyboard')
 el('strong',k,'',queryText.toUpperCase()||'输入歌名或歌手首字母')
 ;[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ','退格','清空'].forEach((s,i)=>btn(k,s,null,()=>{
 queryText=i===27?'':i===26?queryText.slice(0,-1):(queryText+s.toLowerCase()).slice(0,12)
 matches.clear();offset=0;lastKey=i;render(0,i)
 const ticket=++searchSeq,q=queryText
 if(!usb&&q.length>=2)api('search '+q).then(ids=>{
  if(ticket!==searchSeq||origin!=='搜索点歌'||view!=='sub'||!dialogEl.hidden||!Array.isArray(ids))return
  const idx=flatten(keys).indexOf(document.activeElement)
  if(idx>=0){matches=new Set(ids);render(0,idx)}
 }).catch(()=>{})
 }))
 let list=buttons(k);for(let i=0;i<28;i+=7)keys.push(list.slice(i,i+7))
 groups.push(...keys)
 }
 if(q){
 let line=el('div',sec,'metaLine','确定调整顺序')
 if(queue.length)groups.push([btn(line,'清空待播',null,clearQueue)])
 }

 const body=el('div',sec,grid?'body choices':'body')
 if(grid)results=origin==='语种'?Array.from(new Set(songs.map(s=>s[2]||'其他'))).map(x=>[x,x]):artists.filter(a=>origin==='全部歌手'||a[2]===origin)
 else if(cat)results=songs.filter(s=>origin==='语种'?(s[2]||'其他')===cat[0]:s[4].some(a=>a[0]===cat[0]))
 else if(q)results=queue.map(id=>lookup.get(id))
 else if(search)results=songs.filter(s=>s.match.includes(queryText)||matches.has(s[0]))
 else if(origin==='热门榜单'){
 let h=st.h||[],counts=new Map();for(let id of h)counts.set(id,(counts.get(id)||0)+1)
 results=(st.rank||Array.from(counts.keys()).sort((a,b)=>counts.get(b)-counts.get(a))).map(x=>lookup.get(x)).filter(Boolean)
 }else results=songs
 if(offset>=results.length)offset=Math.max(0,Math.floor((results.length-1)/limit)*limit)
 el('small',header,'',results.length+(grid?' 项':' 首')+(results.length>limit?' · '+(offset/limit+1)+'/'+Math.ceil(results.length/limit):''))
 if(!results.length)el('p',body,'',q?'暂无待播歌曲':origin==='热门榜单'?'暂无点唱记录':'暂无匹配内容')
 results.slice(offset,offset+limit).forEach((s,i)=>{
 if(grid){
 let b=btn(body,'',null,()=>{catIndex=offset+i;cat=s;offset=0;render()})
 if(origin!=='语种')avatar(b,s);el('span',b,'',s[1])
 if(i%2===0)left.push([]);left[left.length-1].push(b);return
 }
 let id=s[0],b=btn(body,'',null,()=>q?edit(offset+i):sync('add '+st.rev+' '+id),'entry')
 if(!q)b.dataset.song=id
 el('span',b,'num',String(offset+i+1).padStart(2,'0'))
 let f=el('div',b,s[4].length>1?'faces duo':'faces')
 for(let a of s[4].slice(0,2))avatar(f,a)
 let m=el('div',b,'details');el('b',m,'',s[1]);el('small',m,'',[name(s),s[2]].filter(Boolean).join(' · '))
 if(q&&offset+i===0)el('span',b,'pill','下一首')
 b.insertAdjacentHTML('beforeend',svg(q?'queue':queue.includes(id)?'yes':'add'));left.push([b])
 })
 groups.push(...left)
 el('div',pageEl,'bottom',search?'向右进入结果 · 左键回键盘':q?'首行向上清空 · 确定调整顺序':grid?'上下翻页 · 确定进入':'上下选择 · 左右翻页 · 确定点歌')
 focus(search&&keyIndex!==-2?flatten(keys)[Math.max(keyIndex,0)]:flatten(left)[Math.min(idx,limit-1)]||(left[0]&&left[0][0])||exit)
}
function flatten(rows){return [].concat.apply([],rows)}
function back(){
 if(!dialogEl.hidden)return closeModal()
 if(!veil.hidden)return closeMore()
 if(view==='full')return Room.quit()
 if(view==='side')mode('full')
 else if(view==='sub'){
 if(cat&&origin!=='歌手'){cat=null;offset=Math.floor(catIndex/10)*10;render(catIndex%10)}
 else side(true)
 }
}
function move(dx,dy){
 let b=document.activeElement,y=groups.findIndex(g=>g.includes(b));if(y<0)return
 let r=groups[y],x=r.indexOf(b)
 if(dx&&r[x+dx])return focus(r[x+dx])
 if(view==='sub'&&dialogEl.hidden){
 if(keys.includes(r)&&left.length&&(dx===1||dy===1&&r===keys[keys.length-1])){lastKey=flatten(keys).indexOf(b);return focus(left[0][0])}
 if(left.includes(r)&&pageEl.querySelector(".choices")){
 if(dy===1&&r===left[left.length-1]&&offset+limit<results.length){offset+=limit;return render()}
 if(dy===-1&&r===left[0]&&offset){offset-=limit;return render(9)}
 }else if(left.includes(r)&&r.length===1){
  if(dx===1&&offset+limit<results.length){offset+=limit;return render(0,-2)}
 if(!keys.length&&dx===-1&&offset>0){offset-=limit;return render(0,-2)}
 if(keys.length&&dx===-1)return focus(flatten(keys)[lastKey])
 if(dy===1&&r===left[left.length-1]&&offset+limit<results.length){offset+=limit;return render(0,-2)}
 if(dy===-1&&r===left[0]){
 if(offset>0){offset-=limit;return render(limit-1,-2)}
 if(keys.length)return focus(flatten(keys)[lastKey])
 }
 }
 }
 if(dy&&groups[y+dy])focus(groups[y+dy][Math.min(x,groups[y+dy].length-1)])
}
document.onkeydown=e=>{
 const k=e.key
 if(k==='Tab'){e.preventDefault();return}
 if(!['Escape','Backspace','BrowserBack','Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k))return
 e.preventDefault()
 if(k.startsWith('Arrow'))return move(Number(k==='ArrowRight')-Number(k==='ArrowLeft'),Number(k==='ArrowDown')-Number(k==='ArrowUp'))
 if(e.repeat)return
 if(k!=='Enter')return back()
 if(view==='full')side()
 else if(flatten(groups).includes(document.activeElement))document.activeElement.click()
}
document.onmousedown=e=>e.preventDefault()
document.addEventListener('click',e=>{let b=e.target.closest('button');if(b)focus(b)},true)

function tvKey(k){
 if(!ready){if(k===4)Room.quit();return}
 const key=({4:'Escape',19:'ArrowUp',20:'ArrowDown',21:'ArrowLeft',22:'ArrowRight',23:'Enter',66:'Enter'})[k]
 document.onkeydown({key,preventDefault(){}})
}
paths.headset='M4 15v-4a8 8 0 0 1 16 0v4M4 13h4v7H6a2 2 0 0 1-2-2zM20 13h-4v7h2a2 2 0 0 0 2-2z';paths.quit='M12 2v10M6 5a9 9 0 1 0 12 0'
let strip,more,veil,pop;function decorate(){strip=row(menuEl,'finder');let search=$('.search')
search.before(strip);strip.append(search)
more=btn(strip,'',null,()=>openMore(0),'more')
more.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+[5,12,19].map(y=>'<circle cx="12" cy="'+y+'" r="1.75" fill="currentColor" stroke="none"/>').join('')+'</svg>'
more.ariaLabel='更多选项';more.setAttribute('aria-haspopup','menu');more.setAttribute('aria-expanded','false')
veil=el('div',stageEl,'veil'),pop=el('div',veil,'popup')
veil.hidden=true;pop.setAttribute('role','menu')
veil.onclick=e=>{if(e.target===veil)closeMore()}
}
function closeMore(){
 veil.hidden=true;more.setAttribute('aria-expanded','false');side();focus(more)
}
function openMore(i){
 veil.hidden=false;refreshMotion();more.setAttribute('aria-expanded','true');pop.replaceChildren()
 const entries=[['欢唱模式','mic',()=>sync('scene sing')],['听歌模式','headset',()=>sync('scene listen')],['切换服务器','cycle',()=>confirmLeave(true)],['退出 OURKTV','quit',()=>confirmLeave(false)]]
 entries.forEach(([t,ic,act],n)=>{
 const b=btn(pop,t,ic,()=>{closeMore();act()})
 b.setAttribute('role',n<2?'menuitemradio':'menuitem')
 if(n<2){const active=(n===0)===(st.scene==='sing');b.setAttribute('aria-checked',String(active));b.dataset.checked=active?'yes':'no';if(active)b.insertAdjacentHTML('beforeend',svg('yes'))}
 })
 groups=buttons(pop).map(b=>[b]);focus(groups[i][0])
}

let cancelLeave=null
function confirmLeave(change,full=false){
 if(full)side()
 modal(change?'切换服务器？':'退出 OURKTV？',change?'返回服务器列表，保留原绑定和歌单。':'将停止本机播放，保留待播队列。',[[change?'切换服务器':'确认退出',change?'cycle':'quit',()=>ask(change?'change':'exit').catch(()=>toast('请重试'))]])
 cancelLeave=()=>full?mode('full'):openMore(change?2:3)
 let b=buttons(box)[1],go=b.onclick;b.onclick=()=>{cancelLeave=null;go()}
}


boot();setInterval(()=>{if(!document.hidden)sync()},1000)


