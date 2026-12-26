const PI=Math.PI,rad=PI/180,T=PI*2,amber='#ffbd64',aqua='#63eaca',font='monospace'
export const clip=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
export function vector(a){return [Math.cos(rad*a),Math.sin(rad*a)]}
export function polar(x,y,a){const [c,s]=vector(a);return [x*c-y*s,x*s+y*c]}
export function pose(x,y,a){return {x,y,a}}
export function goal(st,side,depth=0){return pose(...polar(side?40:depth-63,0,st.angle),st.angle)}
export function local(p,a){return polar(p.x,p.y,-a)}
const steel=['#778991','#d6e6f1','#819aa2','#364d5d','#12232e','#495f6a','#a4b9c3'],black=['#2d4755','#6b8997','#334e5e','#162634','#08111a','#182e3c','#435c67'],gold=['#ba7832','#fff2b5','#fac16f','#b46b24','#683613','#a45c19','#d29d51'],jade=['#369484','#c2fff1','#6df4d4','#269e90','#093d3b','#1c6964','#69c9bb']
function size(canvas){
 const d=Math.min(devicePixelRatio||1,2),w=Math.round(canvas.clientWidth*d),h=Math.round(canvas.clientHeight*d)
 if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h}
 return [canvas.getContext('2d'),w,h]
}
function line(g,x,y,X,Y,col,w=.6){
 g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.strokeStyle=col;g.lineWidth=w;g.stroke()
}
function oval(g,x,y,a,b,col,border,width=.48){
 g.beginPath();g.ellipse(x,y,a,b,0,0,T)
 if(col){g.fillStyle=col;g.fill()} if(border){g.lineWidth=width;g.strokeStyle=border;g.stroke()}
}
function label(g,s,x,y,n,c,align='center'){
 g.fillStyle=c;g.font='600 '+n+'px '+font;g.textAlign=align;g.textBaseline='middle';g.fillText(s,x,y)
}
function grad(g,r,p){
 const f=g.createLinearGradient(0,-r,0,r)
 ;[0,.13,.25,.47,.8,.95,1].forEach((k,i)=>f.addColorStop(k,p[i]));return f
}
function halo(g,x,y,r,c){
 const f=g.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,c);f.addColorStop(1,c.slice(0,7)+'00');g.fillStyle=f;g.fillRect(x-r,y-r,r*2,r*2)
}
// Cylindrical sections in local shaft coordinates. The elliptical end faces, collars,
// lamp rings, fasteners and engaged depth are drawn separately for each component.
function tool(g,p,side,ready,st){
 const tone=side?aqua:amber,alloy=side?jade:gold,k=side?-1:1
 g.save();g.translate(p.x,p.y);g.rotate(p.a*rad)
 g.save();g.translate(0,4);g.shadowColor='#000';g.shadowBlur=20
 oval(g,0,8,55,22,'#020a0cbb');g.restore()
 g.scale(k,1)
 const part=(x1,x2,r,pal,cap,rx=.22)=>{
  const d=r*rx,m=grad(g,r,pal)
  g.beginPath();g.ellipse(x1,0,d,r,0,PI/2,PI*1.5);g.lineTo(x2,-r);g.ellipse(x2,0,d,r,0,-PI/2,PI/2);g.closePath();g.fillStyle=m;g.fill()
  g.strokeStyle='#090f16b5';g.lineWidth=.38;g.stroke()
  oval(g,x2,0,d,r,cap||'#253842',pal[6],.4)
 }
 const lamp=(x,r,power)=>{
  g.save();g.shadowColor=tone;g.shadowBlur=power?17:7;part(x,x+2.5,r,alloy)
  oval(g,x+1,0,r*.22,r,null,tone,1);g.restore()
 }
 part(-68,-48,10,black)
 for(let i=-67;i<-52;i+=3.4)part(i,i+2.3,10.3,black)
 part(-53,-42,15,steel);part(-48,-38,18,black)
 part(-40,4,22,black)
 for(let i=-39;i<-21;i+=3.5)part(i,i+2.8,23,steel)
 lamp(-19,22.4,ready);part(-16,12,22,steel)
 part(-15,9,22.1,black)
 for(let i=0;i<5;i++)line(g,-13,-16+i*.87,7,-16+i*.87,'#91afbb66',.28)
 g.save(); g.scale(k,1)
 const cx=side?3:-3
 g.fillStyle='#08141f';g.beginPath();g.roundRect(cx-10,-6,20,12,2);g.fill();g.strokeStyle='#839ba966';g.lineWidth=.5;g.stroke()
 label(g,(side?'R':'L')+'0'+(st.level+1),cx,0,6,tone)
 g.restore()
 for(let y of [-15,14]){oval(g,-12,y,1.8,1.5,'#0d1a22','#b7d5dca4');line(g,-13,y+.55,-11,y-.55,'#bdc9cc',.45)}
 part(12,18,24,steel);part(17,21,25,black);lamp(20,25,ready)
 if(!side){
  part(22,29,24,alloy);part(28,33,20,black)
  part(32,36,17,steel);part(35,61,11.7,gold)
  for(let x of [38,42,46])part(x,x+1.3,11.9,black)
  part(57,61,11.9,alloy);part(61,63,10,steel,'#523318')
  line(g,34,-6,60,-6,'#fff4bd',.85)
  line(g,35,2,59,2,'#764015',1.5)
  for(let x of [51,54,57])line(g,x,1,x,4,'#f5c77f',.55)
 }else{
  part(22,32,24,black)
  for(let i=0;i<8;i++)line(g,23+i,12,25+i,-14,'#aabbca55',.7)
  part(31,36,25,steel);part(36,40,25,alloy,'#183539')
  oval(g,40.4,0,4.9,21,'#284751','#9ae6dd')
  oval(g,40.4,0,3.7,16,'#041118',ready?aqua:'#60858a',.85)
  for(let i of [-18.7,18.7])oval(g,40.5,i,.85,1.4,'#081518','#c2ece5',.28)
 }
 g.restore()
}
function dock(g,st,t){
 const side=st.phase===0,c=side?aqua:amber
 g.save();g.rotate(st.angle*rad)
 g.setLineDash([2,3]);line(g,-174,0,174,0,'#81b7c792',.6);g.setLineDash([])
 for(const x of [-1,1])for(const y of [-1,1]){
  line(g,x*9,y*33,x*4,y*33,'#5f8fa6',.7);line(g,x*4,y*33,x*4,y*28,'#5f8fa6',.7)
 }
 if(st.phase<2){
  const xx=side?0:-100,ww=side?82:75
  g.beginPath();g.roundRect(xx,-25,ww,50,5);g.fillStyle=c+'09';g.fill()
  g.strokeStyle=c+'bb';g.lineWidth=.9;g.setLineDash([3,2]);g.stroke();g.setLineDash([])
  for(let yy of [-1,1]){
   line(g,xx+ww*.5-6,yy*28,xx+ww*.5+6,yy*28,c,.7)
   line(g,xx+ww*.5,yy*25,xx+ww*.5,yy*31,c,.9)
  }
  if(!side){line(g,-25,-12,-2,-12,c+'aa');line(g,-25,12,-2,12,c+'aa')}
 }
 if(st.phase>0){
  for(let v of [-1,1]){
   const y=v>0?24:-30
   g.fillStyle='#124540';g.beginPath();g.roundRect(13,y,59,6,1);g.fill()
   line(g,17,v*27,68,v*27,aqua,.8)
  }
 }
 g.restore()
}
function cable(g,p,i){
 const k=i?1:-1,[x,y]=polar(62*k,0,p.a)
 g.save();g.beginPath();g.moveTo(p.x+x,p.y+y);g.bezierCurveTo(p.x+1.65*x,p.y+1.65*y,k*182,16*k,k*290,22*k)
 for(let [w,col]of [[17,'#010810'],[15,'#314452'],[13,'#142532'],[10,'#243441'],[8,'#11212c'],[2,'#89a6b51e']]){
  g.lineWidth=w;g.strokeStyle=col;g.stroke()
 }
 g.restore()
}
export function world(canvas,st,t){
 const [g,w,h]=size(canvas),u=Math.min(w/386,h/207)
 if(!u)return
 const back=g.createRadialGradient(w/2,h/2,1,w/2,h/2,w*.7);back.addColorStop(0,'#17313a');back.addColorStop(.6,'#0c1b26');back.addColorStop(1,'#08121b')
 g.fillStyle=back;g.fillRect(0,0,w,h);g.save();g.translate(w/2,h/2);g.scale(u,u)
 const X=w/u/2,Y=h/u/2
 for(let i=-300;i<300;i+=10){
  const c=i%50?'#45758020':'#46788839'
  line(g,i,-Y,i,Y,c,.3);line(g,-X,i,X,i,c,.3)
  if(i%50===0)for(let j=-200;j<220;j+=50){line(g,i-1.7,j,i+1.7,j,'#7397a872',.4);line(g,i,j-1.7,i,j+1.7,'#7397a872',.4)}
 }
 for(let i=-175;i<=175;i+=5)line(g,i,Y-9,i,Y-(i%25?11:13),'#4c7a8999',.5)
 for(let sign of [-1,1])for(let j=-65;j<=65;j+=5)line(g,sign*(X-5),j,sign*(X-(j%25?7:9)),j,'#4c7a8999',.5)
 dock(g,st,t)
 const [l,r]=st.display
 cable(g,l,0);cable(g,r,1)
 for(let [i,p]of [l,r].entries()){
  halo(g,p.x,p.y,64,i?'#3bd6bc21':'#eca8451e')
  if(st.active===i&&st.mode==='manual'){
   const c=i?aqua:amber
   g.save();g.translate(p.x,p.y);g.rotate(p.a*rad)
   for(let s of [-1,1])line(g,-12,s*29,9,s*29,c,1.1)
   g.restore()
  }
 }
 tool(g,l,0,st.phase>=2,st);tool(g,r,1,st.phase>0,st)
 // Display the tip moving through the socket in a cutaway gauge, without implying contact forces.
 if(st.phase>=2){
  g.save();g.rotate(st.angle*rad)
  g.fillStyle='#0a171ad9';g.fillRect(0,-4,24,8)
  g.fillStyle=amber;g.fillRect(0,-2.7,st.depth,5.4)
  for(let y of [-1,1])line(g,0,y*4,24,y*4,aqua,.65)
  for(let i=0;i<=24;i+=4)line(g,i,-4,i,-2.8,aqua,.45)
  g.restore()
 }
 const si=st.phase===0?1:0,origin=st.display[si],end=goal(st,si,st.phase>=2?24:0),col=si?aqua:amber
 if(st.phase<3){
  const dx=end.x-origin.x,dy=end.y-origin.y,d=Math.hypot(dx,dy)
  if(d>22){
   const a=Math.atan2(dy,dx)
   g.save();g.translate(origin.x,origin.y);g.rotate(a)
   const x0=clip(d*.33,14,38)
   for(let i=0;i<3;i++){
    const x=x0+7*i
    g.globalAlpha=.48+.52*(1+Math.sin(5*t-i*1.4))/2
    line(g,x,-3.5,x+3.5,0,'#051119',3);line(g,x,3.5,x+3.5,0,'#051119',3)
    line(g,x,-3.5,x+3.5,0,col,1.45);line(g,x,3.5,x+3.5,0,col,1.45)
   }
   g.restore()
  }
 }else{
  const f=clip((t-st.wonAt)/.85,0,1)
  g.globalAlpha=1-f;oval(g,0,0,39+f*57,39+f*57,null,aqua,1.4);g.globalAlpha=1
 }
 if(st.hold>0&&st.phase===2){
  g.save();g.beginPath();g.arc(0,0,38,-PI/2,T*st.hold-PI/2);g.strokeStyle=aqua;g.lineWidth=2;g.stroke();g.restore()
 }
 g.restore()
}
export function scope(canvas,st){
 const [g,w,h]=size(canvas),z=Math.min(w/148,h/105)
 if(!z)return
 g.clearRect(0,0,w,h);g.save();g.translate(w/2,h/2);g.scale(z,z)
 const m=st.reading,c=st.phase===0?aqua:amber
 for(let r of [12,23,34,44])oval(g,0,0,r,r,null,'#2b4655',.6)
 for(let i=0;i<36;i++){
  const [x,y]=vector(i*10)
  line(g,x*41,y*41,x*44,y*44,i%9?'#335769':'#74a6b6',i%9?.6:1.2)
 }
 for(let i of [-1,1]){
  line(g,i*5,0,i*62,0,'#406171',.55);line(g,0,i*5,0,i*48,'#406171',.55)
 }
 oval(g,0,0,9,9,'#60ffcb14','#75e4cd',.65)
 const t=m.angle*rad,f=clip(9/m.tol,0,2),d=Math.hypot(m.dx,m.dy),a=Math.min(f,34/Math.max(d,.1))
 g.translate(m.dx*a,m.dy*a);g.rotate(t)
 line(g,-12,0,12,0,c,1.5);line(g,0,-6,0,6,c,1)
 oval(g,0,0,3.5,3.5,c)
 g.restore()
}
