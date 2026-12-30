let ambient=(!Room.ambientOn||Room.ambientOn())&&!matchMedia('(prefers-reduced-motion: reduce)').matches
const reels=[]
function portraitButton(row,type,slot){
 const b=btn(row,type,null,()=>openPage(type),'portrait')
 const list=artists.filter(a=>a[2]===type&&a[3]&&/^[a-zA-Z0-9_-]{1,100}$/.test(a[0]))
 const fallback=el('div',b,'fallback')
 fallback.innerHTML=svg(type==='组合'?'group':'person')
 reels.push({b,slot,list,at:-1,timer:0,loading:false})
}
function rotationVisible(){return view==='side'&&(!veil||veil.hidden)&&dialogEl.hidden&&!document.hidden}
async function advancePhoto(t){
 if(!rotationVisible()||!t.list.length||t.loading||(!ambient&&t.at>=0))return
 t.loading=true
 const next=(t.at+1)%t.list.length
 const id=t.list[next][0]
 try{
  if(!cache.has(id)){if(cache.size>=28)cache.delete(cache.keys().next().value);cache.set(id,ask('img '+id).catch(()=>'-'))}
  const src=await cache.get(id)
  if(!src.startsWith('data:image/')||!rotationVisible())return
  const img=new Image()
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=src})
  if(!rotationVisible()||(!ambient&&t.at>=0))return
  const old=t.b.querySelector('img')||t.b.querySelector('.fallback')
  if(ambient&&t.at>=0)img.className='arriving'
  t.b.appendChild(img)
  if(old)setTimeout(()=>old.remove(),ambient?700:0)
  t.at=next
  if(Room.tile)Room.tile(t.slot,src)
 }catch(e){cache.delete(id)}finally{t.loading=false}
}
function refreshMotion(){
 const visible=rotationVisible()
 stageEl.classList.toggle('radiant',ambient&&visible)
 for(const t of reels){
  clearTimeout(t.timer)
  if(!visible)continue
  if(t.at<0)advancePhoto(t)
  if(ambient&&t.list.length>1){
   const step=()=>{
    if(!ambient||!rotationVisible())return
    advancePhoto(t);t.timer=setTimeout(step,7500)
   }
   t.timer=setTimeout(step,6000+t.slot*1000)
  }
 }
}
function toggleMotion(){
 ambient=!ambient
 if(Room.ambient)Room.ambient(ambient)
 refreshMotion();publishMenu(true)
 toast(ambient?'已开启流光与轮播':'已关闭流光与轮播')
}
