using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;
using System.Runtime.InteropServices;

static class UI {
    public static readonly Color Canvas=Color.FromArgb(244,245,249), Ink=Color.FromArgb(29,29,32),
        Hint=Color.FromArgb(102,104,115), Blue=Color.FromArgb(0,110,233),
        Rule=Color.FromArgb(232,233,239), Green=Color.FromArgb(47,194,90), Gray=Color.FromArgb(157,159,169);
    public static float Zoom=1;
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h,int attr,ref int value,int size);
    public static void Init(){
        try{SetProcessDPIAware();}catch{}
        using(var g=Graphics.FromHwnd(IntPtr.Zero)){
            Zoom=Math.Min(g.DpiX/96f,Math.Min((Screen.PrimaryScreen.WorkingArea.Height-55)/512f,
                 (Screen.PrimaryScreen.WorkingArea.Width-10)/688f));
            Zoom=Math.Max(.8f,Zoom);
        }
    }
    public static void Frame(Form f){
        try{
            int c=ColorTranslator.ToWin32(Canvas),r=2;
            DwmSetWindowAttribute(f.Handle,35,ref c,4);
            DwmSetWindowAttribute(f.Handle,33,ref r,4);
        }catch{}
    }
    public static int S(float x){return (int)Math.Round(x*Zoom);}
    public static void Place(Control c,int x,int y,int w,int h){
        c.SetBounds(S(x),S(y),S(x+w)-S(x),S(y+h)-S(y));
    }
    public static Font Font(float size,bool bold=false,string name="Microsoft YaHei UI"){
        return new Font(name,size*Zoom,bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel);
    }
    public static Graphics Start(PaintEventArgs e,Color bg){
        Graphics g=e.Graphics;
        g.Clear(bg);
        g.SmoothingMode=SmoothingMode.AntiAlias;
        g.PixelOffsetMode=PixelOffsetMode.HighQuality;
        g.ScaleTransform(Zoom,Zoom);
        return g;
    }
    public static GraphicsPath Shape(RectangleF r,float radius){
        var p=new GraphicsPath();
        float d=2*Math.Min(radius,Math.Min(r.Width,r.Height)/2);
        p.AddArc(r.X,r.Y,d,d,180,90);p.AddArc(r.Right-d,r.Y,d,d,270,90);
        p.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);p.AddArc(r.X,r.Bottom-d,d,d,90,90);
        p.CloseFigure();return p;
    }
    public static void Round(Graphics g,Color color,float x,float y,float w,float h,float radius){
        using(var p=Shape(new RectangleF(x,y,w,h),radius))
        using(var b=new SolidBrush(color))g.FillPath(b,p);
    }
    public static void Text(Graphics g,string text,float x,float y,float w,float h,float size,Color color,bool bold=false,bool center=false,string face="Microsoft YaHei UI"){
        using(var font=new Font(face,size,bold?FontStyle.Bold:FontStyle.Regular,GraphicsUnit.Pixel))
        using(var brush=new SolidBrush(color))
        using(var fmt=new StringFormat{Alignment=center?StringAlignment.Center:StringAlignment.Near,LineAlignment=StringAlignment.Center,FormatFlags=StringFormatFlags.NoWrap}){
            g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;
            g.DrawString(text,font,brush,new RectangleF(x,y,w,h),fmt);
        }
    }
    public static void Symbol(Graphics g,int kind,int x,int y,Color color){
        var state=g.Save();g.TranslateTransform(x,y);
        using(var pen=new Pen(color,1.8f)){
            pen.StartCap=pen.EndCap=LineCap.Round;pen.LineJoin=LineJoin.Round;
            if(kind==0){
                using(var p=Shape(new RectangleF(2,3.5f,20,14),2.6f))g.DrawPath(pen,p);
                g.DrawLine(pen,8,21,16,21);g.DrawLine(pen,12,18,12,21);
            }else if(kind==1){
                g.DrawEllipse(pen,2.5f,2.5f,11,11);g.DrawLine(pen,12,12,21,21);
                g.DrawLine(pen,16,16,19,13);g.DrawLine(pen,19,19,21,17);
            }else if(kind==2){
                using(var p=Shape(new RectangleF(5.5f,1.5f,13,21),3))g.DrawPath(pen,p);
                g.DrawLine(pen,10,19.5f,14,19.5f);
            }else if(kind==3){
                for(int i=0;i<3;i++)g.DrawLine(pen,2,5+i*6,i==0?21:10,5+i*6);
                g.DrawLine(pen,16,10,16,19);g.DrawLine(pen,16,10,21,9);
                using(var b=new SolidBrush(color))g.FillEllipse(b,10.5f,17,6,5);
            }else if(kind==4){
                g.DrawLine(pen,4,12,20,12);g.DrawLine(pen,14,6,20,12);g.DrawLine(pen,14,18,20,12);
            }
        }
        g.Restore(state);
    }
}
sealed class Tile:Panel {
    readonly int kind;
    public Tile(int k){kind=k;DoubleBuffered=true;BackColor=UI.Canvas;}
    protected override void OnPaint(PaintEventArgs e){
        var g=UI.Start(e,UI.Canvas);
        float w=Width/UI.Zoom,h=Height/UI.Zoom;
        UI.Round(g,Color.FromArgb(232,233,239),1,2,w-2,h-2,19);
        UI.Round(g,Color.White,1,1,w-2,h-3,19);
        if(kind==2){
            using(var p=new Pen(UI.Rule,1/UI.Zoom)){
                g.DrawLine(p,22,68,w-22,68);
                g.DrawLine(p,215,21,215,47);g.DrawLine(p,424,21,424,47);
            }
            UI.Symbol(g,0,24,22,UI.Hint);
            UI.Symbol(g,2,238,22,UI.Hint);
            UI.Symbol(g,3,449,22,UI.Hint);
        }else if(kind<2){
            UI.Symbol(g,kind,21,18,UI.Blue);
            UI.Text(g,kind==0?"电视连接地址":"电视绑定码",51,15,222,30,15,UI.Ink,true);
        }
    }
}
sealed class Hero:Control{
    readonly Image icon;
    public Hero(Image img){icon=img;DoubleBuffered=true;BackColor=UI.Canvas;}
    protected override void OnTextChanged(EventArgs e){base.OnTextChanged(e);Invalidate();}
    protected override void Dispose(bool disposing){if(disposing)icon.Dispose();base.Dispose(disposing);}
    protected override void OnPaint(PaintEventArgs e){
        var g=UI.Start(e,UI.Canvas);g.InterpolationMode=InterpolationMode.HighQualityBicubic;
        g.DrawImage(icon,2,5,60,60);
        UI.Text(g,"家庭曲库",76,1,300,39,26,UI.Ink,true);
        UI.Text(g,"OURKTV Home",79,38,126,26,14,UI.Hint,false,false,"Segoe UI");
        Readout.Draw(g,"0.11.1",189,51,1.6f,UI.Hint);
        bool on=Text=="服务运行中";
        int width=Text.Length>6?174:124;
        float x=Width/UI.Zoom-width-2;
        UI.Round(g,on?Color.FromArgb(224,245,232):Color.FromArgb(232,233,238),x,18,width,34,17);
        UI.Round(g,on?UI.Green:UI.Gray,x+15,31,8,8,4);
        UI.Text(g,Text,x+21,18,width-26,34,14,on?Color.FromArgb(18,119,58):UI.Hint,false,true);
    }
}
sealed class Lamp:Control{
    public Lamp(){BackColor=Color.White;DoubleBuffered=true;}
    protected override void OnPaint(PaintEventArgs e){
        var g=UI.Start(e,BackColor);
        UI.Round(g,ForeColor,2,2,10,10,5);
    }
}
sealed class SoftButton:Button{
    public string Style="plain";
    bool hover,down;
    public SoftButton(){
        FlatStyle=FlatStyle.Flat;FlatAppearance.BorderSize=0;UseVisualStyleBackColor=false;
        SetStyle(ControlStyles.UserPaint|ControlStyles.AllPaintingInWmPaint|ControlStyles.OptimizedDoubleBuffer|
                 ControlStyles.ResizeRedraw|ControlStyles.Opaque,true);
    }
    protected override void OnMouseEnter(EventArgs e){hover=true;base.OnMouseEnter(e);Invalidate();}
    protected override void OnMouseLeave(EventArgs e){hover=down=false;base.OnMouseLeave(e);Invalidate();}
    protected override void OnMouseDown(MouseEventArgs e){down=true;base.OnMouseDown(e);Invalidate();}
    protected override void OnMouseUp(MouseEventArgs e){down=false;base.OnMouseUp(e);Invalidate();}
    protected override void OnMouseCaptureChanged(EventArgs e){down=false;base.OnMouseCaptureChanged(e);Invalidate();}
    protected override void OnEnabledChanged(EventArgs e){hover=down=false;base.OnEnabledChanged(e);Invalidate();}
    protected override void OnPaint(PaintEventArgs e){
        // Paint every pixel, including the four areas outside the rounded shape.
        var g=UI.Start(e,BackColor);
        float w=Width/UI.Zoom,h=Height/UI.Zoom;
        bool primary=Style=="primary",link=Style=="link",danger=Style=="danger",soft=Style=="soft";
        Color fg=primary?Color.White:danger?Color.FromArgb(203,52,50):link||soft?UI.Blue:UI.Ink;
        Color fill=primary?Color.FromArgb(0,116,241):soft?Color.FromArgb(232,242,255):link?BackColor:Color.White;
        if(!Enabled){fg=UI.Gray;fill=link?BackColor:Color.FromArgb(236,237,241);}
        else if(down)fill=primary?Color.FromArgb(0,88,195):Color.FromArgb(216,228,244);
        else if(hover)fill=primary?Color.FromArgb(0,100,218):danger?Color.FromArgb(255,236,235):Color.FromArgb(225,237,254);
        if(!link&&!soft&&!primary)UI.Round(g,Color.FromArgb(225,226,232),1,2,w-2,h-2,11);
        UI.Round(g,fill,1,1,w-2,h-3,link?8:11);
        UI.Text(g,Text,0,-.5f,w,h,link?13:14,fg,primary,true);
        if(Focused&&ShowFocusCues)using(var path=UI.Shape(new RectangleF(3,3,w-6,h-7),8))
        using(var pen=new Pen(primary?Color.White:UI.Blue,1.4f))g.DrawPath(pen,path);
    }
}

// Fixed 5 x 7 LCD cells are rendered from rows of five bits. No installed font required.
sealed class Readout:Control{
    static readonly byte[][] rows={
        new byte[]{14,17,19,21,25,17,14}, new byte[]{4,12,4,4,4,4,14},
        new byte[]{14,17,1,2,4,8,31},new byte[]{30,1,1,14,1,1,30},
        new byte[]{2,6,10,18,31,2,2},new byte[]{31,16,16,30,1,1,30},
        new byte[]{14,16,16,30,17,17,14},new byte[]{31,1,2,4,8,8,8},
        new byte[]{14,17,17,14,17,17,14},new byte[]{14,17,17,15,1,1,14}
    };
    readonly float pitch;
    public Readout(float p){pitch=p;DoubleBuffered=true;BackColor=Color.White;}
    protected override void OnTextChanged(EventArgs e){base.OnTextChanged(e);Invalidate();}
    public static float Draw(Graphics g,string s,float x,float cy,float step,Color color){
        float ystep=step>3?step*1.22f:step*1.1f;
        float top=cy-3.5f*ystep;
        using(var inactive=new SolidBrush(step>3?Color.FromArgb(182,199,176):step>=1.7f?Color.FromArgb(198,212,192):Color.FromArgb(224,229,223)))
        using(var active=new SolidBrush(color)){
            foreach(char ch in s){
                if(ch==':'){
                    for(int y=2;y<=4;y+=2)g.FillRectangle(active,x+step*.3f,top+y*ystep,step,ystep);
                    x+=step*3;continue;
                }
                if(ch=='.'||ch==','){
                    g.FillEllipse(active,x+step*.34f,top+ystep*5.68f,step*1.38f,step*1.38f);
                    if(ch==',')g.FillRectangle(active,x+step*.3f,top+ystep*6.6f,step*.7f,step*1.1f);
                    x+=step*3;continue;
                }
                if(ch<'0'||ch>'9')continue;
                var glyph=rows[ch-'0'];
                for(int y=0;y<7;y++)for(int k=0;k<5;k++){
                    var brush=(glyph[y]&(16>>k))!=0?active:inactive;
                    var r=new RectangleF(x+k*step,top+y*ystep,step*.87f,ystep*.85f);
                    if(step>3){using(var path=UI.Shape(r,step*.23f))g.FillPath(brush,path);}
                    else g.FillRectangle(brush,r);
                }
                x+=step*6.15f;
            }
        }
        return x;
    }
    static void Glass(Graphics g,float x,float y,float w,float h,float radius){
        using(var shape=UI.Shape(new RectangleF(x,y,w,h),radius))
        using(var pane=new LinearGradientBrush(new RectangleF(x,y,w,h),Color.FromArgb(199,215,194),Color.FromArgb(218,230,208),90f)){
            pane.InterpolationColors=new ColorBlend{
                Colors=new[]{Color.FromArgb(183,202,179),Color.FromArgb(205,221,199),Color.FromArgb(217,230,208)},
                Positions=new[]{0f,.13f,1f}
            };
            g.FillPath(pane,shape);
            using(var border=new Pen(Color.FromArgb(68,85,109,80),.8f))g.DrawPath(border,shape);
        }
    }
    protected override void OnPaint(PaintEventArgs e){
        var g=UI.Start(e,BackColor);
        string s=Text??"";
        float x=0,cy=Height/UI.Zoom/2;
        if(pitch>3&&s.Length>0&&char.IsDigit(s[0])){
            float w=Width/UI.Zoom,h=Height/UI.Zoom;
            Glass(g,1,1,w-2,h-2,10);
            float cells=-1.15f;
            foreach(char c in s)cells+=c=='.'?3:6.15f;
            Draw(g,s,(w-cells*pitch)/2,cy,pitch,Color.FromArgb(32,52,43));return;
        }
        if(pitch>3){
            UI.Text(g,s,0,0,Width/UI.Zoom,Height/UI.Zoom,24,ForeColor,true);return;
        }
        using(var f=new Font("Microsoft YaHei UI",14,FontStyle.Regular,GraphicsUnit.Pixel))
        using(var b=new SolidBrush(ForeColor))
        using(var fmt=new StringFormat(StringFormat.GenericTypographic)){
            fmt.FormatFlags|=StringFormatFlags.MeasureTrailingSpaces;
            fmt.LineAlignment=StringAlignment.Center;
            g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;
            foreach(string part in System.Text.RegularExpressions.Regex.Split(s,"([0-9]+(?::[0-9]{2})?)")){
                if(part.Length==0)continue;
                if(char.IsDigit(part[0])){
                    float w=(part.Length*6.15f-1.15f-(part.Contains(":")?3.15f:0))*pitch+10;
                    UI.Round(g,Color.FromArgb(222,233,216),x,cy-11,w,22,5);
                    Draw(g,part,x+5,cy,pitch,Color.FromArgb(30,49,39));
                    x+=w;continue;
                }
                g.DrawString(part,f,b,new PointF(x,cy),fmt);
                x+=g.MeasureString(part,f,1000,fmt).Width;
            }
        }
    }
}
