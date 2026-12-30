import os,sys,socket,sqlite3,msvcrt,ctypes,secrets,time,json,threading,hashlib,re,base64,ipaddress,collections,math
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from contextlib import closing
from ctypes import wintypes
from urllib.parse import unquote
os.chdir(Path(__file__).absolute().parent)
if sys.stdout.isatty():sys.stdout.reconfigure(encoding='utf-8')
root=Path.cwd()
data=root/'HomeState'
sys.path.insert(0,str(root))
import mounts,identity011
from library09 import Library, resolve
config=root/'library-location.json'
def open_library(selection=None):
 try:
  return Library(config,selection)
 except (OSError,sqlite3.Error,KeyError,TypeError,IndexError,UnicodeError,json.JSONDecodeError) as e:
  raise ValueError('曲库不完整或无法读取，请检查硬盘和曲库文件。') from e
def require(cond,msg='Invalid input'):
 if not cond:raise ValueError(msg)
def local(path):
 path=path.absolute()
 require(path.drive and len(path.drive)==2 and ctypes.windll.kernel32.GetDriveTypeW(str(path.anchor))==3,'Use a local fixed disk')
 for p in [*reversed(path.parents),path]:
  try:s=p.lstat()
  except FileNotFoundError:continue
  require(not s.st_file_attributes&1024 and (p.is_dir() or s.st_nlink==1),'Unsafe link')
 return path
def file(rel):
 return current.file(rel)
def enc(x):return json.dumps(x,separators=(',',':'),ensure_ascii=False)
def digest(b):return hashlib.sha256(b).hexdigest()
def nonce():return secrets.token_hex(32)
def private(s):
 try:
  a=ipaddress.IPv4Address(s)
  return any(a in ipaddress.ip_network(r) for r in ['10.0.0.0/8','192.168.0.0/16','172.16.0.0/12'])
 except ValueError:return False
guard=threading.RLock()
def initialize():
 global tvrev,initial,secure,sourceRoot,db,lock,s,rev,catalog,photos,paths,library,search,current,artist_count,primary
 local(data).mkdir(exist_ok=True)
 lock=open(local(data/'instance.lock'),'a+b')
 try:msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
 except OSError:raise ValueError('Another service owns this database')
 for suffix in ['','-wal','-journal','-shm']:local(data/('home.db'+suffix))
 # A local upgrade can read an offline snapshot once. Never open the old DB for writing.
 old=root.parent/'OURKTV-Home-0.7/HomeState/home.db'
 if '--desktop' in sys.argv and not (data/'home.db').exists() and old.is_file() and (root/'upgrade-local.flag').is_file():
  try:
   with closing(sqlite3.connect(local(old).as_uri()+'?mode=ro',uri=True,timeout=1)) as source:
    require(source.execute('pragma integrity_check').fetchone()[0]=='ok','原版状态异常，请先检查旧版')
    with closing(sqlite3.connect(local(data/'upgrade.tmp'))) as snapshot:source.backup(snapshot)
  except sqlite3.Error as e:
   raise ValueError('请先正常退出原版 Home，再启动新版。未更改原版数据。') from e
  os.replace(data/'upgrade.tmp',data/'home.db')
 db=sqlite3.connect(data/'home.db',timeout=0,check_same_thread=False)
 db.execute('pragma locking_mode=exclusive')
 db.execute('pragma journal_mode=delete')
 db.execute('pragma synchronous=FULL')
 db.executescript('create table if not exists home(id integer primary key,body text);create table if not exists requests(id text primary key,body text);create table if not exists auth(id integer primary key,token text);')
 require(db.execute('pragma integrity_check').fetchone()[0]=='ok')
 current=open_library()
 library=current.id;rev=current.rev
 paths=current.paths;photos=current.photos;search=current.search;artist_count=current.artist_count
 catalog=enc(current.songs)
 initial=(current.songs,current.paths,current.rev)
 sourceRoot=local(data/('lib-'+digest(library.encode())[:24]))
 sourceRoot.mkdir(exist_ok=True)
 secure=mounts.folder(sourceRoot)
 db.execute('create table if not exists library_states(library text primary key,body text not null)')
 row=db.execute('select body from home where id=1').fetchone()
 primary=not row or json.loads(row[0])['library']==library
 if not primary:
  row=db.execute('select body from library_states where library=?',(library,)).fetchone()
 s=json.loads(row[0]) if row else dict(library=library,v=0,q=[],entries=[],h=[],id=1,n='',pos=0,dur=0,on=False,run=False,tracks=0,track=0,chosen=0,seek=0,error='',counted=False)
 try:index_all()
 except ValueError as e:
  if str(e)!='Catalog limit':raise
  # If a larger base library or new metadata exceeds the TV transfer limit, keep management accessible.
  index_all(recovery=True)
 tvrev=rev
 s.setdefault('scene','sing')
 def check(x):
  require(x['library']==library and len(x['q'])==len(x['entries']) and all(i in paths for i in x['q']+([x['n']] if x['n'] else [])),'Library or song IDs differ')
 if '--import' in sys.argv:
  require(not row,'Import only into a fresh state directory')
  obj=json.loads(local(root/'transfer.json').read_bytes())
  require(obj['format']==1 and obj['catalog']==rev and digest(enc(obj['state']).encode())==obj['checksum'])
  s=obj['state'];s.setdefault('scene','sing');check(s)
  with db:save()
  print('Imported');return False
 check(s)
 if '--export' in sys.argv:
  with local(root/'transfer.json').open('x',encoding='utf8') as out:
   out.write(enc(dict(format=1,catalog=rev,state=s,checksum=digest(enc(s).encode()))))
  print('Exported');return False
 with db:save()
 return True
def save():
 if primary:db.execute('insert or replace into home values(1,?)',(enc(s),))
 else:db.execute('insert or replace into library_states values(?,?)',(library,enc(s)))
def tvok(key):
 return key and secrets.compare_digest(tvhash,digest(key.encode()))
class Code:
 def __init__(self,seconds):self.seconds=seconds;self.code='';self.until=self.left=0
 def remaining(self):
  return max(0,math.ceil(self.until-time.monotonic())) if self.left>0 else 0
 def issue(self):
  self.code=str(1000+secrets.randbelow(9000));self.until=time.monotonic()+self.seconds;self.left=5
  return self.code
 def take(self,value,once=True):
  if not self.remaining():return False
  self.left-=1
  if not secrets.compare_digest(self.code,value):return False
  if once:self.left=0
  else:self.left+=1
  return True
phones={};pin=Code(120);join=Code(5*60)
# Only pending queue entry IDs are associated with browsers, never song IDs.
owners={};alerts=set();invite='';playing_owner=None
def forget(key):
 global playing_owner
 if playing_owner==key:playing_owner=None
 phones.pop(key,None);alerts.discard(key)
 for entry in list(owners):
  if owners[entry]==key:del owners[entry]
def revoke():
 global invite,playing_owner
 playing_owner=None
 phones.clear();alerts.clear();owners.clear();pin.left=0;invite=''
def guest(value,key):
 if not live() or not invite or time.monotonic()>=pin.until or not secrets.compare_digest(invite,value):raise PermissionError()
 now=time.monotonic()
 for k,t in list(phones.items()):
  if t<=now:forget(k)
 if key not in phones:
  if len(phones)>=20:raise ValueError()
  key=nonce()
 phones[key]=now+43200
 return key
checkpoint=0;seen=0;device='';serial=-1;tvhash='';lease=''
def live():return time.monotonic()-seen<12 and bool(seen)
def phone_state(key):
 entry=s['entries'][0] if s['entries'] else ''
 return enc(dict(json.loads(state()),reminders=key in alerts,
     upcoming=entry if live() and key in alerts and owners.get(entry)==key else ''))
def state(msg='',tv=False):
 # TV 0.6.6 pins a revision until the screen reopens. Keep its session working across refreshes.
 return enc(dict(s,rev=tvrev if tv else rev,baseRev=current.rev,catalogRev=rev,msg=msg,online=live(),rank=[x for x,n in collections.Counter(s['h']).most_common()]))
def advance():
 global playing_owner
 playing_owner=owners.pop(s['entries'].pop(0),None) if s['q'] else None
 n=s['q'].pop(0) if s['q'] else ''
 s.update(id=s['id']+1,v=s['v']+1,n=n,pos=0,dur=0,on=False,run=bool(n),track=0,chosen=0,tracks=0,seek=0,error='',counted=False)
def mutate(a,key):
 op=a[0]
 if op=='scene':
  require(len(a)==2 and a[1] in ('sing','listen'))
  s.update(scene=a[1],chosen=0)
 elif op=='add':
  if a[1] not in ((tvrev,rev) if tvok(key) else (rev,)) or a[2] not in paths or a[2] in removed:return '请刷新曲库'
  # Each handset can request its own turn. Separate taps use new request IDs.
  owner=key if key in phones else 'tv'
  if s['n']==a[2] and playing_owner in (None,owner):
   return '正在播放这首歌，如需从头唱请点重唱'
  for song,entry in zip(s['q'],s['entries']):
   if song==a[2] and owners.get(entry) in (None,owner):
    return '这首歌已在待播列表中'
  if len(s['q'])>=200:return '队列已满'
  s['q'].append(a[2]);s['entries'].append(secrets.token_hex(10));s['v']+=1
  owners[s['entries'][-1]]=owner
  if not s['n']:advance()
 elif op in ('up','down','remove','clear'):
  if int(a[1])!=s['v']:return '队列已变化，请重新确认'
  if op=='clear':s['q']=[];s['entries']=[]
  else:
   i=int(a[2]);require(0<=i<len(s['q']))
   for l in [s['q'],s['entries']]:
    if op=='remove':l.pop(i)
    else:
     j=max(0,min(len(l)-1,i+(1 if op=='down' else -1)));l[i],l[j]=l[j],l[i]
  s['v']+=1
 elif op in ('next','pause','again','cycle'):
  if not s['n'] or int(a[1])!=s['id']:return '当前歌曲已变化'
  if not live():return '电视暂离线'
  if op=='next':advance()
  elif op=='pause':s['run']=not s['run']
  elif op=='again':s.update(seek=s['seek']+1,pos=0,run=True,error='')
  elif op=='cycle':
   if s['tracks']<2:return '没有其他音轨'
   s['chosen']=(s['chosen'] or s['track'] or (2 if s['scene']=='sing' else 1))%s['tracks']+1
 else:raise ValueError()
 return ''
def command(line,key,rid):
 global checkpoint,tvhash,seen,device,serial,lease,s,invite,playing_owner
 a=line.split(' ');op=a[0]
 if op=='bind' and join.take(a[1]):
  k=nonce();tvhash=digest(k.encode())
  with db:db.execute('insert or replace into auth values(1,?)',(tvhash,))
  seen=0;device='';lease='';revoke();return k
 if op=='scan' and len(a)==2:return guest(a[1],key)
 tv=tvok(key)
 if not tv:
  if phones.get(key,0)<=time.monotonic():raise PermissionError()
  if op in ('pairing','off','attach','report','bind'):raise PermissionError()
  phones[key]=time.monotonic()+43200
  if op=='remind':
   if len(a)==2 and a[1]=='off':alerts.discard(key);return 'off'
   if len(a)!=2 or not live() or not pin.take(a[1],False):return 'invalid'
   alerts.add(key);return 'on'
 if tv and op=='attach':
  require(re.fullmatch('[0-9a-f]{32}',a[1]))
  if device!=a[1]:device=a[1];serial=-1;lease=nonce()
  seen=time.monotonic();return lease
 if tv and op=='detach':
  require(len(a)==3 and a[1]==lease and lease and a[2] in ('leave','forget'))
  if a[2]=='forget':
   with db:db.execute('delete from auth')
   tvhash=''
  seen=0;device='';lease='';serial=-1;revoke();return '{}'
 if tv and op=='pairing':
  invite=secrets.token_urlsafe(16)
  return enc(dict(pin=pin.issue(),url='http://'+host+'/#'+invite))
 if tv and op=='off':revoke();return '{}'
 if op=='state':return state(tv=True) if tv else phone_state(key)
 if op=='catalog':return catalog
 if op=='search':
  q=norm(unquote(line[7:])[:128]);return enc([k for k,t in search.items() if q in t or len(q)>=2 and (q in lyrics.get(k,'') or q in lyricKeys.get(k,''))])
 if op=='img':
  if a[1] in portrait:return portrait[a[1]]
  if a[1] not in photos:return '-'
  try:f=file(photos[a[1]])
  except (ValueError,OSError):return '-'
  if not f.is_file() or f.stat().st_size>512000:return '-'
  return 'data:image/'+('jpeg' if f.suffix=='.jpg' else f.suffix[1:])+';base64,'+base64.b64encode(f.read_bytes()).decode()
 old=enc(s);previous=owners.copy();prior_owner=playing_owner
 try:
  if tv and op=='report':
   require(lease and a[1]==lease)
   seq,k,pos,dur,on,track,total,seek,status=map(int,a[2:])
   if seq>serial:
    serial=seq;seen=time.monotonic()
    if k==s['id'] and s['n'] and seek==s['seek']:
     if status==2:advance()
     elif status==3:s.update(error='电视播放失败，请重唱或切歌',run=False,on=False)
     elif status==1:
      s.update(on=bool(on),track=track,tracks=total,dur=dur,pos=pos)
      if on and not s['counted']:s.update(h=([s['n']]+s['h'])[:200],counted=True)
     if s['id']!=k or abs(pos-checkpoint)>=5000 or status in (2,3) or not json.loads(old)['counted'] and on:
      with db:save()
      checkpoint=s['pos']
   return state(tv=True)
  require(re.fullmatch('[A-Za-z0-9_-]{12,96}',rid))
  uid=digest((library+'|'+key+rid).encode())
  row=db.execute('select body from requests where id=?',(uid,)).fetchone()
  if row:
   require(row[0]==line);return state('操作已处理',tv)
  with db:
   msg=mutate(a,key)
   if not msg:
    save();db.execute('insert into requests values(?,?)',(uid,line))
    db.execute('delete from requests where rowid<=(select max(rowid)-4096 from requests)')
  if op in ("remove","clear"):
   for k in previous.keys()-set(s["entries"]):owners.pop(k,None)
  return state(msg,tv)
 except Exception:
  s=json.loads(old);playing_owner=prior_owner;owners.clear();owners.update(previous);raise

class Handler(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def setup(self):
  super().setup();self.connection.settimeout(8)
 def reply(self,code=200,body=b'',mime='text/plain; charset=utf-8'):
  if isinstance(body,str):body=body.encode('utf8')
  self.send_response(code);self.send_header('Content-Length',str(len(body)));self.send_header('Content-Type',mime)
  self.send_header('Cache-Control','no-store')
  self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  self.end_headers()
  if self.command!='HEAD':self.wfile.write(body)
 def valid(self):
  return self.headers.get('Host')==host and (private(self.client_address[0]) or self.client_address[0]=='127.0.0.1')
 def do_POST(self):
  try:
   if not self.valid() or self.path!='/api' or self.headers.get('X-OURKTV')!='1':return self.reply(403)
   if self.headers.get('Origin','http://'+host)!='http://'+host:return self.reply(403)
   n=int(self.headers.get('Content-Length','0'));require(0<n<=2048)
   line=self.rfile.read(n).decode()
   with guard:res=command(line,self.headers.get('X-Key',''),self.headers.get('X-Request',''))
   self.reply(200,res)
  except PermissionError:self.reply(403)
  except (ValueError,IndexError,KeyError):self.reply(400)
  except OSError:pass
 def do_GET(self):
  if not self.valid():return self.reply(403)
  if self.path=='/identity':return self.reply(200,fingerprint)
  if self.path.startswith('/media/'):return self.stream()
  name='index.html' if self.path=='/' else self.path[1:]
  if name not in ('index.html','app.js','qr.js','logo.png','icon.png','manifest.webmanifest'):return self.reply(404)
  self.reply(200,(root/'assets11'/name).read_bytes(),{'html':'text/html; charset=utf-8','png':'image/png','js':'application/javascript; charset=utf-8','webmanifest':'application/manifest+json'}[name.split('.')[-1]])
 do_HEAD=do_GET
 def stream(self):
  with guard:
   if not tvok(self.headers.get('X-Key','')) or not live() or not lease or self.headers.get('X-Lease')!=lease or not s['n'] or self.path!='/media/'+str(s['id']):return self.reply(403)
   p=paths[s['n']]
  if isinstance(p,tuple):
   def active():
    with guard:return live() and lease==self.headers.get('X-Lease') and self.path=='/media/'+str(s['id'])
   return mounts.stream(self,p,active)
  try:f=file(p).open('rb')
  except (ValueError,OSError):return self.reply(404)
  with f:
   size=os.fstat(f.fileno()).st_size
   h=self.headers.get('Range');lo,hi=0,size-1
   if h:
    m=re.fullmatch(r'bytes=(\d{0,19})-(\d{0,19})',h)
    if m and any(m.groups()):
     a,b=m.groups()
     if a:lo=int(a);hi=min(hi,int(b)) if b else hi
     else:lo=max(0,size-int(b))
    else:lo=size
    if lo>hi:
     self.send_response(416);self.send_header('Content-Range',f'bytes */{size}');self.send_header('Content-Length','0');self.end_headers();return
   self.send_response(206 if h else 200)
   if h:self.send_header('Content-Range',f'bytes {lo}-{hi}/{size}')
   self.send_header('Content-Type','video/x-matroska' if p.lower().endswith('.mkv') else 'video/webm' if p.lower().endswith('.webm') else 'video/mp4')
   self.send_header('Accept-Ranges','bytes');self.send_header('Cache-Control','no-store')
   left=hi-lo+1;self.send_header('Content-Length',str(left));self.end_headers()
   if self.command=='HEAD':return
   f.seek(lo)
   try:
    while left:
     b=f.read(min(left,262144))
     if not b:break
     self.wfile.write(b);left-=len(b)
   except OSError:pass
class Server(ThreadingHTTPServer):
 request_queue_size=32
 def handle_error(self,*args):pass
import ssl,tempfile,copy,unicodedata
sys.path.insert(0,str(root/'vendor'))
from pypinyin import lazy_pinyin
from opencc import OpenCC
from functools import lru_cache
cc=OpenCC('t2s')
@lru_cache(40000)
def norm(t):return ''.join(cc.convert(unicodedata.normalize('NFKC',t)).casefold().split())
@lru_cache(30000)
def keys(t):
 t=norm(t);p=lazy_pinyin(t)
 return ' '.join((t,''.join(p),''.join(x[:1] for x in p)))
status='就绪';pending=0;syncing=False;arm=0;qa=False
profiles={};lyrics={};portrait={};perSource={};counts={};review=[];lyricKeys={}
def prefs():
 f=secure/'profiles.json'
 return json.loads(f.read_bytes()) if f.exists() else {}
def atomic(path,b):
 with tempfile.NamedTemporaryFile(dir=secure,delete=False) as out:out.write(b)
 os.replace(out.name,path)
def note_file(path,limit):
 try:
  st=mounts.checked(path)
  if st.st_size<=limit and st.st_nlink==1 and path.is_file():
   with path.open('rb') as f:
    b=f.read(limit+1)
    if len(b)<=limit:return b
 except OSError:pass
def authorized_pack(source):
 name='OURKTV-licensed.json'
 limit=12*1024*1024
 if source['kind']=='dav':
  conn,response=mounts.connection(source,'GET',name)
  with closing(conn),closing(response):
   require(response.status==200)
   body=response.read(limit+1)
 else:body=note_file(mounts.rootdir(source)/name,limit)
 require(body and len(body)<=limit)
 doc=json.loads(body)
 require(doc.get('format')=='ourktv-licensed-1')
 for arr in ('portraits','lyrics'):
  require(isinstance(doc.get(arr,[]),list))
  for x in doc.get(arr,[]):
   require(x.get('cache') is True and x.get('verified') is True)
   require(all(isinstance(x.get(k),str) and 0<len(x[k])<512 for k in ['artist','source','license','author']))
   if arr=='portraits':
    pic=base64.b64decode(x['image'],validate=True)
    require(0<len(pic)<=480000 and pic.startswith((b'\xff\xd8\xff',b'\x89PNG\r\n\x1a\n')))
    require(x['kind'] in ('男歌手','女歌手','组合'))
   else:require(x.get('index') is True and 0<len(x['title'])<256 and 0<len(x['text'])<65536)
 return body
def refresh_pack():
 global packStatus
 k=prefs().get('package')
 if not k:return True
 try:
  cfg=mounts.configs(secure)
  body=authorized_pack(cfg[k]);atomic(secure/'licensed.json',body)
  packStatus='授权资料已更新';return True
 except Exception:
  packStatus='授权资料不可用，保留原缓存';return False
packStatus=''

def index_all(recovery=False):
 global rev,catalog,paths,search,lyrics,portrait,counts,review,lyricKeys,status
 songs,loc,baseRev=copy.deepcopy(initial)
 idx={};ly={};imgs={};reviewList=[];lkeys={}
 newRev=mounts.merge(sourceRoot,songs,loc,idx,baseRev)
 cfg=prefs();known={};kinds={};langs=cfg.get('songs',{})
 for row in songs:
  if not row[0].startswith('ext_'):
   for a in row[4]:
    known.setdefault(norm(a[1]),{})[str(a[0])]=a
 for nm,d in cfg.get('artists',{}).items():
  for alias in [nm,*d.get('aliases',[])]:
   known[norm(alias)]={nm:[d['id'],nm,d['kind'],False]}
 bundle=secure/'licensed.json'
 pack=json.loads(bundle.read_bytes()) if cfg.get('package') and bundle.exists() else {}
 credit=[];cards={};texts={}
 for row in pack.get('portraits',[]):
  cards.setdefault(row['artist'],[]).append(row)
 for row in pack.get('lyrics',[]):
  texts.setdefault((row['artist'],row['title']),[]).append(row)
 byname={};stats=collections.Counter();details=[];total=0;ledger={}
 for song in songs:
  k,title,lang,py,cast=song;path=loc[k]
  if isinstance(path,tuple):
   cast=[['m'+mounts.digest(norm(n))[:24],n.strip(),'待分类',False] for n in re.split(r'[&＆、+]',cast[0][1]) if n.strip()] or cast
  members=[]
  for a in cast:
   match=list(known.get(norm(a[1]),{}).values())
   if len(match)==1:a=list(match[0])
   ident,n,c=a[:3];ident=str(ident)
   if not re.fullmatch('[A-Za-z0-9_-]{1,100}',ident):continue
   a[0]=ident
   pic=secure/(ident+'.image')
   if ident not in imgs and pic.exists():
    b=note_file(pic,480000)
    if b:imgs[ident]='data:image/'+('png' if b.startswith(b'\x89PNG') else 'jpeg')+';base64,'+base64.b64encode(b).decode()
   if len(cards.get(n,[]))==1 and len(match)<=1:
    x=cards[n][0]
    if c=='待分类' and n not in cfg.get('artists',{}):a[2]=c=x['kind']
    if ident not in imgs and ident not in photos and c==x['kind']:
     imgs[ident]='data:image/'+('png' if x['image'].startswith('iVBOR') else 'jpeg')+';base64,'+x['image']
     credit.append([n,x['author'],x['source'],x['license']])
   a[3]=ident in imgs or ident in photos
   members.append(a);byname[n]=(ident,c,a[3]);stats[n]+=1
  if not members:members=cast
  song[4]=members; song[2]=langs.get(k,lang or '') or '待分类'
  if song[2]=='国':song[2]='国语'
  song[3]=' '.join([py or '',keys(title),*(keys(x[1]) for x in members),*(keys(al) for a in members for al in cfg.get('artists',{}).get(a[1],{}).get('aliases',[]))])
  idx[k]=norm(song[3])+' '+norm(song[2])
  if song[2]=='待分类' or any(x[2] not in ('男歌手','女歌手','组合') for x in members):reviewList.append([k,title,'、'.join(x[1] for x in members),song[2]])
  if cfg.get('allowLyrics') and total<16000000 and (not isinstance(path,tuple) or path[0] and path[0]['kind']=='folder'):
   try:
    if isinstance(path,tuple):
     c,rel=path[:2]
     if not c or c['kind']!='folder':continue
     parent=mounts.rootdir(c)
     for part in mounts.parts(rel)[:-1]:parent/=part;mounts.checked(parent)
     f=parent/mounts.parts(rel)[-1]
    else:f=file(path)
    for ext in ('.lrc','.txt'):
     b=note_file(f.with_suffix(ext),65536)
     if not b:continue
     t=norm(re.sub(r'\[[^\]\n]{1,64}\]','',b.decode('utf-8-sig')))
     if len(t)<2:continue
     total+=len(b);ly[k]=t;lkeys[k]=''.join(x[:1] for x in lazy_pinyin(t))
     ledger[k]=('authorized-sidecar','exact-path');details.append([title,'同目录同名 '+ext,'精确路径 · 用户授权']);break
   except (OSError,ValueError,mounts.Problem):pass
  candidates=texts.get(('、'.join(x[1] for x in members),title),[])
  if k not in ly and len(candidates)==1 and total<16000000:
   x=candidates[0];t=norm(x['text']);total+=len(t.encode());ly[k]=t;lkeys[k]=''.join(a[:1] for a in lazy_pinyin(t))
   ledger[k]=(x['source'],'exact-credit-title');details.append([title,x['source'],x['author'],x['license'],'歌手与标题完全匹配'])
 blob=enc(songs)
 if len(songs)>20000 or len(blob.encode())>=12000000:
  if not recovery:raise ValueError('Catalog limit')
  pending=set(s['q']+[s['n']])
  songs=[v for v in songs if v[0] in current.paths or v[0] in pending]
  loc={v[0]:loc[v[0]] for v in songs};idx={k:idx[k] for k in loc}
  blob=enc(songs);require(len(blob.encode())<12000000,'主曲库体积过大')
  status='曲库超限，暂时仅加载主曲库和已点歌曲，请移除部分来源'
 calculated=digest((newRev+blob+enc(ly)+enc(imgs)).encode())
 with guard:
  require(all(i in loc for i in s['q']+([s['n']] if s['n'] else [])))
  with db:
   db.execute('create table if not exists lyrics(id text primary key, body text, source text, confidence text)')
   db.execute('delete from lyrics')
   db.executemany('insert into lyrics values(?,?,?,?)',[(k,t,*ledger[k]) for k,t in ly.items()])
  paths,catalog,search,lyrics,portrait,review,lyricKeys=loc,blob,idx,ly,imgs,reviewList,lkeys
  counts=dict(credit=credit,songs=len(songs),artists=[[nm,*byname[nm],n] for nm,n in stats.most_common()],lyrics=details)
  rev=calculated
  if '--desktop' in sys.argv and reporting:describe_library()
reporting=False
def describe_library():
 print('PATH',current.folder,flush=True)
 print('LIB',len(paths),len(counts['artists']),len(set(photos)|set(portrait)),flush=True)
def work(scan):
 global syncing,status
 try:
  ok=True
  if scan:ok=mounts.sync(sourceRoot,perSource,20000-len(current.paths));ok=refresh_pack() and ok
  status='整理资料与歌词';index_all()
  status='已完成' if ok else '部分来源离线或拒绝访问，保留上次索引'
 except Exception as ex:status='曲库超限，请移除部分来源' if str(ex)=='Catalog limit' else '未更新，请检查来源或索引容量'
 finally:syncing=False
def background(scan):
 global syncing,status,worker
 syncing=True;status='同步中' if scan else '整理中'
 worker=threading.Thread(target=work,args=(scan,))
 worker.start()
def inspect_source(c):
 mounts.check(c)
 if c['kind']=='dav':
  u,path=mounts.endpoint(c['root'])
  require(path!='/' and path.lower()!='/dav/','请选择 WebDAV 中的曲库子目录')
  next(mounts.listing(c,''),None)
 else:
  p=Path(c['root'])
  require(not any(p==base or p in base.parents or base in p.parents for base in (current.media,root,Path(os.environ.get('WINDIR','C:/Windows')))), '请选择独立的视频子目录，避开现有主曲库、程序和系统目录')
  next(mounts.mounted(c,''),None)
def settings(a):
 global picker
 op=a['op'];cfg=mounts.configs(secure);meta=prefs()
 if op=='status':
  return dict(counts,package=meta.get('package',''),packStatus=packStatus,review=review,allow=bool(meta.get('allowLyrics')),busy=syncing,status=status,server=host,base=str(current.folder),baseCount=len(current.paths),bound=bool(tvhash),online=live(),sources=[[i,c['kind'],c['root'],c.get('provider',''),perSource.get(i,'未测试')] for i,c in cfg.items()])
 if op=='library':
  # Only the desktop folder picker can supply a local primary library. The browser cannot send a path.
  require('--desktop' in sys.argv and not syncing,'请等待同步完成')
  picker='';picked.clear()
  print('LIBRARY',flush=True)
  return dict(result=picker if picked.wait(240) else 'timeout')
 if op=='pick':
  require('--desktop' in sys.argv)
  picker='';picked.clear()
  print('PICK',flush=True)
  return dict(path=picker if picked.wait(120) else '')
 elif op=='remove':
  require(not syncing and a['id'] in cfg)
  key=a['id']
  require(meta.get('package')!=key,'请先关闭该来源的授权资料包')
  with guard:
   with closing(mounts.database(secure)) as store:
    keys={r[0] for r in store.execute('select id from items where source=?',(key,))}
    require(not keys.intersection(s['q']+[s['n']]),'请先唱完或移出此来源的待播歌曲')
    del cfg[key];mounts.save(secure,cfg)
    with store:store.execute('delete from items where source=?',(key,))
    removed.update(keys)
   perSource.pop(key,None)
  background(False)
 elif op in ('save','test'):
  require(not syncing)
  k=a.get('id') or secrets.token_hex(6)
  require(not a.get('id') or k in cfg)
  require(re.fullmatch(r'[a-zA-Z0-9_-]{1,32}',k))
  c=a.get('source') or cfg[k];require(c.get('kind') in ('folder','dav'))
  require(set(c)<=set(['root','user','password','provider','kind']))
  require(all(isinstance(v,str) and len(v)<2048 and not re.search(r'[\x00-\x1f]',v) for v in c.values()))
  require('..' not in Path(c['root']).parts and (c['kind']!='dav' or c['root'].lower().startswith('https://')))
  if c['kind']=='dav':
   u,_=mounts.endpoint(c['root'])
   require(u.port not in (47870,47871,47872) and not '%' in u.netloc and 'localhost' not in u.hostname.lower())
  if c['kind']=='folder':
   require('@' not in c['root'] and not any(x in c['root'] for x in ('?','#')))
   if os.name=='nt':
    require(not re.search(r'[:]',c['root'][2:]))
    if Path(c['root']).drive.startswith(chr(92)*2):
     server=Path(c['root']).drive.split(chr(92))[2]
     require(re.fullmatch(r'[a-zA-Z0-9.-]+',server) and all(private(i[4][0]) for i in socket.getaddrinfo(server,None,socket.AF_INET)))
  if k in cfg and cfg[k]['kind']=='dav' and c['kind']=='dav' and c['root']==cfg[k]['root'] and not c.get('user') and not c.get('password'):
   for f in ('user','password'):c[f]=cfg[k].get(f,'')
  if c['kind']=='folder':
   c['root']=str(Path(c['root']))
   require(not any(Path(x).is_reserved() for x in Path(c['root']).parts),'请选择有效的文件夹')
  require(not any(i!=k and v['root'].rstrip('/').casefold()==c['root'].rstrip('/').casefold() for i,v in cfg.items()),'这个目录已经添加过了')
  try:inspect_source(c)
  except Exception:perSource[k]='无法连接';raise
  perSource[k]='已连接'
  if op=='save':
   require(k!=meta.get('package') or cfg.get(k,{}).get('root')==c['root'])
   require(k in cfg or len(cfg)<32,'最多添加 32 个来源')
   cfg[k]=c;mounts.save(secure,cfg);background(True)
 elif op=='package':
  require(not syncing)
  k=a['id'];require(not k or k in cfg)
  if k!=meta.get('package'):(secure/'licensed.json').unlink(missing_ok=True)
  meta['package']=k;atomic(secure/'profiles.json',enc(meta).encode());background(True)
 elif op=='sync':
  require(not syncing);background(True)
 elif op in ('lyrics','artists','language','avatar'):
  require(not syncing)
  if op=='lyrics':meta['allowLyrics']=a['allow'] is True
  if op=='language':
   require(a['ids'] and a['lang'] in '国语 粤语 闽南语 英语 日语 韩语 其它 待分类'.split())
   for k in a['ids']:require(k in paths);meta.setdefault('songs',{})[k]=a['lang']
  if op=='artists':
   people={r[0]:r[1] for r in counts['artists']}
   for line in a['rows'].splitlines():
    if not line.strip():continue
    name,kind,*aliases=map(str.strip,line.split('|'))
    require(name in people and kind in ['男歌手','女歌手','组合','待分类'])
    rows=meta.setdefault('artists',{})
    for al in aliases:require(al and al!=name and not any(al in [n,*v['aliases']] for n,v in rows.items() if n!=name))
    rows[name]=dict(id=people[name],kind=kind,aliases=aliases)
  if op=='avatar':
   k=a['id'];require(any(k==r[1] for r in counts['artists']) and re.fullmatch('[A-Za-z0-9_-]{1,100}',k))
   b=base64.b64decode(a['image'],validate=True)
   require(len(b)<=480000 and b.startswith((b'\xff\xd8\xff',b'\x89PNG\r\n\x1a\n')))
   atomic(secure/(k+'.image'),b)
  atomic(secure/'profiles.json',enc(meta).encode());background(False)
 else:raise ValueError()
 return {'ok':True}

adminLock=threading.Lock()
class Secure(Handler):
 def do_GET(self):
  if not self.manage():return self.reply(403)
  name='server.html' if self.path=='/' else self.path[1:]
  if name not in ['server.html','server.css','server.js','base.js','icons.js','logo.png','icon.png']:return self.reply(404)
  self.reply(200,(root/'admin0111'/name).read_bytes(),{'html':'text/html','css':'text/css','js':'application/javascript','png':'image/png'}[name.split('.')[-1]]+'; charset=utf-8')
 do_HEAD=do_GET
 def manage(self):
  return self.headers.get_all('Host')==[adminHost] and self.client_address[0]=='127.0.0.1'
 def do_POST(self):
  if not self.manage() or self.path!='/settings' or self.headers.get('Origin')!='http://'+adminHost:return self.reply(403)
  key=self.headers.get('X-Admin','')
  if not re.fullmatch('[0-9a-f]{64}',key):return self.reply(403)
  try:
   n=int(self.headers['Content-Length']);require(0<n<750000)
   a=json.loads(self.rfile.read(n))
   with tokenLock:
    if key not in tokens or tokens[key]<time.monotonic():return self.reply(403)
    if a['op']=='open' and key in tickets:
     del tokens[key];tickets.discard(key)
     token=nonce();tokens[token]=time.monotonic()+14400
     return self.reply(200,enc({'session':token}))
    elif key in tickets:return self.reply(403)
    elif a['op']=='logout':
     del tokens[key];return self.reply(200,'{}')
   with adminLock:r=settings(a)
   self.reply(200,enc(r))
  except Exception as ex:
   errors={'Authentication denied':'WebDAV 用户名或应用密码有误','Redirect refused':'请在上游开启代理读取，不能使用跳转地址','PROPFIND unsupported':'此地址不支持 WebDAV 目录访问','Select a subdirectory':'请选择盘符下的曲库子目录'}
   msg=errors.get(str(ex),'操作未完成，请检查目录、权限或同步进度')
   if isinstance(ex,ValueError) and any('\u4e00'<=x<='\u9fff' for x in str(ex)) and str(ex).startswith(('请','这个','最多')):msg=str(ex)
   if isinstance(ex,FileNotFoundError):msg='找不到这个目录，请检查硬盘或挂载状态'
   if isinstance(ex,ssl.SSLError):msg='WebDAV 证书无法验证，请检查 HTTPS 配置'
   self.reply(400,enc({'error':msg}))
worker=None
tokenLock=threading.Lock()
tokens={};tickets=set();picked=threading.Event();picker='';removed=set()
def manage_link():
 with tokenLock:
  for key in list(tokens):
   if tokens[key]<time.monotonic():tokens.pop(key);tickets.discard(key)
  key=nonce();tokens[key]=time.monotonic()+90;tickets.add(key)
  print('ADMIN http://'+adminHost+'/#'+key,flush=True)


class TVHandler(Handler):
 def valid(self):
  return self.headers.get_all('Host')==[tvHost] and (private(self.client_address[0]) or self.client_address[0]=='127.0.0.1')
 def do_GET(self):
  if not self.path.startswith('/media/'):return self.reply(404)
  return super().do_GET()
 do_HEAD=do_GET
class RoomTLS(Server):
 def get_request(self):
  client,addr=super().get_request()
  client.settimeout(8)
  return ctx.wrap_socket(client,server_side=True,do_handshake_on_connect=False),addr
def discover(sock,ip,port):
 # UDP only advertises the public identity. Pairing and media use a separate TLS channel.
 while True:
  try:
   packet,peer=sock.recvfrom(64)
   if packet!=b'OURKTV/11' or not (peer[0]=='127.0.0.1' if ip=='127.0.0.1' else private(peer[0])):continue
   with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as reply:
    reply.bind((ip,0))
    reply.sendto(f'OURKTV/11 {ip}:{port} {fingerprint} PC'.encode(),peer)
  except OSError:
   if sock.fileno()<0:return

def main():
 global host,tvhash,adminHost,reporting,picker,ctx,tvHost,fingerprint
 if '--info' in sys.argv:
  open_library().describe();return
 if '--locate' in sys.argv:
  print('PATH',resolve(config)[0],flush=True);return
 if '--select' in sys.argv:
  chosen=open_library(os.environ['OURKTV_SELECTION'])
  chosen.save_choice();chosen.describe();return
 if '--desktop' in sys.argv and config.is_file():
  try:print('PATH',json.loads(config.read_text('utf8'))['path'],flush=True)
  except (OSError,KeyError,ValueError):pass
 if not initialize():return
 row=db.execute('select token from auth').fetchone()
 if row:tvhash=row[0]
 qa='--qa' in sys.argv
 ip='127.0.0.1'
 desktop='--desktop' in sys.argv
 if desktop:
  ip=sys.argv[2]
  require(private(ip) and ip in {x[4][0] for x in socket.getaddrinfo(socket.gethostname(),None,socket.AF_INET)},'请选择本机家庭网卡')
 elif not qa:
  ips=sorted({x[4][0] for x in socket.getaddrinfo(socket.gethostname(),None,socket.AF_INET) if private(x[4][0])})
  print('OURKTV Home 0.11.1   |   仅限可信家庭网络   |   输入序号开启服务')
  for i,v in enumerate(ips,1):print(i,v)
  require(ips,'No private IPv4')
  i=int(input('> '));require(1<=i<=len(ips));ip=ips[i-1]
 ctx,fingerprint=identity011.context(mounts.folder(data))
 with Server((ip,0 if qa else 47839),Handler) as server, Server(('127.0.0.1',0),Secure) as management, RoomTLS((ip,0 if qa else 47841),TVHandler) as tls, socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as udp:
  tvHost='%s:%s'%tls.server_address
  discoveryPort=0
  try:
   udp.bind((ip if qa else '',0 if qa else 47840));discoveryPort=udp.getsockname()[1]
   threading.Thread(target=discover,args=(udp,ip,discoveryPort),daemon=True).start()
  except OSError:pass
  adminHost='%s:%s'%management.server_address
  threading.Thread(target=management.serve_forever,daemon=True).start()
  host='%s:%s'%server.server_address
  print('TV',host,join.issue(),flush=True)
  threading.Thread(target=tls.serve_forever,daemon=True).start()
  if desktop:
   print('IDENTITY',fingerprint[:16],flush=True)
   reporting=True;describe_library()
  else:print('电视输入上方地址和绑定码（5 分钟）。R 换码，X 撤销全部设备，Q 退出。',flush=True)
  threading.Thread(target=server.serve_forever,daemon=True).start()
  try:
   for line in sys.stdin:
    a=line.strip().lower()
    if a=='q':break
    if a=='d' and qa:print('DISCOVERY',tvHost,discoveryPort,fingerprint,flush=True);continue
    if a=='m' and (desktop or qa):manage_link();continue
    if a in ('base:changed','base:cancel','base:failed'):
     picker=a[5:];picked.set();continue
    if a.startswith('pick:'):
     picker=base64.b64decode(line.strip()[5:]).decode('utf8');picked.set();continue
    with guard:
     if a=='s' and desktop:
      try:current.connected()
      except (ValueError,OSError):
       print("Stopped: 曲库硬盘已断开，接回后请点击启动服务。",flush=True);break
      now=time.monotonic()
      print('STATUS',int(live()),sum(t>now for t in phones.values()),len(s['q']),
            join.remaining(),int(bool(tvhash)),int(bool(s['error'])),flush=True)
     if a=='x':
      tvhash='';revoke();join.left=0
      with db:db.execute('delete from auth')
     if a in ('r','x'):print('TV',host,join.issue(),flush=True)
  finally:
   picked.set();management.shutdown()
   with adminLock:tokens.clear()
   if worker:worker.join()
   tls.shutdown();server.shutdown()
   with guard:
    with db:save()
if __name__=='__main__':
 try:main()
 except Exception as e:
  reason='47839 或 47841 端口已占用，请先退出旧版 Home' if getattr(e,'winerror',0)==10048 else str(e) if isinstance(e,ValueError) else type(e).__name__
  print('Stopped:',reason,flush=True)
  if '--qa' not in sys.argv and sys.stdin.isatty():input('请检查本地磁盘、索引和端口，按回车退出')
  sys.exit(2)
