import * as T from '../lib/three.module.js'
import {build} from './form.mjs'
export const {Vector3:V,Quaternion:Q,Matrix4:M}=T
export const frame=a=>new M().makeRotationFromQuaternion(new Q().fromArray(a,3)).setPosition(...a.slice(0,3))
export const position=m=>new V().setFromMatrixPosition(m)
const up=new M().makeRotationX(-Math.PI/2)
export function source(h,d){
 const cam=up.clone().multiply(frame(d.camera)), map=m=>m.map(a=>new V(...a).applyMatrix4(cam).toArray())
 const control=h.rows.map(r=>[map(r.left),map(r.right)])
 const table=k=>d[k].map(a=>up.clone().multiply(frame(a)))
 const l=table('left'),r=table('right'),ref=table('reference')
 function track(s){
  const tie=l[s].clone().invert().multiply(r[s])
  const predicted=r.map((a,i)=>i<s?a:l[i].clone().multiply(tie))
  const error=predicted.map((a,i)=>1000*position(a).distanceTo(position(ref[i])))
  const angles=predicted.map((a,i)=>180/Math.PI*new Q().setFromRotationMatrix(a).angleTo(new Q().setFromRotationMatrix(ref[i])))
  const mean=arr=>arr.slice(65,241).reduce((s,e)=>s+e)/176
  return {predicted,error,mean:mean(error),angle:mean(angles)}
 }
 return {control,ref,track}
}
const colors=[0x88c2ff,0x60efd0]
const vec=a=>new V(...a)
const flat=(color,o=1)=>new T.MeshBasicMaterial({color,transparent:o<1,opacity:o,depthWrite:o===1})
function shape(h,k,g){
 const mesh=build({[k?'right':'left']:h},{vertices:[],faces:[]},[])
 if(!g.index){
  g.setIndex(new T.BufferAttribute(new Uint16Array(mesh.F.length*3/4),1))
  for(let i=0;i<mesh.F.length;i+=4)g.index.array.set(mesh.F.subarray(i,i+3),i*3/4)
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(mesh.V.length*3/7),3))
  g.setAttribute('normal',new T.BufferAttribute(new Float32Array(mesh.V.length*3/7),3))
 }
 let p=g.attributes.position,n=g.attributes.normal,v=mesh.V
 for(let j=0,i=0;j<p.count;j++,i+=7){
  p.setXYZ(j,v[i],v[i+1],v[i+2]); n.setXYZ(j,v[i+3],v[i+4],v[i+5])
 }
 p.needsUpdate=n.needsUpdate=true;g.computeBoundingSphere()
}
function halo(){
 const cv=document.createElement('canvas');cv.width=cv.height=128
 const c=cv.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64)
 g.addColorStop(0,'#000');g.addColorStop(1,'#0000')
 c.fillStyle=g;c.fillRect(0,0,128,128)
 return new T.CanvasTexture(cv)
}
export function studio(canvas,geo){
 if(!canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true}))return simplified(canvas,geo)
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true})
 renderer.setPixelRatio(Math.min(1.7,window.devicePixelRatio||1))
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,4)
 const add=(g,m,p=scene)=>{const o=new T.Mesh(g,m);p.add(o);return o}
 const light=(col,x,y,z,intensity)=>{let l=new T.DirectionalLight(col,intensity);l.position.set(x,y,z);scene.add(l)}
 scene.add(new T.HemisphereLight(0xc9e7ff,0x435273,1.55))
 light(0xf3f3ff,1,3,2,2.1);light(0x8cd8ff,-1,1,-3,3);light(0xffedb7,2,.1,-1,1.4)
 const skin=(color,roughness=.43,metalness=.22)=>new T.MeshStandardMaterial({color,side:T.DoubleSide,metalness,roughness})
 const hands=colors.map((col,k)=>{
  const g=new T.BufferGeometry(),mat=skin(col)
  mat.onBeforeCompile=(program)=>{program.fragmentShader=program.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal *= faceDirection;')}
  const m=add(g,mat),dots=[]
  for(let i=0;i<5;i++)dots.push(add(new T.SphereGeometry(.0035,10,8),flat(0xffffff)))
  const lines=add(g,new T.MeshBasicMaterial({wireframe:true,color:0xe9ffff,transparent:true,opacity:.095}))
  return {m,lines,dots}
 })
 const b=new T.BufferGeometry()
 b.setAttribute('position',new T.Float32BufferAttribute(geo.vertices.flat(),3))
 b.setIndex(geo.faces.flat());b.computeVertexNormals()
 const bottle=add(b,skin(0xffaf45,.32,.23))
 const ghost=new T.LineSegments(new T.WireframeGeometry(b),new T.LineBasicMaterial({color:0xfff7db,opacity:.32,transparent:true,depthWrite:false}))
 scene.add(ghost)
 const ground=new T.GridHelper(2,50,0x285261,0x2b5664)
 ground.material.transparent=true;ground.material.opacity=.34;scene.add(ground)
 const shade=halo()
 function shadow(){
  const s=add(new T.PlaneGeometry(.23,.19),new T.MeshBasicMaterial({transparent:true,map:shade,opacity:.65,depthWrite:false}))
  s.rotation.x=-Math.PI/2;return s
 }
 const shadows=[shadow(),shadow(),shadow()]
 function target(x,c){
  const p=new T.Group()
  add(new T.RingGeometry(.068,.0705,72),flat(c,.9),p)
  add(new T.RingGeometry(.06,.0607,72),flat(c,.6),p)
  add(new T.CircleGeometry(.059,72),flat(c,.14),p)
  p.rotation.x=-Math.PI/2;p.position.set(x,.001,0);scene.add(p)
  return p
 }
 const goals=[target(-.241,0x8bcfff),target(.241,0x6ff0d0)]
 function line(color){
  const o=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color,transparent:true,opacity:.76}));scene.add(o);return o
 }
 const trail=line(0xffb955),gt=line(0xe0fbff)
 const rings=colors.map(c=>add(new T.TorusGeometry(.022,.0025,8,52),flat(c,.92)))
 function path(a,b){for(let [line,pts] of [[trail,a],[gt,b]]){
   line.visible=!!pts
   if(pts){line.geometry.dispose();line.geometry=new T.BufferGeometry().setFromPoints(pts)}
 }}
 let lastW,lastH,prev=[]
 function draw({duo,pose,wire,yaw=-.21,angle=.37,focus=new V(0,.16,0),height=.5,handles,targets=false,mesh=false}){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  if(lastW!==w||lastH!==h){renderer.setSize(w,h,false);lastW=w;lastH=h}
  camera.top=height/2;camera.bottom=-camera.top;camera.right=camera.top*w/h;camera.left=-camera.right
  camera.position.setFromSphericalCoords(1.8,Math.PI/2-angle,yaw).add(focus);camera.lookAt(focus);camera.updateProjectionMatrix()
  bottle.position.setFromMatrixPosition(pose);bottle.quaternion.setFromRotationMatrix(pose)
  ghost.visible=!!wire
  if(wire){ghost.position.setFromMatrixPosition(wire);ghost.quaternion.setFromRotationMatrix(wire)}
  const shadow=(i,x,y,z)=>{shadows[i].position.set(x,.0018,z);shadows[i].material.opacity=Math.max(.14,.8-2.3*y);shadows[i].scale.setScalar(.65+y*1.7)}
  shadow(2,...bottle.position)
  for(let [k,{m,dots,lines}] of hands.entries()){
   const h=duo[k]
   if(prev[k]!==h){shape(h,k,m.geometry);prev[k]=h}
   m.visible=true;lines.visible=mesh
   dots.forEach((o,i)=>{o.position.copy(vec(h[(i+1)*4]));o.visible=mesh})
   shadow(k,...h[9])
   goals[k].visible=targets
   rings[k].visible=!!handles
   if(handles){rings[k].position.copy(handles[k]);rings[k].position.z+=.052;rings[k].quaternion.copy(camera.quaternion)}
  }
  renderer.render(scene,camera)
 }
 return {draw,path}
}

// Low-power view uses the same pose, geometry and hand joints, projected in 2D.
function simplified(canvas,geo){
 const ctx=canvas.getContext('2d'),col=['#88c2ff','#60efd0']
 const camera=new T.OrthographicCamera(-1,1,1,-1,.01,4)
 const pts=geo.vertices.map(p=>new V(...p))
 function draw({duo,pose,wire,yaw,angle,focus,height,handles,targets,mesh}){
  const w=canvas.width=canvas.clientWidth*1.5|0,h=canvas.height=canvas.clientHeight*1.5|0
  if(!w||!h)return
  camera.top=height/2;camera.bottom=-camera.top;camera.right=camera.top*w/h;camera.left=-camera.right
  camera.position.setFromSphericalCoords(1.8,Math.PI/2-angle,yaw).add(focus);camera.lookAt(focus);camera.updateProjectionMatrix();camera.updateMatrixWorld()
  const project=p=>{p.project(camera);return [w*(1+p.x)*.5,h*(1-p.y)*.5,p.z]}
  const layers=[]
  function line(a,b,c,sz){
   ctx.lineWidth=sz;ctx.lineCap='round';ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()
  }
  for(let i=-.6;i<=.6;i+=.05){
   line(project(new V(-1,0,i)),project(new V(1,0,i)),'#204255',1)
   line(project(new V(i,0,-1)),project(new V(i,0,1)),'#204255',1)
  }
  function dot(p,r,c){ctx.beginPath();ctx.arc(p[0],p[1],r*h/height,0,6.284);ctx.lineWidth=2;ctx.strokeStyle=c;ctx.stroke()}
  for(const [k,hand] of duo.entries()){
   const p=hand.map(j=>project(new V(...j)))
   for(let i=1;i<=20;i++){
    let a=p[i%4===1?0:i-1],b=p[i]
    layers.push([(a[2]+b[2])/2,()=>line(a,b,col[k],h/height*(i%4===1?.019:.011))])
   }
   if(targets)dot(project(new V(k?.241:-.241,0,0)),.046,col[k])
  }
  function body(m,ghost){
   const ps=pts.map(p=>project(p.clone().applyMatrix4(m)))
   ctx.strokeStyle=ghost?'#f9e8c628':'#feba55';ctx.lineWidth=.55
   ctx.fillStyle='#eda74f'
   for(const f of geo.faces){
    const [a,b,c]=f.map(i=>ps[i])
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);ctx.closePath()
    if(!ghost)ctx.fill()
    ctx.stroke()
   }
  }
  layers.push([project(position(pose))[2],()=>body(pose,false)])
  for(let [,paint] of layers.sort((a,b)=>b[0]-a[0]))paint()
  if(wire)body(wire,true)
  if(handles)handles.forEach((p,k)=>dot(project(p.clone()),.022,col[k]))
  if(mesh)for(const hand of duo)for(const i of [4,8,12,16,20])dot(project(new V(...hand[i])),.007,'white')
  ctx.fillStyle='#bcd4e4';ctx.font='16px sans-serif';ctx.fillText('关节投影',18,85)
 }
 return {draw}
}
