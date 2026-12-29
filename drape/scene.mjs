import * as T from '../lib/three.module.js'
import {Nx,Nz,count,index,radius} from './cloth.mjs'
const PI=Math.PI
const material=(color,opts)=>new T.MeshStandardMaterial({color,roughness:.5,...opts})
function add(to,geo,mat,x=0,y=0,z=0){
 const o=new T.Mesh(geo,mat);o.position.set(x,y,z);to.add(o);return o
}
function cylinder(to,rad,len,mat,z=0,x=0,y=0){
 const o=add(to,new T.CylinderGeometry(rad,rad,len,28),mat,x,y,z);o.rotation.x=PI/2;return o
}
function box(to,dim,mat,x,y,z){return add(to,new T.BoxGeometry(...dim),mat,x,y,z)}
function tex(w,h,draw){
 const t=document.createElement('canvas');t.width=w;t.height=h;draw(t.getContext('2d'),w,h)
 const map=new T.CanvasTexture(t);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
}
function weave(){
 return tex(2048,1024,(g,w,h)=>{
  const bg=g.createLinearGradient(0,0,w,h)
  bg.addColorStop(0,'#118a91');bg.addColorStop(.53,'#39c3b4');bg.addColorStop(1,'#136f89')
  g.fillStyle=bg;g.fillRect(0,0,w,h)
  g.lineWidth=1.6;g.strokeStyle='#c1f7f65e'
  for(let i=0;i<30;i++)for(let j=0;j<14;j++)g.strokeRect(w*i/30,j*h/14,w/30,h/14)
  for(let s of [1,-1]){
   g.save();if(s<0){g.translate(0,h);g.scale(1,-1)}
   for(let [y,th,c] of [[0,16,'#103451'],[16,5,'#d9ede4'],[21,23,'#06485e'],[49,6,'#e6eecc'],[60,4,'#e6eecc']]){
    g.fillStyle=c;g.fillRect(0,y,w,th)
   }
   for(let x=0;x<w;x+=22){g.fillStyle='#87d8db';g.fillRect(x,6,13,3)}
   g.restore()
  }
  g.fillStyle='#0c52637a';g.fillRect(0,0,47,h);g.fillRect(w-47,0,47,h)
  for(let x of [w*.5-12,w*.5+9,w*.25,w*.75]){
   g.fillStyle='#e7fff5b5';g.fillRect(x,0,3,h)
  }
  g.beginPath();g.arc(w*.5,h*.5,172,0,2*PI)
  g.lineWidth=5;g.strokeStyle='#e2fff0cb';g.stroke()
  for(let x=0;x<w;x+=4){g.fillStyle='#061d3827';g.fillRect(x,0,1,h)}
  for(let y=0;y<h;y+=5){g.fillStyle='#dfffff24';g.fillRect(0,y,w,1)}
  let state=13
  for(let j=0;j<1024;j++){
   const q=(state=(state*16807)%2147483647)/2147483647
   g.fillStyle='rgba(221,255,255,'+q*.12+')';g.fillRect(j*2,0,1.4,h)
   g.fillStyle='rgba(4,39,56,'+q*.12+')';g.fillRect(0,j,w,1)
  }
 })
}
function ballPattern(){
 return tex(1024,512,(g,w,h)=>{
  g.fillStyle='#ffad40';g.fillRect(0,0,w,h)
  for(let y of [102,385]){
   g.fillStyle='#582716';g.fillRect(0,y,w,26)
   g.fillStyle='#ffebaf';g.fillRect(0,y+5,w,16)
  }
  g.fillStyle='#ffdf94'
  for(let i=0;i<64;i++)g.fillRect(i*16,251,7,9)
  for(let x of [245,757]){
   g.lineWidth=4;g.strokeStyle='#713816';g.beginPath();g.arc(x,205,36,0,2*PI);g.stroke()
   g.fillStyle='#70331c';g.textAlign='center';g.font='bold 34px Arial';g.fillText('01',x,217)
  }
 })
}
function makeClamp(scene,side){
 const g=new T.Group(),ink=side?'#fdb56d':'#4df2cd',s=side?1:-1
 const steel=material('#b6cce1',{metalness:.36,roughness:.31}),black=material('#283947',{metalness:.29}),tip=material(ink,{emissive:ink,emissiveIntensity:.25})
 cylinder(g,.023,.68,steel);cylinder(g,.027,.57,black);cylinder(g,.028,.385,tip)
 for(let end of [-1,1])for(let [z,r,l,mat] of [[.295,.042,.056,black],[.318,.043,.011,tip],[.338,.031,.031,steel],[.36,.025,.014,black],[.368,.01,.006,tip]]){
   cylinder(g,r,l,mat,z*end)
 }
 box(g,[.095,.062,.22],black,s*.054,.004,0)
 box(g,[.067,.009,.186],steel,s*.058,.037,0)
 box(g,[.084,.007,.034],tip,s*.063,.043,0)
 for(let z of [-.088,.088]){
  box(g,[.116,.08,.034],steel,s*.066,.001,z)
  box(g,[.019,.082,.039],black,s*.096,.001,z)
 }
 box(g,[.04,.132,.196],black,s*.125,.001,0)
 box(g,[.086,.117,.165],steel,s*.181,0,0)
 for(let x of [.166,.192,.218])box(g,[.008,.121,.168],black,x*s,0,0)
 box(g,[.018,.124,.174],tip,s*.228,0,0)
 // Telescoping slide and height guide. The slide follows the bar,
 // the tower stays fixed to the ground.
 const tower=new T.Group()
 tower.position.set(s*.982,0,0)
 const body=material('#152332',{roughness:.56,metalness:.33})
 const trim=material('#527086',{roughness:.29,metalness:.39})
 const lamp=new T.MeshBasicMaterial({color:ink})
 box(tower,[.112,1.028,.131],body,0,.514,0)
 box(tower,[.211,.042,.331],trim,0,.021,0)
 box(tower,[.238,.017,.361],body,0,.009,0)
 box(tower,[.137,.059,.164],black,0,1.015,0)
 box(tower,[.138,.014,.166],tip,0,1.028,0)
 box(tower,[.016,.923,.009],steel,-s*.044,.518,.069)
 box(tower,[.063,.923,.009],trim,s*.016,.518,.069)
 const ruler=tex(64,1024,(ctx,w,h)=>{
  ctx.fillStyle='#172e41';ctx.fillRect(0,0,w,h)
  for(let i=0;i<50;i++){
   ctx.fillStyle=i%5===0?ink:'#92a4ba'
   const l=i%5===0?48:19
   ctx.fillRect(s>0?3:61-l,i*20,l,4)
  }
 })
 add(tower,new T.PlaneGeometry(.061,.916),new T.MeshBasicMaterial({map:ruler}),s*.016,.517,.075)
 const slide=new T.Group()
 tower.add(slide)
 box(slide,[.14,.137,.196],black,0,0,0)
 box(slide,[.145,.11,.201],trim,0,0,0)
 box(slide,[.102,.061,.008],body,0,0,.104)
 box(slide,[.077,.013,.01],lamp,0,0,.111)
 const arm=box(g,[1,.082,.094],body,0,0,0)
 const runner=box(g,[1,.025,.093],steel,0,.038,0)
 const conduit=box(g,[1,.009,.012],trim,0,-.004,.048)
 scene.add(g,tower)
 return (x,y)=>{
  g.position.set(x,y,0);slide.position.y=y
  const len=Math.max(.024,.982-Math.abs(x)-.221)
  for(const p of [arm,runner,conduit]){
   p.position.x=s*(.221+.5*len)
   p.scale.x=len
  }
 }
}
function ground(scene){
 const map=tex(1024,1024,(g,w,h)=>{
  g.fillStyle='#11202d';g.fillRect(0,0,w,h)
  for(let i=0;i<w;i+=32)for(let j=0;j<h;j+=32){
   g.strokeStyle='#273e4c';g.lineWidth=.8;g.strokeRect(i,j,32,32)
   if(i%96===0&&j%96===0){g.fillStyle='#5c7488';g.fillRect(i-2,j-2,4,4)}
  }
  g.fillStyle='#aecbd880'
  for(let i=0;i<65;i++)g.fillRect(256+i*8,680,1.5,i%4===0?13:5)
 })
 map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(8,8)
 const floor=add(scene,new T.PlaneGeometry(25.6,25.6),new T.MeshBasicMaterial({map}))
 floor.rotation.x=-PI/2
 const soft=tex(256,256,(g)=>{
  const r=g.createRadialGradient(128,128,0,128,128,128)
  r.addColorStop(0,'rgba(0,0,0,.92)');r.addColorStop(.54,'rgba(0,0,0,.65)');r.addColorStop(1,'rgba(0,0,0,0)')
  g.fillStyle=r;g.fillRect(0,0,256,256)
 })
 const shadow=add(scene,new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,opacity:.78}),0,.001,0)
 shadow.rotation.x=-PI/2;return shadow
}
function net(scene){
 const sheet=new T.BufferGeometry()
 const verts=new T.BufferAttribute(new Float32Array(count*3),3)
 const colors=new T.BufferAttribute(new Float32Array(count*3),3)
 const uv=[],indices=[]
 for(let j=0;j<=Nz;j++)for(let i=0;i<=Nx;i++){
  uv.push(i/Nx,j/Nz)
  if(i<Nx&&j<Nz){
   const k=index(i,j)
   indices.push(k,k+Nx+1,k+1,k+1,k+Nx+1,k+Nx+2)
  }
 }
 sheet.setAttribute('position',verts);sheet.setAttribute('uv',new T.Float32BufferAttribute(uv,2));sheet.setAttribute('color',colors)
 sheet.setIndex(indices)
 const sail=add(scene,sheet,material('#ffffff',{side:T.DoubleSide,map:weave(),vertexColors:true,roughness:.77}))
 sail.frustumCulled=false
 const heat=tex(1024,512,(ctx,w,h)=>{
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h)
  ctx.strokeStyle='#08383f61';ctx.lineWidth=1.45
  for(let i=0;i<Nx;i++)for(let j=0;j<Nz;j++)ctx.strokeRect(i*w/Nx,j*h/Nz,w/Nx,h/Nz)
 })
 const base=sail.material.map,palette=['#196caa','#38efdc','#ffdd54','#f35432'].map(v=>new T.Color(v)),tone=new T.Color()
 return ({pos,ball,stretch})=>{
  sail.material.map=stretch?heat:base
  verts.array.set(pos)
  for(let i=0;i<count;i++){
   const k=i*3,x=pos[k],y=pos[k+1],z=pos[k+2],dx=x-ball[0],dy=y-ball[1],dz=z-ball[2]
   const d2=dx*dx+dy*dy+dz*dz,contact=.73*Math.exp(-Math.max(0,d2-.009)*93)
   const shade=(1-contact)*(.55+.45*Math.min(1,(y+.1)/.47))
   if(stretch){
    const f=Math.min(2.99999,Math.max(0,stretch[i]/.04)),j=Math.floor(f)
    tone.copy(palette[j]).lerp(palette[j+1],f-j).multiplyScalar(1-contact*.4)
    colors.setXYZ(i,tone.r,tone.g,tone.b)
   }else colors.setXYZ(i,shade,shade,shade)
  }
  colors.needsUpdate=true;verts.needsUpdate=true;sheet.computeVertexNormals()
 }
}
export function setup(canvas){
 let r
 try{r=new T.WebGLRenderer({canvas,alpha:false,antialias:true,preserveDrawingBuffer:true})}
 catch{return fallback(canvas)}
 const scene=new T.Scene()
 scene.background=new T.Color(0x0c1823);scene.fog=new T.FogExp2(0x0c1823,.078)
 const camera=new T.OrthographicCamera(-1,1,1,-1,.02,50)
 function light(col,x,y,z,f){
  const d=new T.DirectionalLight(col,f)
  d.position.set(x,y,z);scene.add(d)
 }
 light(0xfff9f2,-1,1.7,1,2.3)
 light(0x9ed9ff,1.6,1.1,-1.7,2.4)
 light(0xffb978,-.4,.4,-1.8,.89)
 light(0xffdba9,.25,.3,2.6,.95)
 scene.add(new T.HemisphereLight('#eef9ff','#6883ac',1.15))
 const shadow=ground(scene),clamps=[makeClamp(scene,0),makeClamp(scene,1)],move=net(scene)
 const ball=add(scene,new T.SphereGeometry(radius,52,32),material('#ffead8',{map:ballPattern(),metalness:.2,roughness:.22}))
 ball.rotation.set(.03,-.48,-.29)
 const thread=new T.LineDashedMaterial({color:0xffba6a,dashSize:.015,gapSize:.018,transparent:true,opacity:.63})
 const dropLine=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(0,0,0),new T.Vector3(0,-1,0)]),thread)
 dropLine.computeLineDistances();scene.add(dropLine)
 const path=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:'#ffe8b6',transparent:true,opacity:.5}))
 const trail=new T.BufferAttribute(new Float32Array(3*300),3)
 path.geometry.setAttribute('position',trail);path.frustumCulled=false;scene.add(path)
 let sizeX=0,sizeY=0,view=-1,axisX,axisY,sx,sy
 function resize(q){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(w===sizeX&&h===sizeY&&q===view)return
  sizeX=w;sizeY=h;view=q
  const a=w/Math.max(1,h),height=Math.max(q?1.5:1.56,1.96/a)
  const pitch=q?.96:.43,yaw=q?-.16:.15
  const cx=Math.cos(yaw),cy=Math.cos(pitch),xz=Math.sin(yaw),yz=Math.sin(pitch)
  camera.left=-height*a/2;camera.right=-camera.left
  camera.top=height/2;camera.bottom=-camera.top
  const elevation=q?.51:.555
  camera.position.set(xz*cy*4,elevation+yz*4,cx*cy*4)
  camera.lookAt(0,elevation,0);camera.updateProjectionMatrix();camera.updateMatrixWorld()
  axisX=cx;axisY=cy;sx=height/h;sy=xz*yz
  let ratio=Math.min(2,devicePixelRatio,1600/w)
  r.setSize(Math.round(w*ratio),Math.round(h*ratio),false)
 }
 const project=([x,y,z])=>{
  const p=new T.Vector3(x,y,z).project(camera)
  return [(p.x+1)*sizeX/2,(1-p.y)*sizeY/2]
 }
 return {
  project,delta:(dx,dy)=>[sx*dx/axisX,sx*(-dy+sy*dx/axisX)/axisY],
  draw(S,q){
   resize(q)
   move(S);ball.position.set(...S.ball)
   const [x,y,X,Y]=S.pins
   clamps[0](x,y);clamps[1](X,Y)
   shadow.scale.set((X-x)*1.6,1.17,1)
   shadow.position.x=(x+X)/2
   shadow.material.opacity=1.0-.42*S.pos[index(15,7)*3+1]
   dropLine.visible=!S.drop
   dropLine.position.set(...S.ball);dropLine.scale.set(1,Math.max(.01,S.ball[1]-S.pos[index(15,7)*3+1]),1)
   const n=S.trace.length
   for(let i=0;i<n;i++){const v=S.trace[i];trail.setXYZ(i,v[1],v[2],0)}
   trail.needsUpdate=true;path.geometry.setDrawRange(0,n)
   r.render(scene,camera)
  }
 }
}
function fallback(canvas){
 const g=canvas.getContext('2d');let a,h,w,pitch
 function project([x,y,z]){return [w/2+x*a,h/2+((.55-y)*Math.cos(pitch)+z*Math.sin(pitch))*a]}
 return {project,delta:(x,y)=>[x/a,-y/a/Math.cos(pitch)],draw(S,q){
  pitch=q?.96:.43
  w=canvas.clientWidth;h=canvas.clientHeight;a=Math.min(w/2,h/1.6)
  canvas.width=w*2;canvas.height=h*2;g.scale(2,2)
  g.fillStyle='#132533';g.fillRect(0,0,w,h)
  g.fillStyle='#1e3746';g.fillRect(0,h/2+.55*a,w,h)
  for(let j=0;j<2;j++){
   const [x,y]=project([S.pins[j*2],S.pins[j*2+1],0])
   g.fillStyle='#526d83';g.fillRect(x,y-8,j?w-x:-x,16)
   g.fillStyle=j?'#ffc480':'#6ff0d0'
   g.fillRect(x-7,y-a*.32*Math.sin(pitch),14,a*.64*Math.sin(pitch))
  }
  for(let j=0;j<Nz;j++)for(let i=0;i<Nx;i++){
   g.fillStyle='hsl(175 60% '+(33+j)+'%)';g.strokeStyle='#6bdedb'
   if(S.stretch){
    const u=Math.min(1,Math.max(0,S.stretch[index(i,j)]/.12))
    g.fillStyle='hsl('+(205-197*u)+' 75% 54%)'
   }
   g.beginPath()
   for(let k of [index(i,j),index(i+1,j),index(i+1,j+1),index(i,j+1)]){
    g.lineTo(...project(S.pos.subarray(3*k,3*k+3)))
   }
   g.closePath();g.fill();g.stroke()
  }
  const [x,y]=project(S.ball)
  const paint=g.createRadialGradient(x-3,y-5,1,x,y,radius*a)
  paint.addColorStop(0,'#ffcf77');paint.addColorStop(1,'#bc621a')
  g.fillStyle=paint;g.beginPath();g.arc(x,y,radius*a,0,2*PI);g.fill()
 }}
}
