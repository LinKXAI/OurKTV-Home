using System;
using System.Diagnostics;
using System.Drawing;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("OURKTV Home")]
[assembly: AssemblyVersion("0.11.1.0")]

sealed class Home : Form {
    readonly string folder=AppDomain.CurrentDomain.BaseDirectory;
    Hero status;
    Label tv,tip,health;
    Readout port;
    Lamp lamp;
    SoftButton identity,start,renew,revoke,manage;
    Readout code,expires,phones,queue,address,library;
    readonly ComboBox nic=new ComboBox();
    readonly Timer timer=new Timer();
    readonly NotifyIcon tray=new NotifyIcon();
    readonly ToolTip hints=new ToolTip();
    Process child;
    bool online,closing,stopping,switching,restart,fromWeb,bound,showId,valid;
    string location="",summary="",error="",fingerprint="";
    Label Caption(Control parent,string text,int x,int y,int w,int h,float size,Color color,bool bold=false){
        var l=new Label{Text=text,TextAlign=ContentAlignment.MiddleLeft,AutoEllipsis=true,UseMnemonic=false,
            BackColor=parent==this?UI.Canvas:Color.White,ForeColor=color,Font=UI.Font(size,bold)};
        UI.Place(l,x,y,w,h);parent.Controls.Add(l);return l;
    }
    Panel Card(int kind,int x,int y,int w,int h){
        var p=new Tile(kind);UI.Place(p,x,y,w,h);Controls.Add(p);return p;
    }
    Readout Value(Control parent,string name,int x,int y,int w,int h,float pitch,Color color){
        var r=new Readout(pitch){AccessibleName=name,ForeColor=color};
        UI.Place(r,x,y,w,h);parent.Controls.Add(r);return r;
    }
    SoftButton ActionButton(Control parent,string text,int x,int y,int w,int h,EventHandler click,string style="plain"){
        var b=new SoftButton{Text=text,Style=style,Cursor=Cursors.Hand,BackColor=parent==this?UI.Canvas:Color.White};
        UI.Place(b,x,y,w,h);b.Click+=click;parent.Controls.Add(b);return b;
    }
    Home(){
        Text="OURKTV Home";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        AutoScaleMode=AutoScaleMode.None;ClientSize=new Size(UI.S(688),UI.S(506));
        Font=UI.Font(14);DoubleBuffered=true;
        BackColor=UI.Canvas;StartPosition=FormStartPosition.CenterScreen;FormBorderStyle=FormBorderStyle.FixedSingle;
        MaximizeBox=false;
        status=new Hero(Image.FromFile(folder+@"assets\icon.png")){Text="准备启动"};
        UI.Place(status,24,16,640,70);Controls.Add(status);
        var p=Card(0,24,102,313,147);
        address=Value(p,"电视连接地址",20,47,274,51,3.17f,UI.Ink);
        nic.DropDownStyle=ComboBoxStyle.DropDownList;UI.Place(nic,23,103,168,30);p.Controls.Add(nic);
        identity=ActionButton(p,"查看核对码",14,99,106,34,delegate{showId=!showId;ShowIdentity();},"link");
        port=Value(p,"连接端口",23,100,108,31,1.72f,UI.Hint);port.Text="端口  47839";
        var bind=Card(1,351,102,313,147);
        code=Value(bind,"四位绑定码",20,47,151,51,4.36f,UI.Ink);
        renew=ActionButton(bind,"换码",211,54,80,37,delegate{Send("r");},"soft");
        expires=Value(bind,"绑定提示",23,100,270,30,1.75f,UI.Hint);
        var info=Card(2,24,261,640,139);
        tv=Caption(info,"电视未连接",59,17,146,34,15,UI.Ink);
        phones=Value(info,"已授权手机",272,17,143,34,2,UI.Ink);
        queue=Value(info,"待播",485,17,133,34,2,UI.Ink);
        lamp=new Lamp{ForeColor=UI.Gray};UI.Place(lamp,22,96,14,14);info.Controls.Add(lamp);
        health=Caption(info,"正在检查曲库",43,86,121,34,14,UI.Hint);
        library=Value(info,"歌曲与歌手",166,85,307,36,2,UI.Hint);
        manage=ActionButton(info,"曲库管理",491,83,126,41,delegate{ManageLibrary();},"primary");
        hints.SetToolTip(manage,"查看和更换主曲库，管理来源与歌手资料");
        tip=Caption(this,"",27,405,634,34,13,UI.Hint);
        start=ActionButton(this,"启动服务",24,445,116,40,delegate{if(child==null)StartService();else StopService();});
        revoke=ActionButton(this,"撤销设备",150,445,116,40,delegate{
            if(MessageBox.Show(this,"撤销电视和全部手机的授权？设备需要重新配对。","撤销设备",
               MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes)Send("x");
        },"danger");
        ActionButton(this,"收起到托盘",535,445,129,40,delegate{WindowState=FormWindowState.Minimized;});
        hints.SetToolTip(start,"关闭窗口将停止服务，最小化可保留播放");
        tray.Icon=Icon;tray.Text="OURKTV Home 0.11.1";
        tray.DoubleClick+=delegate{RestoreWindow();};
        tray.ContextMenu=new ContextMenu(new MenuItem[]{
            new MenuItem("打开家庭曲库",delegate{RestoreWindow();}),
            new MenuItem("停止并退出",delegate{Close();})
        });
        Resize+=delegate{if(WindowState==FormWindowState.Minimized){tray.Visible=true;Hide();}};
        timer.Interval=1000;timer.Tick+=delegate{
            if(online)Send("s");
            else if(valid&&!switching&&child==null&&!IndexPresent())SetHealth(false,"曲库已断开");
        };
        timer.Start();
        HandleCreated+=delegate{UI.Frame(this);};
        FormClosing+=delegate(object sender,FormClosingEventArgs e){
            if(switching){e.Cancel=true;return;}
            if(child!=null&&e.CloseReason==CloseReason.UserClosing){
                e.Cancel=true;closing=true;StopService();
            }
        };
        FormClosed+=delegate{timer.Stop();tray.Dispose();hints.Dispose();};
        nic.SelectedIndexChanged+=delegate{if(!online&&nic.SelectedItem!=null)address.Text=nic.SelectedItem.ToString();};
#if !PREVIEW
        Shown+=delegate{
            FindInterfaces();Idle();
            if(nic.Items.Count==1)StartService();else ReadLibrary(null);
        };
#endif
    }
    void RestoreWindow(){Show();WindowState=FormWindowState.Normal;Activate();tray.Visible=false;}
    void FindInterfaces(){
        nic.Items.Clear();
        try{
            foreach(IPAddress ip in Dns.GetHostAddresses(Dns.GetHostName())){
                if(ip.AddressFamily!=AddressFamily.InterNetwork)continue;
                byte[] b=ip.GetAddressBytes();
                if(b[0]==10||(b[0]==192&&b[1]==168)||(b[0]==172&&b[1]>=16&&b[1]<=31))
                    if(!nic.Items.Contains(ip.ToString()))nic.Items.Add(ip.ToString());
            }
        }catch(SocketException){}
        if(nic.Items.Count>0)nic.SelectedIndex=0;
        LayoutNetwork();
    }
    bool IndexPresent(){
        foreach(var sub in new[]{"OURKTV-Data","OURKTV-USB",""}){
            string path=Path.Combine(location,sub);
            if(File.Exists(Path.Combine(path,"catalog.db"))&&File.Exists(Path.Combine(path,"ourktv.json")))return true;
        }
        return false;
    }
    void SetHealth(bool ok,string message){
        valid=ok;
        lamp.ForeColor=ok?UI.Green:message.Contains("检查")||message.Contains("校验")?UI.Gray:Color.FromArgb(239,148,33);
        health.Text=message;health.ForeColor=ok?Color.FromArgb(28,125,68):UI.Hint;
        library.Text=ok?summary:"";
    }
    void ShowIdentity(){
        identity.Visible=online&&fingerprint.Length==16;port.Visible=!online;
        if(!identity.Visible)return;
        bool expanded=showId;
        UI.Place(identity,13,99,expanded?280:179,34);
        identity.Text=expanded?"核对码   "+fingerprint.Substring(0,4)+"   "+fingerprint.Substring(4,4)+"   "+
            fingerprint.Substring(8,4)+"   "+fingerprint.Substring(12,4):"核对码   "+fingerprint.Substring(0,4)+" … "+fingerprint.Substring(12,4)+"   ▾";
        identity.Cursor=Cursors.Hand;
        identity.AccessibleName=expanded?"收起核对码":"展开完整核对码";
        hints.SetToolTip(identity,expanded?"与电视逐组核对，点击收起":"点击展开完整核对码，首次绑定请逐组确认");
    }
    void LayoutNetwork(){
        nic.Visible=nic.Items.Count>1&&!online;
        port.Left=UI.S(nic.Items.Count>1&&!online?195:23);
        if(!online&&nic.SelectedItem!=null)address.Text=nic.SelectedItem.ToString();
        ShowIdentity();
    }
    void Idle(){
        fingerprint="";bound=showId=online=stopping=false;timer.Start();nic.Enabled=true;renew.Enabled=revoke.Enabled=false;
        start.Enabled=true;start.Text="启动服务";code.Text=address.Text="—";LayoutNetwork();expires.Text="启动后生成绑定码";
        tv.Text="电视未连接";phones.Text="已授权手机  —";queue.Text="待播  —";
        status.Text="服务未启动";manage.Enabled=!switching;
        if(!valid)SetHealth(false,error.Contains("断开")?"曲库已断开":"曲库未连接");
        tip.Text=error!=""?error:nic.Items.Count==0?"没有找到家庭网络，请联网后启动服务。":
            nic.Items.Count>1?"选择与电视同一局域网的地址，再启动服务。":"点击「启动服务」即可连接电视。";
    }
    Form Offline(){
        var dlg=new Form{Text="曲库管理",FormBorderStyle=FormBorderStyle.FixedDialog,Font=UI.Font(14),BackColor=UI.Canvas,
            ClientSize=new Size(UI.S(518),UI.S(236)),MinimizeBox=false,MaximizeBox=false,ShowInTaskbar=false,
            AutoScaleMode=AutoScaleMode.None,StartPosition=FormStartPosition.CenterParent};
        dlg.HandleCreated+=delegate{UI.Frame(dlg);};
        var tile=new Tile(3);UI.Place(tile,16,16,486,149);dlg.Controls.Add(tile);
        Caption(tile,"主曲库",20,12,435,32,18,UI.Ink,true);
        var pathBox=new TextBox{Multiline=true,ReadOnly=true,BorderStyle=BorderStyle.None,BackColor=Color.White,ForeColor=UI.Hint,
            Font=UI.Font(13),Text=location.Length==0?"尚未选择本地或 USB 曲库":location,ScrollBars=ScrollBars.Vertical};
        UI.Place(pathBox,22,50,442,50);tile.Controls.Add(pathBox);
        Caption(tile,"服务启动后，还可管理扩展来源和歌手资料。",20,101,450,32,13,UI.Hint);
        var close=ActionButton(dlg,"取消",252,178,101,40,delegate{dlg.DialogResult=DialogResult.Cancel;});
        close.BackColor=UI.Canvas;dlg.CancelButton=close;
        var change=ActionButton(dlg,"选择主曲库",365,178,136,40,delegate{dlg.DialogResult=DialogResult.OK;},"primary");
        change.BackColor=UI.Canvas;dlg.AcceptButton=change;dlg.ActiveControl=change;
        return dlg;
    }
    void ManageLibrary(){
        if(switching||stopping)return;
        if(online){Send("m");return;}
        using(var dialog=Offline())if(dialog.ShowDialog(this)==DialogResult.OK)ChooseLibrary(false);
    }
    void ChooseLibrary(bool web){
        if(switching||stopping||(web&&!online)){if(web)Send("base:cancel");return;}
        if(web)RestoreWindow();
        using(var dialog=new FolderBrowserDialog()){
            dialog.Description="选择主曲库文件夹（包含 OURKTV-Data 或 OURKTV-USB）";
            dialog.ShowNewFolderButton=false;
            if(Directory.Exists(location))dialog.SelectedPath=location;
            if(dialog.ShowDialog(this)!=DialogResult.OK||
               (online&&MessageBox.Show(this,"新曲库通过校验后将重启服务。播放会中断，手机需重新扫码。继续吗？",
                "切换主曲库",MessageBoxButtons.OKCancel,MessageBoxIcon.Information,MessageBoxDefaultButton.Button2)!=DialogResult.OK)){
                if(web)Send("base:cancel");return;
            }
            fromWeb=web;ReadLibrary(dialog.SelectedPath);
        }
    }
    ProcessStartInfo Python(string args){
        var si=new ProcessStartInfo(folder+@"runtime\python.exe","-I -B -X utf8 -u server0111.py "+args);
        si.UseShellExecute=false;si.WorkingDirectory=folder;si.CreateNoWindow=true;
        si.RedirectStandardInput=true;si.RedirectStandardOutput=true;si.StandardOutputEncoding=Encoding.UTF8;
        return si;
    }
    void ReadLibrary(string path){
        switching=true;error="";manage.Enabled=start.Enabled=false;
        if(!online&&!valid)SetHealth(false,"正在校验曲库");
        status.Text="正在校验曲库";tip.Text=online?"正在核对歌曲和歌手头像，原曲库暂时保持可用。":"正在读取曲库目录、歌曲和歌手头像…";
        var si=Python(path==null?"--info":"--select");
        if(path!=null)si.EnvironmentVariables["OURKTV_SELECTION"]=path;
        System.Threading.ThreadPool.QueueUserWorkItem(delegate{
            string output="";
            try{
                using(var p=Process.Start(si)){
                    output=p.StandardOutput.ReadToEnd();p.WaitForExit();
                    if(p.ExitCode!=0&&!output.StartsWith("Stopped:"))output="";
                }
            }catch(Exception){output="";}
            if(!IsHandleCreated||IsDisposed)return;
            try{BeginInvoke((Action)delegate{LibraryRead(path,output);});}
            catch(InvalidOperationException){}
        });
    }
    void LibraryRead(string path,string output){
            if(IsDisposed||closing)return;
            switching=false;
            bool ok=output.StartsWith("PATH ")&&output.Contains("\nLIB ");
            foreach(var line in output.Split(new[]{'\r','\n'},StringSplitOptions.RemoveEmptyEntries))
                if(ok||line.StartsWith("Stopped:"))ReadLine(line);
            if(!ok && error=="")error="无法读取曲库，请确认目录和硬盘连接。";
            if(fromWeb){Send(ok?"base:changed":"base:failed");fromWeb=false;}
            if(child!=null && ok){
                restart=true;StopService();return;
            }
            if(child==null)Idle();
            else{manage.Enabled=start.Enabled=true;status.Text="服务运行中";}
            if(!ok){
                tip.Text=error;
#if !PREVIEW
                if(path!=null)MessageBox.Show(this,error+"\n原曲库选择未变。","曲库未切换",MessageBoxButtons.OK,MessageBoxIcon.Warning);
#endif
            }else if(nic.Items.Count>0)tip.Text="曲库校验通过，点击「启动服务」即可使用。";
    }
    void Send(string cmd){
        try{if(child!=null&&!child.HasExited)child.StandardInput.WriteLine(cmd);}catch(InvalidOperationException){}catch(System.IO.IOException){}
    }
    void StartService(){
        if(child!=null)return;
        error="";
        if(nic.SelectedItem==null){FindInterfaces();Idle();if(nic.Items.Count!=1)return;}
        string ip=nic.SelectedItem.ToString();
        var si=Python("--desktop "+ip);
        var proc=new Process{StartInfo=si};
        proc.OutputDataReceived+=delegate(object sender,DataReceivedEventArgs e){
            if(IsDisposed||!IsHandleCreated)return;
            BeginInvoke((Action)delegate{
                if(child!=proc)return;
                if(e.Data==null){
                    proc.Dispose();child=null;Idle();
                    if(closing)Close();else if(restart){restart=false;StartService();}
                }else if(!stopping)ReadLine(e.Data);
            });
        };
        start.Enabled=nic.Enabled=manage.Enabled=false;status.Text="正在检查曲库";SetHealth(false,"正在检查曲库");tip.Text="请稍候，正在核对曲库路径和头像。";
        try{child=proc;proc.Start();proc.BeginOutputReadLine();}
        catch(Exception ex){child=null;proc.Dispose();error=ex.Message;Idle();}
    }
    void StopService(){
        if(stopping)return;
        stopping=true;timer.Stop();start.Enabled=manage.Enabled=renew.Enabled=revoke.Enabled=false;
        status.Text="正在停止服务…";Send("q");
    }
    void ReadLine(string line){
        if(line.StartsWith("IDENTITY ")){fingerprint=line.Substring(9);ShowIdentity();return;}
        if(line=="LIBRARY"){ChooseLibrary(true);return;}
        if(line.StartsWith("ADMIN ")){
            string url=line.Substring(6);
            if(!System.Text.RegularExpressions.Regex.IsMatch(url,@"^http://127\.0\.0\.1:[0-9]{1,5}/#[a-f0-9]{64}$"))return;
            try{Process.Start(new ProcessStartInfo(url){UseShellExecute=true});}
            catch(Exception){MessageBox.Show(this,"无法启动默认浏览器，请检查 Windows 默认应用。","曲库管理");}
            return;
        }
        if(line=="PICK"){
            using(var dialog=new FolderBrowserDialog()){
                dialog.Description="请选择视频文件夹，可选已下载或已挂载的夸克目录";
                dialog.ShowNewFolderButton=false;
                RestoreWindow();
                string path=dialog.ShowDialog(this)==DialogResult.OK?dialog.SelectedPath:"";
                Send("pick:"+Convert.ToBase64String(Encoding.UTF8.GetBytes(path)));
            }
            return;
        }
        if(line.StartsWith("PATH ")){location=line.Substring(5);return;}
        var s=line.Split(' ');
        if(line.StartsWith("Stopped:")){error=line.Substring(8).Trim();if(error.Contains("断开"))SetHealth(false,"曲库已断开");return;}
        if(s[0]=="TV"&&s.Length==3){
            showId=false;online=true;LayoutNetwork();address.Text=s[1].Split(':')[0];code.Text=s[2];
            expires.Text="绑定码有效期  5:00";status.Text="服务运行中";
            start.Text="停止服务";start.Enabled=manage.Enabled=renew.Enabled=revoke.Enabled=true;
            timer.Start();Send("s");
        }else if(s[0]=="LIB"&&s.Length==4){
            summary=s[1]+" 首歌曲    ·    "+s[2]+" 位歌手";
            SetHealth(true,"曲库连接正常");
        }else if(s[0]=="STATUS"&&s.Length==7&&!switching){
            bool connected=s[1]=="1",wasBound=bound;
            bound=s[5]=="1";
            if(wasBound!=bound){showId=false;ShowIdentity();}
            tv.Text=connected?"电视已连接":bound?"电视待连接":"电视待绑定";
            phones.Text="已授权手机  "+s[2]+" 部";queue.Text="待播  "+s[3]+" 首";
            if(s[4]=="0"){
                code.Text=bound?"已绑定":"已过期";expires.Text=bound?"更换电视时请换码":"点击「换码」生成新码";
            }else{
                int seconds;
                if(int.TryParse(s[4],out seconds))
                    expires.Text="剩余时间  "+(seconds/60)+":"+(seconds%60).ToString("D2");
            }
            tip.Text=connected?(s[6]=="1"?"电视播放失败，请重唱或切歌。":"在电视侧栏选择「手机点歌」，扫码即可点歌。"):
                bound?"请在电视打开 OURKTV，已绑定的电视会自动连接。":"点击核对码展开，与电视逐组核对后输入四位绑定码。";
        }
    }
    [STAThread] static void Main(string[] args){
        UI.Init();

        bool first;
        using(var mutex=new System.Threading.Mutex(true,@"Local\OURKTV_Home_07",out first)){
            if(!first){MessageBox.Show("家庭曲库已打开，请查看窗口或双击托盘图标。","OURKTV Home");return;}
            Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new Home());
        }

    }
}


