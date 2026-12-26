// Analytic two-link IK and shaded perspective geometry. Scene units are virtual metres.
export const limit=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i])
const scale=(p,k)=>p.map(x=>x*k),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const plus=(p,a,k)=>[p[0]+a[0]*k,p[1]+a[1]*k,p[2]+a[2]*k]
const norm=v=>scale(v,1/(Math.hypot(...v)||1))
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x], up=[0,1,0],tau=Math.PI*2
export function solve(c) {
 const p=[-.09+.42*c.x,.056+.287*c.y,-.13+.3*c.z],o=[-.345,.155,-.18]
 const wrist=plus(p,up,.213),diff=sub(wrist,o),horizontal=norm([diff[0],0,diff[2]])
 const dir=norm(diff),normal=cross(horizontal,up),perp=cross(normal,dir)
 const d=Math.hypot(...diff),l1=.46,l2=.426
 const a=(l1*l1-l2*l2+d*d)/(2*d),b=Math.sqrt(Math.max(0,l1*l1-a*a))
 return {p,o,wrist,elbow:plus(plus(o,dir,a),perp,b),horizontal,normal}
}
export function command(hand) {
 if(!hand)return null
 const [x,y,z]=[0,1,2].map(k=>[0,5,9,13,17].reduce((s,j)=>s+hand[j][k],0)/5)
 const span=Math.hypot(...sub(hand[4],hand[8]))*1e3
 return {x:limit((x+.15)/.28),y:limit((.185-y)/.28),z:limit((.725-z)/.125),grip:limit((span-40)/75),span}
}
const dark=['#11181f','#405365','#1a2b39','#0a141f','#070f16']
const trim=['#283441','#acbbc3','#8497a8','#354453','#182431']
const body=['#8c9faa','#eef4f6','#d5e3ea','#8ea6b9','#546b80']
const ceramic=['#afbfcb','#ffffff','#eaf2f5','#b8cedb','#708ba0']
const mint=['#0f695d','#c0fff3','#6ffbdb','#19c6a1','#036b60']
const dots=Array.from({length:24},(_,i)=>[Math.cos(tau*i/24),Math.sin(tau*i/24)])
const aqua='#72f5cc',blue='#86caff'
export function drawArm(ctx,w,h,c,history=[],yaw=.23,tilt=.49,scene) {
 const {p,o,wrist,elbow,horizontal:axis,normal}=solve(c)
 const u=Math.min(w/675,h/566),cz=Math.cos(yaw),sz=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt)
 const focus=[-.023,.269,-.045],cam=[sz*ct,st,cz*ct],eye=plus(focus,cam,2.55)
 const cx=[cz,0,-sz],cy=cross(cam,cx)
 function project(q){
  const a=sub(q,focus),d=dot(a,cam),v=u*545*2.55/(2.55-d)
  return [w*.495+dot(a,cx)*v,h*.503-dot(a,cy)*v,d,v]
 }
 if(scene){
  scene.project=(x,z,y=0)=>project([-.09+.42*x,y,-.13+.3*z])
  scene.unproject=(x,y)=>{
   const ax=(x-w*.495)/(545*u*2.55),ay=-(y-h*.503)/(545*u*2.55)
   const D=plus(plus(scale(cam,-1),cx,ax),cy,ay)
   const q=plus(eye,D,-eye[1]/D[1])
   return {x:limit((q[0]+.09)/.42),z:limit((q[2]+.13)/.3)}
  }
 }
 const G=ctx.createRadialGradient(w*.52,h*.38,0,w*.46,h*.36,w*.8)
 G.addColorStop(0,'#18343c');G.addColorStop(.55,'#102027');G.addColorStop(1,'#081017')
 ctx.fillStyle=G;ctx.fillRect(0,0,w,h);ctx.lineJoin='round';ctx.lineCap='round'
 function path(pts,fill,stroke,width=1,closed=true) {
  ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1])
  for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1])
  if(closed)ctx.closePath()
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}
 }
 const line=(a,b,s,n=1)=>path([project(a),project(b)],null,s,n*u,false)
 function ring(p,r,A,B,fill,stroke,width){
  path(dots.map(([x,y])=>project(plus(plus(p,A,x*r),B,y*r))),fill,stroke,width)
 }
 function disk(p,r,col){
  ctx.fillStyle=col;ctx.beginPath();ctx.arc(p[0],p[1],r,0,tau);ctx.fill()
 }
 function glow(x,r,color){
  const p=project(x),g=ctx.createRadialGradient(p[0],p[1],0,p[0],p[1],r*u)
  g.addColorStop(0,color);g.addColorStop(1,'#00000000');disk(p,r*u,g)
 }
 for(let k=-15;k<=15;k++){
  const n=k*.10,col=k%5?'#7acab715':'#9adccb29'
  line([n,0,-1.5],[n,0,1.5],col);line([-1.5,0,n],[1.5,0,n],col)
 }
 const X=[1,0,0],Z=[0,0,1]
 for(let k=-8;k<=8;k+=2)for(let j=-7;j<7;j+=2)disk(project([k/10,0,j/10]),u*1.3,'#94d3c650')
 const floor=[p[0],.002,p[2]],base=[o[0],0,o[2]]
 for(let i=12;i>=1;i--)ring(base,.084+.007*i,X,Z,'#050c162a')
 ring(base,.152,X,Z,null,'#a9e3ef55',1.3*u)
 // Raised aluminium calibration bed with chamfered edges, mounting holes and a replaceable inlay.
 const rim=[[-.173,-.195],[-.148,-.22],[.392,-.22],[.417,-.195],[.417,.235],[.392,.26],[-.148,.26],[-.173,.235]]
 const plane=y=>rim.map(([x,z])=>project([x,y,z]))
 const deep=plane(-.026),raised=plane(-.006),top=plane(0)
 const f=ctx.createLinearGradient(0,h*.60,0,h*.98);f.addColorStop(0,'#38535f');f.addColorStop(1,'#182831')
 path(deep,'#091619')
 for(let i=0;i<8;i++){
  const j=(i+1)%8
  path([deep[i],deep[j],raised[j],raised[i]],i%2?'#192c37':'#0b1b25','#050e16',.4*u)
  path([raised[i],raised[j],top[j],top[i]],i%2?'#59717a':'#374e5b','#0f2428',.5*u)
 }
 path(top,f,'#749399',u*.8)
 const screws=[[-.146,-.193],[-.146,.233],[.390,-.193],[.390,.233]]
 for(const [x,z] of screws){
  ring([x,.001,z],.010,X,Z,'#0c1c21','#7995a1',u)
  ring([x,.001,z],.005,X,Z,'#49616a')
 }
 for(let i=-2;i<=6;i++)for(let j=-3;j<=4;j++){
  disk(project([.018+i*.05,.002,.018+j*.05]),u*1.8,'#73909d88')
  disk(project([.018+i*.05,.002,.018+j*.05]),u*1.18,'#112028')
 }
 for(let i=0;i<22;i++){
  const x=-.09+i*.02;line([x,0,.195],[x,0,.195+(i%5===0?.013:.007)],'#92b2b7',1.3)
 }
 const ramp=[[-.09,.002,-.13],[.33,.002,-.13],[.33,.002,.17],[-.09,.002,.17]]
 path(ramp.map(project),'#76edce05','#77cdb14d',1.2*u)
 for(let a of ramp){
  for(let k of [0,2]) { const b=[...a];b[k]+=a[k]<0?.032:-.032;line(a,b,'#66e8c081',2) }
 }
 const world=(a,y=0)=>[-.09+.42*a.x,y,-.13+.30*a.z]
 if(scene){
  const at=world(scene.target,.002),hot=scene.hot||scene.done
  const size=hot?.075:.070
  glow(at,85,hot?'#37ffbeaa':'#37ffbf65')
  ring(at,size+.013,X,Z,'#42eabe08','#52e6b978',1.2*u)
  ring(at,size,X,Z,hot?'#51dcbfcc':'#2ca98450',hot?'#e8fff9':'#72ffd5',3.6*u)
  ring(at,size-.018,X,Z,null,'#7affdcc9',1.3*u)
  for(const A of [X,Z])line(plus(at,A,-.018),plus(at,A,.018),'#bcffe5',2.2)
  const start=world(scene.disk,.006),len=Math.hypot(...sub(at,start))
  if(!scene.holding&&!hot&&len>.18){
   const a=norm(sub(at,start)),side=cross(up,a)
   ctx.setLineDash([4*u,6*u])
   line(plus(start,a,.061),plus(at,a,-.106),'#91ffeea0',2)
   ctx.setLineDash([])
   for(const d of [1,-1])line(plus(at,a,-.099),plus(plus(at,a,-.121),side,.012*d),'#91ffeeaa',2)
  }
  const under=world(scene.disk,.001)
  for(let j=0;j<7;j++)ring(under,.034+j*.004,X,Z,'#000c151a')
  if(!scene.holding&&!scene.done)ring(under,.061,X,Z,'#cf841e25','#ffd38cbd',1.7*u)
 }
 for(let i=1;i<history.length;i++){
  const a=solve(history[i-1]).p,b=solve(history[i]).p
  const a0=[a[0],0,a[2]],b0=[b[0],0,b[2]]
  ctx.globalAlpha=(i/history.length)**.75
  line(a,b,'#37d7a933',7);line(a,b,'#6effce',2.1)
  line(a0,b0,'#58c5b84d',1.4);ctx.globalAlpha=1
 }
 glow(floor,76,'#4affcf38')
 ring(floor,.011+.035*c.grip,X,Z,'#61ecbb17','#6df9d0',1.8*u)
 ring(floor,.075,X,Z,null,'#65ebc566',1.2*u)
 for(let n of [X,Z])line(plus(floor,n,-.064),plus(floor,n,.064),'#63ebc590',1.2)
 path([project(p),project(plus(floor,X,.011+.035*c.grip)),project(plus(floor,X,-.011-.035*c.grip))],'#5cfcda14')
 glow(floor,18,'#43ffccc9')
 ctx.setLineDash([4*u,5*u]);line(p,floor,'#91ffe8b4',1.6);ctx.setLineDash([])
 const layers=[]
 function part(at,draw,bias=0){layers.push([project(at)[2]+bias,draw])}
 function cap(q,A,B,r,material){
  const m=project(q),k=r*m[3]
  const g=ctx.createLinearGradient(m[0]-k*.62,m[1]-k,m[0]+k*.35,m[1]+k)
  g.addColorStop(0,material[1]);g.addColorStop(1,material[4]);ring(q,r,A,B,g,'#07162076',.6*u)
 }
 // The revolved profile is sliced at both apparent tangents and lit with a continuous axial gradient.
 function cyl(q,dir,t1,t2,r1,r2,S=body){
  const P=plus(q,dir,t1),T=plus(q,dir,t2),A=norm(cross(sub(eye,q),dir)),B=norm(cross(dir,A))
  const m=project(plus(P,A,r1)),n=project(plus(P,A,-r1))
  const g=ctx.createLinearGradient(...m.slice(0,2),...n.slice(0,2))
  const colors=m[1]<n[1]||Math.abs(m[1]-n[1])<u&&m[0]<n[0]?S:[...S].reverse()
  colors.forEach((a,k)=>g.addColorStop([0,.22,.44,.87,1][k],a))
  const top=[],bottom=[]
  for(const [x,y] of dots){
   let t=plus(scale(A,x),B,y)
   top.push(project(plus(T,t,r2)));bottom.push(project(plus(P,t,r1)))
  }
  const d=dot(dir,sub(eye,q))
  const first=d>t1?bottom.slice(0,13):bottom.slice(12).concat(bottom[0]).reverse()
  const last=d>t2?top.slice(12).concat(top[0]):top.slice(0,13).reverse()
  path([...first,...last],g,'#0b1c234a',.65*u)
  if(d>t2)cap(T,A,B,r2,S);if(d<t1)cap(P,A,B,r1,S)
 }
 function pieces(p,A,profile){
  if(dot(sub(eye,p),A)<0)profile.reverse()
  for(const [t1,t2,r1,r2,S]of profile)cyl(p,A,t1,t2,r1,r2,S)
 }
 function pivot(p,N,r,lit){
  const x=dot(sub(eye,p),N)>0?N:scale(N,-1)
  pieces(p,x,[
   [-r*.85,-r*.65,r*.76,r*.96,trim],[-r*.66,r*.50,r,r,ceramic],[r*.50,r*.64,r,r*.92,body],
   [r*.64,r*.73,r*.88,r*.88,dark],[r*.73,r*.77,r*.81,r*.81,lit?mint:trim],
   [r*.77,r*.84,r*.75,r*.75,dark],[r*.84,r*.90,r*.70,r*.65,trim],[r*.9,r*.94,r*.60,r*.60,dark]
  ])
  const v=plus(p,x,r*.94),A=norm(cross(x,up)),B=cross(x,A)
  for(let k=0;k<4;k++){
   let q=plus(plus(v,A,Math.cos(k*1.57)*r*.47),B,Math.sin(k*1.57)*r*.47)
   ring(q,r*.036,A,B,'#a4bcc5')
  }
  ring(v,r*.21,A,B,null,lit?aqua:'#bdccd2',u*1.1)
  ring(v,r*.087,A,B,lit?aqua:'#97acbb')
 }
 function link(P,T,r,tag){
  const L=Math.hypot(...sub(T,P)),a=norm(sub(T,P)),b=norm(cross(normal,a))
  pieces(P,a,[
   [.027,.051,r*1.09,r*1.06,trim],[.05,.068,r*1.05,r,dark],[.068,.075,r,r,mint],
   [.075,.087,r,r,trim],[.087,.118,r*1.04,r,ceramic],
   [.118,L-.092,r,r*.82,body],[L-.092,L-.073,r*.82,r*.86,ceramic],
   [L-.073,L-.056,r*.86,r*.86,dark],[L-.056,L-.027,r*.86,r,trim]
  ])
  let n=dot(normal,cam)>0?normal:scale(normal,-1)
  const on=(x,y)=>project(plus(plus(plus(P,a,x),n,r*(1.08-(x/L)*.26)),b,y))
  if(dot(n,cam)>.4){
   for(let m=0;m<4;m++)path([on(.157+m*.010,-r*.27),on(.152+m*.010,r*.27)],null,'#263741b0',1.8*u,false)
   const center=on(L-.15,0),e=on(L-.14,0)
   ctx.save();ctx.translate(center[0],center[1]);let angle=Math.atan2(e[1]-center[1],e[0]-center[0]);if(Math.abs(angle)>1.57)angle+=Math.PI
   ctx.rotate(angle);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#2f4854';ctx.font='bold '+Math.max(u*10,5)+'px monospace';ctx.fillText(tag,0,0);ctx.restore()
  }
 }
 part(base,()=>pieces(base,up,[
  [.0,.013,.117,.117,dark],[.013,.023,.116,.105,trim],[.023,.031,.106,.106,mint],
  [.031,.050,.106,.097,dark],[.05,.064,.095,.093,ceramic],[.064,.108,.093,.075,body],
  [.108,.128,.076,.076,dark]
 ]),-.15)
 part(o,()=>link(o,elbow,.052,'01'),-.4)
 part(plus(elbow,sub(wrist,elbow),.5),()=>link(elbow,wrist,.045,'02'),-.4)
 part(o,()=>pivot(o,normal,.076,false),.03)
 part(elbow,()=>pivot(elbow,normal,.069,true),.022)
 if(scene){
  const q=world(scene.disk,scene.disk.y),gold=['#8b5115','#ffdc80','#ffb535','#ce6a13','#673410']
  const brass=['#ed9a26','#fff3b8','#ffe3a0','#f9a640','#8c4a11']
  part(q,()=>{
   pieces(q,up,[[0,.005,.032,.036,brass],[.005,.011,.036,.036,gold],[.011,.014,.036,.036,dark],[.014,.054,.036,.036,gold],[.054,.057,.036,.036,brass],[.057,.075,.036,.036,gold],[.075,.079,.036,.032,brass]])
   const top=plus(q,up,.079)
   ring(top,.024,X,Z,'#ad5712','#ffeca3',1.5*u)
   ring(top,.015,X,Z,'#fdb643','#76471b',.9*u)
   ring(top,.009,X,Z,'#ffe69f')
  },-.022)
 }
 part(wrist,()=>{
  pieces(wrist,up,[[-.118,-.097,.051,.051,dark],[-.097,-.080,.055,.050,trim],[-.080,-.074,.051,.051,mint],[-.074,-.058,.050,.048,dark],[-.058,-.025,.047,.04,body]])
  pivot(wrist,normal,.055,true)
  function box(q,x,y,z,palette){
   const pts=[]
   for(let i=0;i<8;i++)pts.push(plus(plus(plus(q,axis,(i&1?x:-x)/2),up,(i&2?y:-y)/2),normal,(i&4?z:-z)/2))
   const faces=[[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]]
   for(const [k,A]of [normal,up,axis].entries()){
    const i=dot(sub(eye,q),A)>0?1:0
    path(faces[2*k+i].map(j=>project(pts[j])),palette[[2,1,3][k]],'#0f242b8c',.6*u)
   }
  }
  const half=.013+.052*c.grip
  box(plus(p,up,.085),.176,.038,.057,dark)
  box(plus(plus(p,up,.085),normal,.029),.144,.006,.003,trim)
  for(const d of [-1,1]){
   const a=plus(p,axis,d*half)
   box(plus(a,up,.061),.041,.022,.043,trim)
   box(plus(a,up,.032),.017,.055,.034,ceramic)
   box(plus(a,up,.008),.021,.027,.033,dark)
   box(plus(plus(a,axis,-d*.010),up,.008),.004,.022,.032,mint)
  }
 },.016)
 layers.sort((a,b)=>a[0]-b[0]).forEach(x=>x[1]())
 const tip=project(p)
 if(!scene?.holding){glow(p,22,'#72ffdf71');disk(tip,3.4*u,aqua)}
 // Short local axis triad, shown in the same projection as the arm.
 const cc=[37*u,h-32*u]
 for(const [a,name,col]of [[X,'X','#ffac75'],[up,'Y',aqua],[Z,'Z',blue]]){
  const dx=dot(a,cx)*25*u,dy=-dot(a,cy)*25*u
  path([cc,[cc[0]+dx,cc[1]+dy]],null,col,1.7*u,false)
  ctx.fillStyle=col;ctx.font='600 '+Math.max(8,u*10)+'px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(name,cc[0]+dx*1.39,cc[1]+dy*1.39)
 }
 return p
}
