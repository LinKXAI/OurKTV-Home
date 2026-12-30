"""Build and exercise a clean Home 0.11.1 test distribution with synthetic A/V signals."""
import hashlib, http.client, json, os, shutil, sqlite3, subprocess, tempfile, uuid, zipfile
from pathlib import Path
from contextlib import closing

import sys
root=Path(__file__).resolve().parents[1]
home=Path(sys.argv[1]).resolve()
apk=Path(sys.argv[2]).resolve()
ffmpeg=Path(sys.argv[3]).resolve()
out=root/'OURKTV-Home-0.11.1.zip'
runtime = """_asyncio.pyd _bz2.pyd _ctypes.pyd _decimal.pyd _elementtree.pyd _hashlib.pyd
_lzma.pyd _msi.pyd _multiprocessing.pyd _overlapped.pyd _queue.pyd _socket.pyd _sqlite3.pyd
_ssl.pyd _uuid.pyd _wmi.pyd _zoneinfo.pyd libcrypto-3.dll libffi-8.dll libssl-3.dll
LICENSE.txt pyexpat.pyd python.exe python3.dll python312._pth python312.dll python312.zip
select.pyd sqlite3.dll unicodedata.pyd vcruntime140_1.dll vcruntime140.dll winsound.pyd""".split()
files = ['OURKTV-Home-0.11.1.exe','server0111.py','library09.py','assets/icon.png','identity011.py','mounts.py']
files += ['assets11/'+n for n in 'app.js icon.png index.html logo.png manifest.webmanifest'.split()]
files += ['runtime/'+n for n in runtime]
files += ['admin0111/'+n for n in 'server.html server.css server.js base.js icons.js icon.png'.split()]
for folder in ('opencc','opencc_python_reimplemented-0.1.7.dist-info','pypinyin','pypinyin-0.55.0.dist-info'):
    for f in (home/'vendor'/folder).rglob('*'):
        if f.is_file() and '__pycache__' not in f.parts:
            assert f.suffix in {'','.json','.txt','.py','.pyi','.typed','.md'} and not f.is_symlink()
            files.append(f.relative_to(home).as_posix())
cases = [
    ('青松','男歌手','画面测试','huamianceshi hmcs','102B35','63E6C1','观察下方进度条，试试暂停和继续'),
    ('晴空','女歌手','双音轨测试','shuangyinguiceshi sygcs','18244A','93C5FF','切换音轨，听提示音从低音变为高音'),
    ('晚霞','组合','队列测试','duilieceshi dlcs','392039','FFB397','再点一首，试试切歌或等待自动播放'),
]
guide = """OURKTV 家庭版  |  合成测试曲库
电脑端 0.11.1  ·  电视端 0.7.1  ·  手机浏览器

准备
把整个压缩包解压到 Windows 64 位电脑的普通可写文件夹，保留各子目录。
将电脑、安卓电视或电视盒子、手机连到同一个可信家庭局域网，避开访客网络。

1  电脑
打开「电脑端」中的 OURKTV-Home-0.11.1.exe。首次提示选择曲库是正常的。
点击「曲库管理」→「选择主曲库」，选解压出来的「测试曲库」。应显示 3 首、3 位歌手。
选择与电视同网段的地址，点击「启动服务」。如防火墙询问，仅允许可信的专用网络。
播放期间请保持电脑开机、服务运行。关闭窗口会停止服务。

2  电视
将「电视端」中的 APK 通过 U 盘等方式安装到支持安装 APK 的安卓电视或盒子。
连接家庭曲库时，选择电脑，点击电脑上的核对码展开全部 16 位，与电视逐组核对后输入 4 位绑定码。绑定码 5 分钟内有效，过期后在电脑上换码。

3  手机
在电视右栏选「手机点歌」，手机扫码后用浏览器打开，无需安装手机应用。
电视二维码旁的提醒码仅用于开启轮唱提醒。服务重启后需重新扫码。

可以试什么
测试曲库含 3 段各 40 秒的合成测试画面、提示音和示例图标，无真实歌曲或歌手照片。
可试搜索、点歌、暂停、切歌、调换顺序和切换音轨。音轨 1 是低提示音，音轨 2 是高提示音。
测试 USB 时，将整个「测试曲库」复制到移动硬盘，接到电脑，再从「曲库管理」→「选择主曲库」切换过去。
拔盘前请先停止服务。已有 OURKTV 曲库可直接选含 OURKTV-Data 或 OURKTV-USB 的目录。
普通视频文件夹需先建立索引，直接放入新视频不会自动添加到列表。

仅在可信家庭局域网使用，不要把端口开放到公网，也不要转发绑定码和二维码。
电脑端首次使用后会生成 library-location.json 和 HomeState。分享时请使用原始压缩包。
"""

def av(*args):
    subprocess.run([ffmpeg,'-hide_banner','-nostdin','-loglevel','error',*args],
                   check=True,creationflags=subprocess.CREATE_NO_WINDOW)

def label(text,x,y,size,color='FFFFFF'):
    return (r"drawtext=fontfile='C\:/Windows/Fonts/msyhbd.ttc':text='"+text+
            f"':fontsize={size}:fontcolor=0x{color}:x={x}:y={y}")

def sample(folder):
    data = folder/'OURKTV-Data'
    (data/'Portraits').mkdir(parents=True)
    with closing(sqlite3.connect(data/'catalog.db')) as db:
        db.executescript("""pragma user_version=1;
            create table artists(id text primary key,name text,category text,avatar text);
            create table songs(id text primary key,artist text,title text,path text unique,lang text,py text,cast_json text);""")
        for num,(name,kind,title,py,bg,accent,hint) in enumerate(cases,1):
            k=str(num)
            icon=f'Portraits/{k}.png'
            movie=f'{k}.mkv'
            av('-f','lavfi','-i',f'color=c=0x{bg}:s=256x256','-vf',
               label('0'+k,'(w-tw)/2','(h-th)/2',108,accent),'-frames:v','1',data/icon)
            layout=','.join([label('OURKTV     /     0'+k+'   OF   03',72,70,25,accent),
                             label(title,72,156,62),label(hint,72,268,29),
                             label('01   低音      /      02   高音',72,378,22,accent),
                             'drawbox=x=72:y=442:w=816:h=8:c=white@0.18:t=fill'])
            graph=(f'[0:v]{layout}[card];color=c=0x{accent}:s=816x8:r=24[bar];'
                   '[card]crop=816:540:72:0[mid];[mid][bar]overlay=x=-816+816*t/40:y=442[progress];'
                   f'[progress]pad=960:540:72:0:color=0x{bg}[v]')
            av('-f','lavfi','-i',f'color=c=0x{bg}:s=960x540:r=24',
               '-f','lavfi','-i','sine=frequency=360:sample_rate=48000',
               '-f','lavfi','-i','sine=frequency=720:sample_rate=48000',
               '-filter_complex',graph,'-map','[v]','-map','1:a','-map','2:a',
               '-af',r"volume='0.28*max(0,1-mod(t,1)/0.22)':eval=frame",
               '-t','40','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p',
               '-g','48','-c:a','aac','-b:a','64k','-metadata:s:a:0','title=Low',
               '-metadata:s:a:1','title=High',folder/movie)
            db.execute('insert into artists values (?,?,?,?)',(k,name,kind,icon))
            db.execute('insert into songs values (?,?,?,?,?,?,?)',
                       (k,k,title,'Media/'+movie,'国语',py,json.dumps([[k,name,kind,True]],ensure_ascii=False)))
            print('Created',title)
        db.commit()
    meta=dict(library_id='ourktv-demo-0111',version=1,count=len(cases),layout='media-root-v1',
              sha256=hashlib.sha256((data/'catalog.db').read_bytes()).hexdigest())
    (data/'ourktv.json').write_text(json.dumps(meta,indent=2),'utf8')

def verify(path):
    pc=path/'电脑端'
    sample_dir=path/'测试曲库'
    cli=[pc/'runtime/python.exe','-I','-B','-X','utf8','-u','server0111.py']
    kwargs=dict(cwd=pc,creationflags=subprocess.CREATE_NO_WINDOW)
    assert not (pc/'HomeState').exists() and not (pc/'library-location.json').exists()
    for mode in ['--select','--info']:
        result=subprocess.check_output([*cli,mode],env=dict(os.environ,OURKTV_SELECTION=str(sample_dir)),**kwargs)
        assert b'LIB 3 3 3' in result,result
    proc=subprocess.Popen([*cli,'--qa'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,**kwargs)
    try:
        line=proc.stdout.readline().decode()
        assert line.startswith('TV 127.0.0.1:'),line[:20]
        _,host,code=line.split()
        def call(msg='',key='',url='/api',lease=''):
            c=http.client.HTTPConnection(host,timeout=8)
            headers={'X-Key':key,'X-Lease':lease,'X-OURKTV':'1','X-Request':uuid.uuid4().hex}
            if lease:headers['Range']='bytes=0-511'
            if msg:c.request('POST',url,msg.encode(),headers)
            else:c.request('GET',url,headers=headers)
            res=c.getresponse()
            body=res.read()
            c.close()
            assert res.status==(206 if lease else 200),(url,res.status)
            return body.decode() if msg else body
        for url in ['/','/app.js','/icon.png','/logo.png','/manifest.webmanifest']:
            assert call(url=url)
        tv=call('bind '+code)
        lease=call('attach '+'a'*32,tv)
        invite=json.loads(call('pairing',tv))['url'].split('#')[1]
        phone=call('scan '+invite)
        songs=json.loads(call('catalog',phone))
        assert len(songs)==3 and songs==json.loads(call('catalog',tv))
        rev=json.loads(call('state',tv))['rev']
        for i,s in enumerate(songs,1):
            k=s[0]
            assert call('img '+k,phone).startswith('data:image/')
            st=json.loads(call('add '+rev+' '+k,phone))
            if i>1:st=json.loads(call('next '+str(st['id']),phone))
            assert st['n']==k
            pid=st['id']
            media=sample_dir/(k+'.mkv')
            assert call(key=tv,url='/media/'+str(pid),lease=lease)==media.read_bytes()[:512]
            av('-i',media,'-map','0:v:0','-map','0:a:0','-map','0:a:1','-f','null','-')
            call(f'report {lease} {i} {pid} 5200 40000 1 1 2 0 1',tv)
            assert json.loads(call('cycle '+str(pid),phone))['chosen']==2
        print('PASS clean launch, web, binding, QR, catalog, images, queue, streams, audio selection + decode')
    finally:
        proc.communicate(b'q\n',timeout=10)

with tempfile.TemporaryDirectory(dir=root) as tmp:
    stage=Path(tmp)/'OURKTV-0.11.1'
    for name in files:
        dest=stage/'电脑端'/name
        dest.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(home/name,dest)
    (stage/'电视端').mkdir()
    shutil.copyfile(apk,stage/'电视端'/apk.name)
    (stage/'先读我.txt').write_text(guide,'utf-8-sig')
    sample(stage/'测试曲库')
    package=Path(tmp)/out.name
    with zipfile.ZipFile(package,'x',zipfile.ZIP_DEFLATED) as z:
        for p in sorted(stage.rglob('*')):
            if p.is_file():z.write(p,p.relative_to(stage.parent))
    with zipfile.ZipFile(package) as z:
        assert z.testzip() is None
        assert not any('/HomeState/' in n or n.endswith(('library-location.json','.p12','.jks','.log')) for n in z.namelist())
        z.extractall(Path(tmp)/'解压验证')
    verify(Path(tmp)/'解压验证'/stage.name)
    package.replace(out)
    print('PASS',out,out.stat().st_size)

