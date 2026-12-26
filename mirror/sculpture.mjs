// Procedural, non-anatomical surface fitted to the 21 measured joint centres.
// Z-buffered software rasterization keeps the viewer independent of GPU/WebGL availability.
const {PI,sin,cos,sqrt,pow,abs,max,min,hypot,floor,round}=Math, TAU=2*PI
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],mix=(a,b,s)=>add(a,mul(sub(b,a),s))
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>mul(a,1/(hypot(...a)||1))
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d]
function rot(v,q){
 const u=mul(cross(q,v),2)
 return add(v,add(mul(u,q[3]),cross(q,u)))
}
function meshNormals(mesh){
 const {vertices:V,faces:F}=mesh,N=V.map(()=>[0,0,0])
 for(const [a,b,c] of F){
  const n=cross(sub(V[b],V[a]),sub(V[c],V[a]))
  for(const i of [a,b,c])N[i]=add(N[i],n)
 }
 return N.map(unit)
}
function build(f,mesh,normals){
 const {left,right,object:o,quat}=f
 let V=[],F=[]
 function vertex(p,n,shade=1){V.push(...p,...n,shade)}
 function join(start,n,k){
  for(let i=0;i<n;i++){
   const a=start+i,b=start+(i+1)%n
   F.push(a,b,b+n,k,a,b+n,a+n,k)
  }
 }
 function hand(h,k){
  const axis=unit(sub(h[9],h[0])),side=unit(sub(h[5],h[17]))
  const up=unit(cross(axis,side)),dorsal=mul(up,k===0?-1:1)
  const span=hypot(...sub(h[5],h[17])),size=max(.78,min(1.18,span/.061))
  const loft=[]
  function ring(fn,c=1){
   const n=28,points=[]
   for(let j=0;j<n;j++)points.push(fn(TAU*j/n))
   loft.push({points,c})
  }
  const palmBase=unit(cross(up,axis))
  // Smooth loft from the wrist to each knuckle. Wrist extensions only support the illustration.
  for(const [z,r,y,c] of [[-.71,0,0,.42],[-.71,.038,.026,.48],[-.70,.038,.026,1.6],[-.67,.038,.026,.75],[-.63,.037,.025,.86],[-.36,.032,.022,.96],[0,.029,.019,.91],[.15,.032,.021,.97],[.31,.037,.022,1],[.51,.04,.022,1],[.73,.041,.019,1],[.91,.04,.015,1],[1,.038,.011,.95],[1.045,.036,.007,.9],[1.062,.033,0,.74]]){
   ring(t=>{
    const co=cos(t),si=sin(t),zeta=1.5-1.5*co,idx=min(2,floor(zeta))
    const knuckle=mix(h[5+4*idx],h[9+4*idx],zeta-idx)
    const wrist=add(h[0],mul(palmBase,r*size*co))
    const end=add(knuckle,mul(side,.008*size*co))
    const p=z<0?add(wrist,mul(axis,z*.09)):mix(wrist,end,z)
    const depth=y*size*si*(1+.24*abs(co))
    return add(p,mul(up,depth))
   },c)
  }
  let base=V.length/7
  const N=loft[0].points.length
  for(let i=0;i<loft.length;i++){
   const {points,c}=loft[i]
   for(let j=0;j<N;j++){
    const p=points[j],du=sub(points[(j+1)%N],points[(j+N-1)%N])
    const dv=sub(loft[min(i+1,loft.length-1)].points[j],loft[max(i-1,0)].points[j])
    let n=unit(cross(du,dv))
    if(i===0)n=mul(axis,-1)
    vertex(p,n,c)
   }
   if(i!==0)join(base+(i-1)*N,N,k)
  }
  function finger(chain,radii,fingerId){
   const N=16
   let n=0,normal=dorsal,base=V.length/7
   const dirs=chain.slice(1).map((p,j)=>unit(sub(p,chain[j])))
   const tangent=chain.map((p,i)=>i===0?dirs[0]:i===chain.length-1?dirs[i-1]:unit(add(dirs[i-1],dirs[i])))
   function band(pt,dir,r,angle,brightness,detail=0){
    const b=unit(cross(normal,dir)),a=unit(cross(dir,b))
    normal=a
    for(let j=0;j<N;j++){
     const t=j*TAU/N,co=cos(t),si=sin(t),v=add(mul(a,co),mul(b,si))
     const p=add(pt,mul(add(mul(a,co*.93),mul(b,si)),r*size))
     const norm=add(mul(v,cos(angle)),mul(dir,sin(angle)))
     vertex(p,norm,brightness*(1+detail*max(0,co*co*co)))
    }
    if(n>0)join(base+(n-1)*N,N,k)
    n++
   }
   const start=chain[0]
   for(const t of [-1.57,-.94,-.44])band(add(start,mul(dirs[0],radii[0]*sin(t)*size)),dirs[0],radii[0]*cos(t),t,.88)
   for(let j=0;j<chain.length-1;j++){
    const last=j===chain.length-2
    for(const s of [0,.12,.37,.68,.87]){
     const d=unit(mix(tangent[j],tangent[j+1],s)),center=mix(chain[j],chain[j+1],s)
     const r=(radii[j]*(1-s)+radii[j+1]*s)*(1-.066*sin(PI*s))
     band(center,d,r,0,s===0?.89:1,last&&s>.3?.62:0)
    }
   }
   const end=chain.at(-1),r=radii.at(-1),d=dirs.at(-1)
   for(const t of [0,.5,.97,1.38,1.57])band(add(end,mul(d,r*.72*sin(t)*size)),d,r*cos(t),t,1.04)
  }
  finger([mix(h[0],h[1],.35),...h.slice(1,5)],[.019,.018,.013,.0098,.0078],0)
  for(let i=0;i<4;i++){
   const r=[1,1.02,.96,.86][i]
   finger(h.slice(5+i*4,9+i*4),[.0106,.00945,.0081,.0069].map(x=>x*r),i+1)
  }
 }
 const base=V.length/7
 mesh.vertices.forEach((p,i)=>vertex(add(rot(p,quat),o),rot(normals[i],quat)))
 for(const [i,j,k] of mesh.faces)F.push(base+i,base+j,base+k,2)
 if(left)hand(left,0)
 if(right)hand(right,1)
 return {V:Float32Array.from(V),F:Uint16Array.from(F)}
}
// Scan-convert triangles with smooth normals and a narrow metallic rim on silhouettes.
function triangles(canvas,Z,rgba,W,H,P,F,mode){
 const handOnly=mode==='hand',objOnly=mode==='object'
 for(let i=0;i<F.length;i+=4){
  const k=F[i+3]
  if(k===2?handOnly:objOnly)continue
  const a=F[i]*7,b=F[i+1]*7,c=F[i+2]*7
  const x=P[a],y=P[a+1],x1=P[b],y1=P[b+1],x2=P[c],y2=P[c+1]
  const l=max(0,Math.ceil(min(x,x1,x2))),r=min(W-1,floor(max(x,x1,x2)))
  const t=max(0,Math.ceil(min(y,y1,y2))),d=min(H-1,floor(max(y,y1,y2)))
  if(t>d||l>r)continue
  const base=(x1-x)*(y2-y)-(x2-x)*(y1-y)
  if(abs(base)<1e-6)continue
  const bx=(y2-y)/base,by=(x-x2)/base,cx=(y-y1)/base,cy=(x1-x)/base
  const wire=k===2?min(.19,.52/sqrt(abs(base))):0
  for(let j=t;j<=d;j++){
   let u=(l-x)*bx+(j-y)*by,v=(l-x)*cx+(j-y)*cy,idx=j*W+l
   for(let m=l;m<=r;m++,u+=bx,v+=cx,idx++){
    const w=1-u-v
    if(u<-.000001||v<-.000001||w<-.000001)continue
    const z=P[a+2]*w+P[b+2]*u+P[c+2]*v
    if(z>=Z[idx])continue
    Z[idx]=z
    let nx=P[a+3]*w+P[b+3]*u+P[c+3]*v,ny=P[a+4]*w+P[b+4]*u+P[c+4]*v,nz=P[a+5]*w+P[b+5]*u+P[c+5]*v
    const q=1/sqrt(nx*nx+ny*ny+nz*nz+.000001)
    nx*=q;ny*=q;nz*=q
    const f=(1-abs(nz)),rim=f*f
    let spec=max(0,-.243*nx-.43*ny-.869*nz)
    spec*=spec;spec*=spec;spec*=spec;spec*=spec;spec*=spec
    const metal=k===2&&min(u,v,w)<wire
    const detail=P[a+6]*w+P[b+6]*u+P[c+6]*v
    const diffuse=max(0,-.39*nx-.73*ny-.55*nz)
    const fill=max(0,.85*nx-.37*ny+.22*nz)
    const lum=(.23+.69*diffuse+.39*fill*fill+.29*rim+.08*abs(nz))*detail
    const high=spec*92+rim*rim*108+max(0,detail-1)*96+(metal?30:0)
    const R=k===0?78:k===1?39:255,G=k===0?161:k===1?210:168,B=k===0?242:k===1?177:77
    const red=min(255,R*lum+high+7),green=min(255,G*lum+high+14),blue=min(255,B*lum+high+19)
    rgba[idx]=0xff000000|(blue<<16)|(green<<8)|red
   }
  }
 }
}
// Small screen-space contact shadow around overlapping surfaces.
function occlusion(Z,rgba,W,H){
 const t=round(W*.005)
 for(let y=t;y<H-t;y++)for(let i=y*W+t,end=(y+1)*W-t;i<end;i++){
  const z=Z[i]
  if(z>1e5)continue
  const dz=.005
  const n=+(Z[i-t]+dz<z)+ +(Z[i+t]+dz<z)+ +(Z[i-t*W]+dz<z)+ +(Z[i+t*W]+dz<z)
  if(n){
   const c=rgba[i],s=1-n*.075
   rgba[i]=0xff000000|(((c>>16&255)*s)<<16)|(((c>>8&255)*s)<<8)|((c&255)*s)
  }
 }
}
function line(c,p,q,color,w){
 c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.strokeStyle=color;c.lineWidth=w;c.stroke()
}
function glow(c,x,y,r,col){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent')
 c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}
export function sculptures(canvas,rows,mesh){
 const c=canvas.getContext('2d',{alpha:false}),off=document.createElement('canvas'),buf=off.getContext('2d')
 const normals=meshNormals(mesh)
 // Kinematic transform from Right camera to the tag_1 table frame, fixed at frame 0.
 const seed=rows[0],origin=seed.objectWorld.slice(4)
 const inv=[...seed.objectQuat.slice(0,3).map(x=>-x),seed.objectQuat[3]]
 const toWorld=p=>add(rot(rot(sub(p,seed.object),inv),seed.objectWorld),origin)
 const frames=rows.map(r=>{
  const left=r.left?.map(toWorld),right=r.right?.map(toWorld),object=r.objectWorld.slice(4),quat=r.objectWorld.slice(0,4)
  const anchors=[...left||[],...right||[],object]
  const center=[0,1,2].map(i=>{
   const list=anchors.map(a=>a[i])
   return (min(...list,object[i]-(i===2?.10:.055))+max(...list,object[i]+(i===2?.14:.055)))/2
  })
  const radius=max(.205,...anchors.map(p=>hypot(...sub(p,center))+.046))
  return {left,right,object,quat,center,radius}
 })
 // The camera composition is smoothed; the measured data remain untouched.
 frames.forEach((frame,i)=>{
  const window=frames.slice(max(i-6,0),i+7)
  frame.focus=mul(window.reduce((a,b)=>add(a,b.center),[0,0,0]),1/window.length)
  frame.span=window.reduce((a,b)=>a+b.radius,0)/window.length
 })
 const cache=new Map()
 let W=0,H=0,rgba,bitmap,Z,proj=new Float32Array(7*6000)
 return (index,settings,moving)=>{
  const {yaw,tilt,zoom,mode,trail,digit}=settings
  const w=settings.width||canvas.clientWidth,h=settings.height||canvas.clientHeight
  if(!w||!h)return
  const dpr=settings.width?1:min(moving?1.55:2.5,max(moving?1.15:1.75,window.devicePixelRatio||1),(moving?815:1490)/w)
  const width=round(w*dpr),height=round(h*dpr)
  if(W!==width||H!==height){
   W=off.width=canvas.width=width;H=off.height=canvas.height=height
   bitmap=buf.createImageData(W,H);rgba=new Uint32Array(bitmap.data.buffer);Z=new Float32Array(W*H)
  }
  const frame=frames[index],only=mode==='object'
  if(!cache.has(index)){
   if(cache.size>=16)cache.delete(cache.keys().next().value)
   cache.set(index,build(frame,mesh,normals))
  }
  const {V,F}=cache.get(index)
  if(V.length>proj.length)proj=new Float32Array(V.length)
  const pivot=only?add(frame.object,[0,0,.02]):frame.focus
  const span=only?.158:frame.span
  const S=zoom*min(W/(span*2.37),H/((only?.34:.36)+max(0,span-.20)*.68))
  const a=cos(yaw),b=sin(yaw),u=cos(tilt),v=sin(tilt)
  const point=p=>{
   const x=p[0]-pivot[0],y=p[1]-pivot[1],z=p[2]-pivot[2],dep=x*b+y*a
   return [W*.5+(a*x-b*y)*S,H*.514-(dep*v+z*u)*S,dep*u-v*z]
  }
  for(let j=0;j<V.length;j+=7){
   const x=V[j]-pivot[0],y=V[j+1]-pivot[1],z=V[j+2]-pivot[2],dep=x*b+y*a
   proj[j]=W*.5+(a*x-b*y)*S;proj[j+1]=H*.514-(dep*v+z*u)*S;proj[j+2]=dep*u-v*z
   const nx=V[j+3],ny=V[j+4],nz=V[j+5],nd=nx*b+ny*a
   proj[j+3]=a*nx-b*ny;proj[j+4]=-nd*v-nz*u;proj[j+5]=nd*u-v*nz;proj[j+6]=V[j+6]
  }
  const bg=c.createRadialGradient(W*.5,H*.49,0,W*.47,H*.49,W*.65)
  bg.addColorStop(0,'#203e4c');bg.addColorStop(.5,'#132a37');bg.addColorStop(1,'#08141d')
  c.fillStyle=bg;c.fillRect(0,0,W,H)
  if(abs(v)>.06){
   const gridZ=0
   for(let i=-20;i<=20;i++){
    const color=i%4?'#9fceee14':'#a0daff28'
    line(c,point([i*.05,-1,gridZ]),point([i*.05,1,gridZ]),color,dpr*.68)
    line(c,point([-1,i*.05,gridZ]),point([1,i*.05,gridZ]),color,dpr*.68)
   }
   for(const p of [frame.object,frame.left?.[9],frame.right?.[9]]){
    if(!p)continue
    const [x,y]=point([p[0],p[1],0])
    c.save();c.translate(x,y);c.scale(1,abs(v));glow(c,0,0,.126*S,'#051013d7');c.restore()
   }
  }
  if(!only)for(const side of ['left','right']){
   const p=frame[side]?.[9]
   if(p){const [x,y]=point(p);glow(c,x,y,S*.21,side==='left'?'#439dff38':'#29ffe728')}
  }
  if(mode!=='hand'){
   const [x,y]=point(frame.object);glow(c,x,y,S*.148,'#ffbc5e4b')
  }
  Z.fill(1e6);rgba.fill(0)
  triangles(canvas,Z,rgba,W,H,proj,F,mode)
  occlusion(Z,rgba,W,H)
  buf.putImageData(bitmap,0,0);c.drawImage(off,0,0)
  const dot2=(p,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(p[0],p[1],r,0,TAU);c.fill()}
  if(!only&&trail)for(const side of ['left','right']){
   const rgb=side==='left'?'134,201,255':'89,248,205'
   c.lineCap='round'
   for(let j=max(1,index-43);j<=index;j++){
    const a=frames[j-1][side],b=frames[j][side]
    if(!a||!b)continue
    const p=point(a[digit]),q=point(b[digit]),t=(j-index+45)/45
    line(c,p,q,'rgba('+rgb+','+(t*.14)+')',dpr*6)
    line(c,p,q,'rgba('+rgb+','+(t*.95)+')',dpr*1.7)
    if(j%5===0)dot2(q,dpr*1.8,'rgba('+rgb+','+t+')')
   }
   if(frame[side]){
    const p=point(frame[side][digit])
    glow(c,p[0],p[1],dpr*14,'rgba('+rgb+',.5)')
    dot2(p,5.2*dpr,'#00141cc0');dot2(p,3.8*dpr,'rgb('+rgb+')');dot2(p,2*dpr,'#fff')
   }
  }
 }
}
