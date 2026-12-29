import * as T from '../lib/three.module.js'
const PI=Math.PI, HALF=PI/2, TAU=PI*2
const V=(x,y,z)=>new T.Vector3(x,y,z)
const mats=new Map(), shapes=new Map()
function mat(color,flat=false){
 if(color.isMaterial)return color
 const k=color+':'+flat
 if(!mats.has(k))mats.set(k, flat?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.42,metalness:.21}))
 return mats.get(k)
}
function place(obj,par,x=0,y=0,z=0){
 par.add(obj);obj.position.set(x,y,z)
 return obj
}
function group(par,x,y,z){return place(new T.Group(),par,x,y,z)}
function mesh(par,geo,m,x,y,z){
 return place(new T.Mesh(geo,mat(m)),par,x,y,z)
}
function abox(par,w,h,d,m,x,y,z){
 const key='b'+[w,h,d];if(!shapes.has(key))shapes.set(key,new T.BoxGeometry(w,h,d))
 return mesh(par,shapes.get(key),m,x,y,z)
}
function cyl(par,r,h,m,x=0,y=0,z=0,orient='z',rt=r){
 const k='c'+[r,h,rt]
 if(!shapes.has(k))shapes.set(k,new T.CylinderGeometry(rt,r,h,32))
 const c=mesh(par,shapes.get(k),m,x,y,z)
 if(orient==='z')c.rotation.x=HALF
 if(orient==='x')c.rotation.z=-HALF
 return c
}
function cable(par,pts,m,rad=.004){
 const c=new T.CatmullRomCurve3(pts.map(p=>V(...p)))
 mesh(par,new T.TubeGeometry(c,20,rad,6,false),m)
}
const dark=0x122433, slate=0x385166, silver=0xc7d8df, black=0x091622, mint=0x58ffce, blue=0x61baff
function gripper(parent,s){
 const left=s===-1,x=.545*s,y=.124,col=left?mint:blue,tint=left?0x34b8a8:0x377ece
 const bright=mat(col,true)
 cyl(parent,.086,.028,black,x,y,.014)
 cyl(parent,.075,.028,slate,x,y,.038,'z',.062)
 cyl(parent,.067,.004,bright,x,y,.027)
 cyl(parent,.060,.035,dark,x,y,.067)
 for(let n=0;n<8;n++)cyl(parent,.0038,.0028,slate,x+.08*Math.cos(n*TAU/8),y+.08*Math.sin(n*TAU/8),.028)
 const shoulder=group(parent,x,y,.135)
 cyl(shoulder,.052,.042,silver,0,0,-.029)
 cyl(shoulder,.054,.008,tint,0,0,-.042)
 const upper=group(shoulder),fore=group(upper,.326,0,0),wrist=group(fore,.326,0,0),tool=group(wrist)
 function pivot(p,r){
  cyl(p,r,.09,dark,0,0,0,'y')
  for(let sign of [-1,1]){
   cyl(p,r*.905,.009,silver,0,sign*.045,0,'y')
   cyl(p,r*.70,.012,slate,0,sign*.048,0,'y')
   cyl(p,r*.58,.012,bright,0,sign*.05,0,'y')
   cyl(p,r*.51,.012,dark,0,sign*.051,0,'y')
   cyl(p,r*.24,.005,tint,0,sign*.058,0,'y')
   for(let k=0;k<6;k++)cyl(p,r*.055,.003,black,r*.81*Math.cos(k*PI/3),sign*.049,r*.81*Math.sin(k*PI/3),'y')
  }
 }
 pivot(shoulder,.050);pivot(fore,.041);pivot(wrist,.032)
 for(let limb of [upper,fore]){
  const a=limb===upper,r=a?.033:.029
  cyl(limb,r,.295,slate,.163,0,0,'x',r*.76)
  cyl(limb,r+.004,.175,silver,.14,0,0,'x',r*.94)
  cyl(limb,r*.90,.025,black,.252,0,0,'x')
  cyl(limb,r*.97,.013,tint,.234,0,0,'x')
  cyl(limb,r*.89,.005,bright,.264,0,0,'x')
  abox(limb,.127,.014,.011,slate,.143,0,r-.001)
  abox(limb,.094,.005,.004,bright,.138,0,r+.005)
  for(let sign of [-1,1]){
   abox(limb,.114,.006,.022,slate,.133,sign*(r+.001),0)
   abox(limb,.085,.002,.006,bright,.125,sign*(r+.004),.002)
  }
  cable(limb,[[.002,0,.031],[.047,0,.062],[.105,0,.042],[.233,0,.042],[.29,0,.051],[.325,0,.03]],black,.0054)
 }
 cyl(tool,.029,.035,slate,0,0,-.035)
 cyl(tool,.030,.006,bright,0,0,-.04)
 abox(tool,.052,.146,.032,dark,0,0,-.062)
 abox(tool,.054,.115,.015,silver,0,0,-.058)
 abox(tool,.055,.055,.014,tint,0,0,-.058)
 const fingers=[]
 for(let sign of [-1,1]){
   const f=group(tool)
   fingers.push(f)
   abox(f,.028,.013,.048,slate,0,0,-.095)
   abox(f,.034,.016,.042,black,0,0,-.131)
   abox(f,.021,.004,.033,tint,0,sign*.007,-.131)
   abox(f,.015,.003,.006,bright,0,sign*.009,-.12)
 }
 const glow=group(tool,0,0,-.131)
 for(let sign of [-1,1])cyl(glow,.008,.0025,bright,0,sign*.047,0,"y")
 return {tool,set(q,i,f){
   shoulder.rotation.z=q[i];upper.rotation.y=-q[i+1];fore.rotation.y=-q[i+2];wrist.rotation.y=-q[i+3];tool.rotation.z=q[i+4]
   fingers[0].position.y=q[i+5];fingers[1].position.y=-q[i+6]
   glow.visible=f>1
 }}
}

function deck(scene){
 const p=group(scene)
 abox(p,1.29,.64,.048,0x101c26,0,0,-.025)
 abox(p,1.255,.62,.014,0x284154,0,0,-.040)
 abox(p,1.29,.64,.022,0x243f50,0,0,-.011)
 const points=[]
 const line=(x,y,u,v)=>points.push(x,y,.001,u,v,.001)
 for(let i=-12;i<=12;i++)line(i*.05,-.31,i*.05,.31)
 for(let i=-6;i<=6;i++)line(-.633,i*.05,.633,i*.05)
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 p.add(new T.LineSegments(geo,new T.LineBasicMaterial({color:0x7997a4,opacity:.29,transparent:true})))
 for(let s of [-1,1]){
  const color=mat(s<0?0x39b2a0:0x3b86b4,true)
  const x=.224*s
  for(let a of [-1,1])for(let b of [-1,1]){
    abox(p,.034,.003,.002,color,x+.134*a,.11*b,.002)
    abox(p,.003,.034,.002,color,x+.15*a,.094*b,.002)
  }
  abox(p,.17,.002,.005,color,x,-.321,-.018)
  for(let i=0;i<6;i++)abox(p,.006,.002,.01,slate,x+.111+i*.012,-.321,-.019)
 }
 for(let z of [.135,.151]){const r=new T.RingGeometry(z,z+.002,80);mesh(p,r,mat(0x405e73,true),0,0,.0014)}
 for(let i=0;i<64;i++){
  const a=i*TAU/64
  abox(p,.002,i%4?.006:.014,.001,mat(0x537285,true),.144*Math.sin(a),.144*Math.cos(a),.0015).rotation.z=-a
 }
}
function shadow(scene,w,h){
 const cv=document.createElement('canvas');cv.width=cv.height=90
 const c=cv.getContext('2d'),g=c.createRadialGradient(45,45,0,45,45,45)
 g.addColorStop(0,'#000b');g.addColorStop(1,'#0000')
 c.fillStyle=g;c.fillRect(0,0,90,90)
 return mesh(scene,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({transparent:true,map:new T.CanvasTexture(cv),depthWrite:false}),0,0,.0035)
}
export function stage(canvas) {
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:true})
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,8)
 camera.up.set(0,0,1)
 scene.add(new T.HemisphereLight(0xe7fbff,0xb1c6cd,1.18))
 function light(x,y,z,col,p){const l=new T.DirectionalLight(col,p);place(l,scene,x,y,z)}
 light(1,-2,4,0xfdf2df,2.0);light(-3,-1,1,0x87e8ff,1.4);light(0,3,2,0x70b5ff,2.1)
 deck(scene)
 const palms=[shadow(scene,.24,.17),shadow(scene,.24,.17)]
 const arms=[gripper(scene,-1),gripper(scene,1)]
 for(let sign of [-1,1]){
  shadow(scene,.295,.24).position.set(.545*sign,.124,.0035)
  shadow(scene,.36,.2).position.set(.445*sign,.105,.004)
 }
 const obj=group(scene),shade=shadow(scene,.37,.115)
 abox(obj,.238,.052,.06,0xffa039)
 for(let i of [-1,1]){
  abox(obj,.026,.0524,.0603,0xe67e1c,.068*i)
  abox(obj,.003,.0526,.0606,mat(0xffd680,true),.089*i)
  abox(obj,.003,.0526,.0606,mat(0xffd680,true),.045*i)
 }
 abox(obj,.028,.053,.061,0x8c552a)
 abox(obj,.008,.054,.062,mat(0xffde91,true))
 let az=.27,elev=.41,zoom=1,focus=false,lastRow,drag,lastW=0,lastH=0
 const render=()=>{
  if(!lastRow)return
  let width=canvas.clientWidth,height=canvas.clientHeight
  if(!width||!height)return
  if(width!==lastW||height!==lastH){
   renderer.setPixelRatio(Math.min(1.9,devicePixelRatio))
   renderer.setSize(width,height,false)
   lastW=width;lastH=height
  }
  const ratio=width/height
  const half=Math.max(.79/.99/ratio,.41)/zoom
  camera.left=-half*ratio;camera.right=half*ratio;camera.top=half;camera.bottom=-half
  camera.updateProjectionMatrix()
  const point=focus?V(...lastRow.slice(14,17)):V(0,.026,.177)
  camera.position.copy(point).add(V(2*Math.sin(az)*Math.cos(elev),-2*Math.cos(az)*Math.cos(elev),2*Math.sin(elev)))
  camera.lookAt(point)
  renderer.render(scene,camera)
 }
 const redraw=()=>requestAnimationFrame(render)
 const ro=new ResizeObserver(redraw);ro.observe(canvas)
 canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,az,elev];canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{
  if(!drag)return
  az=drag[2]+(drag[0]-e.clientX)*.008
  elev=Math.max(.06,Math.min(1.5,drag[3]+(e.clientY-drag[1])*.007));render()
 }
 canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=()=>drag=null
 return {draw(r){
  lastRow=r
  obj.position.set(r[14],r[15],r[16])
  obj.quaternion.set(r[18],r[19],r[20],r[17]).normalize()
  arms[0].set(r,0,Math.min(r[21],r[22]));arms[1].set(r,7,Math.min(r[23],r[24]))
  for(let k=0;k<2;k++){const pos=arms[k].tool.getWorldPosition(new T.Vector3());palms[k].position.set(pos.x,pos.y,.004);palms[k].material.opacity=.07/pos.z}
  shade.position.set(r[14],r[15],.0045)
  shade.material.opacity=Math.min(1,.14/(r[16]+.08))
  render()
 },view(n){
   focus=n==='macro'
   zoom=focus?2.65:1
   elev=n==='top'?1.49:focus?.48:.41
   az=n==='top'?0:focus?-.48:.27
   render()
 }}
}
