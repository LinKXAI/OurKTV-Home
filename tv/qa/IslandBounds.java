package local.ourktv.usb;

public class IslandBounds {
 public static void main(String[] args){
  NowPlaying.Bounds b=new NowPlaying.Bounds();
  if(b.set(0,0,0)||b.set(1920,0,0)||b.set(0,1080,0))throw new AssertionError("unmeasured window");
  for(int[] screen:new int[][]{{1280,720},{1920,1080},{3840,2160},{1366,768},{1920,1008},{1024,768},{2560,1080}}){
   int w=screen[0],h=screen[1];
   for(int i=0;i<=200;i++){
    float fraction=(100-Math.abs(100-i))/100f;
    if(!b.set(w,h,fraction))throw new AssertionError();
    float left=(w-b.width)/2+b.offset;
    float right=left+b.width;
    float videoArea=w-480*b.unit*fraction;
    if(Math.abs((left+right)/2-videoArea/2)>.51||left<0||right>videoArea||b.top<0||b.top+b.height>h)
     throw new AssertionError("clipped or off-center at step "+i);
    if(b.width<974*b.unit||b.height<72*b.unit)throw new AssertionError("content clipped");
    if((i==0||i==200)&&b.offset!=0)throw new AssertionError("full screen drift");
   }
   System.out.println("PASS "+w+"x"+h+" first layout, 201 animation positions, return to center");
  }
 }
}
