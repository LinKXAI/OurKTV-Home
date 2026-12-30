package local.ourktv.usb;
import android.app.Activity;
import android.content.*;
import android.os.*;
import android.media.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

public final class Home extends Activity{
 Panel panel;
 final Handler ui=new Handler(Looper.getMainLooper());
 final ExecutorService net=Executors.newSingleThreadExecutor();
 final String instance=UUID.randomUUID().toString().replace("-","");
 FrameLayout root;SurfaceView surface;WebView web;LinearLayout setup;TextView note;EditText addr,pin;Button connect;
 volatile Wire w;
 volatile boolean stopped;
 boolean visible=true,prepared=false,busy=false;
 MediaPlayer player;JSONObject target;
 TrackPair pair;
 ArrayList<Integer> tracks=new ArrayList<>();
 long id=0,seq=0,last,seek=0,attempt,trackAt;
 int state=0,reveal=-1;
 SharedPreferences prefs;
 public void onCreate(Bundle b){
  super.onCreate(b);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  prefs=getPreferences(0);
  root=new FrameLayout(this);root.setBackgroundColor(0xff061220);setContentView(root);
  scroller=new ScrollView(this);scroller.setFillViewport(true);
  setup=new LinearLayout(this);setup.setOrientation(1);setup.setGravity(Gravity.CENTER_VERTICAL);
  scroller.addView(setup);
  int width=getResources().getDisplayMetrics().widthPixels;
  root.addView(scroller,new FrameLayout.LayoutParams(Math.min(width,Math.max(dp(420),width*2/5)),-1,Gravity.CENTER));
  setup.setPadding(dp(22),dp(18),dp(22),dp(18));
  note=new TextView(this);note.setTextSize(17);note.setGravity(Gravity.CENTER);note.setTextColor(0xffb3fff1);
  addr=new EditText(this);addr.setHint("输入电脑的局域网 IPv4 地址");addr.setSingleLine();addr.setInputType(1|0x80000);
  addr.setText(prefs.getString("ip11",prefs.getString("addr","")));
  addr.setOnEditorActionListener((v,action,e)->{manual();return true;});
  discover(!getIntent().getBooleanExtra("change",false));
 }
 ScrollView scroller;boolean signingIn,leaving;
 int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 void head(String text){
  setup.removeAllViews();
  ImageView logo=new ImageView(this);
  try(InputStream in=getAssets().open("logo.png")){logo.setImageBitmap(android.graphics.BitmapFactory.decodeStream(in));}catch(IOException ignored){}
  setup.addView(logo,new LinearLayout.LayoutParams(-1,getResources().getDisplayMetrics().heightPixels/6));
  note.setText(text);setup.addView(note);scroller.scrollTo(0,0);
 }
 Button option(String label,Runnable task){
  Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setTextSize(16);b.setTextColor(0xfff1ffff);
  b.setGravity(Gravity.CENTER_VERTICAL|Gravity.LEFT);b.setPadding(dp(18),dp(9),dp(18),dp(9));
  b.setOnFocusChangeListener((v,f)->{
   android.graphics.drawable.GradientDrawable d=new android.graphics.drawable.GradientDrawable();
   d.setCornerRadius(dp(13));d.setColor(f?0xff225b60:0xff122b42);
   if(f)d.setStroke(dp(2),0xffa4ffeb);v.setBackground(d);
  });
  b.getOnFocusChangeListener().onFocusChange(b,false);
  b.setOnClickListener(v->{if(!signingIn)task.run();});
  LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.setMargins(0,dp(9),0,0);setup.addView(b,lp);return b;
 }
 String saved(){return prefs.getString("pin11","");}
 String keyFor(String hash){return prefs.getString("room."+hash,"");}
 void discover(boolean auto){
  details=false;signingIn=true;head("正在查找家庭服务器…");
  net.execute(()->{
   List<String[]> servers=new ArrayList<>();
   try{servers.addAll(Wire.discover("",false,47840));}catch(Exception ignored){}
   String last=prefs.getString("ip11",prefs.getString("addr",""));
   boolean found=false;
   for(String[] s:servers)if(last.equals(s[0]))found=true;
   if(!last.isEmpty()&&!found)try{servers.add(Wire.probe(last));}catch(Exception ignored){}
   ui.post(()->{
    if(isFinishing()||isDestroyed())return;
    signingIn=false;
    note.setText(servers.isEmpty()?"未发现服务器，请启动 Home 0.11 或手动查找":"选择家庭服务器  ·  OURKTV 0.7.1");
    Button first=null;
    for(String[] s:servers){
     boolean known=!keyFor(s[1]).isEmpty();
     Button b=option((known?"已绑定  ·  ":"家庭电脑  ·  ")+s[0]+"\n核对码  "+s[1].substring(0,16),()->choose(s));
     if(first==null)first=b;
    }
    Button refresh=option("重新查找",()->discover(false));
    setup.addView(addr);
    option("手动查找",this::manual);
    CheckBox simple=new CheckBox(this);
    simple.setText("原生文字菜单（右栏黑屏时勾选）");simple.setTextColor(0xffcffff5);
    simple.setChecked(getSharedPreferences("display",0).getBoolean("simpleMenu",false));
    simple.setOnCheckedChangeListener((v,on)->getSharedPreferences("display",0).edit().putBoolean("simpleMenu",on).apply());
    setup.addView(simple);
    option("USB 独立模式",()->startActivity(new Intent(this,Tv.class)));
    (first==null?refresh:first).requestFocus();
    if(auto)for(String[] s:servers)if(saved().equals(s[1])&&!keyFor(s[1]).isEmpty()){login(s,"");break;}
   });
  });
 }
 void manual(){
  if(signingIn)return;
  String address;
  try{address=Wire.address(addr.getText().toString());}
  catch(Exception e){note.setText("请输入电脑显示的局域网地址");return;}
  signingIn=true;note.setText("正在查找 "+address);
  net.execute(()->{
   try{String[] v=Wire.probe(address);ui.post(()->{if(!isDestroyed()){signingIn=false;choose(v);}});}
   catch(Exception e){ui.post(()->{signingIn=false;note.setText("未找到 Home 0.11，请检查地址和家庭网络");});}
  });
 }
 boolean details;
 void choose(String[] v){
  details=true;head("家庭电脑  "+v[0]+"\n请核对电脑窗口的核对码  "+v[1].substring(0,16));
  boolean known=!keyFor(v[1]).isEmpty();
  if(known)option("连接已绑定的服务器",()->login(v,"")).requestFocus();
  pin=new EditText(this);pin.setHint(known?"需要重新绑定时输入新码":"输入电脑显示的四位绑定码");pin.setInputType(18);pin.setSingleLine(true);
  pin.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(4)});
  setup.addView(pin);
  Runnable bind=()->{
   String code=Wire.clean(pin.getText().toString());
   if(code.matches("[0-9]{4}"))login(v,code);
   else Toast.makeText(this,"请输入四位数字",Toast.LENGTH_SHORT).show();
  };
  pin.setOnEditorActionListener((b,a,e)->{if(!signingIn)bind.run();return true;});
  option(known?"使用新码绑定":"绑定并连接",bind);
  if(known)option("解除绑定",()->forget(v));
  option("返回服务器列表",()->discover(false));
  if(!known)pin.requestFocus();
 }
 void forget(String[] v){
  android.app.AlertDialog dialog=new android.app.AlertDialog.Builder(this)
   .setTitle("解除这台电视的绑定？").setMessage("同时撤销这台服务器的手机授权，保留曲库和队列。")
   .setNegativeButton("取消",null).setPositiveButton("解除绑定",(d,i)->{
    signingIn=true;
    net.execute(()->{
     try{
      Wire c=new Wire(v[0],false);c.pin=v[1];c.key=keyFor(v[1]);
      try{c.lease=c.send("attach "+instance);c.send("detach "+c.lease+" forget");}
      catch(Wire.Reject denied){if(!denied.denied)throw denied;}
      SharedPreferences.Editor ed=prefs.edit().remove("room."+v[1]);
      if(saved().equals(v[1]))ed.remove("pin11").remove("ip11");
      ed.apply();ui.post(()->{if(!isDestroyed())discover(false);});
     }catch(Exception e){ui.post(()->{signingIn=false;note.setText("解除失败，检查连接后重试");});}
    });
   }).create();
  dialog.setOnShowListener(d->dialog.getButton(-2).requestFocus());dialog.show();
 }
 void login(String[] v,String code){
  if(signingIn||web!=null)return;
  signingIn=true;note.setText("正在验证服务器  "+v[0]);
  ((android.view.inputmethod.InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(setup.getWindowToken(),0);
  net.execute(()->{
   try{
    Wire c=new Wire(v[0],false);c.pin=v[1];
    c.key=code.isEmpty()?keyFor(c.pin):c.send("bind "+code);
    if(!c.key.matches("[a-f0-9]{64}"))throw new IOException();
    if(!code.isEmpty())prefs.edit().putString("room."+c.pin,c.key).apply();
    c.lease=c.send("attach "+instance);
    if(!c.lease.matches("[a-f0-9]{64}"))throw new IOException();
    prefs.edit().putString("pin11",c.pin).putString("ip11",v[0]).apply();
    ui.post(()->{if(isDestroyed()||isFinishing())return;w=c;startRoom();});
   }catch(Exception e){
    ui.post(()->{
     if(isDestroyed()||isFinishing())return;
     signingIn=false;choose(v);
     Toast.makeText(this,e instanceof Wire.Reject?"请在电脑换码后输入四位绑定码":"无法验证服务器，请检查网络、核对码和电视时间",Toast.LENGTH_LONG).show();
    });
   }
  });
 }
 void leaveServer(boolean change){
  if(leaving)return;
  leaving=true;stopped=true;drop();ui.removeCallbacks(tick);
  Runnable done=()->{
   if(isDestroyed()||isFinishing())return;
   if(change){startActivity(new Intent(this,Home.class).putExtra("change",true));finish();}
   else finishAffinity();
  };
  ui.postDelayed(done,2300);
  net.execute(()->{
   try{w.send("detach "+w.lease+" leave");}catch(Exception ignored){}
   ui.post(()->{ui.removeCallbacks(done);done.run();});
  });
 }
 void startRoom(){
  scroller.setVisibility(8);
  surface=new SurfaceView(this);root.addView(surface,new FrameLayout.LayoutParams(-1,-1,17));
  surface.getHolder().addCallback(new SurfaceHolder.Callback(){
   public void surfaceCreated(SurfaceHolder h){if(player!=null)player.setDisplay(h);}
   public void surfaceChanged(SurfaceHolder h,int fmt,int x,int y){}
   public void surfaceDestroyed(SurfaceHolder h){if(player!=null)player.setDisplay(null);}
  });
  web=new WebView(this);web.setBackgroundColor(0xff071622);web.setFocusableInTouchMode(true);
  WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);
  settings.setBlockNetworkLoads(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
  web.setWebViewClient(new WebViewClient(){public boolean shouldOverrideUrlLoading(WebView v,String url){return true;}});
  panel=new Panel(root,web,()->surface,cmd->{
   if(cmd.equals("exit")||cmd.equals("change")){ui.post(()->leaveServer(cmd.equals("change")));return "{}";}
   if(cmd.equals("usb")||cmd.equals("resume"))return "";
   return w.send(cmd);
  });
  root.addView(web,new FrameLayout.LayoutParams(-1,-1));screen(true);web.loadUrl("file:///android_asset/home.html");
  last=SystemClock.elapsedRealtime();tick.run();
 }
 void screen(boolean show){
  visible=show;web.requestFocus();
  if(show)web.evaluateJavascript("window.showIssue&&showIssue()",null);
 }
 @Override public void onBackPressed(){
  if(panel!=null)panel.back();else if(details&&!signingIn)discover(false);else Panel.confirmExit(this);
 }
 public boolean dispatchKeyEvent(KeyEvent e){
  if(panel!=null&&web!=null&&web.getVisibility()==0){
   int code=e.getKeyCode();
   if(code==4||code==66||code>=19&&code<=23){
    panel.key(e);
    return true;
   }
  }
  
  int k=e.getKeyCode();
  if(web!=null&&e.getAction()==0){
   if(k==85||k==222||k==87){
    String c=(k==85?"pause":k==222?"cycle":"next")+" "+id;
    if(e.getRepeatCount()==0)net.execute(()->{try{w.send(c);}catch(Exception ignored){}});
    return true;
   }
  }
  return super.dispatchKeyEvent(e);
 }
 void drop(){
  ++attempt;prepared=false;tracks.clear();state=0;
  if(pair!=null){pair.close();pair=null;}
  MediaPlayer old=player;player=null;if(old!=null)old.release();
 }
 void fail(){
  if(pair!=null){pair.close();pair=null;}
  state=3;prepared=false;screen(true);Toast.makeText(this,"未能播放，检查网络和解码支持后按重唱",Toast.LENGTH_SHORT).show();
 }
 static class Source extends MediaDataSource{
  final Wire.Reader reader;
  Source(Wire w,long id)throws IOException{reader=new Wire.Reader(w,id);}
  Source(Wire.Reader shared){reader=shared;}
  public long getSize(){return reader.total;}
  public int readAt(long at,byte[] b,int o,int n)throws IOException{return reader.read(at,b,o,n);}
  public void close(){}
 }
 void open(long k){
  drop();long gen=attempt;
  net.execute(()->{try{
   Source data=new Source(w,k);
   ui.post(()->{if(gen!=attempt||stopped)return;
    MediaPlayer m=player=new MediaPlayer();
    m.setOnErrorListener((p,a,b)->{if(m==player)fail();return true;});
    m.setOnCompletionListener(p->{if(m==player&&prepared){state=2;if(pair!=null)pair.pause();}});
    m.setOnVideoSizeChangedListener((p,x,y)->{
     if(m!=player||x<=0||y<=0)return;
     panel.vx=x;panel.vy=y;panel.fit();
    });
    m.setOnPreparedListener(p->{if(m!=player)return;
     prepared=true;state=1;
     try{
      MediaPlayer.TrackInfo[] list=m.getTrackInfo();
      for(int i=0;i<list.length;i++)if(list[i].getTrackType()==2)tracks.add(i);
      if(!tracks.isEmpty()){
       int initial=TrackPair.preferred(target.optInt("chosen"),tracks.size(),target.optString("scene","sing"));
       // Choose before starting so the opening notes already use the desired track.
       if(m.getSelectedTrack(2)!=tracks.get(initial-1))m.selectTrack(tracks.get(initial-1));
       trackAt=SystemClock.elapsedRealtime();
       if(tracks.size()==2){
       pair=new TrackPair(m,initial,tracks.get(2-initial));
       pair.prepare(new Source(data.reader));
       }
      }
     }catch(Exception ignored){}
     int pos=target.optInt("pos");
     if(pos>0)m.seekTo(pos);
     apply();
    });
    try{m.setDisplay(surface.getHolder());m.setDataSource(data);m.prepareAsync();}catch(Exception e){fail();}
   });
  }catch(Exception e){ui.post(()->{if(gen==attempt&&!stopped)fail();});}});
 }
 void apply(){
  if(stopped||target==null||state==2)return;
  if(target.optLong("seek")!=seek){
   seek=target.optLong("seek");
   if(state==3){open(id);return;}
   if(prepared){player.seekTo(0);if(pair!=null)pair.restart();}
  }
  if(!prepared)return;
  try{
   int t=TrackPair.preferred(target.optInt("chosen"),tracks.size(),target.optString("scene","sing"));
   boolean run=target.optBoolean("run");
   if(run){if(!player.isPlaying())player.start();}
   else if(player.isPlaying())player.pause();
   if(pair!=null&&(!pair.sync(t,run)||
       (SystemClock.elapsedRealtime()-trackAt>1400&&player.getSelectedTrack(2)!=tracks.get(pair.original-1)))){
    pair.close();pair=null;
    Toast.makeText(this,"双轨预备不可用，已回到系统切轨",Toast.LENGTH_SHORT).show();
   }
   if(pair==null&&t>0&&t<=tracks.size()&&SystemClock.elapsedRealtime()-trackAt>900&&player.getSelectedTrack(2)!=tracks.get(t-1)){
    trackAt=SystemClock.elapsedRealtime();player.selectTrack(tracks.get(t-1));
   }
  }catch(Exception e){fail();}
 }
 void accept(JSONObject j){
  busy=false;if(stopped)return;
  if(j==null){
   if(SystemClock.elapsedRealtime()-last>12000){
    if(prepared&&player.isPlaying())player.pause();
    if(pair!=null)pair.pause();
    if(visible){visible=false;Toast.makeText(this,"连接中断，等待电脑恢复",Toast.LENGTH_SHORT).show();}
   }
   return;
  }
  visible=true;last=SystemClock.elapsedRealtime();target=j;
  long k=j.optLong("id");
  if(j.optString("n").isEmpty()){if(id!=0){drop();id=0;}return;}
  if(k!=id){
   id=k;seek=j.optLong("seek");open(k);
  }else apply();
 }
 final Runnable tick=new Runnable(){
  public void run(){
   if(isDestroyed()||leaving)return;
   ui.postDelayed(this,500);
   if(stopped||busy||w==null)return;
   int pos=0,dur=0,t=0,on=0;
   if(prepared&&state==1)try{
    pos=player.getCurrentPosition();dur=player.getDuration();on=player.isPlaying()?1:0;t=pair!=null?pair.audible():tracks.indexOf(player.getSelectedTrack(2))+1;
   }catch(Exception ignored){}
   String args=" "+(++seq)+" "+id+" "+pos+" "+dur+" "+on+" "+t+" "+tracks.size()+" "+seek+" "+state;
   busy=true;
   net.execute(()->{
    try{
     JSONObject j=new JSONObject(w.send("report "+w.lease+args));
     ui.post(()->accept(j));
    }catch(Exception ex){
     try{if("Rejected".equals(ex.getMessage()))w.lease=w.send("attach "+instance);}catch(Exception ignored){}
     ui.post(()->accept(null));
    }
   });
  }
 };
 protected void onResume(){super.onResume();stopped=false;}
 protected void onStop(){stopped=true;if(web!=null){drop();id=0;}super.onStop();}
 protected void onDestroy(){stopped=true;ui.removeCallbacksAndMessages(null);drop();net.shutdownNow();if(panel!=null)panel.close();if(web!=null)web.destroy();super.onDestroy();}
}



