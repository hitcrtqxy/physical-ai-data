import {drawArm,command,limit,solve} from './arm.mjs'
const $=i=>document.getElementById(i),text=(id,s)=>$(id).textContent=s,show=(id,b)=>$(id).hidden=!b
const video=$('record'),live=$('live'),pad=$('sourceCanvas'),arm=$('arm')
const startFrame=new URL(location.href).searchParams.get('frame')
let mode='replay',rows,K,index=limit(Number(startFrame||105)|0,0,359),pose={x:.65,y:.58,z:.48,grip:.75}
let yaw=.30,tilt=.32,drag,trace=[],speed=1,history=[],playing=false,raf=0,session=0,lastTime=-1,missing=false,stream,tracker,isReady=false
const source='HAND 离线回放'
const defaultInfo='回放输入来自 '+source+' 三维预测，仅演示虚拟映射。摄像头另用 MediaPipe 在本机识别。'
const guide='移动手掌改变末端位置，张合拇指和食指控制夹爪。'
function notify(msg=''){text('report',msg);show('report',!!msg)}
function canvas(el){
 const ctx=el.getContext('2d'),w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight)
 const d=Math.min(2,window.devicePixelRatio||1)
 if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h)
 return [ctx,w,h]
}
function renderArm(){
 const [ctx,w,h]=canvas(arm)
 const p=drawArm(ctx,w,h,pose,history,yaw,tilt)
 text('xyz','XYZ　'+p.map(q=>Math.round(1000*q)).join(' / ')+' mm')
 text('grip','开度 '+Math.round(pose.grip*100)+'%')
}
function sight(landmarks,videoWidth,videoHeight){
 const [ctx,w,h]=canvas(pad);if(!landmarks)return
 const s=Math.min(w/videoWidth,h/videoHeight),k=limit(s,.65,1.3)
 const dx=(w-s*videoWidth)/2,dy=(h-s*videoHeight)/2
 const points=landmarks.map(([x,y])=>[dx+x*s,dy+y*s])
 function segment(a,b,col,r){
  ctx.strokeStyle=col;ctx.lineWidth=r*k;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()
 }
 function dot(p,col,r){
  ctx.fillStyle=col;ctx.beginPath();ctx.arc(...p,r*k,0,2*Math.PI);ctx.fill()
 }
 ctx.lineCap='round';ctx.lineJoin='round'
 ctx.shadowColor='#001919bc';ctx.shadowBlur=4
 const connections=[...[0,4,8,12,16].flatMap(i=>[[0,i+1],[i+1,i+2],[i+2,i+3],[i+3,i+4]]),[5,9],[9,13],[13,17]]
 for(const [a,b] of connections)segment(points[a],points[b],'#70ffce',2.3)
 for(const p of points){dot(p,'#041c22',3.6);dot(p,'#b3ffe6',2.4)}
 ctx.setLineDash([3*k,4*k]);segment(points[4],points[8],'#fff2af',1.6);ctx.setLineDash([])
 for(const i of [4,8]){dot(points[i],'#331e13',6.3);dot(points[i],'#ffb968',4.8)}
}
function reproject(){
 const r=rows[index]
 const p=r.right?.map(([x,y,z])=>[K[0][0]*x/z+K[0][2],K[1][1]*y/z+K[1][2]])
 sight(p,640,480)
 text('feedmsg',p?'右手 · 21 个关节':'右手缺失 · 保持前帧')
 text('phase',p?'指尖间距 '+pose.span.toFixed(1)+' mm':'—')
}
function frame(i){
 if(!rows)return
 index=limit(Math.round(i),0,rows.length-1)
 if(index===0)history=[]
 history=trace.slice(Math.max(0,index-60),index+1).filter(Boolean);pose={...(history[history.length-1]||pose)}
 $('duet').href='../mirror/?frame='+index; $('seek').value=index;text('frame','F'+String(index).padStart(3,'0'));text('time',(index/30).toFixed(2)+' s')
 renderArm();reproject()
}
function timeline(){
 if(!playing||mode!=='replay')return
 const n=limit(Math.floor(video.currentTime*30+.002),0,rows.length-1)
 if(n!==index)frame(n)
 raf=requestAnimationFrame(timeline)
}
function stop(){
 playing=false;cancelAnimationFrame(raf);video.pause();text('play','▶ 播放')
}
async function seek(i){
 stop();frame(i)
 if(video.readyState<1)return
 const t=(i+.05)/30
 if(Math.abs(video.currentTime-t)<.001)return
 const ready=new Promise(r=>{video.addEventListener('seeked',r,{once:true});setTimeout(r,1500)})
 video.currentTime=t
 await ready
}
async function run(){
 if(!rows)return
 if(!video.readyState&&video.error){notify('视频暂时不可用。拖动时间轴仍能根据记录坐标查看机械臂，或切换触控。');return}
 if(index===359)await seek(0)
 try{
  video.playbackRate=speed;await video.play()
  if(mode!=='replay'){video.pause();return}
  playing=true;text('play','Ⅱ 暂停');cancelAnimationFrame(raf);timeline()
 }catch(e){if(mode==='replay'&&e.name!=='AbortError')notify('当前浏览器限制视频自动播放。请点播放按钮，或拖动下方时间轴。')}
}
function shut(){
 session++;stop()
 if(stream){for(const t of stream.getTracks())t.stop();stream=null}
 live.pause();live.srcObject=null;lastTime=-1;isReady=false
}
function enter(name){
 if(mode===name&&mode==='webcam')return
 shut();mode=name;history=[];missing=false
 for(const id of ['replay','webcam','pointer'])$(id).setAttribute('aria-pressed',String(id===name))
 show('record',name==='replay');show('live',name==='webcam');show('capture',name==='webcam')
 show('download',name==='replay'&&!!rows);show('tools',name==='replay');show('cameraTools',name==='webcam')
 show('touch',name==='pointer');show('touchHelp',name==='pointer')
 pad.classList.toggle('touchpad',name==='pointer');notify();canvas(pad)
 text('guide',guide)
 text('feedtitle',name==='pointer'?'触控面板':'手部输入')
 if(name==='replay'){
  text('info',defaultInfo);text('source',source+' · 右手')
  if(!rows){notify('回放数据尚未载入。此时仍可使用摄像头或触控。');return}
  frame(index);run()
 }else if(name==='pointer'){
  text('source','手动控制');text('guide','在触控面板拖动调整末端位置，使用滑杆改变前后位置和开度。')
  text('info','触控输入与三维手部回放共用同一个虚拟工作区。仅作运动映射演示，不连接实机。')
  text('feedmsg','左右 / 上下 · 末端平移');text('phase','触控模式')
  pose={x:.56,y:.48,z:+$('depth').value/100,grip:+$('fingers').value/100}
  touch()
 }else{
  text('source','MediaPipe');text('guide','让一只手完整进入画面。移动手掌、靠近镜头，再张合拇指与食指。')
  text('info','本机单目手势识别 · 只提取相对位置和开度，不上传、不录制。切换模式即关闭摄像头。')
  text('status','请允许使用摄像头');text('feedmsg','等待手部输入');text('phase','—')
  renderArm();camera(session)
 }
}
function touch(){
 if(mode!=='pointer')return
 const [ctx,w,h]=canvas(pad),x=pose.x*w,y=(1-pose.y)*h
 ctx.lineWidth=1;ctx.strokeStyle='#37606962'
 for(let i=0;i<=10;i++){
  ctx.beginPath();ctx.moveTo(i*w/10,0);ctx.lineTo(i*w/10,h);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i*h/10);ctx.lineTo(w,i*h/10);ctx.stroke()
 }
 ctx.setLineDash([4,5]);ctx.strokeStyle='#72f5cc99'
 ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();ctx.setLineDash([])
 ctx.strokeStyle='#72f5cc';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,9+25*pose.grip,0,Math.PI*2);ctx.stroke()
 ctx.fillStyle='#72f5cc';ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fill()
 history.push({...pose});history=history.slice(-62);renderArm()
}
function move(e){
 if(mode!=='pointer')return
 const r=pad.getBoundingClientRect()
 pose.x=limit((e.clientX-r.left)/r.width);pose.y=limit(1-(e.clientY-r.top)/r.height);touch()
}
pad.onpointerdown=e=>{if(mode==='pointer'){pad.setPointerCapture(e.pointerId);move(e)}}
pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))move(e)}
$('depth').oninput=$('fingers').oninput=()=>{pose.z=+$('depth').value/100;pose.grip=+$('fingers').value/100;touch()}
arm.onpointerdown=e=>{drag=[e.clientX,e.clientY,yaw,tilt];arm.setPointerCapture(e.pointerId)}
arm.onpointermove=e=>{
 if(!drag)return
 yaw=limit(drag[2]+(e.clientX-drag[0])*.007,-.75,.75)
 tilt=limit(drag[3]+(e.clientY-drag[1])*.006,.12,.56)
 renderArm()
}
arm.onpointerup=arm.onpointercancel=arm.onlostpointercapture=()=>drag=null
$('reset').onclick=()=>{yaw=.30;tilt=.32;renderArm()}
function failed(id,msg){
 if(session!==id)return
 enter('pointer');notify(msg+' 已切换为触控，也可点击「手部回放」。')
}
async function loadTracker(){
 if(tracker)return tracker
 const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
 const {FilesetResolver,HandLandmarker}=await import(base+'/vision_bundle.mjs')
 const files=await FilesetResolver.forVisionTasks(base+'/wasm')
 return HandLandmarker.createFromOptions(files,{
  baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'CPU'},
  runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.47,minHandPresenceConfidence:.47,minTrackingConfidence:.47
 })
}
async function camera(id){
 if(!navigator.mediaDevices?.getUserMedia)return failed(id,'浏览器无法打开摄像头，请使用系统浏览器通过 HTTPS 访问。')
 try{
  const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false})
  if(session!==id){s.getTracks().forEach(t=>t.stop());return}
  stream=s;live.srcObject=s
  stream.getVideoTracks()[0].onended=()=>failed(id,'摄像头已断开。')
  await live.play()
  if(session!==id)return
  text('status','正在载入本机识别模型…')
  const timer=setTimeout(()=>failed(id,'识别模型下载超时。'),25000)
  try{
   const model=await loadTracker()
   if(session!==id){if(model!==tracker)model.close();return}
   tracker=model
  }finally{clearTimeout(timer)}
  lastTime=-1;isReady=true
  inference(id)
 }catch(e){
  const message=e.name==='NotAllowedError'?'摄像头未获授权。':e.name==='NotFoundError'?'没有可用的摄像头。':stream?'手势识别组件未能载入，请检查网络。':'无法打开摄像头，请检查浏览器权限。'
  failed(id,message)
 }
}
function inference(id){
 if(session!==id||!isReady)return
 try{
  if(live.readyState>=2&&lastTime!==live.currentTime){
   lastTime=live.currentTime
   const out=tracker.detectForVideo(live,performance.now())
   const hand=out.landmarks?.[0]
   if(hand){
    const w=live.videoWidth,h=live.videoHeight
    const pts=hand.map(p=>[(1-p.x)*w,p.y*h])
    const mean=k=>[0,5,9,13,17].reduce((s,i)=>s+pts[i][k],0)/5
    const dist=(i,j)=>Math.hypot(pts[i][0]-pts[j][0],pts[i][1]-pts[j][1])
    const width=Math.max(2,dist(5,17)),span=dist(4,8)
    const target={x:limit((mean(0)/w-.13)/.74),y:limit((.87-mean(1)/h)/.74),z:limit((width/w-.08)/.24),grip:limit((span/width-.15)/1.12)}
    const alpha=missing||!history.length?1:.46
    for(const k in target)pose[k]+=(target[k]-pose[k])*alpha
    missing=false;history.push({...pose});history=history.slice(-61)
    text('feedmsg','检测到一只手');text('phase','21 个关键点')
    text('status','实时控制中 · 移动手掌或捏合手指')
    sight(pts,w,h);renderArm()
   }else{
    missing=true;canvas(pad);text('status','请把一只手完整放在画面中央')
    text('feedmsg','未检测到手');text('phase','暂停跟随')
   }
  }
  raf=requestAnimationFrame(()=>inference(id))
 }catch(e){failed(id,'手部追踪暂不可用。')}
}
$('play').onclick=()=>playing?stop():run()
$('rate').onclick=()=>{speed=speed===1?.5:speed===.5?.25:1;video.playbackRate=speed;text('rate',speed+'×')}
$('seek').oninput=e=>seek(+e.target.value)
for(const name of ['replay','webcam','pointer'])$(name).onclick=()=>enter(name)
$('stop').onclick=()=>enter('replay')
function suspend(){if(mode==='webcam')enter('pointer');else stop()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
window.addEventListener('pagehide',suspend)
const resize=()=>{if(mode==='replay'&&rows)frame(index);else if(mode==='pointer')touch();else renderArm()}
if('ResizeObserver'in window){const ob=new ResizeObserver(resize);ob.observe(arm);ob.observe(pad)}
else window.addEventListener('resize',resize)
// An explicit per-row source makes the exported derivative interpretable by itself.
$('download').onclick=()=>{
 if(mode!=='replay'||!rows)return
 const axes=prefix=>['x','y','z'].map(a=>prefix+'_'+a+'_mm')
 const csv=[['frame','time_s','input',...axes('palm_cam'),'tip_gap_mm',...axes('virtual_target'),'virtual_aperture_01',...axes('virtual_elbow'),...axes('virtual_wrist'),'source','data_credit','derived_from','data_license'].join(',')]
 const mm=pt=>pt.map(v=>(v*1000).toFixed(4))
 let last=null
 for(let i=0;i<rows.length;i++){
  const hand=rows[i].right,cmd=trace[i]
  const palm=hand?mm([0,1,2].map(k=>[0,5,9,13,17].reduce((sum,j)=>sum+hand[j][k],0)/5)):['','','']
  if(cmd)last=cmd
  const {p,elbow,wrist}=solve(last)
  const values=[rows[i].src,rows[i].t,cmd?'predicted':'hold',...palm,cmd?cmd.span.toFixed(4):'',...mm(p),last.grip.toFixed(6),...mm(elbow),...mm(wrist),source+' training sequence · right hand / HO-Cap subject_8 20231024_180111','Jikai Wang; Qifan Zhang; Yu-Wei Chao; Bowen Wen; Xiaohu Guo; Yu Xiang https://irvlutd.github.io/HOCap/','HAND 3D estimates mapped to virtual arm via IK','https://creativecommons.org/licenses/by/4.0/']
  csv.push(values.join(','))
 }
 const a=document.createElement('a')
 a.download='HAND-train_virtual-arm_000-359.csv'
 a.href=URL.createObjectURL(new Blob([csv.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}))
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function init(){
 text('info',defaultInfo);renderArm()
 const r=await fetch('../data/hand/sample.json')
 if(!r.ok)throw Error('Missing record')
 const sample=await r.json();const motion=await (await fetch('../hand-motion.json')).json()
 if(motion.split!=='train'||motion.rows?.length!==360||motion.rows.some((r,i)=>r.src!==i||!r.right))throw Error('incomplete data')
 rows=motion.rows;K=sample.geometry.views.right.K
 trace=rows.map(r=>command(r.right))
 if(mode==='replay'){
  show('download',true);text('source',source+' · 右手');frame(index)
  if(video.readyState<1&&!video.error)await new Promise(r=>{video.addEventListener('loadedmetadata',r,{once:true});setTimeout(r,2500)})
  if(mode==='replay'){
   await seek(index)
   if(startFrame===null&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&mode==='replay'&&!document.hidden)run()
  }
 }
 window.handStudio={seek,command:()=>pose,stop}
 document.body.dataset.ready='yes'
}
init().catch(()=>{if(mode==='replay'){enter('pointer');notify('回放数据未能载入。请使用触控模式，或开启摄像头。')}})
