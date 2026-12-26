import {world,scope,clip} from './render.mjs'
import {init,apply,simulated} from './logic.mjs'
const el=id=>document.getElementById(id),canvas=el('world'),vid=el('live'),camcanvas=el('preview')
const now=()=>performance.now()/1000,text=(id,s)=>{if(el(id).textContent!==s)el(id).textContent=s}
const turns=[el('turn0'),el('turn1')],tabs=[...el('level').children],modes=['demo','manual','cam']
const completed=new Set(),hands=new Map()
let visible=true,st,epoch,lastPaint=0,mode='demo',level=0,preview=false,rows=[],lastRow=-1,previous=-1,frameTime=0,lastFollow=-1,frameHandle
let stream=null,session=0,tracker=null,watching=false,loading='',camCount=[false,false],trackState=[null,null],lastVideoTime=-1
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
const parentHeight=()=>{if(window.parent!==window&&location.origin!=='null')parent.postMessage({type:'lab-height',height:Math.ceil(el('root').getBoundingClientRect().height)},location.origin)}
function showAlert(s=''){text('alert',s);el('alert').hidden=!s;parentHeight()}
function reset(m=mode,i=level,at=now()){
 if(m!=='cam')stopCam()
 mode=m;level=i;preview=false;epoch=at;st=init(level,mode);rows=[];lastRow=-1;previous=-1;hands.clear()
 showAlert();navigation();update(0,true)
}
function navigation(){
 const liveCam=mode==='cam'&&st.phase!==3
 for(const m of modes)el(m).setAttribute('aria-pressed',String(m===mode&&(m!=='cam'||liveCam)))
 tabs.forEach((tab,n)=>{tab.setAttribute('aria-pressed',String(n===level));tab.classList.toggle('done',completed.has(n))})
 text('camt',liveCam?'关闭摄像头':'双手摄像头')
 text('axis','目标角度 '+signed(st.angle))
 text('tag',({demo:'动作示范',manual:'手动操作',cam:liveCam?'本机识别':'摄像头已关闭'})[mode])
 el('scope').hidden=liveCam;camcanvas.hidden=!liveCam
 el('advance').hidden=mode==='demo'
 document.body.dataset.mode=mode
}
const deg=n=>String(Math.round(n))+'°',signed=n=>(n>0?'+':'')+deg(n),round=n=>Number(n.toFixed(4))
function note(){
 if(mode==='cam'&&loading)return [loading,'允许摄像头访问后，请将双手放在镜头前。']
 if(st.phase===3)return ['接合完成',mode==='demo'?'准备好了吗？点击「动手试试」开始。':'可以下载本次轨迹，或换一关再试。']
 if(mode==='cam'&&(!camCount[st.phase===0?1:0]||now()-lastFollow>=.35))return [st.phase===0?'请伸出右手':'请伸出左手','张开手指，掌心朝向镜头。左手在画面左侧，右手在右侧。']
 const cam=mode==='cam',demo=mode==='demo',r=st.reading
 const turn=cam?'倾斜手掌':'拖动下方角度条'
 if(st.phase===0){
  if(r.dist<=st.tol&&Math.abs(r.angle)>st.tilt)return ['调整套筒角度',turn+'，让右侧套筒转到 '+signed(st.angle)+'。']
  return ['将右侧套筒移入虚线框',(cam?'移动右手':demo?'青色套筒先就位':'拖动青色套筒')+'，'+(st.angle?'调到 '+signed(st.angle)+'。':'让中心靠近十字线。')+'就位后夹具会自动固定。']
 }
 if(st.blocked)return ['入口受阻，先往左退',Math.abs(r.angle)>st.tilt?turn+'，使插头朝向 '+signed(st.angle)+'，再靠近。':'将插头退到入口左侧，沿虚线重新对准。']
 if(st.phase===1){
  if(Math.abs(r.angle)>st.tilt)return ['调好左侧插头的角度',turn+'，将金色插头转到 '+signed(st.angle)+'。']
  return ['让插头对准入口',(cam?'移动左手':'拖动金色插头')+'，让尖端靠近青色套筒的开口。']
 }
 if(st.depth>=23.95)return ['保持稳定','维持当前位置 '+st.dwell+' 秒，完成接合。']
 const dir=st.angle===0?'水平向右':st.angle<0?'向右上方':'向右下方'
 return ['沿轴线推入插头',(cam?'左手':'金色插头')+dir+'移动，继续推进 '+(24-st.depth).toFixed(1)+' mm。']
}
function refresh(){
 const phase=st.phase,done=phase===3,r=st.reading
 if(phase!==previous){
  document.body.dataset.phase=phase
  ;[...document.querySelectorAll('.sequence span')].forEach((e,n)=>{e.className=n<phase?'ok':n===phase?'now':''})
  if(phase&&previous===0)st.active=0
  if(done&&mode!=='demo'){completed.add(level);if(mode==='cam')stopCam();navigation()}
  el('receipt').hidden=!done
  text('receiptTitle',mode==='demo'?'示范完成':'✓ 对接完成')
  if(done)text('result',mode==='demo'?'插入 24 mm · 即将重播':st.wonAt.toFixed(2)+' 秒 · 入口受阻 '+st.miss+' 次')
  text('advance',level===2?'再玩一轮':'下一关 →')
  text('start',mode==='demo'?'动手试试':done?'再试一次':mode==='cam'?'退出摄像头':phase?'重新定位':'观看示范')
  text('brief',mode==='demo'?'拖动零件即可接管':mode==='cam'?(done?'下一轮可重新开启摄像头':'两手分置左右，掌心朝前'):'方向键平移 · Q / E 旋转 · 空格换手')
  previous=phase
 }
 let [title,hint]=note();text('task',title);text('hint',hint)
 text('offsetLabel',phase>=2?'横向偏差':'位置偏差')
 text('offset',r.dist.toFixed(1)+' / '+r.tol+' mm')
 text('theta',Math.abs(r.angle).toFixed(1)+' / '+st.tilt+'°')
 el('offset').style.color=r.dist<=r.tol?'var(--a)':'var(--y)'
 el('theta').style.color=Math.abs(r.angle)<=st.tilt?'var(--a)':'var(--y)'
 text('depth',st.depth.toFixed(1)+' / 24 mm');el('fill').style.width=(st.depth*100/24)+'%'
 turns.forEach((e,i)=>{
  e.disabled=mode==='cam'||(mode==='manual'&&(i===1&&phase>0||done))
  const a=st.display[i].a
  e.value=Math.round(st.raw[i].a)
  if(i===1&&phase>0)e.value=Math.round(a)
  text('angle'+i,signed(+e.value))
 })
 el('save').disabled=!rows.length
}
function trace(t,force=false){
 if(preview||mode==='cam'&&!watching||t<lastRow+.00001||(!force&&t<lastRow+.033))return
 const r=st.reading,v=[t,level+1,mode,st.phase,st.angle,st.tol,st.tilt]
 for(const pair of [st.raw,st.display])for(const p of pair)v.push(p.x,p.y,p.a)
 if(mode==='cam'){const recent=now()-lastFollow<.35;v.push(...camCount.map(on=>+(recent&&on)))}
 v.push(r.dist,r.angle,st.depth,st.hold,+st.blocked,st.miss)
 rows.push(v.map(p=>typeof p==='number'?round(p):p))
 if(rows.length>18000)rows.splice(0,1000)
 lastRow=t
}
function update(t,force=false){
 if(st.phase===3&&!force)return
 const prev=st.phase
 if(mode==='demo')simulated(st,t)
 apply(st,t,mode!=='cam'||camCount[0]&&now()-lastFollow<.35)
 frameTime=t
 trace(t,force||prev!==st.phase)
 draw(t)
}
function draw(t){
 refresh();world(canvas,st,t)
 if(mode!=='cam'||st.phase===3)scope(el('scope'),st)
}
function loop(ms){
 frameHandle=requestAnimationFrame(loop)
 if(preview||!visible||document.hidden||ms-lastPaint<30)return
 lastPaint=ms
 const tm=now(),t=tm-epoch
 if(mode==='demo'&&t>=8.6){reset('demo',level,tm);return}
 if(mode==='cam')detect(tm)
 if(st.phase===3){if(t-st.wonAt<1)draw(t);return}
 update(t)
}
function control(i){
 if(mode==='cam'){stopCam();reset('manual')}
 if(mode==='demo'||preview||st.phase===3){
  if(st.phase===3||preview||i===1&&st.phase>0)reset('manual')
  else {mode=st.mode='manual';epoch=now();previous=-1;rows=[];lastRow=-1;navigation()}
 }
 st.active=i
 if(i===1&&st.phase>0)return false
 return true
}
function shift(i,x,y,a){
 if(st.phase===3||i===1&&st.phase>0)return
 const p=st.raw[i]
 p.x=clip(x,i?31:-118,i?118:-18);p.y=clip(y,-55,55);p.a=clip(a,-40,40)
 update(now()-epoch,true)
}
function point(e){
 const b=canvas.getBoundingClientRect(),k=Math.min(b.width/386,b.height/207)
 return [(e.clientX-b.left-b.width/2)/k,(e.clientY-b.top-b.height/2)/k]
}
canvas.addEventListener('pointerdown',e=>{
 if(e.button!==0)return
 const [x,y]=point(e),i=x>0?1:0
 if(!control(i))return
 const p=st.display[i]
 hands.set(e.pointerId,{i,x:p.x-x,y:p.y-y})
 canvas.setPointerCapture(e.pointerId)
 canvas.focus({preventScroll:true});draw(frameTime)
})
canvas.onpointermove=e=>{
 const drag=hands.get(e.pointerId)
 if(!drag)return
 const [x,y]=point(e)
 shift(drag.i,x+drag.x,y+drag.y,st.raw[drag.i].a)
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>hands.delete(e.pointerId)
turns.forEach((turn,i)=>{
 turn.addEventListener('pointerdown',()=>{control(i)})
 turn.oninput=()=>{const a=Number(turn.value);if(control(i)){const p=st.raw[i];shift(i,p.x,p.y,a)}}
})
canvas.onkeydown=e=>{
 const key=e.key.toLowerCase()
 if(!['arrowleft','arrowright','arrowup','arrowdown','q','e',' '].includes(key))return
 e.preventDefault()
 if(mode!=='manual'||preview)reset('manual')
 if(key===' '){st.active=st.phase?0:1-st.active;draw(frameTime);return}
 const i=st.active,p=st.raw[i],d=e.shiftKey?5:1
 const dir=(a,b)=>d*((key===a?1:0)-(key===b?1:0))
 shift(i,p.x+2*dir('arrowright','arrowleft'),p.y+2*dir('arrowdown','arrowup'),p.a+dir('e','q'))
}
el('demo').onclick=()=>reset('demo')
el('manual').onclick=()=>{reset('manual');canvas.focus({preventScroll:true})}
const restart=(n=level)=>mode==='cam'&&st.phase===3?camera(n):reset(mode,n)
el('reset').onclick=()=>restart()
el('start').onclick=()=>{
 if(mode==='manual'&&st.phase===0){reset('demo');return}
 if(mode==='cam'&&st.phase===3){restart();return}
 reset('manual');canvas.focus({preventScroll:true})
}
el('advance').onclick=()=>restart((level+1)%3)
tabs.forEach((b,i)=>b.onclick=()=>restart(i))
el('save').onclick=()=>{
 const cols=['t_s','level','input_source','phase','target_deg','tol_mm','tol_deg']
 for(const line of ['input','pose'])for(const side of ['left','right'])for(const field of ['x_mm','y_mm','deg'])cols.push(line+'_'+side+'_'+field)
 if(mode==='cam')cols.push('left_visible','right_visible')
 cols.push('position_error_mm','angle_error_deg','insert_mm','dwell_fraction','blocked','blocked_count')
 const data=[cols,...rows].map(row=>row.join(',')).join('\r\n')
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}))
 a.href=url;a.download='assembly-'+mode+'-0'+(level+1)+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000)
}
window.fitPreview=(seconds,k=0)=>{
 preview=true
 if(mode==='cam')stopCam()
 level=clip(Math.floor(k),0,2);mode='demo';st=init(level,'demo');rows=[];previous=-1;navigation()
 const t=clip(seconds,0,8.6)
 for(let i=0;i/60<t;i++){simulated(st,i/60);apply(st,i/60)}
 update(t,true);return {phase:st.phase,depth:st.depth}
}
// Camera input is optional. The two image halves form separate, mirrored control zones.
const live=()=>mode==='cam'&&!document.hidden&&visible
function stopCam(){
 session++;watching=false;loading='';lastVideoTime=-1;camCount=[false,false];trackState=[null,null];lastFollow=-1
 const old=stream;stream=null
 if(old)for(const t of old.getTracks()){t.onended=null;t.stop()}
 vid.pause();vid.srcObject=null
 if(camcanvas.width)camcanvas.width=camcanvas.width
}
function fail(id,msg){
 if(id!==session)return
 reset('manual');showAlert(msg+' 可直接拖动零件，使用下方角度条旋转。')
}
async function loadModel(){
 if(tracker)return tracker
 const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
 const {FilesetResolver,HandLandmarker}=await import(base+'/vision_bundle.mjs')
 const vision=await FilesetResolver.forVisionTasks(base+'/wasm')
 return HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.48,minHandPresenceConfidence:.45,minTrackingConfidence:.45})
}
async function camera(index=level){
 if(mode==='cam'&&st.phase!==3){reset('manual');return}
 reset('cam',index);const id=++session
 if(!navigator.mediaDevices?.getUserMedia)return fail(id,'浏览器不支持摄像头。')
 try{
  loading='请允许使用摄像头'
  const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480}}})
  if(id!==session||!live()){media.getTracks().forEach(t=>t.stop());return}
  stream=media;vid.srcObject=stream;stream.getVideoTracks()[0].onended=()=>fail(id,'摄像头已断开。')
  loading='载入本地手势识别…'
  const timeout=setTimeout(()=>fail(id,'识别组件载入超时。'),24000)
  try{
   await vid.play()
   if(id!==session||!live())return
   const model=await loadModel()
   if(id!==session||!live()){if(model!==tracker)model.close();return}
   tracker=model;watching=true;loading='';epoch=now();rows=[];lastRow=-1
  }finally{clearTimeout(timeout)}
 }catch(e){fail(id,e.name==='NotAllowedError'?'没有摄像头权限。':stream?'识别组件未能加载。':'没有找到可用的摄像头。')}
}
el('cam').onclick=()=>camera()
function detect(t){
 if(!watching||vid.readyState<2||vid.currentTime===lastVideoTime||st.phase===3)return
 try{
  lastVideoTime=vid.currentTime
  const result=tracker.detectForVideo(vid,performance.now())
  const w=vid.videoWidth,h=vid.videoHeight
  if(camcanvas.width!==w||camcanvas.height!==h){camcanvas.width=w;camcanvas.height=h}
  const g=camcanvas.getContext('2d')
  g.save();g.translate(w,0);g.scale(-1,1);g.drawImage(vid,0,0,w,h);g.restore()
  g.fillStyle='#05121950';g.fillRect(0,0,w,h)
  g.fillStyle='#ffffff88';g.fillRect(w/2,0,2,h)
  camCount=[false,false]
  for(const points of result.landmarks||[]){
   const mean=k=>[0,5,9,13,17].reduce((acc,n)=>acc+points[n][k],0)/5
   const x=1-mean('x'),y=mean('y'),i=x<.5?0:1
   if(camCount[i])continue
   camCount[i]=true
   const a=Math.atan2((points[0].x-points[9].x)*w,(points[0].y-points[9].y)*h)*180/Math.PI
   const px=i?clip(40+(x-.685)*360,31,118):clip(-63+(x-.255)*330,-118,-18)
   const py=clip((y-.55)*210,-55,55),pa=clip(a,-40,40)
   const old=trackState[i],mix=(key,val)=>old?.[key]===undefined?val:old[key]+.31*(val-old[key])
   const val={x:mix('x',px),y:mix('y',py),a:mix('a',pa)}
   st.raw[i]=val;trackState[i]=val
   g.strokeStyle=i?'#63eaca':'#ffbd64';g.lineWidth=5
   g.beginPath()
   for(const list of [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]])list.forEach((n,k)=>g[k?'lineTo':'moveTo']((1-points[n].x)*w,points[n].y*h))
   g.stroke();g.fillStyle='#fff';g.beginPath();g.arc(x*w,y*h,9,0,Math.PI*2);g.fill()
  }
  lastFollow=t
  if(!camCount[0])trackState[0]=null
  if(!camCount[1])trackState[1]=null
 }catch(e){fail(session,'手势识别暂时不可用。')}
}
function suspend(){if(mode==='cam'&&st.phase!==3)reset('manual')}
window.addEventListener('pagehide',()=>{suspend();tracker?.close();tracker=null})
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(!visible)suspend()}).observe(el('world'))
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&['lab-stop','lab-hide','lab-suspend'].includes(e.data?.type))suspend()})
const resize=()=>{draw(frameTime);parentHeight()}
window.addEventListener('resize',resize)
reset(reduced?'manual':'demo');document.body.dataset.ready='yes'
if('ResizeObserver'in window){const observer=new ResizeObserver(resize);observer.observe(el('root'));observer.observe(canvas)}
frameHandle=requestAnimationFrame(loop)
