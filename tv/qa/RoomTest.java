package local.ourktv.usb;
import java.util.*;
import java.io.*;
public class RoomTest{
 public static void main(String[] args)throws Exception{
  Scanner in=new Scanner(System.in);
  String endpoint=in.nextLine(),fp=in.nextLine(),pin=in.nextLine();
  List<String[]> rooms=Wire.discover("127.0.0.1",true,in.nextInt());
  if(rooms.size()!=1||!fp.equals(rooms.get(0)[1]))throw new AssertionError("Discovery");
  Wire wrong=new Wire(endpoint,true);wrong.pin=fp.replaceFirst(".",fp.startsWith("0")?"1":"0");
  try{wrong.send("bind "+pin);throw new AssertionError("Pin");}catch(IOException ok){}
  Wire w=new Wire(endpoint,true);w.pin=fp;
  w.key=w.send("bind "+pin);w.lease=w.send("attach "+UUID.randomUUID().toString().replace("-",""));
  String a=w.send("state");
  if(!a.contains("\"scene\":\"sing\""))throw new AssertionError("Default");
  String rev=a.split("\"rev\":\"")[1].split("\"")[0];
  String now=w.send("add "+rev+" 1");
  long id=Long.parseLong(now.split("\"id\":")[1].split(",")[0]);
  Wire.Reader f=new Wire.Reader(w,id);
  byte[] block=new byte[2048];
  if(f.read(8,block,0,2048)!=2048)throw new AssertionError("Range");
  System.out.println(w.key);System.out.println(w.lease);
 }
}
