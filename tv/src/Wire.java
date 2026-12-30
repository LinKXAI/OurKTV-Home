package local.ourktv.usb;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import static java.nio.charset.StandardCharsets.*;
final class Wire{
 final InetAddress ip;final int port;final String host;
 volatile String key="",lease="";
 Wire(String address,boolean test)throws Exception{
  String[] a=address.trim().split(":",-1);
  if(a.length>2||!a[0].matches("[0-9]{1,3}([.][0-9]{1,3}){3}"))throw new IOException();
  ip=InetAddress.getByName(a[0]);port=a.length==1?47841:Integer.parseInt(a[1]);
  if(!ip.getHostAddress().equals(a[0])||!(ip.isSiteLocalAddress()||test&&ip.isLoopbackAddress())||(!test&&port!=47841))throw new IOException();
  host=ip.getHostAddress()+":"+port;
 }
 static final class Reject extends IOException{
  final boolean denied;
  Reject(String response){super("Rejected");denied=response.startsWith("HTTP/1.0 403 ")||response.startsWith("HTTP/1.1 403 ");}
 }
 static String clean(String input){
  return java.text.Normalizer.normalize(input,java.text.Normalizer.Form.NFKC).replace('。','.').trim();
 }
 static String address(String input)throws IOException{
  String a=clean(input).replaceFirst("(?i)^http://","").replaceFirst("/$","").replaceFirst(":478(39|41)$","");
  if(!a.matches("([0-9]{1,3}[.]){3}[0-9]{1,3}"))throw new IOException();
  return a;
 }
 static String reason(Exception e,boolean binding){
  if(e instanceof Reject&&((Reject)e).denied)return binding?"电脑已响应，绑定码被拒绝。请在电脑点击换码后输入新码":"设备授权被拒绝，请在电脑点击换码重新绑定";
  if(e instanceof java.net.SocketTimeoutException)return "连接超时，请检查同一局域网及电脑 47841 端口";
  if(e instanceof java.net.ConnectException)return "连接失败，请确认电脑已选网卡并启动服务";
  if(e instanceof java.net.NoRouteToHostException)return "网络不可达，请检查电视与电脑的网络";
  if(e instanceof Reject)return "电脑响应异常，请确认是 OURKTV 家庭服务";
  return "连接中断，请重试或检查局域网";
 }
 static String line(InputStream i)throws IOException{
  StringBuilder s=new StringBuilder();
  while(s.length()<2048){int c=i.read();if(c<0)throw new EOFException();if(c==10)return s.toString().trim();s.append((char)c);}
  throw new IOException();
 }
 static final class Reply{long size;byte[] bytes;}
 Reply request(String cmd,long id,long start,int n,String rid)throws IOException{
  byte[] data=cmd==null?new byte[0]:cmd.getBytes(UTF_8);
  String req=cmd!=null?"POST /api":(n==0?"HEAD":"GET")+" /media/"+id;
  try(Socket s=channel()){
   OutputStream o=s.getOutputStream();
   String head=req+" HTTP/1.0\r\nHost: "+host+"\r\nX-Key: "+key+"\r\nX-Lease: "+lease+"\r\nX-Request: "+rid+"\r\nX-OURKTV: 1\r\nConnection: close\r\nContent-Length: "+data.length+"\r\n";
   if(n>0)head+="Range: bytes="+start+"-"+(start+n-1)+"\r\n";
   o.write((head+"\r\n").getBytes(US_ASCII));o.write(data);o.flush();
   DataInputStream in=new DataInputStream(new BufferedInputStream(s.getInputStream()));
   String first=line(in);
   if(!first.contains(n>0?" 206 ":" 200 "))throw new Reject(first);
   long length=-1;String range="";
   for(int i=0;i<40;i++){String l=line(in).toLowerCase(Locale.ROOT);if(l.isEmpty())break;
    if(l.startsWith("content-length:"))length=Long.parseLong(l.substring(15).trim());
    if(l.startsWith("content-range:"))range=l.substring(14).trim();
   }
   Reply r=new Reply();r.size=length;
   if(length<0)throw new IOException();
   if(cmd==null&&n==0)return r;
   if(length>(cmd==null?n:12582912)||n>0&&!range.startsWith("bytes "+start+"-"+(start+length-1)+"/"))throw new IOException();
   r.bytes=new byte[(int)length];in.readFully(r.bytes);return r;
  }catch(RuntimeException e){throw new IOException(e);}
 }
 String send(String cmd)throws IOException{
  String rid=UUID.randomUUID().toString();
  try{return new String(request(cmd,0,0,0,rid).bytes,UTF_8);}
  catch(IOException e){
   if(!cmd.matches("(add|up|down|remove|next|clear|again|pause|cycle|scene) .*"))throw e;
   return new String(request(cmd,0,0,0,rid).bytes,UTF_8);
  }
 }
 static class Reader{
  // Both decoders access the same file. Cache aligned blocks so interleaved
  // reads and short backwards seeks do not repeatedly transfer the same data.
  static final int BLOCK=524288;
  final Wire w;final long id,total;
  final LinkedHashMap<Long,byte[]> cache=new LinkedHashMap<Long,byte[]>(12,.75f,true){
   protected boolean removeEldestEntry(Map.Entry<Long,byte[]> e){return size()>8;}
  };
  Reader(Wire w,long id)throws IOException{this.w=w;this.id=id;total=w.request(null,id,0,0,"").size;}
  final HashMap<Long,FutureTask<byte[]>> pending=new HashMap<>();
  byte[] block(long offset)throws IOException{
   FutureTask<byte[]> task;
   synchronized(cache){
    byte[] hit=cache.get(offset);
    if(hit!=null)return hit;
    task=pending.get(offset);
    if(task==null){
     task=new FutureTask<>(()->{
      int n=(int)Math.min(total-offset,BLOCK);
      byte[] data=w.request(null,id,offset,n,"").bytes;
      if(data.length!=n)throw new EOFException();
      synchronized(cache){cache.put(offset,data);}
      return data;
     });
     pending.put(offset,task);
    }
   }
   // FutureTask runs once. No cache lock is held across network I/O.
   task.run();
   try{return task.get();}
   catch(InterruptedException ex){Thread.currentThread().interrupt();throw new IOException(ex);}
   catch(ExecutionException ex){throw new IOException(ex.getCause());}
   finally{synchronized(cache){if(task.isDone()&&pending.get(offset)==task)pending.remove(offset);}}
  }
  int read(long at,byte[] b,int off,int len)throws IOException{
   if(len==0)return 0;
   if(at<0||at>=total)return -1;
   long offset=at/BLOCK*BLOCK;
   byte[] data=block(offset);
   int p=(int)(at-offset),count=Math.min(len,data.length-p);
   System.arraycopy(data,p,b,off,count);return count;
  }
 }
 String pin="";
 static String[] probe(String addr)throws Exception{
  Wire room=new Wire(address(addr),false);
  try(Socket s=new Socket()){
   s.connect(new InetSocketAddress(room.ip,47839),1500);s.setSoTimeout(1700);
   s.getOutputStream().write(("GET /identity HTTP/1.0\r\nHost: "+addr+":47839\r\nConnection: close\r\n\r\n").getBytes(US_ASCII));
   DataInputStream in=new DataInputStream(new BufferedInputStream(s.getInputStream()));
   if(!line(in).contains(" 200 "))throw new IOException();
   for(int i=0;i<32;i++)if(line(in).isEmpty()){
    byte[] b=new byte[64];in.readFully(b);String text=new String(b,US_ASCII);
    if(text.matches("[0-9a-f]{64}"))return new String[]{addr,text,"PC"};
    break;
   }
   throw new IOException();
  }
 }
 private javax.net.ssl.SSLContext context;
 synchronized javax.net.ssl.SSLContext context()throws Exception{
  if(context!=null)return context;
  final String expected=pin;
  javax.net.ssl.SSLContext c=javax.net.ssl.SSLContext.getInstance("TLS");
   c.init(null,new javax.net.ssl.TrustManager[]{new javax.net.ssl.X509TrustManager(){
    public java.security.cert.X509Certificate[] getAcceptedIssuers(){return new java.security.cert.X509Certificate[0];}
    public void checkClientTrusted(java.security.cert.X509Certificate[] cert,String s)throws java.security.cert.CertificateException{throw new java.security.cert.CertificateException();}
    public void checkServerTrusted(java.security.cert.X509Certificate[] cert,String s)throws java.security.cert.CertificateException{
     try{cert[0].checkValidity();if(expected.equals(hash(cert[0].getEncoded())))return;}catch(Exception ignored){}
     throw new java.security.cert.CertificateException("Identity changed");
    }
   }},null);
   
  context=c;return c;
 }
 Socket channel()throws IOException{
  Socket sock=new Socket();
  try{
   sock.connect(new InetSocketAddress(ip,port),2100);sock.setSoTimeout(4500);
   if(pin.length()!=64)throw new IOException();
   javax.net.ssl.SSLContext c=context();
   javax.net.ssl.SSLSocket t=(javax.net.ssl.SSLSocket)c.getSocketFactory().createSocket(sock,ip.getHostAddress(),port,true);
   t.startHandshake();return t;
  }catch(Exception ex){sock.close();throw new IOException("Identity check failed",ex);}
 }
 static String hash(byte[] b)throws Exception{
  StringBuilder sb=new StringBuilder();for(byte x:java.security.MessageDigest.getInstance("SHA-256").digest(b))sb.append(String.format(Locale.US,"%02x",x&255));return sb.toString();
 }
 static List<String[]> discover(String address,boolean test,int port)throws Exception{
  List<String[]> found=new ArrayList<>();Set<String> seen=new HashSet<>();
  try(DatagramSocket socket=new DatagramSocket()){
   socket.setBroadcast(true);socket.setSoTimeout(300);
   byte[] ping="OURKTV/11".getBytes(US_ASCII);
   Set<InetAddress> targets=new HashSet<>();
   if(!address.isEmpty())targets.add(new Wire(address,test).ip);
   else{
    targets.add(InetAddress.getByName("255.255.255.255"));
    for(NetworkInterface nic:Collections.list(NetworkInterface.getNetworkInterfaces()))for(InterfaceAddress a:nic.getInterfaceAddresses())if(a.getBroadcast()!=null&&a.getAddress().isSiteLocalAddress())targets.add(a.getBroadcast());
   }
   for(InetAddress dest:targets)try{socket.send(new DatagramPacket(ping,ping.length,dest,port));}catch(Exception ignored){}
   long until=System.nanoTime()+1500000000L;
   while(System.nanoTime()<until&&found.size()<10){
    DatagramPacket p=new DatagramPacket(new byte[192],192);
    try{socket.receive(p);}catch(SocketTimeoutException e){continue;}
    String[] parts=new String(p.getData(),0,p.getLength(),US_ASCII).split(" ");
    String ip=p.getAddress().getHostAddress();
    if(parts.length==4&&parts[0].equals("OURKTV/11")&&parts[1].equals(ip+":"+port)&&parts[2].matches("[a-f0-9]{64}")&&parts[3].matches("PC|NAS")&&(test||p.getAddress().isSiteLocalAddress())&&seen.add(ip))found.add(new String[]{ip,parts[2],parts[3]});
   }
  }
  return found;
 }

}