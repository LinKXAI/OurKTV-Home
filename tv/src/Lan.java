package local.ourktv.usb;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import java.security.SecureRandom;
import static java.nio.charset.StandardCharsets.*;
final class Lan {
 interface Host {
  byte[] file(String path)throws Exception;
  String call(String cmd)throws Exception;
  boolean valid(String key);
  void grant(String key);
 }
 final Host host;
 final ServerSocket server;
 final String addr;
 final SecureRandom random=new SecureRandom();
 String pin="";long until;int tries;
 final ThreadPoolExecutor pool=new ThreadPoolExecutor(3,5,30,TimeUnit.SECONDS,new ArrayBlockingQueue<Runnable>(12));
 Lan(Host h,InetAddress ip,int port)throws Exception{
  host=h;server=new ServerSocket(port,12,ip);addr=ip.getHostAddress()+":"+server.getLocalPort();
  new Thread(()->{while(!server.isClosed())try{
   Socket s=server.accept();
   try{pool.execute(()->serve(s));}catch(RejectedExecutionException e){s.close();}
  }catch(IOException e){break;}}).start();
 }
 synchronized String issue(){
  if(tries>=5&&System.nanoTime()<until)return "请稍后再试";
  tries=0;until=System.nanoTime()+120000000000L;
  return pin=String.valueOf(100000+random.nextInt(900000));
 }
 synchronized String redeem(String s){
  if(pin.isEmpty()||System.nanoTime()>=until||tries>=5)return "";
  tries++;if(!pin.equals(s))return "";
  pin="";byte[] b=new byte[32];random.nextBytes(b);
  StringBuilder k=new StringBuilder();for(byte x:b)k.append(Integer.toHexString(256+(x&255)).substring(1));
  host.grant(k.toString());return k.toString();
 }
 synchronized void close(){pin="";try{server.close();}catch(Exception ignored){}pool.shutdownNow();}
 void reply(Socket s,int code,String type,byte[] body)throws Exception{
  OutputStream o=s.getOutputStream();
  o.write(("HTTP/1.1 "+code+" Result\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'\r\nContent-Type: "+type+"\r\nContent-Length: "+body.length+"\r\n\r\n").getBytes(US_ASCII));o.write(body);o.flush();
 }
 void serve(Socket sock){
  try(Socket s=sock){
   if(!s.getInetAddress().isSiteLocalAddress()&&!s.getInetAddress().isLoopbackAddress())return;
   s.setSoTimeout(3000);
   InputStream in=new BufferedInputStream(s.getInputStream());StringBuilder b=new StringBuilder();int tail=0;
   long end=System.nanoTime()+4000000000L;
   while(tail!=0x0d0a0d0a){int v=in.read();if(v<0||b.length()>8192||System.nanoTime()>end)return;b.append((char)v);tail=tail*256+v;}
   String[] lines=b.toString().split("\r\n"),req=lines[0].split(" ");
   Map<String,String> h=new HashMap<>();
   for(int i=1;i<lines.length;i++){String[] a=lines[i].split(":",2);if(a.length!=2||h.put(a[0].toLowerCase(Locale.ROOT),a[1].trim())!=null)return;}
   if(!addr.equals(h.get("host"))||h.containsKey("transfer-encoding"))return;
   String path=req[1];
   if(req[0].equals("GET")&&path.matches("/(app.js|qr.js|icon.png|logo.png|manifest.webmanifest)?".replace(".","\\."))){
    reply(s,200,path.endsWith(".png")?"image/png":path.endsWith(".js")?"application/javascript; charset=utf-8":path.endsWith("manifest")?"application/manifest+json":"text/html; charset=utf-8",host.file(path.equals("/")?"index.html":path.substring(1)));return;
   }
   if(!req[0].equals("POST")||!path.equals("/api")||!"1".equals(h.get("x-ourktv"))||!("http://"+addr).equals(h.get("origin")))return;
   int n=Integer.parseInt(h.get("content-length"));if(n<1||n>512)return;
   byte[] data=new byte[n];new DataInputStream(in).readFully(data);
   String cmd=new String(data,UTF_8),key=h.get("x-key"),res="";
   if(cmd.matches("pair [0-9]{6}"))res=redeem(cmd.substring(5));
   else if(key!=null&&key.matches("[0-9a-f]{64}")&&host.valid(key)&&cmd.matches("(catalog|state|add|up|down|remove|clear|next|pause|again|cycle|img|scene)( [a-zA-Z0-9_-]+)*"))res=host.call(cmd);
   reply(s,res.isEmpty()?403:200,"text/plain; charset=utf-8",res.getBytes(UTF_8));
  }catch(Exception ignored){}
 }
}