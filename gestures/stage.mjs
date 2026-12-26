import {limit,drawArm,solve,command} from './arm.mjs'
const $=id=>document.getElementById(id),show=(id,yes)=>$(id).hidden=!yes
const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
const video=$('video'),live=$('stream'),pad=$('screen'),arm=$('arm')
const origin=location.origin
function send(data){if(window.parent!==window&&origin!=='null')window.parent.postMessage(data,origin)}
function report(){send({type:'gesture-height',height:Math.ceil($('root').getBoundingClientRect().height)})}
if('ResizeObserver'in window)new ResizeObserver(report).observe($('root'))
window.addEventListener('load',report)
window.addEventListener('message',e=>{
 if(e.origin!==origin||e.source!==parent)return
 if(e.data?.type==='gesture-clear')reset(false)
 if(e.data?.type==='gesture-height-request')report()
})
function announce(msg=''){show('note',!!msg);text('note',msg)}
function canvas(el){
 const ctx=el.getContext('2d'),w=el.clientWidth||1,h=el.clientHeight||1,d=Math.min(2,devicePixelRatio||1)
 if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
 ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h)
 return [ctx,w,h]
}
const start={x:.12,z:.78,y:0},target={x:.825,z:.23},home={x:start.x,z:start.z,y:.52,grip:1}
const scene={target,disk:{...start},done:false,holding:false,hot:false}
const distance=(a,b)=>Math.hypot(.42*(a.x-b.x),.30*(a.z-b.z))
let mode='sample',pose={...home},history=[],rows=[],K,frame=105,top=false,reviewing=false
let commands=[],pickStart={...start},t0=0,phase='',busy=false,version=0,drag,desired,recording=false,paused=false,visible=true
let stream,session=0,tracker,tracking=false,lastTime=-1
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const field=(t,pt)=>{t.style.left=Math.round(pt[0])+'px';t.style.top=Math.round(pt[1])+'px'}
function draw(){
 const [ctx,w,h]=canvas(arm)
 const p=drawArm(ctx,w,h,pose,history,top?.05:.23,top?.91:.49,scene)
 text('xyz',p.map(x=>Math.round(x*1000)).join(' / '))
 text('aperture',Math.round(pose.grip*100)+'%')
 const a=scene.project(scene.disk.x,scene.disk.z),b=scene.project(target.x,target.z)
 field($('pickup'),[a[0],Math.min(a[1],h-38)]);field($('goal'),[b[0],b[1]-9])
 show('pickup',!scene.done&&!scene.holding&&phase!=='grasp'&&!reviewing)
 show('label',!scene.done)
 text('pickup',mode==='camera'?'捏合抓取':'点击抓取')
 show('goal',!scene.done&&phase!=='place'&&!reviewing)
 show('success',scene.done)
 text('goal',scene.holding?(scene.hot?'可放置':'移到这里'):'目标')
 if(mode==='manual')map()
}
function map(){
 const [ctx,w,h]=canvas(pad),t=m=>[w*(.14+.72*m.x),h*(.2+.65*m.z)]
 const rect=(a,b,c,d,s)=>{ctx.strokeStyle=s;ctx.strokeRect(a,b,c,d)}
 ctx.fillStyle='#0b1a20';ctx.fillRect(0,0,w,h)
 for(let i=0;i<8;i++)for(let j=0;j<6;j++){
  rect(w*(.14+.09*i),h*(.20+.65*j/6),w*.09,h*.65/6,'#84bdce12')
 }
 rect(w*.14,h*.2,w*.72,h*.65,'#6896a24d')
 const circle=(a,r,s,f)=>{ctx.beginPath();ctx.arc(...a,r,0,2*Math.PI);ctx.strokeStyle=s;ctx.fillStyle=f;ctx.lineWidth=1.7;ctx.fill();ctx.stroke()}
 const k=Math.min(w/230,h/128)
 circle(t(target),15*k,'#5bf2c9','#58f4c023')
 ctx.strokeStyle='#7cffe3b3';ctx.beginPath()
 for(const [i,p] of history.entries())i?ctx.lineTo(...t(p)):ctx.moveTo(...t(p))
 ctx.stroke()
 circle(t(scene.disk),8*k,'#ffd58a','#ffae31')
 const [x,y]=t(pose)
 ctx.strokeStyle='#e9ffff';ctx.lineWidth=1.7
 for(const d of [-1,1]){
  const l=x+d*(4+pose.grip*11)*k;ctx.beginPath();ctx.moveTo(l,y-10*k);ctx.lineTo(l,y+10*k);ctx.stroke()
 }
}
function sight(pts,vw,vh){
 const [ctx,w,h]=canvas(pad)
 if(!pts)return
 const s=Math.min(w/vw,h/vh),k=limit(s,.55,1.1)
 const p=pts.map(([x,y])=>[(w-vw*s)*.5+x*s,(h-vh*s)*.5+y*s])
 ctx.strokeStyle='#72f5cc';ctx.lineWidth=k*2.6;ctx.lineCap='round';ctx.shadowColor='#001519';ctx.shadowBlur=2
 for(const j of [0,4,8,12,16]){ctx.beginPath();ctx.moveTo(...p[0]);for(let i=1;i<=4;i++)ctx.lineTo(...p[i+j]);ctx.stroke()}
 ctx.beginPath();ctx.moveTo(...p[4]);ctx.lineTo(...p[8]);ctx.setLineDash([3,5]);ctx.strokeStyle='#ffe6aa';ctx.stroke()
 for(const [i,a] of p.entries()){
  const key=i===4||i===8
  ctx.fillStyle=key?'#ffc264':'#dcfff6';ctx.beginPath();ctx.arc(...a,k*(key?5:2.6),0,2*Math.PI);ctx.fill()
 }
}
function readFrame(i){
 if(mode!=='sample'||!rows.length)return
 frame=limit(i,0,rows.length-1)
 const hand=rows[frame].right
 if(!hand)text('state','右手缺失 · 保持前帧')
 else text('state',video.paused?'回放已暂停':'手部轨迹驱动中')
 const pts=hand?.map(([x,y,z])=>[K[0][0]*x/z+K[0][2],K[1][1]*y/z+K[1][2]])
 sight(pts,640,480)
 history=rows.slice(Math.max(frame-45,0),frame+1).map(r=>command(r.right)).filter(Boolean)
 pose=history[history.length-1]||{...home}
 text('time',(frame/30).toFixed(2)+' s');$('seek').value=frame
 draw()
}
function changeLabel(){
 text('play',video.paused?'▶':'Ⅱ')
 if(mode==='sample'){text('label',video.paused?'样例暂停':'样例回放');readFrame(frame)}
}
video.addEventListener('play',changeLabel);video.addEventListener('pause',changeLabel)
function play(){
 if(!visible||document.hidden||paused||mode!=='sample'||!rows.length)return
 video.play().catch(()=>{if(mode==='sample')changeLabel()})
}
function videoTick(){
 if(mode==='sample'&&!video.paused&&visible){
  const i=Math.floor(video.currentTime*30+.001)
  if(frame!==i)readFrame(i)
 }
 requestAnimationFrame(videoTick)
}
$('play').onclick=()=>{paused=!video.paused;if(paused){video.pause();changeLabel()}else play()}
$('seek').oninput=e=>{paused=true;video.pause();const i=+e.target.value;video.currentTime=(i+.05)/30;readFrame(i)}
function guide(a,b,c){text('state',a);text('guide',b);text('status',c||b)}
function ui(){
 const sample=mode==='sample',cam=mode==='camera'
 for(const m of ['manual','sample','camera'])$(m).setAttribute('aria-pressed',String(m===mode))
 text('camTitle',cam?'关闭摄像头':'开启摄像头')
 show('video',sample);show('stream',cam);show('clock',sample)
 pad.classList.toggle('touch',mode==='manual')
 text('inputName',sample?'HAND · 右手':cam?'本机识别':'工作台俯视')
 text('label',sample?'样例回放':cam?'手势控制':'触控操作')
 text('action','抓取圆柱');$('save').disabled=!scene.done
 if(sample)guide('手部轨迹驱动中','点击或拖动金色圆柱，随时接管机械臂。','HAND 重建样例 · 非留出评测样本')
 else if(cam)guide('申请摄像头权限','在本机识别，不录制或上传视频。','开启后，请将一只手放入画面')
 else guide('开始抓取','拖动圆柱到绿环，或点按下方抓取。','触控模式 · 升降自动辅助')
}
function cancel(){
 version++;reviewing=false;drag=null;desired=null;busy=false;recording=false;phase=''
 scene.holding=scene.done=scene.hot=false;scene.disk={...start};history=[]
}
function clear(sendClear=true){
 commands=[];if(sendClear)send({type:'gesture-clear'})
}
function switchTo(name){
 if(name===mode)return
 const takeOver=mode==='sample'&&name==='manual'?{x:pose.x,y:pose.y,z:pose.z,grip:pose.grip}:null
 stopCamera();video.pause();cancel();mode=name;pose=takeOver||{...home};canvas(pad);ui();announce()
 if(name==='sample'){readFrame(frame);paused=false;play()}
 else{draw();if(name==='camera')camera(session)}
}
function reset(sendClear=true){
 cancel();clear(sendClear);stopCamera();video.pause();announce();mode='manual';pose={...home};canvas(pad);ui();draw()
}
$('angle').onclick=()=>{top=!top;text('angle',top?'侧视 ↘':'俯视 ↗');draw()}
$('reset').onclick=()=>reset()
$('manual').onclick=()=>{if(mode!=='manual')switchTo('manual')}
$('sample').onclick=()=>{if(mode!=='sample')switchTo('sample');else{paused=false;video.currentTime=0;play()}}
$('camera').onclick=()=>switchTo(mode==='camera'?'manual':'camera')
function record(){
 if(!recording)return
 const t=commands.length?Math.max(commands[commands.length-1].t+.001,(performance.now()-t0)/1000):0
 const [x,y,z]=solve(pose).p.map(v=>Math.round(v*1e5)/100)
 commands.push({t:+t.toFixed(3),x,y,z,grip:+pose.grip.toFixed(4),phase})
 if(commands.length>=6000){
  commands=commands.filter((r,i,a)=>i===0||i===a.length-1||i%2===0||r.phase!==a[i-1].phase||r.phase!==a[i+1]?.phase)
 }
}
function set(next){
 pose={...pose,...next}
 history.push({...pose});if(history.length>60)history.shift()
 if(scene.holding){
  scene.disk={x:pose.x,z:pose.z,y:pose.y*.287}
  scene.hot=distance(scene.disk,target)<.102
 }
 record();draw()
}
function animate(next,duration,stage,token){
 if(token!==version)return Promise.resolve(false)
 phase=stage
 const a={...pose},start=performance.now(),ms=reduced?60:duration
 return new Promise(resolve=>{
  function tick(now){
   if(token!==version)return resolve(false)
   const t=limit((now-start)/ms),u=t*t*(3-2*t),n={}
   for(const k in next)n[k]=a[k]+(next[k]-a[k])*u
   set(n)
   if(t<1)requestAnimationFrame(tick);else resolve(true)
  }
  requestAnimationFrame(tick)
 })
}
const grasp=.68,hover=.49
let queued=null
async function pick(){
 if(busy||scene.done||scene.holding)return
 if(mode==='sample')switchTo('manual')
 const token=version
 busy=true;queued=null
 clear(!!commands.length);$('save').disabled=true
 const {x,z}=scene.disk
 pickStart={...scene.disk}
 recording=true;t0=performance.now();phase='approach';record()
 guide('靠近圆柱','机械臂正在对准并闭合夹爪。','自动对准 · 抓取')
 text('label','01　抓取');text('action','移至目标')
 if(!await animate({x,z,y:.27,grip:1},220,'approach',token))return
 if(!await animate({y:0},180,'approach',token))return
 if(!await animate({grip:grasp},110,'grasp',token))return
 if(distance(pose,scene.disk)>.006||pose.y>.025||pose.grip>.70){
  busy=recording=false;phase='';text('action','抓取圆柱');guide('未对准圆柱','请重新点按抓取。');draw();return
 }
 scene.holding=true
 if(!await animate({y:hover},235,'lift',token))return
 phase='move';busy=false
 text('label','02　搬运');text('action','放入圆环')
 guide('已抓取','把圆柱移到绿环上方，或点击圆环。',mode==='camera'?'移动手掌靠近绿环后张开手指':'点按绿色圆环即可放置')
 if(queued){const q=queued;queued=null;drop(q)}
 else if(desired)move(desired)
}
function move(point){
 if(!scene.holding||busy)return
 const {x,z}=point
 set({x,z})
 if(scene.hot){text('state','已对准圆环');text('guide',mode==='camera'?'张开手指，将圆柱放入圆环。':'结束拖动或点击圆环完成放置。')}
 else{text('state','已抓取');text('guide',mode==='camera'?'移动手掌对准绿环，再张开手指。':'拖到绿环上方，或点按绿色圆环。')}
}
async function drop(point){
 if(scene.done)return
 if(busy){if(phase!=='place')queued=point;return}
 if(!scene.holding)return
 const token=version,success=distance(point,target)<.102
 busy=true
 const {x,z}=success?target:point
 const d=distance(pose,{x,z})
 text('label','03　放置');guide('降低夹爪','圆柱接近台面，夹爪即将打开。','放置中')
 if(!await animate({x,z},Math.max(105,d*1420),'move',token))return
 if(!await animate({y:0},280,'place',token))return
 if(!await animate({grip:1},135,'place',token))return
 scene.holding=false
 if(!await animate({y:.46},255,'place',token))return
 busy=false;desired=null
 if(!success||distance(pose,target)>.018||pose.grip<.95){
  phase='';scene.hot=false;recording=false;commands=[];text('label','重新抓取');text('action','抓取圆柱')
  guide('还差一点','重新抓取圆柱，小心移到绿色圆环。','未进入目标区，可再次抓取');draw();return
 }
 scene.done=true;phase='done';record();recording=false
 if(mode==='camera'){stopCamera();mode='manual';ui()}
 const seconds=commands[commands.length-1].t.toFixed(2)
 text('score',seconds+' 秒　·　'+commands.length+' 个采样点')
 text('action','回看操作');text('label','已完成');$('save').disabled=false
 guide('轨迹已生成','可回看和导出本次操作。点重置再试一次。','任务完成 · 轨迹只保留在本页')
 draw()
 send({type:'gesture-complete',rows:commands})
}
$('action').onclick=()=>{
 if(scene.done||reviewing){replayTask();return}
 if(mode==='camera'&&!scene.holding&&!busy){switchTo('manual')}
 if(scene.holding||busy)drop(target);else pick()
}
$('save').onclick=()=>{
 if(!commands.length||(!scene.done&&!reviewing))return
 const rows=['t_s,x_mm,y_mm,z_mm,grip_01,phase',...commands.map(({t,x,y,z,grip,phase})=>[t,x,y,z,grip,phase].join(','))]
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}))
 a.download='virtual-pick-place.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}

function replayTask(){
 if(!commands.length)return
 const token=++version
 const began=performance.now(),end=commands[commands.length-1].t
 const from=r=>({x:(r.x/1000+.09)/.42,y:(r.y/1000-.056)/.287,z:(r.z/1000+.13)/.3,grip:r.grip})
 const names={approach:'靠近圆柱',grasp:'夹取圆柱',lift:'抬起圆柱',move:'移动圆柱',place:'放入圆环',done:'放置完成'}
 let i=0
 function finish(){
  reviewing=false;scene.done=true;scene.holding=false
  pose=from(commands[commands.length-1]);scene.disk={...target,y:0}
  history=commands.slice(-60).map(from)
  text('action','回看操作');text('label','已完成')
  guide('轨迹已生成','可回看和导出本次操作。点重置再试一次。','任务完成 · 轨迹只保留在本页')
  draw()
 }
 if(reviewing){finish();return}
 scene.done=false;reviewing=true
 text('label','轨迹回放');text('action','返回结果')
 function tick(time){
  if(version!==token)return
  const t=(time-began)/1000
  if(t>=end){finish();return}
  while(i<commands.length-1&&commands[i+1].t<=t)i++
  const r=commands[i],q=commands[i+1]||r
  pose=from(r)
  const fraction=limit((t-r.t)/Math.max(q.t-r.t,.001))
  const next=from(q)
  for(const k in pose)pose[k]+=(next[k]-pose[k])*fraction
  scene.holding=r.phase==='lift'||r.phase==='move'||r.phase==='place'
  scene.hot=scene.holding&&distance(pose,target)<.102
  scene.disk=scene.holding?{x:pose.x,z:pose.z,y:r.phase==='place'?0:pose.y*.287}:{...pickStart}
  history=commands.slice(Math.max(0,i-59),i+1).map(from)
  guide(names[r.phase],t.toFixed(2)+' / '+end.toFixed(2)+' s','当前页面内的虚拟动作轨迹')
  draw()
  requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
}
function pointerInfo(el,e){
 const box=el.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top
 const map=el===pad
 const pt=map?{x:limit((x/box.width-.14)/.72),z:limit((y/box.height-.20)/.65)}:scene.unproject(x,y)
 const screenOf=(a,height)=>map?[box.width*(.14+.72*a.x),box.height*(.2+.65*a.z)]:scene.project(a.x,a.z,height)
 function near(p,rx,up,down){
  return Math.abs(p[0]-x)<rx&&y>p[1]-up&&y<p[1]+down
 }
 const bound=map?19:Math.max(27,box.width*.052)
 const goal=screenOf(target,0)
 const atGoal=near(goal,bound+6,map?20:60,bound)||distance(pt,target)<.102
 const atDisk=near(screenOf(scene.disk,0),bound+14,map?24:bound+20,map?24:49)||distance(pt,scene.disk)<.102
 return {x,y,pt,atGoal,atDisk}
}
for(const el of [arm,pad]){
 el.onpointerdown=e=>{
  if((el===pad&&mode!=='manual')||e.button!==0||!e.isPrimary||drag||scene.done||reviewing||phase==='place')return
  const m=pointerInfo(el,e)
  e.preventDefault()
  if(mode!=='manual')switchTo('manual')
  el.setPointerCapture(e.pointerId)
  drag={...m,id:e.pointerId,startBusy:busy||scene.holding,moved:false}
  desired=null
  if(!scene.holding&&!busy){
   if(m.atDisk)pick()
   else{
    set({x:m.pt.x,z:m.pt.z,y:hover,grip:1})
    guide('点击金色圆柱','点按圆柱，或用下方按钮抓取。','也可直接拖动圆柱到绿色圆环')
   }
  }
 }
 el.onpointermove=e=>{
  if(!drag||!el.hasPointerCapture(e.pointerId)||drag.id!==e.pointerId)return
  const m=pointerInfo(el,e)
  if(Math.hypot(m.x-drag.x,m.y-drag.y)<4&&!drag.moved)return
  drag.moved=true
  desired=m.atGoal?target:m.pt
  if(scene.holding)move(desired)
  else if(!busy)set({x:m.pt.x,z:m.pt.z,y:hover,grip:1})
 }
 el.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const {moved,startBusy}=drag,m=pointerInfo(el,e)
  drag=null;desired=null
  if((moved||startBusy)&&(busy||scene.holding)){
   if(m.atGoal||moved)drop(m.atGoal?target:m.pt)
   else if(!busy)move(m.pt)
  }
 }
 el.onpointercancel=el.onlostpointercapture=()=>{drag=desired=null}
}
function stopCamera(){
 session++;tracking=false;lastTime=-1;anchor=null
 if(stream){for(const t of stream.getTracks())t.stop();stream=null}
 live.pause();live.srcObject=null
}
function failed(id,msg){
 if(session!==id)return
 switchTo('manual')
 announce(msg+' 已切换至触控，可直接拖动圆柱。')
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
 if(!navigator.mediaDevices?.getUserMedia)return failed(id,'此浏览器无法打开摄像头。')
 try{
  const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false})
  if(session!==id){s.getTracks().forEach(t=>t.stop());return}
  stream=s;live.srcObject=s
  s.getVideoTracks()[0].onended=()=>failed(id,'摄像头已断开。')
  await live.play()
  if(session!==id)return
  guide('载入手势识别…','首次需要下载识别模型。','本机单目识别 · 切换输入即关闭摄像头')
  const timer=setTimeout(()=>failed(id,'模型下载超时。'),22000)
  try{
   const model=await loadTracker()
   if(session!==id){if(model!==tracker)model.close();return}
   tracker=model
  }finally{clearTimeout(timer)}
  lastTime=-1;tracking=true;pinches=opens=0
  detect(id)
 }catch(e){
  const message=e.name==='NotAllowedError'?'摄像头未获授权。':e.name==='NotFoundError'?'没有可用的摄像头。':stream?'识别组件未能载入，请检查网络。':'无法打开摄像头，请检查权限。'
  failed(id,message)
 }
}
let anchor=null,pinches=0,opens=0
function follow(hand){
 if(!hand){
  canvas(pad);pinches=opens=0
  if(!busy)guide('请伸出一只手','让手掌完整进入画面。','未检测到手部 · 暂停跟随')
  return
 }
 const w=live.videoWidth,h=live.videoHeight,pts=hand.map(p=>[(1-p.x)*w,p.y*h])
 sight(pts,w,h)
 if(busy)return
 const mean=k=>[0,5,9,13,17].reduce((s,i)=>s+pts[i][k],0)/5
 const dist=(a,b)=>Math.hypot(pts[a][0]-pts[b][0],pts[a][1]-pts[b][1])
 const pinch=dist(4,8)/Math.max(10,dist(5,17)),x=mean(0)/w,z=mean(1)/h
 pinches=pinch<.45?pinches+1:0;opens=pinch>.91?opens+1:0
 if(!scene.holding){
  guide('捏合拇指与食指','先将手放在画面偏左处，捏合抓取。','本机手势识别 · 仅用一只手')
  set({x:scene.disk.x,z:scene.disk.z,y:.21,grip:.76+.24*limit(pinch)})
  if(pinches>=2&&distance(pose,scene.disk)<.1){
   anchor={x,z,bx:pose.x,bz:pose.z};pick()
  }
 }else{
  const dst={x:limit(anchor.bx+(x-anchor.x)*2.55),z:limit(anchor.bz+(z-anchor.z)*2.6)}
  const t={x:.55*pose.x+.45*dst.x,z:.55*pose.z+.45*dst.z}
  move(t)
  if(opens>=3){
   if(scene.hot)drop(target)
   else guide('请向绿环靠近','移动手掌，把圆柱带到绿环正上方。','仅在绿环附近张开手指时放置')
  }
 }
}
function detect(id){
 if(session!==id||!tracking)return
 try{
  if(live.readyState>=2&&lastTime!==live.currentTime){
   lastTime=live.currentTime
   follow(tracker.detectForVideo(live,performance.now()).landmarks?.[0])
  }
  requestAnimationFrame(()=>detect(id))
 }catch(e){failed(id,'手势识别暂不可用。')}
}
function suspend(){
 video.pause()
 if(mode==='camera')switchTo('manual')
}
document.addEventListener('visibilitychange',()=>document.hidden?suspend():play())
window.addEventListener('pagehide',suspend)
if('IntersectionObserver'in window)new IntersectionObserver(([e])=>{
 visible=e.isIntersecting
 if(visible)play();else suspend()
}).observe($('root'))
function resize(){
 if(mode==='sample'&&rows.length)readFrame(frame);else draw()
 report()
}
window.addEventListener('resize',resize)
if('ResizeObserver'in window){const ob=new ResizeObserver(resize);ob.observe(arm);ob.observe(pad)}
async function init(){
 ui();draw();report();videoTick()
 try{
  const r=await fetch('../data/hand/sample.json')
  if(!r.ok)throw Error()
  const sample=await r.json()
  rows=sample.rows;K=sample.geometry.views.right.K
  if(mode==='sample'){
   readFrame(frame)
   if(video.readyState<1&&!video.error)await new Promise(r=>{video.addEventListener('loadedmetadata',r,{once:true});setTimeout(r,2000)})
   if(mode==='sample'){
    if(video.readyState>0)video.currentTime=frame/30
    paused=reduced;play();changeLabel()
   }
  }
 }catch{
  if(mode==='sample'){switchTo('manual');announce('样例暂时无法载入，可直接操作机械臂。')}
 }
 document.body.dataset.ready='yes';report()
}
init()
