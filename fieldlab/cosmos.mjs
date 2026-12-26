// The scene uses two canted particle discs. Units are local to the artwork.
// A spring keeps each tracer near its precessing streamline. Softened gravity,
// cross-field tides and collision impulses are integrated in three dimensions.
const tau=2*Math.PI
const lineGain=Float32Array.from({length:17},(_,i)=>1/Math.pow(Math.max(1,i),.73))
const sin=Math.sin,cos=Math.cos,sqrt=Math.sqrt,exp=Math.exp
export const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v))
const mix=(a,b,t)=>a+(b-a)*t
const star=['#68eaf9','#ffb274']
function rng(seed){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
function canvas(){return document.createElement('canvas')}
function glow(ctx,x,y,r,col,power=1){
 let g=ctx.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,col);g.addColorStop(.23,col+'72');g.addColorStop(.58,col+'1e');g.addColorStop(1,col+'00')
 ctx.globalAlpha=power;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
}
const spectrum=[
 [[.70,1,.98],[.23,.95,1],[.11,.53,1],[.18,.32,1],[.34,.20,.85],[.9,.85,1]],
 [[1,.92,.62],[1,.6,.25],[1,.28,.15],[.96,.13,.35],[.69,.14,.7],[.9,.83,1]]
]
function atmosphere(el,w,h){
 el.width=w;el.height=h
 const g=el.getContext('2d'),r=rng(49381)
 const u=Math.min(w/3,h/1.8)
 g.fillStyle='#040610';g.fillRect(0,0,w,h)
 g.globalCompositeOperation='lighter'
 glow(g,w*.28,h*.62,u*1.65,'#043661',.30)
 glow(g,w*.73,h*.43,u*1.72,'#43174f',.33)
 glow(g,w*.51,h*.5,u*1.45,'#131146',.42)
 for(let i=0;i<480;i++){
  let a=r()*tau,d=r()*u*2.7,b=a+d/u*.7
  let x=w*.5+d*cos(b),y=h*.47+sin(a*2)*u*.25+sin(b*.7)*u*.12+(r()-.5)*u*.84
  glow(g,x,y,(r()*.15+.021)*u,i%2?'#254492':'#6a315e',r()*.066)
 }
 for(let i=0;i<w*h/145;i++){
  let x=r()*w,y=r()*h,lum=r()**5,rad=r()*.8+.32
  g.fillStyle=i%6?'#cadeff':'#ffb977';g.globalAlpha=.10+lum*.68;g.fillRect(x,y,rad,rad)
  if(r()>.977){
   glow(g,x,y,4+r()*8,i%2?'#669dff':'#ee9af5',lum*.32)
   if(lum>.65){g.fillStyle='#ccedff';g.globalAlpha=.54;g.fillRect(x-3,y,7,.5);g.fillRect(x,y-3,.5,7)}
  }
 }
 g.globalAlpha=1
}
function createSet(count){
 const r=rng(3117402),a={}
 for(const k of ['rad','a','y0','brightness','weight','colorR','colorG','colorB','rate','jitter','x','y','z','vx','vy','vz','px','py'])a[k]=new Float32Array(count)
 const noise=()=>r()+r()+r()+r()-2
 for(let i=0;i<count;i++){
  const id=i%2,kind=r(),arm=i%10>>1
  let rad=.03+.91*Math.pow(r(),1.45)
  if(kind>.73)rad*=1+r()*.64
  if(kind<.09)rad*=.4
  const angle=(arm/5+id*.2)*tau
  a.rad[i]=rad
  a.a[i]=angle+rad*4.9+sin(rad*15+arm)*.10+(kind<.66?noise()*(.06+.11*rad):r()*tau)
  a.y0[i]=noise()*(kind>.78?.15:.021+.018*rad)
  a.jitter[i]=r()*tau
  a.rate[i]=.22+.78/(.42+rad)
  a.weight[i]=.53+r()*.65
  const c=spectrum[id][kind>.98?5:clamp(Math.floor(.34+3.5*rad+noise()*.78),0,4)]
  a.colorR[i]=c[0];a.colorG[i]=c[1];a.colorB[i]=c[2]
  const bright=r()
  a.brightness[i]=(.16+.85*bright**4)*(kind>.84?.55:1)*(bright>.991?9:1)
 }
 return a
}
function makeSurface(w,h,alpha){
 const c=canvas();c.width=w;c.height=h
 return {c,g:c.getContext('2d',{alpha})}
}
const lut=Uint8ClampedArray.from({length:8192},(_,i)=>255*(1-exp(-i/246)))
export class Cosmos{
 constructor(el){
  this.el=el;this.ctx=el.getContext('2d',{alpha:false})
  this.sky=canvas()
  this.cores=[{x:.282,y:.555,z:.05,open:.55,roll:0},{x:.718,y:.436,z:.08,open:.68,roll:0}]
  this.control=this.cores.map(c=>({...c}))
  this.style='auto';this.age=0;this.impact=9;this.ready=true;this.bursts=0
  this.size()
 }
 size(){
  const el=this.el,cssw=el.clientWidth,cssh=el.clientHeight
  if(!cssw||!cssh)return
  const d=Math.min(2,window.devicePixelRatio||1.18,Math.sqrt(865000/(cssw*cssh)))
  const w=Math.round(cssw*d),h=Math.round(cssh*d)
  if(this.w===w&&this.h===h)return
  this.w=el.width=w;this.h=el.height=h;this.u=Math.min(w/3.45,h/1.98)
  this.count=cssw<600?13800:29000
  this.speed=0;this.slow=0;this.limit=this.count
  this.mist=makeSurface(w,h,false);this.bloom=makeSurface(Math.ceil(w/3),Math.ceil(h/3),false)
  this.pixels=this.mist.g.createImageData(w,h)
  this.heat=new Float32Array(w*h*3)
  this.points=createSet(this.count)
  this.cold=true
  atmosphere(this.sky,w,h)
 }
 reset(){
  this.age=0;this.impact=9;this.ready=true;this.bursts=0;this.kick=false;this.cold=true
  this.points=createSet(this.count)
  this.cores=this.control.map(x=>({...x}))
 }
 pulse(){
  if(this.impact<.45)return false
  this.impact=0;this.bursts++
  this.bang={x:(this.cores[0].x+this.cores[1].x)*.5,y:(this.cores[0].y+this.cores[1].y)*.5}
  this.kick=true
  return true
 }
 pace(frameTime){
  // Keep the physics responsive on software renderers. Only thin live tracer
  // populations, preserving all hand positions and reproducible offline frames.
  if(frameTime<.006||frameTime>.30)return
  this.speed=this.speed?.92*this.speed+.08*frameTime:frameTime
  if(this.speed>.036)this.slow++
  else this.slow=Math.max(0,this.slow-1)
  if(this.slow>12){
   this.limit=Math.max(this.w<=600?8200:13400,Math.floor(this.limit*.76))
   this.slow=0
  }
  if(this.count>this.limit)this.count=Math.max(this.limit,this.count-400)
 }
 update(delta){
  if(!this.w)return
  const {u,w,h,points:p,cores:c,control}=this
  const dt=clamp(delta,0,.048)
  const t=this.age+=dt
  this.impact+=dt
  const sn=1-exp(-dt*17)
  for(let i=0;i<2;i++)for(const k of ['x','y','z','roll','open'])c[i][k]=this.cold?control[i][k]:mix(c[i][k],control[i][k],sn)
  const dx=(c[0].x-c[1].x)*Math.min(w/u,4.1),dy=(c[0].y-c[1].y)*h/u
  const dist=sqrt(dx*dx+dy*dy)
  this.gap=dist
  if(dist>.91&&this.impact>1.62)this.ready=true
  if(this.ready&&dist<.57&&!this.cold){this.pulse();this.ready=false}
  const arm=clamp(1.45-dist,0,1)
  const cool=clamp(this.impact/1.28)
  const twist=this.style==='spin'?1.85:1
  const basis=[]
  for(let j=0;j<2;j++){
   const b=c[j],direction=j?1:-1
   const tilt=.65+sin(t*.47+j*2.5)*.21+b.open*.26
   const yaw=direction*(.32+.14*sin(t*.29+1.8*j))+b.roll*.58+arm*.22
   const zoom=4.2/(4.2-b.z),scale=(b.open*.55+.63)*(this.style==='pull'?.64:this.style==='push'?1.28:1)
   const rot=direction*(.58+.34*(1-b.open)+arm*.65)*twist
   b.spin=(b.spin||0)+dt*rot
   basis.push({x:(b.x-.5)*w/u/zoom,y:(b.y-.5)*h/u/zoom,z:b.z,scale,rot,spin:b.spin,ca:cos(yaw),sa:sin(yaw),ct:cos(tilt),st:sin(tilt),dir:direction})
  }
  const impulse=(this.kick&&!this.cold),resist=exp(-dt*(4.3+cool*3.5))
  for(let i=0,n=this.count;i<n;i++){
   const j=i&1,A=basis[j],B=basis[1-j],mass=p.weight[i]
   const r=p.rad[i],rate=p.rate[i]
   const spin=A.spin+p.a[i]+A.dir*(rate-1.1)*.64*sin(t*.68)+.036*sin(3*t+p.jitter[i])
   const radius=A.scale*r*(1+.028*sin(p.jitter[i]+2*t)+.09*sin(p.a[i]*1.8+t*.64))
   const ax=radius*cos(spin),ay=radius*sin(spin)
   const by=ay*A.ct+p.y0[i]*A.st
   const tx=A.x+A.ca*ax-A.sa*by,ty=A.y+A.sa*ax+A.ca*by,tz=A.z+ay*A.st-p.y0[i]*A.ct
   if(this.cold){
    p.x[i]=tx;p.y[i]=ty;p.z[i]=tz;p.vx[i]=p.vy[i]=p.vz[i]=0
    p.px[i]=p.py[i]=0
    continue
   }
   let x=p.x[i],y=p.y[i],z=p.z[i],vx=p.vx[i],vy=p.vy[i],vz=p.vz[i]
   const a=x-A.x,b=y-A.y,d=z-A.z,a2=a*a+b*b+d*d+.024
   const g=(this.style==='push'?.86:this.style==='pull'?-.77:(.43-c[j].open)*.72)/sqrt(a2*a2*a2)
   const e=x-B.x,f=y-B.y,k=z-B.z,r2=e*e+f*f+k*k+.052
   const cross=-(.071+.29*arm)/sqrt(r2*r2*r2)
   const spring=(22+mass*32)*(.13+.87*cool)
   const fx=(tx-x)*spring+g*a+cross*e-A.dir*b*twist*2.4
   const fy=(ty-y)*spring+g*b+cross*f+A.dir*a*twist*2.4
   const fz=(tz-z)*spring+g*d+cross*k
   vx=(vx+dt*fx)*resist;vy=(vy+dt*fy)*resist;vz=(vz+dt*fz)*resist
   if(impulse){
    const power=(3.8+mass*4.2)/sqrt(a2+.005),jig=2*sin(p.jitter[i])
    vx+=power*a+jig;vy+=power*b+cos(p.jitter[i])*2;vz+=power*d+sin(p.jitter[i]*19)*2
   }
   p.x[i]=x+dt*vx;p.y[i]=y+dt*vy;p.z[i]=z+dt*vz
   p.vx[i]=vx;p.vy[i]=vy;p.vz[i]=vz
  }
  this.kick=this.cold=false
 }
 render(){
  const {ctx:g,w,h,u,points:p,heat:L,age:t,pixels,cores}=this
  if(!w)return
  L.fill(0)
  const gain=clamp(w*h/this.count/16,.66,2.7)*132
  const pulse=this.impact<1.8?exp(-this.impact*2.8):0
  const stride=w*3,maxTrail=clamp(.046*u,5,16)
  for(let i=0,n=this.count;i<n;i++){
   const z=p.z[i],zoom=4.2/(4.2-z)
   if(zoom>3||zoom<0)continue
   const x=w*.5+p.x[i]*u*zoom,y=h*.5+p.y[i]*u*zoom
   let dx=p.px[i]-x,dy=p.py[i]-y
   const span=sqrt(dx*dx+dy*dy)
   if(span>maxTrail){dx*=maxTrail/span;dy*=maxTrail/span}
   const prior=p.px[i];p.px[i]=x;p.py[i]=y
   const light=p.brightness[i]*gain*zoom*zoom*(1+pulse*.84)
   const r=light*p.colorR[i],a=light*p.colorG[i],b=light*p.colorB[i]
   const trail=!prior?1:clamp(Math.ceil(Math.min(span,maxTrail)),1,16)
   const coeff=lineGain[trail]
   for(let q=0;q<trail;q++){
    const f=q/trail,xx=x+f*dx,yy=y+f*dy
    if(xx<0||xx>=w-1||yy<0||yy>=h-1)continue
    let m=((xx|0)+(yy|0)*w)*3
    const fx=xx-(xx|0),fy=yy-(yy|0)
    const X=fx*coeff,Y=(1-fx)*coeff
    let o=(1-fy)*Y
    L[m]+=r*o;L[m+1]+=a*o;L[m+2]+=b*o
    o=(1-fy)*X
    L[m+3]+=r*o;L[m+4]+=a*o;L[m+5]+=b*o
    m+=stride
    o=fy*Y
    L[m]+=r*o;L[m+1]+=a*o;L[m+2]+=b*o
    o=fy*X
    L[m+3]+=r*o;L[m+4]+=a*o;L[m+5]+=b*o
   }
  }
  for(let i=0,j=0,d=pixels.data;i<d.length;i+=4){
   d[i]=lut[Math.min(L[j++]|0,8191)]
   d[i+1]=lut[Math.min(L[j++]|0,8191)]
   d[i+2]=lut[Math.min(L[j++]|0,8191)]
   d[i+3]=255
  }
  this.mist.g.putImageData(pixels,0,0)
  g.globalAlpha=1;g.globalCompositeOperation='source-over'
  g.drawImage(this.sky,0,0)
  g.globalCompositeOperation='lighter'
  for(let j=0;j<2;j++){
   const b=cores[j]
   glow(g,b.x*w,b.y*h,u*1.25,j?'#a22c5d':'#0861ad',.21)
   glow(g,b.x*w,b.y*h,u*.49,j?'#d74825':'#17a7d8',.26)
  }
  const bloom=this.bloom
  bloom.g.drawImage(this.mist.c,0,0,bloom.c.width,bloom.c.height)
  g.globalAlpha=.86;g.drawImage(bloom.c,0,0,w,h)
  g.globalAlpha=1;g.drawImage(this.mist.c,0,0)
  for(let j=0;j<2;j++){
   const b=cores[j],x=b.x*w,y=b.y*h
   const rad=Math.max(7.5,u*.046)*(1+.08*sin(t*2.4+j))*(1.22-b.open*.32)
   const light=star[j]
   glow(g,x,y,rad*9,light,.30)
   glow(g,x,y,rad*4.8,light,.78)
   glow(g,x,y,rad*2.1,'#fff9ee',.93)
   g.save();g.translate(x,y);g.rotate((j?1:-1)*.12+b.roll*.35);g.scale(1,.036)
   glow(g,0,0,rad*12,light,.63)
   g.restore()
   g.globalAlpha=.93
   g.fillStyle='#ffffff';g.beginPath();g.arc(x,y,rad*.56,0,tau);g.fill()
   g.globalAlpha=.71;g.lineWidth=1.1
   g.strokeStyle=light;g.beginPath();g.arc(x,y,rad*1.95,0,tau);g.stroke()
   g.lineWidth=2;g.globalAlpha=.81
   for(let i=0;i<3;i++){
    const pos=i*tau/3+(j?-1:1)*t*.61
    g.beginPath();g.arc(x,y,rad*2.24,pos,pos+.42+b.open*.38);g.stroke()
   }
  }
  if(pulse>.008&&this.bang){
   const x=w*this.bang.x,y=h*this.bang.y
   glow(g,x,y,u*2.5,'#a58cfe',pulse*.34)
   const rad=u*(.19+this.impact*1.92)
   g.strokeStyle='#ffecff';g.lineWidth=u*.006;g.globalAlpha=pulse*.6
   g.beginPath();g.ellipse(x,y,rad,rad*.79,-.19,0,tau);g.stroke()
  }
  g.globalAlpha=1;g.globalCompositeOperation='source-over'
 }
}
