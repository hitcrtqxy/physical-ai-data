// SI units. Fixed time step. The two prescribed bars can move in the x-y plane.
export const Nx=30,Nz=14,width=1.2,depth=.56,step=1/180,radius=.095,clothMass=.22
export const count=(Nx+1)*(Nz+1), clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
export const index=(i,j)=>i+(Nx+1)*j
const dt=step,split=1/dt**2,clothInv=count/clothMass
const links=[]
for(let z=0;z<=Nz;z++)for(let x=0;x<=Nx;x++){
 for(let [dx,dz,c] of [[1,0,.00035],[0,1,.00035],[1,1,.0018],[1,-1,.0018],[2,0,.032],[0,2,.032]]){
  if(x+dx>Nx||z+dz>Nz||z+dz<0) continue
  const a=index(x,z),b=index(x+dx,z+dz)
  let wa=(x===0||x===Nx)?0:clothInv,wb=(x+dx===0||x+dx===Nx)?0:clothInv
  if(wa+wb>0)links.push(3*a,3*b,Math.hypot(width*dx/Nx,depth*dz/Nz),wa,wb,c*split)
 }
}
const L=new Float64Array(links)
export class Cloth{
 constructor(hands,mass=.24,offset=0){
  this.pos=new Float64Array(count*3)
  this.prev=this.pos.slice()
  this.pins=hands.slice()
  this.lambda=new Float64Array(L.length/6)
  this.mass=mass
  this.n=0
  this.ball=[offset,1.13,0]
  this.old=this.ball.slice()
  this.drop=false
  this.hit=false
  this.trace=[]
  this.yMin=2
  this.peak=0
  this.support=0
  this.msec=0
  this.total=0
  this.resetCloth(hands)
 }
 resetCloth(h){
  const sag=Math.sqrt(Math.max(0,width**2-(h[2]-h[0])**2-(h[3]-h[1])**2))*.42
  for(let j=0;j<=Nz;j++)for(let i=0;i<=Nx;i++){
   const k=3*index(i,j),u=i/Nx
   this.pos[k]=h[0]+u*(h[2]-h[0])
   this.pos[k+1]=h[1]+u*(h[3]-h[1])-sag*Math.sin(u*Math.PI)
   this.pos[k+2]=(j/Nz-.5)*depth
  }
  this.prev.set(this.pos)
  for(let k=0;k<40;k++)this.advance(h)
 }
 release(){this.drop=true;this.n=0}
 advance(hands){
  const p=this.pos,v=this.prev,B=this.ball,O=this.old,l=this.lambda
  const w=1/this.mass
  const n=this.n++
  let drag=.97
  const prevVy=(B[1]-O[1])/dt
  for(let i=0;i<p.length;i++){
   const old=p[i]
   p[i]+=(p[i]-v[i])*drag
   v[i]=old
  }
  for(let i=1;i<p.length;i+=3)p[i]-=9.81*dt*dt
  if(this.drop){
   for(let i=0;i<3;i++){
    let d=B[i]-O[i]
    O[i]=B[i]
    B[i]+=d*.997
   }
   B[1]-=9.81*dt*dt
  }
  for(let k=0;k<4;k++) this.pins[k]+=clamp(hands[k]-this.pins[k],-.010,.010)
  const H=this.pins
  for(let j=0;j<=Nz;j++){
   let left=3*index(0,j),right=left+3*Nx
   p[left]=H[0];p[left+1]=H[1];p[left+2]=(j/Nz-.5)*depth
   p[right]=H[2];p[right+1]=H[3];p[right+2]=p[left+2]
  }
  l.fill(0)
  let impulse=0
  for(let it=0;it<6;it++){
   const dir=(it+n)%2?6:-6
   for(let q=dir>0?0:L.length-6;q>=0&&q<L.length;q+=dir){
    const a=L[q],b=L[q+1],m=L[q+3],r=L[q+4],c=L[q+5]
    const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2]
    const len=Math.sqrt(dx*dx+dy*dy+dz*dz+1e-18)
    const change=(len-L[q+2]-c*l[q/6])/(r+m+c)
    l[q/6]+=change
    const ka=change*m/len,kb=change*r/len
    p[a]+=ka*dx;p[a+1]+=ka*dy;p[a+2]+=ka*dz
    p[b]-=kb*dx;p[b+1]-=kb*dy;p[b+2]-=kb*dz
   }
   if(!this.drop)continue
   for(let i=0;i<p.length;i+=3){
    const x=B[0]-p[i],y=B[1]-p[i+1],z=B[2]-p[i+2],r=x*x+y*y+z*z
    if(r>radius*radius||i%(3*(Nx+1))===0||i%(3*(Nx+1))===3*Nx)continue
    const f=radius/Math.sqrt(r+1e-20)-1,q=f/(clothInv+w*(x*x+y*y)/(r+1e-20)),s=w*q,t=clothInv*q
    p[i]-=x*t;p[i+1]-=y*t;p[i+2]-=z*t
    B[0]+=x*s;B[1]+=y*s;B[2]=0;impulse+=y*s
   }
   if(B[1]<radius){
    if(!this.hit){this.hit=true;this.impact=prevVy}
    B[1]=radius
   }
   for(let i=1;i<p.length;i+=3)if(p[i]<.003)p[i]=.003
  }
  if(this.drop){
   this.support=impulse*split/9.81
   this.yMin=Math.min(this.yMin,B[1])
   this.trace.push([n+1,...B,this.support,...H])
   this.total+=this.support
   const avg=9
   if(n>=avg)this.total-=this.trace[n-avg][4]
   this.peak=Math.max(this.peak,this.total/avg)
  }
 }
}

export const duration=252
export const times=[180,260,340,420],distances=[9,18,27,36]
export function preset(initial,t,delay,distance){
 const u=clamp((t*1000-delay)/240,0,1),d=u*u*(3-2*u)*distance/100
 return [initial[0],initial[1]-d,initial[2],initial[3]-d]
}
export function outcome(S){
 const [x,y]=S.ball
 const edge=x<S.pins[0]||x>S.pins[2]
 let weight=0
 for(let row of S.trace.slice(-45))weight+=row[4]/45
 let ok=!S.hit&&!edge&&y<Math.max(S.pins[1],S.pins[3])+.15&&weight>.20
 return {peak:S.peak,clearance:Math.max(0,S.yMin-radius),ok,ground:S.hit}
}
export function run(params,delay,distance){
 const s=new Cloth(params.initial,params.mass,params.off)
 s.release()
 for(let i=0;i<duration;i++)s.advance(preset(params.initial,i*step,delay,distance))
 return {...outcome(s),delay,distance}
}

// Observation-triggered feedforward motion. No learned parameters.
// The instrument reads the height of the cloth in the vertical ball plane.
export function observe(s){
 const [x,y]=s.ball
 let nearest=Infinity,surface=0
 for(let i=1;i<Nx;i++){
  const k=3*index(i,Nz/2),d=Math.abs(s.pos[k]-x)
  if(d<nearest){nearest=d;surface=s.pos[k+1]}
 }
 const center=s.pos[3*index(Nx/2,Nz/2)+1]
 return {gap:y-radius-surface,level:Math.min(surface,center)}
}
export function respond(s,initial,event){
 if(event.at===undefined){
  const {gap,level}=observe(s)
  if(gap>=.16)return initial
  event.at=s.n*step*1000
  event.distance=100*clamp(.54*(level-.30),0,.16)
 }
 return preset(initial,s.n*step,event.at,event.distance)
}
export function reactiveTrial(params){
 const s=new Cloth(params.initial,params.mass,params.off),event={}
 s.release()
 for(let i=0;i<duration;i++)s.advance(respond(s,params.initial,event))
 return {...outcome(s),delay:event.at,distance:event.distance}
}
