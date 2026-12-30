"""Read-only local/USB library. Never execute code or follow absolute paths from a selected disk."""
import ctypes, hashlib, json, os, re, sqlite3, stat, tempfile
from contextlib import closing
from pathlib import Path

def check(ok, message='曲库索引格式不正确'):
    if not ok:
        raise ValueError(message)

def serial(path):
    if not path.is_absolute() or len(path.drive)!=2:
        return None
    kernel=ctypes.windll.kernel32
    if kernel.GetDriveTypeW(path.anchor) not in (2,3):
        return None
    number=ctypes.c_uint32()
    if kernel.GetVolumeInformationW(path.anchor,None,0,ctypes.byref(number),None,None,None,0):
        return number.value
    return None

def safe(p):
    for part in (*reversed(p.parents),p):
        st=part.lstat()
        check(not st.st_file_attributes&stat.FILE_ATTRIBUTE_REPARSE_POINT and
              (stat.S_ISDIR(st.st_mode) or (stat.S_ISREG(st.st_mode) and st.st_nlink==1)),
              '曲库内不能使用链接或重定向目录')
    return p

def read_json(path):
    check(safe(path).stat().st_size<=65536,'曲库配置过大')
    try:
        obj=json.loads(path.read_text('utf-8-sig'))
    except (UnicodeError,json.JSONDecodeError):
        raise ValueError('无法读取曲库配置，请检查 JSON 文件')
    check(isinstance(obj,dict))
    return obj

def remember(config, record):
    with tempfile.NamedTemporaryFile('w',encoding='utf8',delete=False,dir=config.parent) as tmp:
        json.dump(record,tmp,ensure_ascii=False,indent=2)
    try:
        os.replace(tmp.name,config)
    finally:
        Path(tmp.name).unlink(missing_ok=True)

def locate(folder):
    check(folder.is_absolute() and len(folder.drive)==2 and '..' not in folder.parts,
          '请选择本机或 USB 硬盘上的曲库文件夹')
    volume=serial(folder)
    check(volume is not None,'硬盘未连接，或不是本地及 USB 磁盘')
    check(folder.is_dir(),'曲库目录不存在，请重新选择')
    safe(folder)
    if folder.name.lower() in ('ourktv-data','ourktv-usb') and (folder/'ourktv.json').is_file():
        folder=folder.parent
    for target,media in ((folder/'OURKTV-Data',folder),(folder/'OURKTV-USB',folder/'OURKTV-USB'/'Media'),(folder,folder/'Media')):
        if not (target/'ourktv.json').is_file():
            continue
        info=read_json(target/'ourktv.json')
        if target==folder/'OURKTV-Data':
            media=folder
        elif not media.is_dir() or not any(media.iterdir()):
            media=folder
        check(safe(media).is_dir(),'找不到视频目录')
        check(isinstance(info.get('library_id'),str) and re.fullmatch('[a-zA-Z0-9_-]{1,80}',info['library_id']))
        return folder,volume,target,media,info
    raise ValueError('未找到曲库索引，请选择含 OURKTV-Data 或 OURKTV-USB 的曲库目录')

def resolve(config, selection=None):
    if selection:
        return locate(Path(selection))
    check(config.is_file(),'请先选择本地或 USB 曲库')
    old=read_json(config)
    folder=Path(old['path'])
    check(folder.is_absolute() and len(folder.drive)==2)
    # Only recover a changed drive letter on the same volume and at the same relative path.
    candidates=[folder]+[Path(d+':\\',*folder.parts[1:]) for d in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
                         if d!=folder.drive[0].upper() and ctypes.windll.kernel32.GetLogicalDrives() & (1<<(ord(d)-65))]
    for item in candidates:
        if serial(item)!=old['volume'] or not item.is_dir():
            continue
        found=locate(item)
        check(found[4]['library_id']==old['library_id'],'曲库已更换，请重新选择并确认')
        return found
    raise ValueError('未找到上次的曲库，请接入原硬盘或重新选择')

def relative(rel):
    check(isinstance(rel,str) and re.fullmatch(r'[^\\:\x00-\x1f]+',rel)
          and all(x not in ('','.','..') and x==x.rstrip('. ') and not Path(x).is_reserved()
                  for x in rel.split('/')),'曲库中有无效路径')
    return rel

class Library:
    def __init__(self,config,selection=None):
        self.config=config
        self.folder,self.volume,self.base,self.media,info=resolve(config,selection)
        self.id=info['library_id']
        self.rev=info['sha256']
        self.record=dict(path=str(self.folder),volume=self.volume,library_id=self.id)
        index=safe(self.base/'catalog.db')
        check(index.stat().st_size<=8388608 and hashlib.sha256(index.read_bytes()).hexdigest()==self.rev,
              '曲库索引校验失败，请检查 catalog.db 和 ourktv.json')
        self.songs=[]; self.paths={}; self.photos={}; self.search={}
        # Validate each parent directory once, even on slow USB drives. Recheck on every actual open.
        checked=set()
        def valid_file(f,photo=False):
            if f.parent not in checked:
                safe(f.parent)
                checked.add(f.parent)
            try:
                st=f.lstat()
            except FileNotFoundError:
                return False
            return (stat.S_ISREG(st.st_mode) and not st.st_file_attributes&1024 and st.st_nlink==1
                    and st.st_size>0 and (not photo or st.st_size<=512000))
        with closing(sqlite3.connect(index.as_uri()+'?immutable=1&mode=ro',uri=True)) as src:
            src.execute('pragma trusted_schema=off')
            check(src.execute('pragma user_version').fetchone()[0]==1)
            check(set(src.execute("select name,type from sqlite_master where name in ('artists','songs')"))=={('artists','table'),('songs','table')})
            ext='py' in [r[1] for r in src.execute('pragma table_info(songs)')]
            artists={str(k):(n,c) for k,n,c in src.execute('select id,name,category from artists')}
            self.artist_count=len(artists)
            for k,p in src.execute('select id,avatar from artists where avatar is not null'):
                check(re.fullmatch(r'Portraits/[0-9]+\.(jpg|png|webp)',p))
                if (self.base/'Portraits').is_dir() and valid_file(self.base/p,True):
                    self.photos[str(k)]=p
            for row in src.execute('select id,title,path,artist'+(',lang,py,cast_json' if ext else '')+' from songs order by rowid limit 20001'):
                k,t,p,a=row[:4]; k=str(k); a=str(a)
                check(k.isdecimal() and k not in self.paths and a in artists and relative(p).startswith('Media/') and p.lower().endswith(('.mkv','.mp4','.webm')))
                check(valid_file(self.media/p[6:]),'视频缺失或不可读取：'+Path(p).name[:50])
                self.paths[k]=p
                lang,py,cast=(row[4],row[5],json.loads(row[6])) if ext else ('','',[[a,*artists[a],False]])
                check(isinstance(cast,list) and len(cast)>0)
                for v in cast:
                    check(isinstance(v,list) and len(v)>=4 and str(v[0]) in artists)
                    v[0]=str(v[0]);v[3]=v[0] in self.photos
                self.songs.append([k,t,lang,py,cast])
                self.search[k]=' '.join([t,lang or '',py or '',*(x[1] for x in cast)]).casefold()
        check(0<len(self.songs)<=20000 and info.get('count',len(self.songs))==len(self.songs),'曲库歌曲数量不匹配')
        self.connected()

    def connected(self):
        check(serial(self.folder)==self.volume and (self.base/'catalog.db').is_file(),'曲库硬盘已断开，请接回原硬盘')

    def file(self,rel):
        self.connected()
        relative(rel)
        return safe(self.media/rel[6:] if rel.startswith('Media/') else self.base/rel)

    def save_choice(self):
        self.connected()
        remember(self.config,self.record)

    def describe(self):
        print('PATH',self.folder,flush=True)
        print('LIB',len(self.paths),self.artist_count,len(self.photos),flush=True)

