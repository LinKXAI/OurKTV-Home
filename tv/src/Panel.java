package local.ourktv.usb;
import android.view.*;
import android.widget.*;
import android.webkit.*;
import android.animation.*;
import android.app.Activity;
import android.view.animation.PathInterpolator;
import java.util.concurrent.*;
import org.json.JSONObject;

final class Panel {
 interface Api {String call(String cmd)throws Exception;}
 interface Video {View get();}
 final FrameLayout root;
 final Activity host;
 final Runnable unregisterBack;
 final WebView web;
 final Api api;
 final Video video;
 final ExecutorService lane=Executors.newSingleThreadExecutor();
 final ExecutorService photos=Executors.newSingleThreadExecutor();
 boolean open,closed;
 final SimpleMenu simple;
 final NowPlaying now;
 boolean useSimple;
 float fraction;
 int menuWidth;
 int pendingOpen;
 int vx,vy;
 ValueAnimator anim;
 Panel(FrameLayout r,WebView w,Video v,Api a){
  root=r;web=w;video=v;api=a;
  host=(Activity)r.getContext();
  unregisterBack=android.os.Build.VERSION.SDK_INT>=33?SystemBack.install(host,host::onBackPressed):null;
  web.setBackgroundColor(0);web.setOverScrollMode(View.OVER_SCROLL_NEVER);
  web.setHorizontalScrollBarEnabled(false);web.setVerticalScrollBarEnabled(false);
  web.getSettings().setTextZoom(100);
  simple=new SimpleMenu(root.getContext());
  now=new NowPlaying(root.getContext());
  simple.setVisibility(View.GONE);
  useSimple=prefs().getBoolean("simpleMenu",false);
  web.addJavascriptInterface(this,"Room");
  root.addOnLayoutChangeListener((b,l,t,x,y,ol,ot,ox,oy)->{if(x!=ox||y!=oy){if(open||anim!=null)layoutMenu();fit();}});
 }
 private static final class SystemBack {
  static Runnable install(Activity a,Runnable action){
   android.window.OnBackInvokedCallback callback=action::run;
   android.window.OnBackInvokedDispatcher dispatcher=a.getOnBackInvokedDispatcher();
   dispatcher.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,callback);
   return ()->dispatcher.unregisterOnBackInvokedCallback(callback);
  }
 }
 android.content.SharedPreferences prefs(){
  return root.getContext().getSharedPreferences("display",0);
 }
 void layoutMenu(){
  menuWidth=Math.max(1,Math.round(Math.min(root.getWidth()/4f,root.getHeight()*4f/9)));
  web.setBackgroundColor(0xff0b2034);
  web.setLayoutParams(new FrameLayout.LayoutParams(menuWidth,-1,Gravity.RIGHT));
  web.scrollTo(0,0);
  if(simple.getParent()==null)root.addView(simple,new FrameLayout.LayoutParams(menuWidth,-1,Gravity.RIGHT));
  else simple.setLayoutParams(new FrameLayout.LayoutParams(menuWidth,-1,Gravity.RIGHT));
  simple.setVisibility(useSimple?View.VISIBLE:View.GONE);
  if(useSimple)simple.bringToFront();
  slide();
  web.postInvalidateOnAnimation();
 }
 void slide(){
  float dx=menuWidth*(1-fraction);
  web.setTranslationX(dx);simple.setTranslationX(dx);
  float alpha=Math.min(1f,fraction*1.18f);
  simple.setAlpha(alpha);web.setAlpha(useSimple?0f:alpha);
 }
 void restoreFull(){
  simple.setVisibility(View.GONE);
  web.setBackgroundColor(0);
  // The title is independent. Restore the transparent page for status messages.
  web.evaluateJavascript("window.panelClosed&&panelClosed()",result->{
   if(closed||open||anim!=null)return;
   web.setLayoutParams(new FrameLayout.LayoutParams(-1,-1));
   web.setTranslationX(0);web.setAlpha(1f);
  });
 }
 void fit(){
  int w=root.getWidth(),h=root.getHeight();
  if(w<=0||h<=0)return;
  if(now.getParent()!=null)now.place(w,h,fraction);
  View v=video.get();if(v==null)return;
  float unit=Math.min(w/1920f,h/1080f);
  float W=w+(1376*unit-w)*fraction,H=h+(774*unit-h)*fraction;
  float center=w*.5f-240*unit*fraction;
  if(vx>0&&vy>0){float scale=Math.min(W/vx,H/vy);W=vx*scale;H=vy*scale;}
  FrameLayout.LayoutParams old=(FrameLayout.LayoutParams)v.getLayoutParams();
  if(old!=null&&old.width==Math.round(W)&&old.height==Math.round(H)&&old.leftMargin==Math.round(center-w*.5f))return;
  FrameLayout.LayoutParams p=new FrameLayout.LayoutParams(Math.round(W),Math.round(H),Gravity.CENTER);
  p.leftMargin=Math.round(center-w*.5f);
  v.setLayoutParams(p);
 }
 void show(boolean b){
  if(open==b)return;open=b;
  if(anim!=null){anim.removeAllListeners();anim.cancel();}
  if(b)layoutMenu();
  anim=ValueAnimator.ofFloat(fraction,b?1:0);
  anim.setInterpolator(b?new PathInterpolator(.18f,.78f,.22f,1):new PathInterpolator(.4f,0,.22f,1));
  anim.setDuration(Math.round((b?280:220)*Math.abs((b?1:0)-fraction)));
  anim.addUpdateListener(a->{fraction=(float)a.getAnimatedValue();slide();fit();});
  anim.addListener(new AnimatorListenerAdapter(){
   public void onAnimationEnd(Animator a){
    if(a!=anim||closed)return;
    anim=null;
    if(!open)restoreFull();
   }
  });
  anim.start();
 }
 final Runnable switchMenu=this::toggleMenu;
 void toggleMenu(){
  if(!open||closed||!root.hasWindowFocus())return;
  useSimple=!useSimple;
  prefs().edit().putBoolean("simpleMenu",useSimple).apply();
  layoutMenu();
  web.evaluateJavascript("window.publishMenu&&publishMenu(true)",null);
  Toast.makeText(root.getContext(),useSimple?"已切换到原生文字菜单":"已切换到图文菜单",Toast.LENGTH_SHORT).show();
 }
 void key(KeyEvent event){
  int k=event.getKeyCode(),repeat=event.getRepeatCount();
  if(event.getAction()!=KeyEvent.ACTION_DOWN){root.removeCallbacks(switchMenu);return;}
  if(repeat>0&&(k==4||k==23||k==66))return;
  root.removeCallbacks(switchMenu);
  if(k==KeyEvent.KEYCODE_BACK){back();return;}
  boolean opening=!open&&(k==23||k==66);
  if(opening){root.postDelayed(switchMenu,1200);pendingOpen++;}
  web.evaluateJavascript("window.tvKey&&tvKey("+k+")",opening?result->pendingOpen--:null);
 }
 static void confirmExit(Activity a){
  if(!a.hasWindowFocus()||a.isFinishing()||a.isDestroyed())return;
  android.app.AlertDialog dialog=new android.app.AlertDialog.Builder(a)
    .setTitle("要退出 OURKTV 吗？").setMessage("退出后将返回电视主页。")
    .setNegativeButton("继续播放",null)
    .setPositiveButton("退出应用",(d,i)->a.finishAffinity())
    .create();
  dialog.setOnShowListener(d->{
   Button stay=dialog.getButton(android.app.AlertDialog.BUTTON_NEGATIVE);
   stay.setFocusableInTouchMode(true);stay.requestFocus();
  });
  dialog.show();
 }
 void back(){
  root.removeCallbacks(switchMenu);
  if(closed||host.isFinishing())return;
  // A quick OK / Back can arrive before the WebView tells us it opened.
  if(!open&&pendingOpen==0){confirmExit(host);return;}
  web.evaluateJavascript("window.tvKey&&tvKey(4)",null);
 }
 @JavascriptInterface public void quit(){
  root.post(()->{if(!closed&&!host.isFinishing())confirmExit(host);});
 }
 @JavascriptInterface public void nowPlaying(String name,String artist,String photoId){
  if(name==null||artist==null)return;
  root.post(()->{
   if(closed)return;
   if(now.getParent()==null)root.addView(now,new FrameLayout.LayoutParams(1,1));
   now.place(root.getWidth(),root.getHeight(),fraction);
   int version=now.update(name,artist);
   if(photoId==null||!photoId.matches("[a-zA-Z0-9_-]{1,100}"))return;
   photos.execute(()->{
    try{
     android.graphics.Bitmap bitmap=NowPlaying.decode(api.call("img "+photoId));
     if(bitmap!=null)root.post(()->{if(!closed)now.applyPortrait(version,bitmap);});
    }catch(Exception ignored){} // The singer glyph stays visible when a photo is unavailable.
   });
  });
 }
 @JavascriptInterface public boolean ambientOn(){return prefs().getBoolean("ambient",true);}
 @JavascriptInterface public void ambient(boolean on){
  prefs().edit().putBoolean("ambient",on).apply();
 }
 @JavascriptInterface public void tile(int slot,String src){
  if(slot<0||slot>=3||src==null||src.length()>700000)return;
  root.post(()->{
   if(closed)return;
   photos.execute(()->{
    try{
     android.graphics.Bitmap bitmap=NowPlaying.decode(src);
     if(bitmap!=null)root.post(()->{if(!closed)simple.photo(slot,bitmap);});
    }catch(Exception ignored){}
   });
  });
 }
 @JavascriptInterface public void menu(String json){
  if(json==null||json.length()>65536)return;
  root.post(()->{if(!closed)simple.update(json);});
 }
 @JavascriptInterface public void panel(boolean b){root.post(()->{if(!closed)show(b);});}
 @JavascriptInterface public void request(int i,String cmd){
  if(cmd==null||!cmd.matches("(state|catalog|img|add|up|down|remove|clear|pause|cycle|next|again|pairing|off|resume|exit|usb|change|scene|search)( [a-zA-Z0-9_-]+)*"))return;
  try{(cmd.startsWith("img ")?photos:lane).execute(()->{
   String value="";
   try{value=api.call(cmd);}catch(Exception ignored){}
   String js="window.receive&&receive("+i+","+JSONObject.quote(value).replace("\u2028","\\u2028").replace("\u2029","\\u2029")+")";
   root.post(()->{if(!closed)web.evaluateJavascript(js,null);});
  });}catch(RejectedExecutionException ignored){}
 }
 void close(){closed=true;if(unregisterBack!=null)unregisterBack.run();root.removeCallbacks(switchMenu);if(anim!=null)anim.cancel();lane.shutdownNow();photos.shutdownNow();}
}
