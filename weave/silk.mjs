// Five strings with fixed end points. One step = 1/30 s in the virtual scene.
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
export const ink=['#66f5d8','#ffb078']
const {PI,sin,cos,hypot}=Math,T=PI*2,N=52
const fraction=(a,b,t)=>a+(b-a)*t
const mix=(a,b,t)=>a.map((p,k)=>fraction(p,b[k],t))
const length=(a,b)=>hypot(...a.map((v,i)=>v-b[i]))
const avg=a=>a[0].map((_,i)=>a.reduce((s,p)=>s+p[i],0)/a.length)
const fingers=[4,8,12,16,20]
const colors=['#72ffdf','#60e1ff','#ac90ff','#fa8b9d','#ffb67e']
export const project=([x,y,z])=>[380.46676636*x/z+320.47305298,380.02731323*y/z+238.19136047]
export function mapPalm(a,j,cam=false){
 // Keep space between the two shuttles during a close handover.
 const base=avg([0,5,9,13,17].map(i=>a[i]))
 const gap=length(a[4],a[8])
 const spread=cam?clamp((gap/Math.max(.02,length(a[5],a[17]))-.21)/1.2):clamp((gap-.024)/.079)
 const [u,v]=cam?base:project(base)
 const x=cam?clamp(u,.11,.89):(j===0?.132+(u-150)*.00155:.844+(u-373)*.00083)
 const y=cam?clamp(v,.16,.84):.48+(v-233)*.0023
 const z=cam?0:(.83-base[2])*.56
 const scale=cam?clamp(.064/Math.max(.02,length(a[5],a[17])),.18,1.3):.82
 const joint=a.map(p=>[x+(p[0]-base[0])*scale,y+(p[1]-base[1])*scale*1.7,z+(base[2]-p[2])*scale])
 return {x,y,z,spread,gap:cam?null:gap,tip:fingers.map(k=>joint[k]),joint}
}
export function shuttle(x,y,j,spread=1,roll=0,depth=0){
 const r=.034+.082*spread,s=1-2*j
 const tip=fingers.map((_,i)=>{
  const a=(i-2)*.61+roll
  return [x+s*(cos(a)*r*.59-.025),y+r*1.35*sin(a),depth+.036*cos(a)]
 })
 return {x,y,z:depth,spread,tip}
}
export function lines(c,pts,col,w){
 c.strokeStyle=col;c.lineJoin='round';c.lineCap='round';c.lineWidth=w
 for(let i=0;i<5;i++){
  c.beginPath();c.moveTo(...pts[0])
  for(let k=1;k<=4;k++)c.lineTo(...pts[4*i+k])
  c.stroke()
 }
 c.beginPath()
 for(let i=5;i<=17;i+=4)c.lineTo(...pts[i])
 c.stroke()
}
function circle(c,x,y,r,col){
 c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,T);c.fill()
}
function glow(c,x,y,r,col){
 const g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,col+'d0');g.addColorStop(.16,col+'46');g.addColorStop(.54,col+'11');g.addColorStop(1,col+'00')
 c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}
function stroke(c,s,width,alpha){
 c.strokeStyle=s;c.globalAlpha=alpha;c.lineWidth=width;c.stroke()
}
// Artistic driving force plus damping, nearest-neighbour tension and pinned fingertips.
export class Silk{
 constructor(){
  this.pos=Array.from({length:5},()=>Array.from({length:N+1},()=>[0,0,0]))
  this.vel=structuredClone(this.pos)
  this.time=0;this.impact=-13;this.cold=true
 }
 save(){return structuredClone({pos:this.pos,vel:this.vel,time:this.time,impact:this.impact,cold:this.cold})}
 restore(data){Object.assign(this,structuredClone(data))}
 advance(hands,type,hit){
  const [a,b]=hands,t=this.time+=1/30
  if(hit)this.impact=t
  const sep=hypot((a.x-b.x),(a.y-b.y)*.59)
  const width=clamp(.58+.5*(a.spread+b.spread)+(.65-sep)*.5,.63,1.4)
  const spin=(a.spread-b.spread)*2.8+(a.z-b.z)*2.2
  for(let r=0;r<5;r++){
   const p=this.pos[r],v=this.vel[r],left=a.tip[r],right=b.tip[r]
   p[0]=left.slice();p[N]=right.slice()
   const f=(r-2)*.5
   for(let i=1;i<N;i++){
    const s=i/N,envelope=Math.pow(sin(s*PI),.84),phase=t*1.35-8.5*s+spin
    let dx,dy,dz
    if(type===0){
     const theta=phase+f*.82
     dx=.033*sin(phase-f*2)
     dy=.12*sin(theta)+.072*cos(2.25*theta-t*.7)+.124*f*cos(4.4*s+spin)
     dz=.091*cos(theta)+.092*f*sin(T*s+t)
    }else if(type===1){
     const twist=(r*T/5+phase*1.4)-s*T*(.52+1.31*(1-a.spread))
     dx=.024*sin(twist-1)
     dy=.18*cos(twist)+.065*sin(phase)
     dz=.12*sin(twist)
    }else{
     const ring=2.4*s+spin+t*.44+r*.65
     const angle=T*(s*1.31-.155)
     dx=-.245*sin(angle)*(.94+.23*cos(ring+angle*1.3))
     dy=.21*cos(angle)*(.86+.36*cos(ring+angle))+.047*sin(ring)
     dz=.14*sin(ring)+.054*sin(angle)
    }
    const tau=(t-this.impact)*1.26-s
    const kick=Math.max(0,1-Math.abs(tau)*2.5)**2*sin(tau*19+r*.61+1.8)
    const goal=[fraction(left[0],right[0],s)+envelope*dx,
     fraction(left[1],right[1],s)+envelope*(width*dy+.22*kick+.04),
     fraction(left[2],right[2],s)+envelope*(width*dz+.09*kick)]
    goal[1]=clamp(goal[1],.084,.916)
    for(let k=0;k<3;k++){
     const x=p[i][k]
     v[i][k]=this.cold?0:.79*v[i][k]+.125*(goal[k]-x)+.31*(p[i-1][k]+p[i+1][k]-2*x)
     if(this.cold)p[i][k]=goal[k]
    }
   }
   for(let i=1;i<N;i++)for(let k=0;k<3;k++)p[i][k]+=v[i][k]
  }
  this.cold=false
 }
}
// Orthographic drawing for devices without WebGL.
export class Theatre{
 constructor(canvas){this.canvas=canvas;this.c=canvas.getContext('2d',{alpha:true})}
 size(){
  const w=this.canvas.clientWidth,h=this.canvas.clientHeight
  if(!w||!h)return
  const d=Math.min(window.devicePixelRatio||1,2,1600/w)
  this.canvas.width=Math.round(w*d);this.canvas.height=Math.round(h*d)
  this.c.setTransform(d,0,0,d,0,0)
  this.w=w;this.h=h;this.s=Math.max(.68,Math.min(1.35,w/800))
 }
 draw(silk,hands,manual){
  const {c,w,h,s}=this
  if(!w||!hands)return
  const xy=([x,y,z])=>[(x+z*.07)*w,(y-z*.22)*h]
  c.clearRect(0,0,w,h)
  c.globalCompositeOperation='lighter';c.globalAlpha=1
  const {time:t,pos}=silk
  const projected=pos.map(row=>row.map(xy))
  // Reflections near the cloth, seeded only by point index and time.
  for(let i=0;i<205;i++){
   const k=i%5,l=(i*29)%N,[x,y]=projected[k][l]
   c.globalAlpha=.35+.33*cos(i*6.28+t*1.45+i*.9)
   circle(c,x+w*.088*sin(i*21+t*.36),y+h*.19*cos(i*2.94+t*.66),s*(.7+.35*cos(i)),k<2?ink[0]:k>2?ink[1]:'#bec0ff')
  }
  const first=hands[0],second=hands[1]
  const g=c.createLinearGradient(first.x*w,first.y*h,second.x*w,second.y*h)
  colors.forEach((clr,i)=>g.addColorStop(i/4,clr))
  c.lineJoin='round';c.lineCap='round'
  // Soft reflected light underneath a tapering ribbon of individual threads.
  for(let k=0;k<5;k++){
   c.globalAlpha=.115
   for(let i=4;i<N;i+=5)glow(c,...projected[k][i],w*.118,colors[(i*5/N)|0])
  }
  const m=w<570?13:20
  for(let k=0;k<5;k++){
   const p=pos[k],q=projected[k],strands=[]
   for(let j=0;j<=m;j++){
    const v=j/m
    c.beginPath()
    const path=[]
    for(let i=0;i<=N;i++){
     const u=i/N,env=sin(u*PI),[x,y]=q[i]
     const a=t*1.29-9*u+k*1.3+v*1.21
     const dx=.014*(v-.5)*env*sin(a)*w
     const dy=.061*(v-.5)*env*(cos(a)+sin(2*a-u))*h
     const pair=mix(q[i],projected[(k+1)%5][i],v*env*.72)
     const X=pair[0]+dx,Y=pair[1]+dy
     path.push([X,Y]);c.lineTo(X,Y)
    }
    strands.push(path)
    const core=j===0||j===m
    if(core)stroke(c,g,5*s,.075)
    stroke(c,g,(core?1.35:.71)*s,(core?.69:(.3+.14*sin(v*6.5+k+t*.64)))*(1+p[25][2]))
    if(j%4===0){
     const a=((t*.21+j*1.343+k*.674)%1)*N,i=Math.floor(a),spot=mix(path[i],path[i+1],a-i)
     c.globalAlpha=.82;circle(c,...spot,s*(1.1+sin(a*.74)*.5),'#ffffff')
    }
   }
   for(let i=1;i<N;i+=2){
    c.beginPath()
    for(let j=0;j<=m;j++)c.lineTo(...strands[j][i])
    stroke(c,g,.69*s,.17)
   }
  }
  for(let i=0;i<2;i++){
   const hand=hands[i],clr=ink[i]
   c.globalAlpha=.95
   if(hand.joint){
    const joints=hand.joint.map(xy)
    lines(c,joints,clr+'12',11*s)
    lines(c,joints,clr+'8c',1.4*s)
    for(const p of joints)circle(c,...p,2.05*s,clr+'ba')
   }
   const center=xy([hand.x,hand.y,hand.z])
   if(manual){
    c.beginPath();c.arc(...center,18*s,0,T);stroke(c,clr,1.4,.86)
    glow(c,...center,41*s,clr)
    for(const a of hand.tip){c.beginPath();c.moveTo(...center);c.lineTo(...xy(a));stroke(c,clr,1,.46)}
   }
   c.globalAlpha=.95
   for(const a of hand.tip){
    const p=xy(a)
    glow(c,...p,18*s,clr);circle(c,...p,2.2*s,'#f2fffe')
   }
  }
  c.globalAlpha=1;c.globalCompositeOperation='source-over'
 }
}
