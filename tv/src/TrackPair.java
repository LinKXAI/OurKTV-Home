package local.ourktv.usb;

import android.media.MediaPlayer;
import android.media.MediaDataSource;
import android.os.Build;
import android.os.SystemClock;

/** Keep the video decoder on its initial track. The second player has no
 * surface and selects the other audio stream only once during warm-up. */
final class TrackPair {
 private final MediaPlayer video;
 private MediaPlayer other;
 final int original,altIndex;
 static int preferred(int chosen,int count,String scene){
  if(count<=0)return 0;
  if(chosen>=1&&chosen<=count)return chosen;
  return "listen".equals(scene)?1:Math.min(count,2);
 }
 private final android.os.Handler ui=new android.os.Handler(android.os.Looper.getMainLooper());
 private boolean alternate;
 private final Runnable settle=()->{
  if(other==null)return;
  try{gain(alternate?1f:0f);}catch(RuntimeException ex){close();}
 };
 private boolean ready,seeking,aligned,completed;
 private long started,corrected;
 private int corrections;

 TrackPair(MediaPlayer video,int original,int altIndex){
  this.video=video;this.original=original;this.altIndex=altIndex;
 }
 void prepare(MediaDataSource source){
  started=SystemClock.elapsedRealtime();
  try{
   MediaPlayer p=other=new MediaPlayer();
   p.setOnErrorListener((m,a,b)->{if(m==other)close();return true;});
   p.setOnCompletionListener(m->{if(m==other)completed=true;});
   p.setOnSeekCompleteListener(m->{if(m==other)seeking=false;});
   p.setOnPreparedListener(m->{
    if(m!=other)return;
    try{
     m.setVolume(0,0);
     if(m.getSelectedTrack(2)!=altIndex)m.selectTrack(altIndex);
     ready=true;
     if(video.isPlaying())m.start();
    }catch(RuntimeException ex){close();}
   });
   p.setDataSource(source);p.prepareAsync();
  }catch(Exception ex){close();}
 }
 int audible(){return alternate?3-original:original;}
 void gain(float mix){
  if(alternate){other.setVolume(mix,mix);video.setVolume(1-mix,1-mix);}
  else {video.setVolume(1-mix,1-mix);other.setVolume(mix,mix);}
 }
 void volume(boolean alt){
  if(alt==alternate)return;
  ui.removeCallbacks(settle);
  alternate=alt;
  // Make the incoming stream audible before reducing the outgoing stream.
  gain(.5f);
  ui.postDelayed(settle,24);
 }
 void pause(){
  try{if(ready&&other!=null&&other.isPlaying())other.pause();}
  catch(RuntimeException e){close();}
 }
 void restart(){
  if(!ready||other==null)return;
  try{
   completed=false;aligned=false;corrections=0;
   seeking=true;corrected=SystemClock.elapsedRealtime();other.seekTo(0);
  }catch(RuntimeException e){close();}
 }
 // False requests the regular single-player fallback.
 boolean sync(int requested,boolean run){
  if(other==null)return false;
  try{
   long now=SystemClock.elapsedRealtime();
   if(!ready||other.getSelectedTrack(MediaPlayer.TrackInfo.MEDIA_TRACK_TYPE_AUDIO)!=altIndex)
    return now-started<6500;
   if(!run){pause();return other!=null;}
   if(completed)return video.getDuration()-video.getCurrentPosition()<750;
   if(!other.isPlaying())other.start();
   if(seeking)return now-corrected<4500;
   int pos=video.getCurrentPosition();
   int drift=Math.abs(pos-other.getCurrentPosition());
   if(drift>(aligned?165:100)){
    if(now-corrected>1400){
     if(++corrections>3)return false;
     corrected=now;seeking=true;aligned=false;
     if(Build.VERSION.SDK_INT>=26)other.seekTo((long)pos,MediaPlayer.SEEK_CLOSEST);
     else other.seekTo(pos);
    }
    return true;
   }
   aligned=true;corrections=0;
   if(requested==1||requested==2)volume(requested!=original);
   return true;
  }catch(RuntimeException ex){return false;}
 }
 void close(){
  ui.removeCallbacks(settle);
  MediaPlayer old=other;other=null;ready=false;alternate=false;
  if(old!=null)old.release();
  try{video.setVolume(1,1);}catch(RuntimeException ignored){}
 }
}
