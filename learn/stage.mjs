import * as T from '../lib/three.module.js'
const V=(...a)=>new T.Vector3(...a),Q=([w,x,y,z])=>new T.Quaternion(x,y,z,w)
const scales=[...[1,2].flatMap(()=>[10000,10000,10000,10000,10000,10000,250000,250000]),...[1,2].flatMap(()=>[10000,10000,10000,30000,30000,30000,30000])]
const times=[...Array.from({length:101},(_,i)=>4*i),25,26].sort((a,b)=>a-b)
async function raw(file){
 const res=await fetch(file)
 if (!res.ok) throw Error(file)
 return res
}
export async function trajectories(task){
 const buf=await new Response((await raw(task+'.dat')).body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()
 const shorts=new Int16Array(buf),n=task==='insertion'?30:23
 if(shorts.length!==800*103*n) throw Error('轨迹长度不符')
 const out=new Float32Array(shorts.length)
 for(let tr=0;tr<800;tr++)for(let k=0;k<n;k++){
  let v=0
  for(let f=0;f<103;f++){
   v=(v+shorts[(tr*n+k)*103+f])<<16>>16
   out[(tr*103+f)*n+k]=v/scales[k]
  }
 }
 return function sample(tr,frame){
  let i=times.findIndex(t=>t>=frame);if(i<0)i=102
  let a=Math.max(i-1,0),m=(frame-times[a])/(times[i]-times[a]||1)
  if(times[a]===25&&m<1)m=0
  const q=new Float32Array(n)
  for(let k=0;k<n;k++)q[k]=out[(tr*103+i)*n+k]*m+out[(tr*103+a)*n+k]*(1-m)
  return q
 }
}
export async function create(canvas){
 const buf=await (await raw('robot.dat')).arrayBuffer()
 let len=new DataView(buf).getUint32(0,true),offset=4+len+(len%2)
 const desc=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,len)))
 const geometry=[]
 for(const [id,[nv,nf]] of Object.entries(desc.mesh)){
  const g=new T.BufferGeometry(),pos=new Int16Array(buf,offset,3*nv);offset+=pos.byteLength
  g.setAttribute('position',new T.BufferAttribute(Float32Array.from(pos,p=>p*1e-5),3))
  const faces=new Uint16Array(buf,offset,3*nf);offset+=faces.byteLength
  g.setIndex(new T.BufferAttribute(faces,1))
  g.computeVertexNormals();geometry[id]=g
 }
 let r,ctx
 if(canvas.getContext('webgl2',{antialias:true,alpha:false})){
  r=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.07
  r.setPixelRatio(Math.min(devicePixelRatio,1.7));r.setScissorTest(true)
 }else {ctx=canvas.getContext('2d');document.body.classList.add('simple')}
 const camera=new T.PerspectiveCamera(32,1,.008,8)
 camera.up.set(0,0,1)
 const shadow=document.createElement('canvas');shadow.width=shadow.height=128
 const c=shadow.getContext('2d'),gradient=c.createRadialGradient(64,64,3,64,64,64)
 gradient.addColorStop(0,'#000e');gradient.addColorStop(.6,'#0006');gradient.addColorStop(1,'#0000')
 c.fillStyle=gradient;c.fillRect(0,0,128,128)
 const texture=new T.CanvasTexture(shadow)
 function setup(side){
  const s=new T.Scene(),b=[s],parts=[],joint=[]
  s.background=new T.Color('#0e2326');s.fog=new T.FogExp2('#0b1f22',.22)
  s.add(new T.HemisphereLight('#effeff','#6de2dc',1.14))
  for(const [color,intensity,x,y,z] of [[0xfff9f0,2.1,-.8,-.4,1],[0x70eaff,2,.7,.8,.5],[0xffbb81,.85,0,-1,.2]]){
   let l=new T.DirectionalLight(color,intensity);l.position.set(x,y,z);s.add(l)
  }
  function mesh(parent,g,color,p=[0,0,0],q=[1,0,0,0],emissive=0){
   let o=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.48,metalness:.22,emissive}))
   parent.add(o);o.position.set(...p);o.quaternion.copy(Q(q));return o
  }
  function box(parent,dims,color,...a){return mesh(parent,new T.BoxGeometry(...dims),color,...a)}
  box(s,[3,3,.04],0x132b32,[0,.5,-.02])
  const grid=new T.GridHelper(3,60,0x315052,0x254147)
  grid.rotation.x=Math.PI/2;grid.position.set(0,.5,.0002);s.add(grid)
  for(const [i,p,x,q,j,axis] of desc.bodies){
   let o=b[i]=new T.Group();b[p].add(o);o.position.set(...x);o.quaternion.copy(Q(q))
   if(j>=0)joint.push([o,j,V(...axis),V(...x)])
  }
  for(const [i,body,x,q,id] of desc.geoms)
   mesh(b[body],geometry[id],[0,0x516675,0x476177,0xa2b3c0,0xb4cad7,0x517589,0x9eacb8,0x355163,0x57727e,0x7998a4,0xd3e9ee,0xd3e9ee][id],x,q)
  const peg=new T.Group(),socket=new T.Group(),cube=new T.Group()
  s.add(peg,socket,cube)
  box(peg,[.12,.02,.02],0xff682b,[0,0,0],undefined,0x8b1101)
  box(cube,[.04,.04,.04],0xff682b,[0,0,0],undefined,0x8b1101)
  for(let sign of [-1,1]){
   box(socket,[.12,.036,.004],0x36a3fd,[0,0,sign*.02],undefined,0x00204a)
   box(socket,[.12,.004,.036],0x36a3fd,[0,sign*.02,0],undefined,0x00204a)
  }
  box(socket,[.08,.02,.02],0xff682b)
  const shadows=[b[3],b[14],b[7],b[18],b[9],b[20],peg,socket,cube].map((o,i)=>{
   const sh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}))
   s.add(sh);return [sh,o,i]
  })
  return function draw(q,x,y,w,h){
   for(const [o,j,axis,pos] of joint){
    if(j%8<6)o.quaternion.setFromAxisAngle(axis,q[j])
    else o.position.copy(pos).addScaledVector(axis,q[j])
   }
   peg.visible=socket.visible=q.length===30;cube.visible=!peg.visible
   for(let [obj,j] of [[peg,16],[socket,23],[cube,16]])if(obj.visible){
    obj.position.fromArray(q,j);obj.quaternion.set(q[j+4],q[j+5],q[j+6],q[j+3]).normalize()
   }
   for(let [sh,o,i] of shadows){
    sh.visible=o.visible
    if(!sh.visible)continue
    o.getWorldPosition(sh.position);let z=sh.position.z;sh.position.z=.0005
    sh.scale.set(i<6?.28:i<8?.2:.09,i<6?.24:.09,1);sh.material.opacity=.85/(1+7*z)
   }
   if(r){
    r.setScissor(x,y,w,h);r.setViewport(x,y,w,h);r.render(s,camera)
   }else{
    const xy=o=>{const p=o.getWorldPosition(V()).project(camera);return [x+(p.x+1)*w/2,y+(1-p.y)*h/2]}
    ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.fillStyle='#102a31';ctx.fillRect(x,y,w,h)
    for(const list of [[3,5,6,7,9,12],[14,16,17,18,20,23]]){
     ctx.beginPath()
     list.forEach((j,i)=>i?ctx.lineTo(...xy(b[j])):ctx.moveTo(...xy(b[j])))
     ctx.strokeStyle='#9dbaca';ctx.lineWidth=w*.025;ctx.lineJoin='round';ctx.stroke()
    }
    for(const o of [peg,socket,cube])if(o.visible){
     let [a,b]=xy(o);ctx.fillStyle=o===socket?'#489dff':'#ff8240'
     ctx.fillRect(a-w*(o===cube?.018:.05),b-w*.015,w*(o===cube?.036:.10),w*.03)
    }
    ctx.restore()
   }
  }
 }
 const scenes=[setup(0),setup(1)]
 let width,height
 return (qs,angle,elev,zoom)=>{
  const W=canvas.clientWidth,H=canvas.clientHeight
  if(!W||!H)return
  if(width!==W||height!==H){
   if(r)r.setSize(W,H,false)
   else {canvas.width=W;canvas.height=H}
   width=W;height=H
  }
  const stacked=H>W*.9
  const w=stacked?W:Math.ceil(W/2),h=stacked?Math.ceil(H/2):H
  camera.aspect=w/h;camera.updateProjectionMatrix()
  let tx=0,ty=.5,tz=zoom?.105:.18,d=zoom?.62:Math.max(1.13,1.31/camera.aspect)/.574
  if(zoom)d=Math.max(.68,.78/camera.aspect)
  camera.position.set(tx+d*Math.sin(angle)*Math.cos(elev),ty-d*Math.cos(angle)*Math.cos(elev),tz+d*Math.sin(elev))
  camera.lookAt(tx,ty,tz);camera.updateMatrixWorld()
  scenes.forEach((f,i)=>f(qs[i],stacked?0:i*w,stacked?(r?1-i:i)*h:0,w,h))
 }
}
