const $=s=>document.querySelector(s),main=$('main'),area=$('section'),dlg=$('dialog')
let token='',tab=0,d,timer,refresh
const nav=$('nav'),titles=['曲库来源','资料管理','歌词索引','电视设备']
function notice(t){clearTimeout(timer);$('output').textContent=t;timer=setTimeout(()=>$('output').textContent='',3200)}
function pop(t,n){dlg.replaceChildren();el('h2',dlg,'',t);el('p',dlg,'',n);dlg.showModal()}
function field(h,v='',type='text'){let b=el('input',dlg);b.type=type;b.placeholder=h;b.value=v;b.ariaLabel=h;return b}
function actions(label,f){let r=el('div',dlg,'line');btn(r,'取消',null,()=>dlg.close());btn(r,label,null,f,'primary')}
async function api(op,data={}){
 let r=await fetch('/settings',{method:'POST',headers:{'X-Admin':token},body:JSON.stringify({op,...data})})
 if(r.status===403){logout();throw Error('请从电脑端重新打开曲库管理')}
 if(!r.ok)throw Error((await r.json()).error)
 return r.json()
}
window.onunhandledrejection=e=>{if(dlg.open)dlg.querySelector('p').textContent=e.reason.message;else notice(e.reason.message)}
async function run(op,a={}){await api(op,a);if(dlg.open)dlg.close();await show(tab);notice(op==='test'?'连接成功':'已提交')}
function source(provider,id='',kind='',path=''){
 const dav=kind==='dav',quark=provider==='夸克网盘'
 pop(provider,dav?'填写你的 WebDAV 子目录地址。使用 WebDAV 应用密码，不要填写网盘登录密码。':
   quark?'先用夸克客户端下载歌曲，或把夸克挂载为 Windows 盘符。然后选中能在资源管理器里打开的视频文件夹。这里不接收夸克分享链接或登录密码。':
   '请选择单独存放歌曲的视频文件夹，默认包含子目录。支持 MKV、MP4 和 WebM。')
 const row=el('div',dlg,'path')
 const p=field(dav?'https://你的服务器/dav/曲库/':'例如 Z:\\KTV',path)
 row.append(p)
 let u,b
 if(dav){
  u=field('WebDAV 用户名');b=field('应用密码','','password');b.autocomplete='new-password'
  if(id)el('p',dlg,'note','地址未变时，账号、密码均留空可沿用已有设置。')
 }else{
  btn(row,'选择文件夹','folder',async e=>{
    const button=e.currentTarget; button.disabled=true
    const note=dlg.querySelector('p'),saved=note.textContent
    note.textContent='请在 Home 桌面窗口选择视频文件夹。'
    try{const x=await api('pick');if(x.path)p.value=x.path;note.textContent=saved}
    finally{button.disabled=false}
  })
 }
 const note=el('div',dlg,'result')
 const params=()=>{
  const root=p.value.trim()
  if(!root||dav&&!/^https:\/\//i.test(root)||!dav&&/^https?:/i.test(root))throw Error(dav?'请输入 HTTPS WebDAV 目录地址':'请选择 Windows 文件夹，不支持分享链接')
  const source={provider,root,kind:dav?'dav':'folder'}
  if(dav)Object.assign(source,{user:u.value,password:b.value})
  return {id,source}
 }
 const line=el('div',dlg,'line')
 btn(line,'取消',null,()=>dlg.close())
 btn(line,'测试连接','wifi',async()=>{note.textContent='';await api('test',params());note.textContent='目录可读，保存后开始扫描。'})
 btn(line,'保存并同步',null,async e=>{
  const button=e.currentTarget;button.disabled=true
  try{await run('save',params())}finally{button.disabled=false}
 },'primary')
 if(quark&&!dav)btn(dlg,'已配置 OpenList，改用 WebDAV',null,()=>source(provider,id,'dav'),'link')
}
function item(title,desc,icon){let r=el('div',area,'item');el('i',r,icon).innerHTML=svg(icon);let v=el('div',r);el('h3',v,'',title);el('p',v,'',desc);return r}
function confirmOp(t,n,op,params){pop(t,n);actions('确认',()=>run(op,params))}
function showArtists(){
 pop('批量整理歌手','每行填写 姓名|分类|别名。分类为男歌手、女歌手、组合或待分类。可用多个竖线添加别名。')
 let b=el('textarea',dlg);b.placeholder='每行一位，使用曲库里的姓名'
 actions('应用',()=>run('artists',{rows:b.value}))
}
function upload(){
 pop('导入授权头像','仅导入你有权使用的 JPEG 或 PNG，最大 480 KB。会覆盖该歌手的本地自选头像。')
 let sel=el('select',dlg);for(let [name,id] of d.artists)el('option',sel,'',name).value=id
 let f=field('头像','','file');f.accept='image/jpeg,image/png'
 actions('导入',()=>{let file=f.files[0];if(!file||file.size>480000)return dlg.querySelector('p').textContent='请选择 480 KB 内的图片'
 let reader=new FileReader();reader.onload=()=>run('avatar',{id:sel.value,image:reader.result.split(',')[1]});reader.readAsDataURL(file)})
}
async function changeLibrary(){
 pop('更换主曲库','请在 Home 桌面窗口选择包含 OURKTV-Data 或 OURKTV-USB 的主曲库目录。取消不会影响当前播放。')
 dlg.oncancel=e=>e.preventDefault()
 try{
  const result=await api('library')
  if(result.result==='changed'){
   logout()
   $('#lobby').textContent='主曲库已更换。服务重启后，请从电脑端重新打开「曲库管理」。'
  }else{
   dlg.close()
   notice(({cancel:'已取消，主曲库未更改',failed:'校验未通过，保留原主曲库'})[result.result]||'请到 Home 窗口查看选择结果')
  }
 }catch(e){
  dlg.close()
  notice('请在 Home 窗口查看曲库状态')
 }finally{dlg.oncancel=null}
}
async function show(i){
 clearTimeout(refresh);tab=i;const result=await api('status');if(!token||tab!==i||dlg.open)return
 d=result
 main.hidden=false;$('#lobby').hidden=true;area.replaceChildren();area.scrollTop=0
 Array.from(nav.children).forEach((b,j)=>b.classList.toggle('active',i===j))
 let h=el('header',area);el('h1',h,'',titles[i]);el('small',h,'',d.status+' · '+d.songs+' 首')
 if(i===0){
 const current=item('主曲库 · '+d.baseCount+' 首',d.base,'disc')
 current.classList.add('base')
 btn(current,'更换目录',null,changeLibrary,'primary').disabled=d.busy
 el('h2',area,'','添加来源')
 btn(item('夸克网盘','选择已下载或已挂载的文件夹','cloud'),'选择目录',null,()=>source('夸克网盘'))
 btn(item('电脑、硬盘或 NAS','选择视频文件夹，也可填入家庭网络共享路径','folder'),'添加目录',null,()=>source('本地与共享目录'))
 btn(item('WebDAV / OpenList','已有 HTTPS 服务的用户可添加远程曲库','nas'),'添加地址',null,()=>source('WebDAV / OpenList','','dav'))
 let foot=el('footer',area);el('p',foot,'','已添加 '+d.sources.length+' 个来源');btn(foot,d.busy?'正在同步':'同步曲库','cycle',()=>run('sync'),'primary').disabled=d.busy
 for(let [id,kind,p,n,state] of d.sources){
  const row=item(n||kind,p+' · '+state,kind==='dav'?'cloud':'folder')
  btn(row,'测试',null,()=>run('test',{id}));btn(row,'设置',null,()=>source(n||kind,id,kind,p))
  btn(row,'移除',null,()=>confirmOp('移除此来源？','将移除该来源的索引，磁盘和网盘里的视频不会删除。','remove',{id}))
 }
 el('p',area,'note','添加来源后会自动同步。切换主曲库会重启服务，手机需要重新扫码。')
 }else if(i===1){
 el('h2',area,'','自动整理 · 复用已有分类和别名，未知保留待确认')
 btn(item('歌手分类与别名',d.artists.length+' 位歌手 · 简繁及拼音检索','person'),'批量修正',null,showArtists)
 btn(item('歌手头像','优先复用已有照片，支持授权资料包','person'),'导入授权照片',null,upload)
 btn(item('授权资料包',d.package?d.package+' · '+(d.packStatus||'使用本地缓存'):'未启用 · 仅限已授权自有来源','cloud'),'配置',null,()=>{
 pop('授权照片与歌词','请选择有明确缓存及索引许可的目录。同步时只读取该来源根目录的 OURKTV-licensed.json，不会提交曲目或历史。')
 let s=el('select',dlg);el('option',s,'','关闭并清除资料包缓存').value=''
 for(let [id] of d.sources)el('option',s,'',id).value=id
 s.value=d.package;actions('确认授权并同步',()=>run('package',{id:s.value}))
 })
 if(d.credit.length){let credits=el('details',area);el('summary',credits,'','头像作者与授权');for(let c of d.credit)el('p',credits,'',c.join(' · '))}
 let r=item('按歌曲修正语种',d.review.length+' 首待确认 · 下方勾选后应用','lang')
 let sel=el('select',r);for(let n of '国语 粤语 闽南语 英语 日语 韩语 其它 待分类'.split(' '))el('option',sel,'',n)
 btn(r,'应用',null,()=>run('language',{lang:sel.value,ids:[...area.querySelectorAll(':checked')].filter(b=>b.type==='checkbox').map(b=>b.value)}))
 let q=el('input',area);q.placeholder='按歌曲、歌手筛选待确认项';let list=el('div',area)
 q.oninput=()=>{list.replaceChildren();for(let [id,t,n,l] of d.review.filter(x=>x.slice(1).join(' ').includes(q.value)).slice(0,150)){let lab=el('label',list);let check=el('input',lab);check.type='checkbox';check.value=id;el('span',lab,'',n+' · '+t+' · '+l)}};q.oninput()
 }else if(i===2){
 el('h2',area,'','仅索引允许保存与搜索的内容')
 btn(item('本地同名 LRC / TXT',d.allow?'已开启 · 仅限本地及挂载目录':'关闭','folder'),d.allow?'关闭并清除':'授权索引',null,()=>confirmOp('本地歌词',d.allow?'清除本地歌词索引，原文件不变。':'确认有权保存并索引所选曲库同名 UTF-8 歌词。','lyrics',{allow:!d.allow}))
 item('授权资料源',d.package?d.package+' · 由资料管理配置':'未接入 · 可在资料管理配置授权包','cloud')
 item(d.lyrics.length?'已索引 '+d.lyrics.length+' 首':'暂无歌词','手机输入至少两个字，电视输入至少两个拼音首字母，可以搜索已索引的歌词。','lyrics')
 for(let x of d.lyrics)el('p',area,'',x.join(' · '))
 }else{
 el('h2',area,'','家庭服务器 · '+d.server)
 item(d.bound?'已绑定电视':'等待电视绑定',d.online?'当前在线':'当前离线','pc')
 item('连接电视','请使用 TV 0.7.1。在电视选择这台电脑，核对地址和核对码，再输入四位绑定码。','wifi')
 item('手机点歌','打开电视侧栏，选择「手机点歌」并扫码。输入提醒码后，自己的歌排到下一首时会收到页面提醒。','phone')
 }
 if(d.busy||i===3)refresh=setTimeout(()=>{if(!dlg.open&&!main.hidden)show(i)},1800)
}
titles.forEach((t,i)=>btn(nav,t,['folder','person','lyrics','pc'][i],()=>show(i)))
function logout(){
 clearTimeout(refresh);token='';area.replaceChildren();if(dlg.open)dlg.close()
 main.hidden=true;$('#lobby').hidden=false
}
$('#home').onclick=async()=>{try{await api('logout')}finally{logout()}}
async function openAdmin(){
 token=location.hash.slice(1)
 history.replaceState(null,'','/')
 if(!token)return
 token=(await api('open')).session
 await show(0)
}
openAdmin()
