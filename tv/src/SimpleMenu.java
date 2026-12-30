package local.ourktv.usb;

import android.content.Context;
import android.animation.ValueAnimator;
import android.graphics.*;
import android.os.Build;
import android.os.SystemClock;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.View;
import android.view.animation.DecelerateInterpolator;
import org.json.*;

// A plain Android renderer for TVs whose WebView cannot composite the sidebar.
// The page still owns navigation, selection, commands and pairing.
final class SimpleMenu extends View {
 final TextPaint paint=new TextPaint(Paint.ANTI_ALIAS_FLAG);
 final RectF focusBox=new RectF(),startBox=new RectF(),targetBox=new RectF();
 final ValueAnimator move=ValueAnimator.ofFloat(0f,1f);
 final ValueAnimator page=ValueAnimator.ofFloat(0f,1f);
 float slideOffset,focusScale=1f;
 int direction=1;
 JSONObject model=new JSONObject();
 SimpleMenu(Context c){
  super(c);setBackgroundColor(0xff0b2034);
  setBackground(new android.graphics.drawable.GradientDrawable(
    android.graphics.drawable.GradientDrawable.Orientation.TL_BR,
    new int[]{0xff164755,0xff1c2b50,0xff2d2146}));
  page.setDuration(220);page.setInterpolator(new DecelerateInterpolator(1.4f));
  page.addUpdateListener(a->{slideOffset=direction*66*(1-a.getAnimatedFraction());invalidate();});
  move.setDuration(155);move.setInterpolator(new DecelerateInterpolator(1.7f));
  move.addUpdateListener(a->{
   float t=a.getAnimatedFraction(),s=1-t;
   focusScale=1+.04f*t;
   focusBox.set(startBox.left*s+targetBox.left*t,startBox.top*s+targetBox.top*t,
    startBox.right*s+targetBox.right*t,startBox.bottom*s+targetBox.bottom*t);
   invalidate();
  });
 }
 int rowTop(){
  return 144+(model.optString("qr").length()>0?350:0)+(model.optString("desc").isEmpty()?0:58);
 }
 float rowStep(int count){return Math.min(104,(985-rowTop())/(float)count);}
 RectF selection(){
  JSONArray rows=model.optJSONArray("rows");
  if(rows!=null&&rows.length()>0){
   float step=rowStep(rows.length());
   for(int i=0;i<rows.length();i++){
    JSONArray row=rows.optJSONArray(i);if(row==null||row.length()==0)continue;
    float width=440f/row.length(),y=rowTop()+step*i;
    for(int j=0;j<row.length();j++){
     JSONObject item=row.optJSONObject(j);
     if(item!=null&&item.optBoolean("active"))
      return new RectF(22+j*width,y-2,18+(j+1)*width,y+step-6);
    }
   }
  }
  return new RectF();
 }
 void update(String text){
  int previous=model.optInt("depth");
  try{model=new JSONObject(text);}catch(JSONException ignored){return;}
  int depth=model.optInt("depth");
  boolean changed=depth!=previous;
  if(changed&&isShown()){
   direction=depth>previous?1:-1;page.cancel();page.start();
  }
  RectF next=selection();
  if(changed||!targetBox.equals(next)){
   move.cancel();startBox.set(focusBox);targetBox.set(next);
   if(!isShown()||startBox.isEmpty()||next.isEmpty()||changed){focusBox.set(next);focusScale=1.04f;}
   else move.start();
  }
  invalidate();
 }
 protected void onVisibilityChanged(View v,int visibility){
  super.onVisibilityChanged(v,visibility);
  if(visibility!=VISIBLE&&page!=null&&page.isStarted())page.end();
  if(visibility!=VISIBLE&&move!=null&&move.isStarted())move.end();
 }
 // Keep only the current and fading photos. Reuse their shaders on every frame.
 static final class Face {
  final int width,height;
  final BitmapShader shader;
  Face(Bitmap bitmap){
   width=bitmap.getWidth();height=bitmap.getHeight();
   shader=new BitmapShader(bitmap,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
  }
 }
 final Face[] present=new Face[3],past=new Face[3];
 final long[] since=new long[3];
 final Paint scene=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
 final Matrix shaderMatrix=new Matrix();
 final Shader[] glows={
  new RadialGradient(0,0,520,0x9de6584a,0x00e6584a,Shader.TileMode.CLAMP),
  new RadialGradient(0,0,535,0x9913bb86,0x0013bb86,Shader.TileMode.CLAMP),
  new RadialGradient(0,0,510,0x999344fa,0x009344fa,Shader.TileMode.CLAMP)
 };
 final RectF itemRect=new RectF();
 void photo(int slot,Bitmap bitmap){
  past[slot]=model.optBoolean("ambient")&&isShown()?present[slot]:null;
  present[slot]=new Face(bitmap);since[slot]=SystemClock.uptimeMillis();invalidate();
 }
 void lights(Canvas c){
  if(!model.optBoolean("ambient")||!isShown()||getWindowVisibility()!=VISIBLE||
    (Build.VERSION.SDK_INT>=26&&!ValueAnimator.areAnimatorsEnabled()))return;
  double time=SystemClock.uptimeMillis()%20000*Math.PI/10000;
  for(int i=0;i<3;i++){
   float x=240+230*(float)Math.sin(time+i*2.1);
   float y=170+365*i+160*(float)Math.cos(time+i*1.7);
   shaderMatrix.setTranslate(x,y);glows[i].setLocalMatrix(shaderMatrix);
   scene.setShader(glows[i]);c.drawRect(0,0,480,1080,scene);
  }
  scene.setShader(null);if(!model.optBoolean("playing"))postInvalidateDelayed(90);
 }
 void layer(Canvas c,Face image,float alpha){
  float z=Math.max(itemRect.width()/image.width,itemRect.height()/image.height);
  BitmapShader face=image.shader;
  shaderMatrix.setScale(z,z);
  shaderMatrix.postTranslate(itemRect.centerX()-image.width*z/2,itemRect.centerY()-image.height*z/2);
  face.setLocalMatrix(shaderMatrix);scene.setShader(face);scene.setAlpha(Math.round(alpha*255));
  c.drawRoundRect(itemRect,14,14,scene);scene.setShader(null);scene.setAlpha(255);
 }
 void tile(Canvas c,int slot,float left,float top,float right,float bottom){
  itemRect.set(left,top,right,bottom);
  float amount=Math.min(1f,(SystemClock.uptimeMillis()-since[slot])/670f);
  if(past[slot]!=null&&amount<1&&model.optBoolean("ambient")){
   layer(c,past[slot],1);layer(c,present[slot],amount);postInvalidateDelayed(40);
  }else{past[slot]=null;layer(c,present[slot],1);}
  paint.setColor(0x92031427);c.drawRoundRect(itemRect,14,14,paint);
 }

 void bars(Canvas c){
  if(!model.optBoolean("playing")||model.optString("qr").length()!=0)return;
  boolean animate=isShown()&&getWindowVisibility()==VISIBLE&&(Build.VERSION.SDK_INT<26||ValueAnimator.areAnimatorsEnabled());
  double phase=animate?(SystemClock.uptimeMillis()%1200)*Math.PI/600:0;
  paint.setColor(0xff83edcf);
  for(int i=0;i<5;i++){
   float x=397+12*i,h=18+10*(float)Math.sin(phase*(1+i%2)+i*1.6);
   c.drawRoundRect(x,55-h,x+6,55,3,3,paint);
  }
  if(animate)postInvalidateDelayed(66);
 }
 void label(Canvas c,String value,float x,float y,float width,float size,int color,boolean bold){
  paint.setTextSize(size);paint.setColor(color);paint.setFakeBoldText(bold);
  String s=TextUtils.ellipsize(value,paint,Math.max(1,width),TextUtils.TruncateAt.END).toString();
  c.drawText(s,x,y,paint);
 }
 protected void onDraw(Canvas c){
  super.onDraw(c);
  float scale=Math.min(getWidth()/480f,getHeight()/1080f);
  c.save();c.translate(0,(getHeight()-1080*scale)/2);c.scale(scale,scale);
  lights(c);c.translate(slideOffset,0);
  label(c,"OURKTV     /     HOME",24,54,432,21,0xff83edcf,true);
  bars(c);
  label(c,model.optString("title","正在加载点歌栏…"),24,113,432,34,Color.WHITE,true);
  JSONArray rows=model.optJSONArray("rows");
  int y=144;
  String qr=model.optString("qr");
  if(qr.length()==625||qr.length()==841){
   int count=qr.length()==841?29:25,unit=count==29?9:10,left=240-count*unit/2;
   paint.setColor(Color.WHITE);c.drawRect(71,y,409,y+337,paint);
   paint.setColor(Color.BLACK);paint.setAntiAlias(false);
   for(int i=0;i<qr.length();i++)if(qr.charAt(i)=='1'){
    int x=left+i%count*unit,t=y+4*unit+2+i/count*unit;c.drawRect(x,t,x+unit,t+unit,paint);
   }
   paint.setAntiAlias(true);y+=350;
  }
  String desc=model.optString("desc");
  if(!desc.isEmpty()){label(c,desc,24,y+30,432,21,0xffbdeee7,false);y+=58;}
  if(rows!=null&&rows.length()>0){
   float step=rowStep(rows.length());
   for(int i=0;i<rows.length();i++){
    JSONArray row=rows.optJSONArray(i);if(row==null||row.length()==0)continue;
    float width=440f/row.length(),top=y+step*i;
    for(int j=0;j<row.length();j++){
     JSONObject item=row.optJSONObject(j);if(item==null)continue;
     float x=20+width*j,mid=top+(step-8)/2;
     boolean selected=item.optBoolean("active");
     if(selected){
      c.save();c.scale(focusScale,focusScale,x+width/2,mid);
     }
     paint.setColor(selected?0xff236368:0x732f526e);
     c.drawRoundRect(x+4,top,x+width-4,top+step-8,14,14,paint);
     boolean portrait=model.optInt("depth")==0&&i==1&&row.length()==3&&present[j]!=null;
     if(portrait)tile(c,j,x+4,top,x+width-4,top+step-8);
     String detail=item.optString("detail");
     float size=row.length()>3?19:24;
     String title=item.optString("text");
     float pad=Math.min(14,width*.12f);
     if(row.length()>=7&&title.length()>1)size=16;
     if(portrait)label(c,title,x+pad,top+step-21,width-2*pad,22,Color.WHITE,true);
     else label(c,title,x+pad,mid+(detail.isEmpty()?size*.35f:-3),width-2*pad,size,Color.WHITE,true);
     if(!detail.isEmpty())label(c,detail,x+pad,mid+21,width-2*pad,18,selected?0xffcbfff4:0xffbed5e1,false);
     if(selected)c.restore();
    }
   }
  }
  if(!focusBox.isEmpty()){
   c.save();c.scale(focusScale,focusScale,focusBox.centerX(),focusBox.centerY());
   paint.setStyle(Paint.Style.STROKE);
   paint.setColor(0x1892ffe3);paint.setStrokeWidth(13);
   c.drawRoundRect(focusBox,18,18,paint);
   paint.setColor(0xffa4ffea);paint.setStrokeWidth(3);
   c.drawRoundRect(focusBox,16,16,paint);paint.setStyle(Paint.Style.FILL);c.restore();
  }
  label(c,model.optString("footer"),24,1037,432,20,0xffa6efdf,false);
  c.restore();
 }
}
