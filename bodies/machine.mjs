// Orthographic digital rig. Mesh dimensions are in mm.
import * as T from '../lib/three.module.js'
const PI=Math.PI,TWO=PI*2
const cache=new Map(),V=(...a)=>new T.Vector3(...a),S='#3f5562',dark='#182831',ink='#09141c',milk='#c6d2d6',ivory='#f6f7f1',yellow='#ef8219'
const mat=c=>{
 if(c.isMaterial)return c
 if(!cache.has(c))cache.set(c,new T.MeshPhongMaterial({color:c,specular:c===yellow?0xfcb66e:0x718393,shininess:c===ivory?34:21}))
 return cache.get(c)
}
const glow=color=>new T.MeshBasicMaterial({color})
const attach=(obj,p,x=0,y=0,z=0)=>{p.add(obj);obj.position.set(x,y,z);return obj}
const group=(p,...a)=>attach(new T.Group,p,...a)
const mesh=(p,g,c,...a)=>attach(new T.Mesh(g,mat(c)),p,...a)
const box=(p,c,w,h,d,...a)=>mesh(p,new T.BoxGeometry(w,h,d),c,...a)
const barrel=(p,c,r,h,y,top=r,x=0,z=0,n=32)=>mesh(p,new T.CylinderGeometry(top,r,h,n),c,x,y,z)
const ring=(p,c,r,y,t=.8)=>{mesh(p,new T.TorusGeometry(r,t,4,36),c,0,y,0).rotation.x=PI/2}
function cable(p,c,r,pts){
 return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q=>V(...q))),20,r,6,false),c)
}
function knuckle(p,x,y,z,r){
 for(let [w,h,u,c] of [[1,4,0,ink],[.78,2,2,S],[.62,2,3,milk],[.3,1,4,dark]]){
  const a=barrel(p,c,r*w,h,y,r*w,x,z+u,12);a.rotation.x=PI/2
 }
}
function panel(p,c,w,h,d,x,y,z,r=3){
 const s=new T.Shape(),a=w/2-r,b=h/2-r
 s.moveTo(-a,-h/2);s.lineTo(a,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-b);s.lineTo(w/2,b);s.quadraticCurveTo(w/2,h/2,a,h/2)
 s.lineTo(-a,h/2);s.quadraticCurveTo(-w/2,h/2,-w/2,b);s.lineTo(-w/2,-b);s.quadraticCurveTo(-w/2,-h/2,-a,-h/2)
 return mesh(p,new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSegments:1,bevelSize:.85,bevelThickness:.85,curveSegments:3}),c,x,y,z-d/2)
}
// Pack rigid subassemblies to limit mobile draw calls.
function pack(g){
 const bins=new Map(), basic=new T.MeshBasicMaterial({vertexColors:true}), physical=new T.MeshPhongMaterial({vertexColors:true,shininess:27,specular:0x718393})
 for(const o of [...g.children]){
  if(!o.isMesh)continue
  o.updateMatrix()
  const m=o.material.isMeshBasicMaterial?basic:physical,b=bins.get(m)||{position:[],normal:[],color:[]}
  let geom=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
  geom.applyMatrix4(o.matrix)
  for(const k of ['position','normal'])b[k].push(...geom.attributes[k].array)
  const c=o.material.color
  for(let i=0;i<geom.attributes.position.count;i++)b.color.push(c.r,c.g,c.b)
  bins.set(m,b);g.remove(o);geom.dispose();o.geometry.dispose()
 }
 for(const [m,b] of bins){
  const geo=new T.BufferGeometry()
  for(const k in b)geo.setAttribute(k,new T.Float32BufferAttribute(b[k],k==='uv'?2:3))
  mesh(g,geo,m)
 }
}
function cartridge(p){
 const g=group(p)
 barrel(g,yellow,31,61,0)
 barrel(g,'#f49c28',31,5,33,26)
 barrel(g,'#c26313',26,5,-33,31)
 for(let sign of [-1,1]){
  barrel(g,ink,26.2,3,sign*36,26.2)
  barrel(g,milk,25.95,1.2,sign*37.45)
  barrel(g,'#fff5cf',31.12,1.7,sign*25)
  barrel(g,'#a9530b',31.15,.75,sign*22)
 }
 const g2=group(g,0,0,31.1)
 panel(g2,'#ffdf98',15,26,.45,0,0,0,2)
 for(let i=0;i<5;i++)box(g2,ink,9,.7+i%2,.3,0,-9+i*1.9,1.3)
 box(g2,dark,3,8,.4,0,6,1.3)
 box(g2,dark,8,3,.4,0,6,1.35)
 pack(g);pack(g2)
 return g
}
function platform(p,tint){
 const g=group(p)
 barrel(g,ink,80,15,-49);barrel(g,S,80,6,-41,73)
 barrel(g,dark,71,3,-39.5);barrel(g,ink,43,1,-38.55)
 ring(g,tint,72,-38,.72);ring(g,S,34,-37.8,.6)
 for(let i=0;i<60;i++){
   const t=i*TWO/60
   box(g,i%5===0?milk:S,i%5===0?1.6:1,.35,i%5===0?8:4,60*Math.sin(t),-37.9,60*Math.cos(t)).rotation.y=t
 }
 for(let i=0;i<12;i++){
   let t=i*TWO/12
   barrel(g,ink,2.5,1,-38,2.5,50*Math.sin(t),50*Math.cos(t),6)
 }
 pack(g)
 const shadow=mesh(p,new T.CircleGeometry(40,50),new T.MeshBasicMaterial({color:0x070b0f,transparent:true,opacity:.5}),0,-37.68,0)
 shadow.rotation.x=-PI/2
 return shadow
}
function actuator(p,tint,k){
 const g=group(p)
 // Actuation column
 for(const [c,r,h,y,rt] of [[S,14,260,259],[ink,18,7,128],[tint,16,3,124],[ink,24,5,121],[milk,28,8,115,24],[dark,28,4,109],[milk,32,16,99],[S,34,4,89],[ink,33,10,82]]){
  barrel(g,c,r,h,y,rt)
 }
 for(let i=0;i<12;i++){
  const t=i*TWO/12
  box(g,dark,3,7,2,32*Math.sin(t),100,32*Math.cos(t)).rotation.y=t
 }
 box(g,milk,8,220,5,0,249,13)
 cable(g,dark,2.8,[[32,87,-4],[50,106,-8],[50,138,-8],[25,167,-5],[8,207,-5]])
 cable(g,tint,1,[[32,87,-4],[46,106,-2],[46,138,-2],[21,167,-3],[9,207,5]])
 if(k===0){
  panel(g,dark,134,28,40,0,72,0,5)
  panel(g,ivory,135,21,13,0,75,16,4)
  panel(g,ink,53,11,1,0,76,24,3)
  box(g,tint,34,2.2,1,0,76,25)
  for(let x of [-59,59])knuckle(g,x,75,22,5.4)
  box(g,S,122,5,29,0,55,0)
 }else{
  for(let [c,r,h,y,rt] of [[S,43,5,82,33],[ivory,44,16,71],[ink,42,5,61],[tint,41,2,58],[dark,36,6,54]])barrel(g,c,r,h,y,rt)
  for(let i=0;i<12;i++){
    const t=i*TWO/12
    box(g,S,3,9,1.8,44*Math.sin(t),71,44*Math.cos(t)).rotation.y=t
  }
 }
 pack(g)
 return g
}
function jaws(g,tint,k){
 const jaws=[]
 for(let i=0;i<2+k;i++){
  const angle=k?i*TWO/3-.39:i*PI+.12
  const axis=group(g);axis.rotation.y=angle
  const jaw=group(axis)
  const pad=group(jaw)
  if(!k){
    panel(jaw,milk,21,58,25,14,21,0,4)
    box(jaw,ink,23,9,30,14,51,0)
    box(jaw,dark,9,24,2,14,22,13.5)
    box(jaw,tint,2,19,2,14,22,14.5)
    for(const z of [-14,14]){const c=group(jaw,0,0,z);c.rotation.y=z<0?PI:0;knuckle(c,z<0?-14:14,1,0,6);pack(c)}
    panel(jaw,dark,15,12,29,14,-7,0,3)
  }else{
    panel(jaw,ivory,16,46,18,16,12,0,5).rotation.z=-.22
    for(const z of [-10,10]){const c=group(jaw,0,0,z);c.rotation.y=z<0?PI:0;knuckle(c,z<0?-19:19,30,0,8);knuckle(c,z<0?-13:13,0,0,5);pack(c)}
    panel(jaw,dark,19,13,22,14,0,0,3)
  }
  box(pad,ink,6,26,20,3,0,0)

  for(let j=-2;j<=2;j++)box(pad,S,6.5,1,21,3,j*5,0)
  pack(jaw);pack(pad);box(pad,tint,2.5,26,22,6,0,0)
  const link=k?group(axis):null
  if(k){
   panel(link,milk,16,42,19,0,0,0,5)
   box(link,S,6,25,2,0,0,10)
   box(link,tint,2,21,1,0,0,11)
   pack(link)
  }
  jaws.push((d)=>{
    jaw.position.x=d
    if(k){
     const delta=d+19-31
     link.position.set(31+delta*.5,48,0)
     link.rotation.z=Math.atan2(delta,36)
     link.scale.y=Math.hypot(delta,36)/42
    }
  })
 }
 return jaws
}
export function plant(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'})
 const scene=new T.Scene(), camera=new T.OrthographicCamera(-300,300,180,-180,.1,2000)
 const hemi=new T.HemisphereLight(0xf2ffff,0x8897ad,1.6)
 scene.add(hemi)
 for(const [col,x,y,z,intensity] of [[0xffedd3,250,300,420,1.8],[0xb7f1ff,-300,65,120,1.5],[0x61e0e2,120,70,-280,2.4]]){
  attach(new T.DirectionalLight(col,intensity),scene,x,y,z)
 }
 const rigs=[0,1].map(k=>{
   const tint=glow(k?'#83ffe1':'#9dccff')
   const g=group(scene),turn=group(g)
   const shadow=platform(turn,tint)
   const bottle=cartridge(turn),drive=actuator(turn,tint,k)
   const sensor=glow('#7cead1')
   const fingers=jaws(drive,sensor,k)
   return (s,a,x)=>{
     const u=s.hands[k]
     sensor.color.set(u.slip>.003?'#ff7a31':u.boost>.01?'#fff5a1':u.f>0?'#54f5cb':'#2d4755')
     turn.rotation.y=a
     g.position.x=x*(k?1:-1)
     drive.position.y=s.h*1e3
     bottle.position.y=u.y*1e3
     const opening=31+Math.max(u.contact>0?0:-4, (1/3-s.g)*45)
     for(const finger of fingers)finger(opening)
     const scale=1-u.y*1.9;shadow.scale.setScalar(scale)
     shadow.material.opacity=Math.max(.08,.76-u.y*6)
   }
 })
 let w=0,h=0,dpi=0,last=0,slow=0
 return (s,angle=0,active)=>{
  const now=performance.now()
  if(active && now-last>72 && now-last<480)slow++
  last=now
  let density=active&&slow>3?Math.max(.80,Math.min(1.22,560/Math.max(300,canvas.clientWidth))):Math.min(2.2,Math.max(1.65,devicePixelRatio))
  if(w!==canvas.clientWidth||h!==canvas.clientHeight||density!==dpi){
   w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h)return
   renderer.setPixelRatio(dpi=density)
   renderer.setSize(w,h,false)
   const hh=Math.max(186,192*h/w),hw=hh*w/h
   camera.position.set(0,247,960)
   camera.lookAt(0,114,0)
   Object.assign(camera,{left:-hw,right:hw,top:hh,bottom:-hh})
   camera.updateProjectionMatrix()
  }
  rigs.forEach(fn=>fn(s,angle,camera.right*.5))
  renderer.render(scene,camera)
 }
}
