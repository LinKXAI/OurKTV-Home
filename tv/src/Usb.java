package local.ourktv.usb;
import java.io.*;
final class Usb {
 static File inside(File dir,String path)throws IOException {
  if(path==null||path.contains("\\")||path.contains(":")||path.indexOf(0)>=0)throw new IOException();
  String[] parts=path.split("/",-1);
  if(parts.length>16)throw new IOException();
  File f=dir.getCanonicalFile();
  for(String p:parts){
   if(p.isEmpty()||p.equals(".")||p.equals(".."))throw new IOException();
   f=new File(f,p);
   if(!f.equals(f.getCanonicalFile()))throw new IOException();
  }
  return f;
 }
 static boolean readable(File f)throws IOException {
  if(!f.isFile())return false;
  try(InputStream in=new FileInputStream(f)){return in.read()!=-1;}
 }
 static String probe(File dir){
  try{
   if(!dir.isDirectory()||!dir.canRead())return "目录不可见或受限";
   if(!readable(inside(dir,"ourktv.json")))return "目录可读 · 未读到清单";
   if(!readable(inside(dir,"catalog.db")))return "清单可读 · 索引缺失或受限";
   return OK;
  }catch(Exception e){return "索引不可读或路径异常";}
 }
 static final String OK="清单和索引可读";
}