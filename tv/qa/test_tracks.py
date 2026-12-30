"""Exercise the production switching state machine using two deterministic clocks."""
from pathlib import Path
import subprocess,tempfile
root=Path(__file__).resolve().parents[1]
import os
jdk=Path(os.environ['JAVA_HOME'])/'bin'
stubs={
'Looper':'package android.os; public class Looper {public static Looper getMainLooper(){return null;}}',
'Handler':'package android.os; public class Handler {public Handler(Looper l){} public static Runnable next; public void postDelayed(Runnable r,int ms){next=r;} public void removeCallbacks(Runnable r){if(next==r)next=null;} public static void tick(){if(next!=null)next.run();next=null;}}',
'Build': 'package android.os; public class Build {public static class VERSION {public static int SDK_INT=33;}}',
'SystemClock': 'package android.os; public class SystemClock {public static long time=10000; public static long elapsedRealtime(){return time;}}',
'MediaDataSource':'package android.media; public class MediaDataSource {}',
'MediaPlayer':'''package android.media;
public class MediaPlayer {
 public static final int SEEK_CLOSEST=3;
 public static final class TrackInfo {public static final int MEDIA_TRACK_TYPE_AUDIO=2;}
 public interface Error {boolean onError(MediaPlayer p,int a,int b);}
 public interface Listener {void event(MediaPlayer p);}
 public static MediaPlayer latest;
 public MediaPlayer(){latest=this;}
 public int selected=1,position,seeks,selects;
 public boolean running,released;
 public float gain=1;
 public Error error;
 public Listener complete,seek,prepared;
 public void setOnErrorListener(Error f){error=f;}
 public void setOnCompletionListener(Listener f){complete=f;}
 public void setOnSeekCompleteListener(Listener f){seek=f;}
 public void setOnPreparedListener(Listener f){prepared=f;}
 public void setDataSource(MediaDataSource src){}
 public void prepareAsync(){}
 public void selectTrack(int t){selected=t;selects++;}
 public int getSelectedTrack(int t){return selected;}
 public void setVolume(float a,float b){gain=a;}
 public boolean isPlaying(){return running;}
 public void start(){running=true;}
 public void pause(){running=false;}
 public void release(){running=false;released=true;}
 public int getDuration(){return 220000;}
 public int getCurrentPosition(){return position;}
 public void seekTo(int p){seeks++;position=p;seek.event(this);}
 public void seekTo(long p,int mode){seekTo((int)p);}
}''',
'Test':'''package local.ourktv.usb;
import android.media.*;
import android.os.*;
public class Test {
 public static void main(String[] args){
  assert TrackPair.preferred(0,2,"sing")==2;
  assert TrackPair.preferred(1,2,"sing")==1;
  assert TrackPair.preferred(0,1,"sing")==1&&TrackPair.preferred(0,3,"sing")==2;
  assert TrackPair.preferred(0,3,"listen")==1&&TrackPair.preferred(0,2,"listen")==1;
  assert TrackPair.preferred(3,3,"listen")==3&&TrackPair.preferred(3,1,"listen")==1;
  for(int original=1;original<=2;original++){
   MediaPlayer video=new MediaPlayer();video.selected=original;video.start();
   TrackPair pair=new TrackPair(video,original,3-original);
   pair.prepare(new MediaDataSource());
   MediaPlayer other=MediaPlayer.latest;
   assert pair.sync(3-original,true)&&pair.audible()==original;
   other.prepared.event(other);
   for(int i=0;i<100;i++){
    video.position=500*i;other.position=video.position+20;
    SystemClock.time+=500;
    int requested=i%2+1;
    assert pair.sync(requested,true);
    assert video.gain+other.gain==1;
    Handler.tick();
    assert pair.audible()==requested;
    assert video.gain+other.gain==1&&video.gain==(requested==original?1:0);
    assert video.seeks==0&&video.selects==0&&video.running;
    assert other.seeks==0&&other.selects==(original==1?1:0);
   }
   pair.pause();assert !other.running;
   other.position-=500;assert pair.sync(1,true);
   assert other.seeks==1&&other.running&&video.seeks==0;
   pair.restart();assert other.position==0&&video.seeks==0;
   other.error.onError(other,1,2);
   assert !pair.sync(1,true)&&video.gain==1&&other.released;
   pair.close();
  }
  System.out.println("PASS 200 switches with no main-player seek or track selection, pause, drift, restart, fallback");
 }
}'''}
with tempfile.TemporaryDirectory(dir=root/'qa') as tmp:
    path=Path(tmp)
    for name,src in stubs.items():(path/(name+'.java')).write_text(src,'utf8')
    subprocess.run([jdk/'javac.exe','-encoding','UTF-8','--release','8','-d',path,root/'src/TrackPair.java',*path.glob('*.java')],check=True)
    subprocess.run([jdk/'java.exe','-ea','-cp',path,'local.ourktv.usb.Test'],check=True)
