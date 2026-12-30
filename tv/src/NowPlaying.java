package local.ourktv.usb;

import android.content.Context;
import android.graphics.*;
import android.text.TextPaint;
import android.text.TextUtils;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;

/** The current song belongs to the video area, independent of the menu WebView. */
final class NowPlaying extends View {
 private final TextPaint title=new TextPaint(Paint.ANTI_ALIAS_FLAG);
 private final TextPaint artist=new TextPaint(Paint.ANTI_ALIAS_FLAG);
 private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
 private String song="",singer="";
 private float width,artistX;
 private final Bounds bounds=new Bounds();
 private BitmapShader portrait;
 private int generation;

 NowPlaying(Context context){
  super(context);
  setVisibility(GONE);
  title.setTextSize(26);title.setFakeBoldText(true);title.setColor(Color.WHITE);
  artist.setTextSize(23);artist.setColor(0xffc4e4df);
 }
 static final class Bounds {
  float unit,offset;
  int width,height,top;
  boolean set(int w,int h,float fraction){
   unit=Math.min(w/1920f,h/1080f);
   width=Math.round(980*unit);
   height=Math.round(74*unit);
   top=Math.round(37*unit);
   offset=-240*unit*fraction;
   return width>0&&height>0;
  }
 }
 void place(int w,int h,float fraction){
  float old=bounds.unit;
  if(!bounds.set(w,h,fraction))return;
  if(old!=bounds.unit){
   FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(bounds.width,bounds.height,
     Gravity.TOP|Gravity.CENTER_HORIZONTAL);
   lp.topMargin=bounds.top;
   setLayoutParams(lp);
  }
  setTranslationX(bounds.offset);
 }
 int update(String name,String performers){
  generation++;
  portrait=null;
  animate().cancel();
  if(name.isEmpty()&&performers.isEmpty()){
   setVisibility(GONE);
   return generation;
  }
  song=TextUtils.ellipsize(name,title,440,TextUtils.TruncateAt.END).toString();
  singer=TextUtils.ellipsize(performers,artist,410,TextUtils.TruncateAt.END).toString();
  artistX=80+title.measureText(song)+(singer.isEmpty()?0:18);
  width=artistX+artist.measureText(singer)+26;
  setContentDescription(name+"  "+performers);
  setVisibility(VISIBLE);invalidate();
  setAlpha(.7f);animate().alpha(1).setDuration(150).start();
  return generation;
 }
 static Bitmap decode(String uri){
  if(uri==null||uri.length()>700000||!uri.startsWith("data:image/"))return null;
  int pos=uri.indexOf(";base64,");
  if(pos<0)return null;
  byte[] bytes=Base64.decode(uri.substring(pos+8),Base64.DEFAULT);
  BitmapFactory.Options opts=new BitmapFactory.Options();
  opts.inJustDecodeBounds=true;
  BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
  int max=Math.max(opts.outWidth,opts.outHeight);
  if(opts.outWidth<=0||opts.outHeight<=0||max>16384)return null;
  opts.inJustDecodeBounds=false;
  for(opts.inSampleSize=1;max/opts.inSampleSize>256;opts.inSampleSize*=2){}
  return BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
 }
 void applyPortrait(int version,Bitmap bitmap){
  if(version!=generation||bitmap==null)return;
  float size=48f/Math.min(bitmap.getWidth(),bitmap.getHeight());
  Matrix matrix=new Matrix();matrix.setScale(size,size);
  matrix.postTranslate(36-size*bitmap.getWidth()/2,37-size*bitmap.getHeight()/2);
  portrait=new BitmapShader(bitmap,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
  portrait.setLocalMatrix(matrix);invalidate();
 }
 @Override protected void onDraw(Canvas c){
  // On first login the window may not have completed its initial layout yet.
  if(getWidth()!=bounds.width||getHeight()!=bounds.height||bounds.unit<=0)return;
  float unit=bounds.unit;
  c.save();
  c.translate((getWidth()-width*unit)*.5f,0);
  c.scale(unit,unit);
  paint.setColor(0xde04101d);
  c.drawRoundRect(1,2,width-1,72,35,35,paint);
  paint.setColor(0xff1c444e);
  paint.setShader(portrait);c.drawCircle(36,37,24,paint);paint.setShader(null);
  if(portrait==null){
   paint.setColor(0xffacfff0);paint.setStyle(Paint.Style.STROKE);
   paint.setStrokeWidth(2.5f);paint.setStrokeCap(Paint.Cap.ROUND);
   c.drawCircle(36,31,6,paint);c.drawArc(24,41,48,61,180,180,false,paint);
   paint.setStyle(Paint.Style.FILL);
  }
  c.drawText(song,80,37-(title.ascent()+title.descent())/2,title);
  c.drawText(singer,artistX,37-(artist.ascent()+artist.descent())/2,artist);
  c.restore();
 }
}
