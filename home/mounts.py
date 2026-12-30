"""Read-only sources for OURKTV Home. No network administration routes."""
import os,re,json,stat,sqlite3,hashlib,http.client,ssl,base64,time,tempfile,sys,getpass
from pathlib import Path
from contextlib import closing
from urllib.parse import urlsplit,quote,unquote
from xml.etree import ElementTree as ET

class Problem(Exception):pass
def need(ok,label='Invalid source'):
 if not ok:raise Problem(label)
def digest(text):return hashlib.sha256(text.encode('utf8')).hexdigest()
def valid(part):
 return part not in ('','.','..') and part==part.rstrip(' .') and not re.search(r'[\\:/\x00-\x1f]',part) and len(part)<=512
def parts(path):
 arr=path.split('/')
 need(all(valid(p) for p in arr) and len(arr)<=32,'Invalid relative path')
 return arr
def private(path):
 st=path.lstat()
 need(not getattr(st,'st_file_attributes',0)&1024 and not stat.S_ISLNK(st.st_mode),'Unsafe link')
 if os.name!='nt':need(st.st_uid==os.geteuid() and not st.st_mode&0o077,'Private permissions required')
 return st
def dpapi(b,seal):
 if os.name!='nt':raise Problem('Windows required')
 import ctypes as c
 class Blob(c.Structure):
  _fields_=[('size',c.c_uint32),('ptr',c.c_void_p)]
 buf=c.create_string_buffer(b);src=Blob(len(b),c.addressof(buf));out=Blob()
 fun=c.windll.crypt32.CryptProtectData if seal else c.windll.crypt32.CryptUnprotectData
 need(fun(c.byref(src),None,None,None,None,1,c.byref(out)),'Windows account cannot unlock sources')
 try:return c.string_at(out.ptr,out.size)
 finally:c.windll.kernel32.LocalFree(c.c_void_p(out.ptr))
def win_acl(d):
 # Protected DACL on this application's source directory only. No shell commands.
 import ctypes as c
 adv=c.windll.advapi32;k=c.windll.kernel32
 sddl='D:P(A;OICI;FA;;;OW)'
 desc=c.c_void_p()
 need(adv.ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl,1,c.byref(desc),None))
 try:need(adv.SetFileSecurityW(str(d),c.c_ulong(0x80000004),desc),'Need a local NTFS data directory')
 finally:k.LocalFree(desc)
def folder(data):
 d=data/'Sources'
 created=not d.exists()
 d.mkdir(exist_ok=True,mode=0o700)
 need(stat.S_ISDIR(private(d).st_mode))
 if created and os.name=='nt':
  try:win_acl(d)
  except Exception:
   d.rmdir();raise
 return d

def configs(d):
 p=d/'connections.bin'
 if not p.exists():return {}
 st=private(p);need(stat.S_ISREG(st.st_mode) and st.st_nlink==1)
 return json.loads(dpapi(p.read_bytes(),False))
def save(d,c):
 with tempfile.NamedTemporaryFile(dir=d,delete=False) as f:
  f.write(dpapi(json.dumps(c).encode(),True));f.flush();os.fsync(f.fileno())
 os.replace(f.name,d/'connections.bin')
def endpoint(raw):
 u=urlsplit(raw)
 need(u.hostname and u.username is None and u.password is None and not u.query and not u.fragment and '\\' not in raw and not re.search(r'[\x00-\x20]',u.netloc))
 need(u.scheme=='https' or (u.scheme=='http' and u.hostname=='127.0.0.1'),'HTTPS required')
 path=unquote(u.path,errors='strict').rstrip('/')+'/'
 if path!='/':parts(path[1:-1])
 return u,path
def check(c):
 if c['kind']=='dav':
  endpoint(c['root']);need(':' not in c['user'])
 else:
  p=Path(c['root']);need(p.is_absolute() and '..' not in p.parts and p!=Path(p.anchor),'Select a subdirectory')
  if os.name!='nt':need(p.is_relative_to('/mounted'),'Use /mounted')
  else:need(not str(p).startswith(('\\\\?\\','\\\\.\\')))
def connection(c,method,rel='',headers=None,body=None):
 u,prefix=endpoint(c['root'])
 conn=(http.client.HTTPSConnection if u.scheme=='https' else http.client.HTTPConnection)(u.hostname,u.port,timeout=8 if method=='PROPFIND' else 3)
 import socket,ipaddress
 raw_connect=conn._create_connection
 def checked_connect(address,*args,**kw):
  ip=socket.getaddrinfo(*address,type=socket.SOCK_STREAM)[0][4][0]
  a=ipaddress.ip_address(ip)
  need(not (a.is_link_local or a.is_multicast or a.is_unspecified or a.is_reserved or a.is_loopback and not ('--qa' in sys.argv or '--sync' in sys.argv and u.hostname=='127.0.0.1')),'Unsafe destination')
  return raw_connect((ip,address[1]),*args,**kw)
 conn._create_connection=checked_connect
 h={'Accept-Encoding':'identity',**(headers or {})}
 if c['user']:h['Authorization']='Basic '+base64.b64encode((c['user']+':'+c['password']).encode()).decode()
 try:
  conn.request(method,quote(prefix+rel,safe='/'),body=body,headers=h)
  r=conn.getresponse()
  if r.status in (401,403):raise Problem('Authentication denied')
  if 300<=r.status<400:raise Problem('Redirect refused')
  need(r.getheader('Content-Encoding','identity').lower()=='identity','Unexpected encoding')
  return conn,r
 except Exception:
  conn.close();raise
def listing(c,base):
 # Never follow a server-provided URL. Rebuild paths under the configured collection.
 u,prefix=endpoint(c['root']);here=prefix+base
 payload=b'<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/><d:getlastmodified/><d:getetag/></d:prop></d:propfind>'
 conn,r=connection(c,'PROPFIND',base,{'Depth':'1','Content-Type':'application/xml'},payload)
 with closing(conn),closing(r):
  need(r.status==207,'PROPFIND unsupported')
  b=r.read(16777217);need(len(b)<=16777216 and b'<!' not in b and b'\0' not in b,'Unsafe or large XML')
  doc=ET.fromstring(b.decode('utf-8-sig'))
 need(doc.tag=='{DAV:}multistatus')
 for entry in doc.findall('{DAV:}response'):
  raw=entry.findtext('{DAV:}href','')
  a=urlsplit(raw)
  if a.netloc and (a.netloc.lower()!=u.netloc.lower() or a.scheme!=u.scheme):continue
  if not a.path or a.query or a.fragment or re.search('%2f|%5c',a.path,re.I):continue
  path=unquote(a.path,errors='strict').rstrip('/')
  if not path.startswith('/'):path=here+path
  if not path.startswith(here):continue
  leaf=path[len(here):]
  if not valid(leaf):continue
  props={}
  for ps in entry.findall('{DAV:}propstat'):
   if ' 200 ' not in ps.findtext('{DAV:}status','')+' ':continue
   for item in ps.findall('{DAV:}prop/*'):props[item.tag]=item
  rt=props.get('{DAV:}resourcetype')
  if rt is None:continue
  if rt.find('{DAV:}collection') is not None:yield leaf,None;continue
  def val(key):return (props['{DAV:}'+key].text or '').strip() if '{DAV:}'+key in props else ''
  n=val('getcontentlength')
  if n.isdigit() and int(n)>0:yield leaf,(int(n),val('getlastmodified'),val('getetag'))
def checked(path):
 st=path.lstat()
 need(not stat.S_ISLNK(st.st_mode) and not getattr(st,'st_file_attributes',0)&1024,'Links not allowed')
 return st
def rootdir(c):
 p=Path(c['root'])
 for x in [*reversed(p.parents),p]:need(stat.S_ISDIR(checked(x).st_mode))
 return p
def mounted(c,base):
 d=rootdir(c)
 for a in parts(base[:-1]) if base else ():
  d=d/a;need(stat.S_ISDIR(checked(d).st_mode))
 with os.scandir(d) as it:
  for item in it:
   if not valid(item.name) or Path(item.name).is_reserved():continue
   st=os.stat(item.path,follow_symlinks=False)
   if getattr(st,'st_file_attributes',0)&1024:continue
   if stat.S_ISDIR(st.st_mode):yield item.name,None
   elif stat.S_ISREG(st.st_mode) and st.st_size and st.st_nlink==1:yield item.name,(st.st_size,str(st.st_mtime_ns),'')
def walk(c):
 check(c);todo=[''];visited=set();found={}
 while todo:
  base=todo.pop()
  if base in visited:continue
  visited.add(base);need(len(visited)<=3000 and base.count('/')<32,'Directory limit')
  for leaf,meta in (listing if c['kind']=='dav' else mounted)(c,base):
   if leaf.startswith(('.','~','$')) or re.search(r'(?i)(?:^|[.])(part|tmp|crdownload|qkdownloading|download)(?:[.]|$)',leaf):continue
   rel=base+leaf
   if meta is None:todo.append(rel+'/')
   elif leaf.lower().endswith(('.mkv','.mp4','.webm')):
    need(len(found)<20000,'Source too large')
    found[rel]=meta
 return found
def song(key,rel):
 stem=rel.rsplit('/',1)[-1].rsplit('.',1)[0];fields=[x.strip() for x in stem.split('-')];lang=''
 if len(fields)>=4 and fields[-2] in ('国语','国','粤语','闽南','闽南语','英语','日语','韩语','其它','其他'):
  lang=fields[-2];fields=fields[:-2]
 artist=fields[0] if len(fields)>1 and fields[0] else '待分类'
 title='-'.join(fields[1:]) if len(fields)>1 else stem
 return [key,title or stem,lang,'',[['m'+digest(artist)[:24],artist,'待分类',False]]]
def track_id(source,rel):
 # Keep the phone's numeric IDs exactly representable in JS, away from the primary catalog.
 return str((1<<52)+int(digest(source+'\0'+rel)[:13],16))
def database(d):
 p=d/'sources.sqlite'
 for suffix in ('','-journal','-wal','-shm'):
  x=d/(p.name+suffix)
  if x.exists() or x.is_symlink():need(stat.S_ISREG(private(x).st_mode) and x.stat().st_nlink==1)
 db=sqlite3.connect(p)
 db.execute('create table if not exists items(id text primary key, source text, rel text, n integer, modified text, etag text, rowdata text)')
 return db
def sync(data,results,limit):
 d=folder(data);cfg=configs(d);failed=False
 with closing(database(d)) as db:
  for k,c in cfg.items():
   try:
    found=walk(c)
    old={r[0]:r[1:] for r in db.execute('select rel,n,modified,etag from items where source=?',(k,))}
    new=changed=0
    with db:
     for rel,meta in found.items():
      if old.get(rel)==meta:continue
      key=track_id(k,rel)
      need(not db.execute('select 1 from items where id=? and (source!=? or rel!=?)',(key,k,rel)).fetchone(),'ID collision')
      db.execute('insert or replace into items values(?,?,?,?,?,?,?)',(key,k,rel,*meta,json.dumps(song(key,rel),ensure_ascii=False)))
      if rel in old:changed+=1
      else:new+=1
     need(db.execute('select count(*) from items').fetchone()[0]<=limit,'Index limit')
    results[k]=f'已同步 {len(found)} 首 · 新增 {new} 首'+(f' · {len(set(old)-set(found))} 首暂缺' if set(old)-set(found) else '')
   except Exception as e:
    failed=True;results[k]='总曲库超过 2 万首，请选择更小的目录' if str(e) in ('Index limit','Source too large') else '同步失败，保留上次索引'

 return not failed
def merge(data,songs,paths,search,rev):
 if not (data/'Sources').exists():return rev
 d=folder(data);cfg=configs(d);fingerprint=[]
 with closing(database(d)) as db:
  for key,k,rel,n,modified,etag,row in db.execute('select * from items order by id'):
   if k not in cfg:continue
   need(key not in paths and key==track_id(k,rel))
   parts(rel);item=json.loads(row);songs.append(item)
   paths[key]=(cfg.get(k),rel,n,modified,etag)
   search[key]=' '.join([item[1],item[2],item[4][0][1]]).casefold()
   fingerprint.append([key,n,modified,etag,row])
 return digest(rev+json.dumps(fingerprint)) if fingerprint else rev




def open_file(c,rel,size,modified):
 p=rootdir(c);names=parts(rel)
 if os.name=='nt':
  for part in names:p=p/part;checked(p)
  f=p.open('rb')
 else:
  fd=os.open(p,os.O_DIRECTORY|os.O_NOFOLLOW)
  try:
   for part in names[:-1]:
    nxt=os.open(part,os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
    os.close(fd);fd=nxt
   src=os.open(names[-1],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
  finally:os.close(fd)
  f=os.fdopen(src,'rb')
 try:
  st=os.fstat(f.fileno())
  need(stat.S_ISREG(st.st_mode) and st.st_nlink==1 and st.st_size==size and str(st.st_mtime_ns)==modified,'Refresh index')
  return f
 except Exception:f.close();raise
def upstream(c,rel,size,modified,etag,lo,hi):
 headers={'Range':f'bytes={lo}-{hi}'}
 if re.fullmatch(r'"[ -~]{0,512}"',etag):headers['If-Match']=etag
 elif re.fullmatch('[A-Za-z0-9 ,:]{20,60}',modified):headers['If-Unmodified-Since']=modified
 for attempt in range(2):
  try:
   conn,r=connection(c,'GET',rel,headers)
   try:
    need(r.status==206 and r.getheader('Content-Range','').lower()==f'bytes {lo}-{hi}/{size}','Range unsupported')
    need(not r.getheader('Content-Length') or int(r.getheader('Content-Length'))==hi-lo+1)
    need(not etag or not r.getheader('ETag') or etag==r.getheader('ETag'),'Refresh index')
    return conn,r
   except Exception:conn.close();raise
  except (http.client.RemoteDisconnected,ConnectionResetError):
   if attempt:raise
def stream(h,locator,active):
 c,rel,size,modified,etag=locator
 ran=h.headers.get('Range');lo=0;hi=size-1
 if ran is not None:
  m=re.fullmatch(r'bytes=(\d{0,19})-(\d{0,19})',ran)
  if m and any(m.groups()):
   a,b=m.groups()
   if a:lo=int(a);hi=min(hi,int(b)) if b else hi
   else:lo=max(0,size-int(b))
  else:lo=size
  if lo>hi:
   h.send_response(416);h.send_header('Content-Range',f'bytes */{size}');h.send_header('Content-Length','0');h.end_headers();return
 conn=f=None;sent=False
 try:
  need(c);check(c);parts(rel)
  if c['kind']=='dav':
   cap=lo if h.command=='HEAD' else hi
   conn,f=upstream(c,rel,size,modified,etag,lo,cap)
  else:
   f=open_file(c,rel,size,modified);f.seek(lo)
  if not active():return h.reply(403)
  sent=True;h.send_response(206 if ran else 200)
  if ran:h.send_header('Content-Range',f'bytes {lo}-{hi}/{size}')
  h.send_header('Content-Type',{'mkv':'video/x-matroska','webm':'video/webm','mp4':'video/mp4'}[rel.rsplit('.',1)[-1].lower()])
  h.send_header('Accept-Ranges','bytes');h.send_header('Cache-Control','no-store')
  left=hi-lo+1;h.send_header('Content-Length',str(left));h.end_headers()
  if h.command=='HEAD':return
  while left and active():
   chunk=f.read(min(left,131072))
   if not chunk:break
   h.wfile.write(chunk);left-=len(chunk)
 except Exception:
  if not sent:h.reply(503,'Source unavailable; check access, Range or refresh index')
 finally:
  if f:f.close()
  if conn:conn.close()

