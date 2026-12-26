import {Cosmos,clamp} from './cosmos.mjs'
const $=id=>document.getElementById(id)
const set=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v}
const shown=(id,v)=>{$(id).hidden=!v}
const sky=$('sky'),video=$('video'),live=$('live'),overlay=$('skeleton'),space=$('space')
const field=new Cosmos(sky)
const defaults=field.cores.map(a=>({...a}))
const url=new URL(location.href),renderFrame=url.searchParams.get('frame')
const offline=renderFrame!==null
const inputs=['hands','touch','camera'],colors=['#72f1ff','#ffb772']
const world=location.origin
let mode='hands',rows=[],index=-1,manualPause=offline||matchMedia('(prefers-reduced-motion: reduce)').matches
let suspended=false,inView=true,raf,previous=0,loaded=false,missing=false,gap=null,noticeTimer,session=0
let stream,detector,tracking=false,tracked=0,lastVideo=-1,lastSeen=0,lastDetect=0,booted=false
let lastPoints=[],trained=false
const pointers=new Map()
const hidden=()=>suspended||document.hidden||!inView
function report(){if(parent!==window&&world!=='null')parent.postMessage({type:'lab-height',height:Math.ceil($('root').getBoundingClientRect().height)},world)}
function notice(msg='',timeout=0){
 clearTimeout(noticeTimer);set('message',msg);shown('message',!!msg)
 if(timeout)noticeTimer=setTimeout(()=>notice(),timeout)
}
function guide(){
 shown('handclock',mode==='hands'&&loaded&&!offline)
 let text=mode==='hands'?'双掌各牵引一颗星核。直接拖到一起，触发爆发。':mode==='camera'?'双掌移动星核，张合手指改变聚散，靠近时爆发。':'拖动任一星核，或用双指分别控制。合拢后再分开。'
 if(manualPause&&!offline)text='已暂停。点击播放继续，或拖动星核。'
 set('guide',text)
 set('camTitle',mode==='camera'?'关闭摄像头':'开启摄像头')
 for(const id of inputs)$(id).setAttribute('aria-pressed',String(id===mode))
 for(const id of ['pull','push','spin'])$(id).setAttribute('aria-pressed',String(id===field.style))
 const halted=manualPause&&!offline
 shown('pauseIcon',!halted);shown('playIcon',halted)
 $('pause').setAttribute('aria-label',halted?'播放':'暂停');$('pause').title=halted?'播放':'暂停'
 shown('video',mode==='hands');shown('live',mode==='camera')
 shown('preview',mode!=='touch');shown('touchTips',mode==='touch')
 set('source',mode==='camera'?'本机':trained?'训练片':'HAND')
 $('source').classList.toggle('train',trained&&mode==='hands')
}
function status(){
 let phase=field.impact<.54?'星云爆发':field.impact<1.83?'星云重聚':field.gap<.69?'双星交汇':({auto:'双星对转',spin:'加速对转',pull:'向心聚拢',push:'向外扩散'})[field.style]
 if(manualPause&&!offline)phase='已暂停'
 set('state',phase)
 if(mode==='hands'){
  set('count',missing?'单侧沿用前帧':gap?'掌心间距 '+gap+' mm':'手部重建样例')
  $('fieldTime').value=Math.max(index,0)
  set('fieldFrame','F'+String(Math.max(index,0)).padStart(3,'0'))
  if(index>=0)set('time',(index/30).toFixed(2)+' s')
 }else if(mode==='camera'){
  set('time',tracking?tracked+' 只手':'载入中')
  set('count',tracking?(tracked===2?'双手跟随':tracked?'单手跟随':'等待双手入镜'):'本机识别')
 }else{
  set('count','爆发 '+field.bursts+' 次')
  set('tip',pointers.size===2?'双指控制中':field.gap<.78?'向两边拉开星核':'可用双指分别拖动')
 }
}
function skeleton(hands,w,h){
 lastPoints=[hands,w,h]
 const a=overlay,W=a.clientWidth,H=a.clientHeight
 if(!W||!H)return
 const d=2
 if(a.width!==W*d||a.height!==H*d){a.width=W*d;a.height=H*d}
 const ctx=a.getContext('2d')
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,W,H)
 const s=Math.min(W/w,H/h)
 for(let j=0;j<2;j++){
  if(!hands[j])continue
  const pts=hands[j].map(p=>[(W-w*s)*.5+p[0]*s,(H-h*s)*.5+p[1]*s])
  const x=[0,5,9,13,17].reduce((sum,i)=>sum+pts[i][0],0)/5
  const y=[0,5,9,13,17].reduce((sum,i)=>sum+pts[i][1],0)/5
  ctx.strokeStyle=colors[j];ctx.lineWidth=Math.max(.75,W/175)
  ctx.lineJoin='round';ctx.lineCap='round'
  ctx.shadowColor='#00101c';ctx.shadowBlur=3
  for(let k=0;k<5;k++){
   ctx.beginPath();ctx.moveTo(...pts[0])
   for(let i=1;i<=4;i++)ctx.lineTo(...pts[4*k+i])
   ctx.stroke()
  }
  ctx.shadowBlur=0
  ctx.fillStyle='#fff'
  for(let k=4;k<=20;k+=4){ctx.beginPath();ctx.arc(...pts[k],.92,0,Math.PI*2);ctx.fill()}
  ctx.beginPath();ctx.arc(x,y,Math.max(4,W*.047),0,6.29);ctx.lineWidth=1.4;ctx.stroke()
  ctx.fillStyle=colors[j];ctx.beginPath();ctx.arc(x,y,2.2,0,6.29);ctx.fill()
 }
}
function distance(a,b){return Math.hypot(...a.map((v,i)=>v-b[i]))}
function palm(p){return p[0].map((_,i)=>[0,5,9,13,17].reduce((sum,j)=>sum+p[j][i],0)/5)}
function roll(p){return (p[9][0]-p[0][0])/Math.max(1,distance(p[0],p[9]))}
function handFrame(i,draw){
 const r=rows[i];if(!r)return
 const points=[r.left,r.right],raw=[],uv=[]
 missing=false
 for(let j=0;j<2;j++){
  const joints=points[j]
  if(!joints){missing=true;continue}
  // HO-Cap Right optical frame, 640 × 480.
  const pixels=joints.map(([x,y,z])=>[380.46676636*x/z+320.47305298,380.02731323*y/z+238.19136047])
  raw[j]=palm(joints);uv[j]=pixels
  const [u,v]=palm(pixels)
  field.control[j]={
   x:clamp(.50+1.18*(u/640-.4),.175,.83),y:clamp(.50+.94*(v/480-.535),.28,.67),
   z:clamp((.79-raw[j][2])*1.25,-.39,.39),
   open:clamp((distance(joints[4],joints[8])-.032)/.086,.06,1),
   roll:roll(pixels)*.53
  }
 }
 gap=missing?null:Math.round(distance(raw[0],raw[1])*1000)
 if(draw)skeleton(uv,640,480)
 index=i
}
function feed(i,advance=true){
 if(!rows.length)return
 i=clamp(i|0,0,rows.length-1)
 if(index>i||index<0){
  field.control=defaults.map(a=>({...a}))
  handFrame(0,i===0);field.reset();field.update(0)
 }
 if(index===i)handFrame(i,true)
 else{
  const first=advance?index+1:i
  for(let k=first;k<=i;k++){
   handFrame(k,k===i)
   if(advance)field.update(1/30)
  }
 }
}
async function seek(i){
 if(!rows.length)return
 manualPause=true;video.pause();cancelAnimationFrame(raf);raf=0
 i=clamp(i|0,0,rows.length-1)
 feed(i)
 if(video.readyState>=1&&Math.abs(video.currentTime-(i+.06)/30)>.0005){
  let cb
  const wait=new Promise(r=>{cb=r;video.addEventListener('seeked',r,{once:true})})
  video.currentTime=(i+.06)/30
  await Promise.race([wait,new Promise(r=>setTimeout(r,1350))])
  video.removeEventListener('seeked',cb)
 }
 field.render();status()
 return index
}
function resize(){
 field.size()
 if(field.cold)field.update(0)
 field.render()
 if(lastPoints.length&&mode!=='touch')skeleton(...lastPoints)
 report()
}
function draw(now){
 raf=0
 if(hidden()||manualPause)return
 if(previous&&!offline)field.pace((now-previous)/1000)
 const dt=previous?Math.min(.05,(now-previous)/1000):.016
 previous=now
 if(mode==='hands'&&loaded){
  const i=clamp(Math.floor(video.currentTime*30+.001),0,rows.length-1)
  if(i!==index)feed(i,false)
 }else if(mode==='camera'&&tracking&&now-lastDetect>42&&live.readyState>1&&lastVideo!==live.currentTime){
  lastDetect=now;lastVideo=live.currentTime
  try{follow(detector.detectForVideo(live,now).landmarks,now)}
  catch{fail(session,'识别暂不可用。')}
 }
 field.update(dt);field.render();status()
 if(!raf&&!hidden()&&!manualPause)raf=requestAnimationFrame(draw)
}
function sync(){
 if(hidden()||manualPause){
  cancelAnimationFrame(raf);raf=0;previous=0
  video.pause()
  if(mode==='camera'){closeCamera();mode='touch';notice()}
 }else{
  if(mode==='hands'&&loaded&&video.paused&&!video.error)video.play().catch(e=>{
   if(mode==='hands'&&!hidden()&&!manualPause&&e.name!=='AbortError'){
    manualPause=true;sync();notice('点击播放，或直接拖动星核。',3700)
   }
  })
  if(!raf)raf=requestAnimationFrame(draw)
 }
 guide();status()
}
function select(next){
 if(mode==='camera')closeCamera()
 pointers.clear();notice()
 mode=next;manualPause=false
 if(mode==='hands'){
  if(!loaded&&booted){mode='touch';notice('暂时无法载入手部回放，可直接拖动星核。',3600)}
  else{index=-1;if(video.readyState)video.currentTime=0;feed(0)}
 }else video.pause()
 guide()
 if(mode==='camera'){
  set('time','载入中');skeleton([],640,480)
  camera(session)
 }
 sync()
}
function reset(){
 pointers.clear();notice();field.style='auto'
 if(mode==='hands'){if(video.readyState)video.currentTime=0;index=-1;feed(0)}
 else field.control=defaults.map(a=>({...a}))
 field.reset();field.update(0);field.render();guide();status()
}
function wake(){
 if(manualPause){manualPause=false;sync()}
}
$('pause').onclick=()=>{manualPause=!manualPause;notice();sync()}
$('reset').onclick=()=>{reset();wake()}
$('hands').onclick=()=>select('hands')
$('touch').onclick=()=>select('touch')
$('camera').onclick=()=>select(mode==='camera'?'touch':'camera')
for(const id of ['pull','push','spin'])$(id).onclick=()=>{
 field.style=field.style===id?'auto':id
 wake();guide();status()
}
$('burst').onclick=()=>{wake();field.pulse();status()}
function hit(e){
 const rect=sky.getBoundingClientRect()
 return {x:clamp((e.clientX-rect.left)/rect.width,.06,.94),y:clamp((e.clientY-rect.top)/rect.height,.14,.89)}
}
function drag(e){
 const i=pointers.get(e.pointerId)
 if(i===undefined)return
 const q=hit(e)
 field.control[i]={...field.control[i],x:q.x,y:q.y,open:clamp(q.y+.11),roll:(q.x-.5)*1.09,z:(.55-q.y)*.78}
}
sky.onpointerdown=e=>{
 if(e.button!==0||pointers.size>=2)return
 e.preventDefault()
 if(mode!=='touch')select('touch')
 wake()
 const q=hit(e),d=a=>Math.hypot((a.x-q.x)*field.w,(a.y-q.y)*field.h)
 const id=pointers.size?1-[...pointers.values()][0]:d(field.cores[0])<d(field.cores[1])?0:1
 pointers.set(e.pointerId,id)
 sky.setPointerCapture(e.pointerId);drag(e)
}
sky.onpointermove=drag
sky.onpointerup=sky.onpointercancel=sky.onlostpointercapture=e=>{pointers.delete(e.pointerId)}
sky.onkeydown=e=>{
 const commands={ArrowLeft:[0,-1,0],ArrowRight:[0,1,0],ArrowUp:[0,0,-1],ArrowDown:[0,0,1],a:[1,-1,0],d:[1,1,0],w:[1,0,-1],s:[1,0,1]}
 if(e.key===' '){e.preventDefault();$('burst').click();return}
 const c=commands[e.key];if(!c)return
 e.preventDefault();if(mode!=='touch')select('touch');wake()
 const x=field.control[c[0]]
 x.x=clamp(x.x+c[1]*.035,.08,.92);x.y=clamp(x.y+c[2]*.05,.15,.85)
}
function closeCamera(){
 session++;tracking=false;tracked=0;lastVideo=-1
 if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}
 live.pause();live.srcObject=null
 if(detector){try{detector.close()}catch{}detector=null}
 lastPoints=[];overlay.getContext("2d").clearRect(0,0,overlay.width,overlay.height)
}
function fail(id,msg){
 if(id!==session)return
 select('touch');notice(msg+' 已切换到触控。',5000)
}
async function tracker(){
 if(detector)return detector
 const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
 const {FilesetResolver,HandLandmarker}=await import(base+'/vision_bundle.mjs')
 const files=await FilesetResolver.forVisionTasks(base+'/wasm')
 return HandLandmarker.createFromOptions(files,{
  baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'CPU'},
  runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.45,minHandPresenceConfidence:.45,minTrackingConfidence:.42
 })
}
async function camera(id){
 if(!navigator.mediaDevices?.getUserMedia)return fail(id,'请通过支持摄像头的系统浏览器打开。')
 try{
  notice('请允许使用摄像头。画面只在本机处理。')
  const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false})
  if(session!==id){s.getTracks().forEach(t=>t.stop());return}
  stream=s;live.srcObject=s
  s.getVideoTracks()[0].onended=()=>fail(id,'摄像头已断开。')
  await live.play()
  if(session!==id)return
  notice('载入本机手势识别模型…')
  const timer=setTimeout(()=>fail(id,'下载识别模型超时。'),22000)
  try{
   const model=await tracker()
   if(session!==id){if(model!==detector)model.close();return}
   detector=model
  }finally{clearTimeout(timer)}
  lastVideo=-1;lastSeen=0;tracking=true
  notice('让两只手同时入镜。',2400)
 }catch(e){
  const msg=e.name==='NotAllowedError'?'未获摄像头权限。':e.name==='NotFoundError'?'未检测到摄像头。':stream?'暂时无法载入手势识别模型。':'暂时无法打开摄像头。'
  fail(id,msg)
 }
}
function follow(hands,t){
 tracked=hands?.length||0
 const w=live.videoWidth,h=live.videoHeight
 if(!tracked){skeleton([],w,h);return}
 const points=hands.map(hand=>hand.map(p=>[(1-p.x)*w,p.y*h]))
 const goals=points.map(p=>{
  const [x,y]=palm(p)
  const width=Math.max(distance(p[5],p[17]),distance(p[0],p[9])*.68,6)
  let open=0
  for(const i of [8,12,16,20])open+=distance(p[i],p[0])/width
  const spread=distance(p[4],p[8])/width
  return {x:clamp((x/w-.09)/.82,.08,.92),y:clamp(.13+.75*y/h,.16,.85),z:clamp((width/w-.135)*3.8,-.39,.42),
    open:clamp((open/4-1.42)*.75+spread*.23),roll:roll(p)}
 })
 const err=(i,j)=>{const a=goals[i],b=field.control[j];return (a.x-b.x)**2+(a.y-b.y)**2}
 const reverse=tracked===2?(t-lastSeen>800?goals[0].x>goals[1].x:err(0,0)+err(1,1)>err(1,0)+err(0,1)):err(0,0)>err(0,1)
 const ordered=[]
 for(let i=0;i<tracked;i++){
  const j=reverse?1-i:i
  ordered[j]=points[i];field.control[j]=goals[i]
 }
 skeleton(ordered,w,h)
 lastSeen=t
}
window.addEventListener('message',e=>{
 if(e.origin!==world||e.source!==parent)return
 const kind=e.data?.type
 if(kind==='lab-height-request')report()
 if(kind==='lab-suspend'||kind==='lab-resume'){suspended=kind==='lab-suspend';sync()}
})
window.addEventListener('pagehide',()=>{suspended=true;sync()})
window.addEventListener('pageshow',e=>{if(e.persisted){suspended=false;sync()}})
document.addEventListener('visibilitychange',sync)
window.addEventListener('resize',resize)
if('IntersectionObserver'in window&&!offline)new IntersectionObserver(([e])=>{
 if(inView!==e.isIntersecting){inView=e.isIntersecting;sync()}
}).observe(space)
if('ResizeObserver'in window){
 const obs=new ResizeObserver(resize);obs.observe(sky)
 new ResizeObserver(report).observe($('root'))
}
let queued=0
$('fieldTime').oninput=()=>{
 const n=+$('fieldTime').value
 cancelAnimationFrame(queued)
 queued=requestAnimationFrame(()=>{if(mode==='hands'){seek(n);guide()}})
}
$('meet').onclick=async()=>{
 const key=session
 if(!loaded)return
 await seek(101)
 if(mode==='hands'&&key===session){manualPause=false;sync()}
}
async function loadHands(){
 const res=await fetch('../hand-motion.json').then(r=>r.ok?r.json():null).catch(()=>null)
 if(res?.split==='train'&&res?.rows?.length===360){
  rows=res.rows;trained=true
  set('credit','HO-Cap 白瓶片段 · HAND 训练片离线重建。')
 }else{
  const legacy=await fetch('../data/hand/sample.json')
  if(!legacy.ok)throw Error('Missing HAND source')
  rows=(await legacy.json()).rows
 }
}
async function init(){
 field.update(0);field.render();guide();report()
 try{
  await loadHands()
  if(video.readyState<1&&!video.error)await new Promise(r=>{video.addEventListener('loadedmetadata',r,{once:true});setTimeout(r,2800)})
  if(video.error)throw Error('Missing video')
  loaded=true
  if(mode==='hands'){
   feed(0)
   if(offline){guide();await seek(Number(renderFrame))}
   else if(url.searchParams.has('start')){manualPause=true;await seek(clamp(parseInt(url.searchParams.get('start'))||0,0,359))}
   else field.render()
  }
 }catch{
  if(mode==='hands'){select('touch');notice('回放暂不可用，可以直接拖动星核。',4600)}
 }
 booted=true;sync()
 window.fieldLab={seek,get frame(){return index},get bursts(){return field.bursts}}
 document.body.dataset.ready='yes';report()
}
init()
