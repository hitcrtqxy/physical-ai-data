// Procedural, non-anatomical surface fitted to the 21 measured joint centres.
// This module builds surfaces only. The renderer is defined in view.mjs.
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
export function build(f,mesh,normals){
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
