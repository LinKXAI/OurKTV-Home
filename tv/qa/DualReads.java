package local.ourktv.usb;
import java.util.*;
import java.util.concurrent.*;
import java.nio.file.*;
import java.io.*;

public class DualReads {
 public static void main(String[] args)throws Exception{
  Scanner input=new Scanner(System.in);
  Wire w=new Wire(input.nextLine(),true);w.key=input.nextLine();w.lease=input.nextLine();
  Wire.Reader r=new Wire.Reader(w,Long.parseLong(input.nextLine()));
  byte[] file=Files.readAllBytes(Paths.get(args[0]));
  if(r.total!=file.length)throw new IOException();
  ExecutorService pool=Executors.newFixedThreadPool(2);
  try{
   CountDownLatch go=new CountDownLatch(1);
   List<Future<Integer>> jobs=new ArrayList<>();
   for(int i=0;i<2;i++){
    final int cursor=i;
    jobs.add(pool.submit(()->{
     go.await();
     byte[] buf=new byte[65536];
     int at=0,count=0;
     while(at<file.length){
      int n=r.read(at,buf,0,cursor==0?65536:41013);
      if(n<=0)throw new IOException();
      for(int j=0;j<n;j++)if(file[at+j]!=buf[j])throw new IOException();
      at+=n;count++;
      if(cursor==1&&count%43==0){
       int pos=Math.max(0,at-3*Wire.Reader.BLOCK);
       int m=r.read(pos,buf,0,500);
       if(m<=0)throw new IOException();
       for(int j=0;j<m;j++)if(file[pos+j]!=buf[j])throw new IOException();
      }
     }
     if(r.read(file.length,buf,0,500)!=-1)throw new IOException();
     return count;
    }));
   }
   go.countDown();
   for(Future<Integer> job:jobs)System.out.println("PASS "+file.length+" bytes "+job.get(75,TimeUnit.SECONDS)+" reads");
   if(!r.pending.isEmpty()||r.cache.size()>8)throw new IOException();
  }finally{pool.shutdownNow();}
 }
}
