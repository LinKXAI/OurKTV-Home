// QR Model 2, versions 2-L and 3-L, byte mode, mask 0 (one RS block).
function qr(text){
 if(text.length>53||/[^ -~]/.test(text))throw Error()
 const large=text.length>32,size=large?29:25,data=large?55:34,ecc=large?15:10
 let bits='0100',bin=(v,n)=>('00000000'+v.toString(2)).slice(-n)
 bits+=bin(text.length,8)
 for(let c of text)bits+=bin(c.charCodeAt(0),8)
 bits+='0000'
 let a=bits.match(/.{8}/g).map(v=>parseInt(v,2)),p=0
 while(a.length<data)a.push(p++%2?17:236)
 function mul(a,b){let n=0;while(b){if(b&1)n^=a;b>>=1;a=a<<1^(a&128?285:0)}return n}
 let g=[1],r=1
 for(let i=0;i<ecc;i++){g.push(0);for(let j=g.length-1;j;j--)g[j]^=mul(r,g[j-1]);r=mul(r,2)}
 let t=a.concat(Array(ecc).fill(0))
 for(let i=0;i<data;i++){let x=t[i];g.forEach((c,j)=>t[i+j]^=mul(x,c))}
 bits=a.concat(t.slice(data)).map(x=>bin(x,8)).join('')
 let m=Array.from({length:size},()=>Array(size).fill(null))
 function mark(x,y,n){for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)if(m[y+i]&&x+j>=0&&x+j<size){let d=Math.max(Math.abs(i),Math.abs(j));m[y+i][x+j]=+(d!==n&&d!==n-2)}}
 for(let i=0;i<size;i++)m[i][6]=m[6][i]=1-i%2
 mark(3,3,4);mark(size-4,3,4);mark(3,size-4,4)
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)m[size-7+y][size-7+x]=+(Math.max(Math.abs(y),Math.abs(x))!==1)
 for(let i=0;i<15;i++){
 let v=0x77c4>>i&1
 if(i<8)m[i<6?i:i+1][8]=v;else m[8][i===8?7:14-i]=v
 if(i<8)m[8][size-1-i]=v;else m[size-15+i][8]=v
 }
 m[size-8][8]=1
 let k=0,up=true
 for(let x=size-1;x>0;x-=2){if(x===6)x--
 for(let j=0;j<size;j++)for(let i=x;i>=x-1;i--){let y=up?size-1-j:j;if(m[y][i]===null)m[y][i]=(bits[k++]|0)^+((i+y)%2===0)}
 up=!up}
 return m
}