package local.ourktv.usb;
import android.app.*;
import android.content.*;
import android.database.*;
import android.database.sqlite.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.util.*;
import java.security.MessageDigest;
import java.util.concurrent.*;

public final class Tv extends Activity implements Lan.Host {
 final ExecutorService io=Executors.newSingleThreadExecutor();
 ListView list; TextView note,info; LinearLayout menu,dock; FrameLayout stage;
 VideoView video; MediaPlayer mp; Button pick,play;
 final ArrayList<Integer> audio=new ArrayList<>();
 int epoch; String current;
 int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 TextView text(String t,int size){TextView v=new TextView(this);v.setText(t);v.setTextSize(size);v.setTextColor(0xffefffff);v.setPadding(dp(10),dp(6),dp(10),dp(6));return v;}
 Button btn(LinearLayout bar,String name,Runnable f){
  Button b=new Button(this);b.setText(name);b.setTextSize(16);b.setTextColor(Color.WHITE);
  StateListDrawable bg=new StateListDrawable();
  for(int state:new int[]{android.R.attr.state_pressed,android.R.attr.state_focused,0}){
   GradientDrawable g=new GradientDrawable();g.setCornerRadius(dp(12));g.setColor(state==0?0xff234455:0xff00796c);if(state!=0)g.setStroke(dp(2),0xffadfff0);
   bg.addState(state==0?new int[0]:new int[]{state},g);
  }
  b.setBackground(bg);b.setPadding(dp(15),0,dp(15),0);b.setOnClickListener(v->f.run());
  LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-2,dp(48));lp.setMargins(dp(4),dp(4),dp(4),dp(4));bar.addView(b,lp);return b;
 }
 public void onCreate(Bundle state){
  super.onCreate(state);prefs=getPreferences(0);getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  stage=new FrameLayout(this);stage.setBackgroundColor(Color.BLACK);setContentView(stage);
  menu=new LinearLayout(this);menu.setOrientation(1);menu.setPadding(dp(38),dp(22),dp(38),dp(24));
  menu.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{0xff124c51,0xff0b1b32,0xff142744}));
  stage.addView(menu);menu.addView(text("OURKTV    /    电视歌房    ·    选择便携曲库",26));
  LinearLayout actions=new LinearLayout(this);menu.addView(actions);
  pick=btn(actions,"检测 USB",()->discover(""));btn(actions,"读取权限",()->access());btn(actions,"系统目录",()->choose(true));
  note=text("选择含 ourktv.json 的文件夹，按确定进入点歌",16);menu.addView(note);
  list=new ListView(this);list.setSelector(new ColorDrawable(0xff067b77));list.setDividerHeight(dp(3));menu.addView(list,new LinearLayout.LayoutParams(-1,0,1));
  dock=new LinearLayout(this);dock.setOrientation(1);dock.setPadding(dp(24),dp(8),dp(24),dp(22));dock.setBackgroundColor(0xe00b1b32);
  stage.addView(dock,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));dock.setVisibility(8);
  info=text("",16);info.setSingleLine();dock.addView(info);
  LinearLayout row=new LinearLayout(this);dock.addView(row);
  play=btn(row,"暂停",()->toggle());btn(row,"切换音轨",()->cycle());btn(row,"重唱",()->control(1));btn(row,"返回列表",()->leave(""));
  pick.requestFocus();discover("");
  if(getPreferences(0).contains("tree"))btn(actions,"上次授权",()->load(Uri.parse(getPreferences(0).getString("tree",""))));
 }

 final int sdk=Build.VERSION.SDK_INT;
 boolean returning,hasIndex;
 String mediaPerm(){return sdk>=33?"android.permission.READ_MEDIA_VIDEO":"android.permission.READ_EXTERNAL_STORAGE";}
 boolean all(){return sdk>=30&&Environment.isExternalStorageManager();}
 boolean granted(){return checkSelfPermission(mediaPerm())==0;}
 String diag(){return "Android "+Build.VERSION.RELEASE+"  ·  SDK "+sdk+"    "+(all()?"全部文件已授权":sdk>=30?"受限存储":"普通存储")+"    "+(granted()?"已授读取权限":"未授读取权限");}
 void access(){
  if(sdk<30){
   if(granted())discover("已授权，重新检查");else requestPermissions(new String[]{mediaPerm()},12);
   return;
  }
  if(all()){discover("已授权，重新检查");return;}
  if(hasIndex){note.setText("已找到可读索引，直接选择下方曲库即可");return;}
  new AlertDialog.Builder(this).setTitle("可选的系统文件权限")
   .setMessage("仅在已插入测试盘、确认目录正确且系统选目录不可用时考虑。视频权限不能读取 SQLite。所有文件访问允许读写共享存储，范围很大。本应用仅读取指定曲库。可在系统设置撤销。")
   .setNegativeButton("取消",null).setPositiveButton("前往系统设置",(a,i)->{
    Intent intent=new Intent("android.settings.MANAGE_APP_ALL_FILES_ACCESS_PERMISSION",Uri.parse("package:"+getPackageName()));
    try{startActivity(intent);returning=true;}
    catch(RuntimeException e){try{startActivity(new Intent("android.settings.MANAGE_ALL_FILES_ACCESS_PERMISSION"));returning=true;}
    catch(RuntimeException ignored){note.setText("电视未提供特殊权限页面，可试系统目录");}}
   }).show();
 }
 protected void onResume(){super.onResume();stopped=false;if(returning){returning=false;discover(all()?"授权已生效":"未授权，仍可尝试系统目录");}}
 public void onRequestPermissionsResult(int code,String[] p,int[] r){
  super.onRequestPermissionsResult(code,p,r);
  if(r.length==0||r[0]!=0){note.setText(diag()+"\n权限未授予。可选系统目录，或检查电视的应用权限。");return;}
  if(code==13)videos();else discover("已获得读取权限");
 }
 void discover(String hint){
  int t=++epoch;hasIndex=false;note.setText("正在检查 USB…");list.setAdapter(null);
  io.execute(()->{
   LinkedHashMap<File,String> roots=new LinkedHashMap<>();
   ArrayList<String> lines=new ArrayList<>();ArrayList<File> choices=new ArrayList<>();
   if(sdk>=24)try{
    for(android.os.storage.StorageVolume v:getSystemService(android.os.storage.StorageManager.class).getStorageVolumes()){
     if(v.isPrimary()||!v.isRemovable())continue;
     String state=v.getState(),uuid=v.getUuid();
     File root=sdk>=30?v.getDirectory():null;
     if(root==null&&uuid!=null&&uuid.matches("[a-zA-Z0-9_-]+"))root=new File("/storage",uuid);
     if(!Environment.MEDIA_MOUNTED.equals(state)&&!Environment.MEDIA_MOUNTED_READ_ONLY.equals(state)){
      lines.add("外置卷未挂载 · "+state);choices.add(null);continue;
     }
     if(root!=null)roots.put(root,Environment.MEDIA_MOUNTED_READ_ONLY.equals(state)?"只读挂载":"已挂载");
     else{lines.add("已挂载 · 系统未提供路径");choices.add(null);}
    }
   }catch(RuntimeException ignored){lines.add("系统卷信息不可用");choices.add(null);}
   try{
    File[] dirs=new File("/storage").listFiles();
    if(dirs!=null)for(File f:dirs)if(!roots.containsKey(f)&&f.getName().matches("(?i)[0-9a-f]{4}-[0-9a-f]{4}|[0-9a-f-]{32,36}|usb[0-9_-]*|sdcard1|udisk[0-9]*"))roots.put(f,"候选卷");
   }catch(RuntimeException ignored){}
   for(Map.Entry<File,String> e:roots.entrySet()){
    File root=e.getKey();
    try{
     File dir=Usb.inside(root,"OURKTV-USB");String msg=Usb.probe(dir);
     if(!Usb.OK.equals(msg)&&Usb.OK.equals(Usb.probe(root))){dir=root;msg=Usb.OK;}
     lines.add((Usb.OK.equals(msg)?"可用   ":"")+dir.getPath()+"  ·  "+e.getValue()+"  ·  "+msg);
     choices.add(Usb.OK.equals(msg)?dir:null);
    }catch(Exception ex){lines.add("外置卷路径不可用");choices.add(null);}
   }
   runOnUiThread(()->{if(t!=epoch)return;
    int first=-1;for(int i=0;i<choices.size();i++)if(choices.get(i)!=null){first=i;break;}
    hasIndex=first>=0;
    note.setText(diag()+"\n"+hint+(hasIndex?"  请选择下方曲库":roots.isEmpty()?"  未发现可访问卷，请检查挂载后重新检测":"  检查盘根 OURKTV-USB、读取权限或系统目录"));
    list.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_list_item_1,lines));
    list.setOnItemClickListener((a,v,i,id)->{File dir=choices.get(i);
     if(dir!=null)load(Uri.fromFile(dir));else note.setText(diag()+"\n请确认已挂载且有 ourktv.json 和 catalog.db。视频权限不含索引。");});
    if(first>=0){list.requestFocus();list.setSelection(first);}else pick.requestFocus();
   });
  });
 }
 void videos(){
  if(!all()&&!granted()){requestPermissions(new String[]{mediaPerm()},13);return;}
  int t=++epoch;note.setText("仅查找 OURKTV-USB/Media 中系统已收录的视频…");list.setAdapter(null);
  io.execute(()->{
   ArrayList<Uri> items=new ArrayList<>();ArrayList<String> labels=new ArrayList<>();
   try{
    Set<String> vols=new LinkedHashSet<>();
    if(sdk>=29){vols.addAll(android.provider.MediaStore.getExternalVolumeNames(this));vols.remove("external_primary");}
    else vols.add("external");
    for(String vol:vols){
     Uri base=android.provider.MediaStore.Video.Media.getContentUri(vol);
     String sel=sdk>=29?"relative_path=?":"_data LIKE ?";
     String val=sdk>=29?"OURKTV-USB/Media/":"/storage/%/OURKTV-USB/Media/%";
     try(Cursor c=getContentResolver().query(base,new String[]{"_id","_display_name"},sel,new String[]{val},"_display_name ASC")){
      while(c!=null&&items.size()<500&&c.moveToNext()){
       String n=c.getString(1);if(n==null||!n.toLowerCase(Locale.ROOT).endsWith(".mkv"))continue;
       items.add(ContentUris.withAppendedId(base,c.getLong(0)));labels.add(n);
      }
     }
    }
   }catch(RuntimeException ignored){}
   runOnUiThread(()->{if(t!=epoch)return;
    note.setText(diag()+"\n仅视频模式 · 无 SQLite 索引 · "+(items.isEmpty()?"系统未收录或无权读取 USB 视频":"最多显示 500 条"));
    list.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_list_item_1,labels));
    list.setOnItemClickListener((a,v,i,id)->open(items.get(i),labels.get(i)));
    if(!items.isEmpty()){list.requestFocus();list.setSelection(0);}
   });
  });
 }
 boolean direct(Uri u){return "file".equals(u.getScheme());}

 void choose(boolean tree){
  Intent i=new Intent(tree?Intent.ACTION_OPEN_DOCUMENT_TREE:Intent.ACTION_OPEN_DOCUMENT);
  if(!tree)i.addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
  i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
  try{startActivityForResult(i,tree?1:2);}catch(RuntimeException e){discover("系统选择器不可用。");}
 }
 protected void onActivityResult(int code,int result,Intent data){
  super.onActivityResult(code,result,data);if(result!=RESULT_OK||data==null||data.getData()==null)return;
  Uri u=data.getData();if(!"content".equals(u.getScheme()))return;
  if(code==1)load(u);else{++epoch;open(u,"单个视频");}
 }
 Uri child(Uri tree,String id,String name)throws Exception{
  if(name.isEmpty()||name.equals(".")||name.equals("..")||name.contains("\\")||name.contains("/"))throw new IOException("路径无效");
  if(direct(tree))return Uri.fromFile(Usb.inside(new File(id),name));
  Uri uri=DocumentsContract.buildChildDocumentsUriUsingTree(tree,id);String found=null;
  try(Cursor c=getContentResolver().query(uri,new String[]{"document_id","_display_name"},null,null,null)){
   if(c!=null)while(c.moveToNext())if(name.equals(c.getString(1))){if(found!=null)throw new IOException("重名");found=c.getString(0);}
  }
  if(found==null)throw new IOException("找不到 "+name);
  return DocumentsContract.buildDocumentUriUsingTree(tree,found);
 }
 byte[] read(Uri u,int limit)throws Exception{
  try(InputStream in=getContentResolver().openInputStream(u);ByteArrayOutputStream out=new ByteArrayOutputStream()){
   byte[] b=new byte[16384];int n;while((n=in.read(b))!=-1){if(out.size()+n>limit)throw new IOException("索引超限");out.write(b,0,n);}return out.toByteArray();
  }
 }
 String hash(byte[] b)throws Exception{
  StringBuilder s=new StringBuilder();for(byte v:MessageDigest.getInstance("SHA-256").digest(b))s.append(String.format(Locale.ROOT,"%02x",v&255));return s.toString();
 }
 void load(Uri tree){
  int token=++epoch;note.setText("正在读取 USB 目录索引…");list.setAdapter(null);
  io.execute(()->{try{
   String root=direct(tree)?tree.getPath():DocumentsContract.getTreeDocumentId(tree);
   JSONObject m=new JSONObject(new String(read(child(tree,root,"ourktv.json"),8192),"UTF-8"));
   String lib=m.getString("library_id"),sum=m.getString("sha256");int version=m.getInt("version");
   if(!lib.matches("[A-Za-z0-9_-]{1,80}")||version<1||!sum.matches("[0-9a-f]{64}"))throw new IOException("清单格式不符");
   File f=new File(getCacheDir(),"usb-"+sum+".db");
   if(!f.isFile()){
    byte[] bytes=read(child(tree,root,"catalog.db"),8388608);
    if(!sum.equals(hash(bytes)))throw new IOException("目录校验失败");
    File tmp=File.createTempFile("idx","tmp",getCacheDir());
    try(FileOutputStream out=new FileOutputStream(tmp)){out.write(bytes);}
    if(!tmp.renameTo(f))throw new IOException("缓存失败");
   }
   JSONArray songs=new JSONArray();Map<String,String> paths=new HashMap<>(),pics=new HashMap<>();
   try(SQLiteDatabase db=SQLiteDatabase.openDatabase(f.toString(),null,SQLiteDatabase.OPEN_READONLY|SQLiteDatabase.NO_LOCALIZED_COLLATORS)){
    if(db.getVersion()!=1)throw new IOException("不支持的目录版本");
    boolean ext;
    try(Cursor c=db.rawQuery("SELECT * FROM songs LIMIT 0",null)){ext=c.getColumnIndex("py")>=0;}
    try(Cursor c=db.rawQuery("SELECT a.name,s.title,s.path,s.id,a.category,a.id,a.avatar"+(ext?",s.lang,s.py,s.cast_json":"")+" FROM songs s JOIN artists a ON s.artist=a.id ORDER BY s.rowid LIMIT 20001",null)){
     while(c.moveToNext()){
      String k=c.getString(3);
      if(!k.matches("[a-zA-Z0-9_-]{1,100}")||paths.put(k,c.getString(2))!=null)throw new IOException();
      JSONArray cast=ext?new JSONArray(c.getString(9)):new JSONArray().put(new JSONArray().put(c.getString(5)).put(c.getString(0)).put(c.getString(4)));
      songs.put(new JSONArray().put(k).put(c.getString(1)).put(ext?c.getString(7):"").put(ext?c.getString(8):"").put(cast));
     }
    }
    try(Cursor c=db.rawQuery("SELECT id,avatar FROM artists WHERE avatar IS NOT NULL",null)){
     while(c.moveToNext())if(c.getString(1).matches("Portraits/[0-9]+[.](jpg|png|webp)"))pics.put(c.getString(0),c.getString(1));
    }
   }
   if(paths.size()>20000||paths.isEmpty())throw new IOException();
   String json=songs.toString();
   File[] old=getCacheDir().listFiles();if(old!=null)for(File o:old)if(!o.equals(f)&&o.getName().matches("usb-[0-9a-f]{64}\\.db"))o.delete();
   runOnUiThread(()->{if(token!=epoch)return;
    boolean saved=true;if(!direct(tree))try{getContentResolver().takePersistableUriPermission(tree,1);getPreferences(0).edit().putString("tree",tree.toString()).apply();}catch(SecurityException e){saved=false;}
    attach(tree,lib,sum,json,paths,pics);
   });
  }catch(Exception e){fail(token,"无法读取索引，请检查权限、清单和数据库版本，或重新插入 USB。");}});
 }
 void fail(int t,String msg){runOnUiThread(()->{if(t==epoch){note.setText(msg);pick.requestFocus();}});}
 void resolve(Uri tree,String path,String name){
  int t=++epoch;note.setText("定位文件…");io.execute(()->{try{
   if(direct(tree)){
    File target=Usb.inside(new File(tree.getPath()),path);
    if(!target.isFile()||!target.canRead()||!target.getName().toLowerCase(Locale.ROOT).matches(".+\\.(mkv|mp4|webm|avi|mov|m4v)"))throw new IOException();
    runOnUiThread(()->{if(t==epoch)open(Uri.fromFile(target),name);});return;
   }
   String[] parts=path.split("/",-1);if(parts.length>16)throw new IOException();
   String parent=DocumentsContract.getTreeDocumentId(tree);Uri r=null;
   for(String part:parts){r=child(tree,parent,part);parent=DocumentsContract.getDocumentId(r);}
   final Uri dest=r;runOnUiThread(()->{if(t==epoch)open(dest,name);});
  }catch(Exception e){runOnUiThread(()->{if(t==epoch)finishTrack("文件离线，请检查 USB");});}});
 }
 final Runnable fade=()->{if(mp!=null&&video!=null&&video.isPlaying())dock.setVisibility(8);};
 void show(){if(web!=null)return;
  if(dock.getVisibility()!=0){dock.setVisibility(0);play.requestFocus();}
  dock.removeCallbacks(fade);dock.postDelayed(fade,5000);
 }
 void open(Uri u,String title){
  current=title;menu.setVisibility(8);show();info.setText("正在打开…");play.setText("暂停");
  VideoView v=new VideoView(this);video=v;stage.addView(v,0,new FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));v.setFocusable(false);if(panel!=null)panel.fit();
  v.setOnClickListener(x->{if(web!=null)reveal();else show();});
  v.setOnErrorListener((m,a,b)->{if(video==v)finishTrack("播放失败 "+a+" / "+b+"，请检查 USB 或系统解码支持");return true;});
  v.setOnCompletionListener(m->{if(video==v)finishTrack("");});
  v.setOnPreparedListener(m->{if(video!=v)return;mp=m;audio.clear();if(web!=null&&!now.isEmpty()){history.addFirst(now);if(history.size()>200)history.removeLast();store();}
   try{MediaPlayer.TrackInfo[] tracks=m.getTrackInfo();for(int i=0;i<tracks.length;i++)if(tracks[i].getTrackType()==2)audio.add(i);defaultAudio();status();}catch(RuntimeException e){info.setText("系统未提供音轨列表");}
   show();
  });
  try{v.setVideoURI(u);v.start();}catch(RuntimeException e){finishTrack("无法打开文件");}
 }
 void status(){
  int k=audio.indexOf(mp.getSelectedTrack(2));
  info.setText("音轨 "+(k<0?"—":String.valueOf(k+1))+" / "+audio.size()+"     "+current);
 }
 void defaultAudio(){
  if(mp==null||audio.isEmpty())return;
  int index=TrackPair.preferred(0,audio.size(),prefs.getString("scene","sing"))-1;
  try{if(mp.getSelectedTrack(2)!=audio.get(index))mp.selectTrack(audio.get(index));}
  catch(RuntimeException e){info.setText("系统未能选择默认音轨");}
 }
 void cycle(){
  show();if(mp==null)return;
  if(audio.size()<2){info.setText("只有 "+audio.size()+" 条可见音轨，无法切换");return;}
  try{
   MediaPlayer m=mp;int next=audio.get((audio.indexOf(m.getSelectedTrack(2))+1)%audio.size());
   m.selectTrack(next);info.setText("正在切换…");
   dock.postDelayed(()->{if(mp==m)try{if(m.getSelectedTrack(2)==next)status();else info.setText("系统未确认已切换");}catch(RuntimeException e){info.setText("无法确认音轨");}},550);
  }catch(RuntimeException e){info.setText("本机不支持该音轨切换");}
 }
 void toggle(){control(0);}
 void control(int op){
  if(mp==null)return;
  try{if(op==1){video.seekTo(0);video.start();play.setText("暂停");}
   else if(video.isPlaying()){video.pause();play.setText("继续");}else{video.start();play.setText("暂停");}show();}
  catch(RuntimeException e){finishTrack("播放中断");}
 }
 void leave(String msg){
  VideoView v=video;video=null;mp=null;dock.removeCallbacks(fade);dock.setVisibility(8);
  if(v!=null){v.stopPlayback();stage.removeView(v);}
  menu.setVisibility(0);note.setText(msg);if(web==null){if(list.getCount()>0)list.requestFocus();else pick.requestFocus();}
 }

 android.webkit.WebView web;
 Panel panel;
 final Handler ui=new Handler(Looper.getMainLooper());
 final Map<String,String> mediaPaths=new HashMap<>();
 volatile Map<String,String> photos=Collections.emptyMap();
 volatile Uri volume;
 volatile String catalog="[]",revision="";
 String lib="",now="",error="";
 volatile Lan lan;
 long change=System.currentTimeMillis(),playId=change;
 final ArrayList<String> queue=new ArrayList<>();
 final LinkedList<String> history=new LinkedList<>();
 SharedPreferences prefs;
 boolean visible;volatile boolean dead,stopped;
 String join(Collection<String> q){return android.text.TextUtils.join(",",q);}
 void store(){prefs.edit().putString(lib+":q",join(queue)).putString(lib+":h",join(history)).apply();}
 void attach(Uri tree,String id,String rev,String json,Map<String,String> paths,Map<String,String> pics){
  if(!id.equals(prefs.getString("bound","")))prefs.edit().remove("keys").putString("bound",id).apply();volume=tree;lib=id;revision=rev;catalog=json;photos=pics;mediaPaths.clear();mediaPaths.putAll(paths);
  queue.clear();history.clear();change++;playId++;now="";error="";
  for(String x:prefs.getString(lib+":q","").split(","))if(paths.containsKey(x))queue.add(x);
  for(String x:prefs.getString(lib+":h","").split(","))if(paths.containsKey(x))history.add(x);
  if(web==null){
   web=new android.webkit.WebView(this);web.setFocusable(true);web.setFocusableInTouchMode(true);web.setBackgroundColor(0xff071622);
   android.webkit.WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setBlockNetworkLoads(true);
   s.setAllowFileAccess(false);s.setAllowContentAccess(false);
   web.setWebViewClient(new android.webkit.WebViewClient(){
    public boolean shouldOverrideUrlLoading(android.webkit.WebView w,String url){return true;}
   });
   panel=new Panel(stage,web,()->video,line->{
    if(line.equals("exit")){ui.post(()->finishAffinity());return "{}";}
    if(line.equals("change")){ui.post(()->{
     startActivity(new android.content.Intent(this,Home.class).addFlags(android.content.Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("change",true));finish();
    });return "{}";}
    return call(line);
   });
   stage.addView(web);
  }
  panel.now.update("","");
  menu.setVisibility(8);reveal();web.loadUrl("file:///android_asset/home.html?usb=1&rev="+rev);
 }
 void reveal(){visible=true;web.setVisibility(0);web.requestFocus();dock.setVisibility(8);}
 void movie(){if(video!=null){visible=false;web.setVisibility(8);stage.setFocusableInTouchMode(true);stage.requestFocus();}}
 void finishTrack(String msg){
  leave(msg);now="";playId++;change++;error=msg;
  if(web!=null){
   menu.setVisibility(8);
   if(msg.isEmpty()&&!queue.isEmpty())advance();else reveal();
  }
 }
 void advance(){
  if(queue.isEmpty())return;
  now=queue.remove(0);change++;playId++;error="";store();
  resolve(volume,mediaPaths.get(now),now);
 }
 public byte[] file(String path)throws Exception{
  try(InputStream in=getAssets().open(path);ByteArrayOutputStream b=new ByteArrayOutputStream()){
   byte[] buf=new byte[16384];int n;while((n=in.read(buf))>0)b.write(buf,0,n);return b.toByteArray();
  }
 }
 public boolean valid(String key){return prefs.getStringSet("keys",Collections.emptySet()).contains(key);}
 public void grant(String key){
  Set<String> keys=new HashSet<>(prefs.getStringSet("keys",Collections.emptySet()));
  if(keys.size()>=20)keys.remove(keys.iterator().next());keys.add(key);prefs.edit().putStringSet("keys",keys).apply();
 }
 synchronized void stopLan(){if(lan!=null)lan.close();lan=null;}
 synchronized String pair()throws Exception{
  if(dead||stopped)throw new IOException();
  if(lan==null){
   for(java.net.NetworkInterface ni:Collections.list(java.net.NetworkInterface.getNetworkInterfaces())){
    if(!ni.isUp()||ni.isLoopback()||!(ni.getName().startsWith("wlan")||ni.getName().startsWith("eth")))continue;
    for(java.net.InetAddress ip:Collections.list(ni.getInetAddresses()))if(ip instanceof java.net.Inet4Address&&ip.isSiteLocalAddress()){
     lan=new Lan(this,ip,8787);break;
    }
    if(lan!=null)break;
   }
  }
  if(lan==null)throw new IOException();
  return new JSONObject().put("url","http://"+lan.addr+"/").put("pin",lan.issue()).toString();
 }
 public String call(String line)throws Exception{
  if(line.equals("pairing"))return pair();
  if(line.equals("catalog"))return catalog;
  if(line.startsWith("img ")){
   String path=photos.get(line.substring(4));Uri tree=volume;
   if(path==null||!direct(tree))return "-";
   try{
    byte[] b=read(Uri.fromFile(Usb.inside(new File(tree.getPath()),path)),512000);
    return "data:image/"+(b[0]==-1?"jpeg":b[0]==-119?"png":"webp")+";base64,"+android.util.Base64.encodeToString(b,2);
   }catch(Exception ex){return "-";}
  }
  FutureTask<String> task=new FutureTask<>(()->act(line));ui.post(task);
  try{return task.get(4,TimeUnit.SECONDS);}finally{task.cancel(false);}
 }
 String act(String line)throws Exception{
  if(dead||stopped||web==null)return "{}";
  String[] a=line.split(" ");String op=a[0],msg="";
  
  if(op.equals("scene")&&a.length==2&&a[1].matches("listen|sing")){
   prefs.edit().putString("scene",a[1]).apply();defaultAudio();
  }
  if(op.equals("off")){stopLan();prefs.edit().remove("keys").apply();}
  if(op.equals("usb")&&now.isEmpty()){stopLan();prefs.edit().remove("keys").apply();visible=false;web.setVisibility(8);menu.setVisibility(0);discover("");}

  if(op.equals("exit")&&now.isEmpty())finish();
  if(op.equals("resume")&&now.isEmpty()&&!queue.isEmpty()){advance();}
  if(op.equals("add")){
   if(!revision.equals(a[1])||!mediaPaths.containsKey(a[2])||queue.size()>=200)msg="曲库已更新或队列已满";
   else{queue.add(a[2]);change++;store();if(now.isEmpty()){advance();}}
  }
  if(op.matches("clear|up|down|remove")){
   if(!a[1].equals(""+change))msg="队列有变化，请重新操作";
   else{
    if(op.equals("clear"))queue.clear();
    else{
     int i=Integer.parseInt(a[2]);
     if(i<0||i>=queue.size())return "{}";
     if(op.equals("remove"))queue.remove(i);
     else Collections.swap(queue,i,Math.max(0,Math.min(queue.size()-1,i+(op.equals("up")?-1:1))));
    }
    change++;store();
   }
  }
  if(op.matches("pause|cycle|again|next")){
   if(!a[1].equals(""+playId)||now.isEmpty())msg="当前歌曲已变化";
   else if(op.equals("next")){++epoch;finishTrack("");}
   else if(mp==null)msg="正在加载";
   else if(op.equals("cycle")){if(audio.size()<2)msg="没有其他音轨";else cycle();}
   else control(op.equals("again")?1:0);
  }
  JSONObject j=new JSONObject().put("scene",prefs.getString("scene","sing")).put("rev",revision).put("id",playId).put("n",now).put("v",change).put("q",new JSONArray(queue)).put("h",new JSONArray(history)).put("msg",msg).put("error",error);
  if(mp!=null)try{j.put("on",video.isPlaying()).put("pos",video.getCurrentPosition()).put("dur",video.getDuration()).put("tracks",audio.size()).put("track",audio.indexOf(mp.getSelectedTrack(2))+1);}catch(Exception ignored){}
  return j.toString();
 }
 @Override public void onBackPressed(){
  if(panel!=null&&web.getVisibility()==View.VISIBLE)panel.back();
  else if(web==null&&video!=null)leave("");
  else super.onBackPressed();
 }
 // Swallow the entire press that reveals the overlay, including held repeats.
 int revealKey=-1;
 public boolean dispatchKeyEvent(KeyEvent e){
  if(panel!=null&&web!=null&&web.getVisibility()==0){
   int code=e.getKeyCode();
   if(code==4||code==66||code>=19&&code<=23){
    panel.key(e);
    return true;
   }
  }
  
  if(e.getKeyCode()==revealKey){
   if(e.getAction()==KeyEvent.ACTION_UP){revealKey=-1;return true;}
   if(e.getRepeatCount()>0)return true;
   revealKey=-1;
  }
  if(web!=null&&menu.getVisibility()!=0&&e.getAction()==0){
   int k=e.getKeyCode();
   if(k==85||k==222||k==87){if(e.getRepeatCount()==0&&mp!=null){if(k==85)toggle();else if(k==222)cycle();else finishTrack("");}return true;}
   
   
   
  }
  if(web==null&&video!=null&&e.getKeyCode()==4&&e.getAction()==0){leave("");return true;}
  return super.dispatchKeyEvent(e);
 }
 protected void onStop(){stopped=true;stopLan();if(!now.isEmpty()){++epoch;queue.add(0,now);store();now="";change++;playId++;leave("");menu.setVisibility(8);reveal();}super.onStop();}
 protected void onDestroy(){dead=true;++epoch;stopLan();if(video!=null)video.stopPlayback();if(panel!=null)panel.close();if(web!=null)web.destroy();io.shutdownNow();super.onDestroy();}
}
