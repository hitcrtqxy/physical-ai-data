import {sculptures} from './sculpture.mjs'
const $=id=>document.getElementById(id),each=(s,fn)=>document.querySelectorAll(s).forEach(fn)
const params=new URLSearchParams(location.search)
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const defaults={yaw:-2.7,tilt:.48,zoom:1,mode:'all',trail:true,digit:8}
const opt={...defaults}
const rgb=$('rgb'),stage=$('sculpt'),chart=$('chart')
const rctx=rgb.getContext('2d',{alpha:false})
const dataUrl='../data/hand/'
const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error(url);return r.json()}
let current=clamp(Math.round(+(params.get('frame')??147))||0,0,359)
let source,rows,renderer,hasVideo=false,ready=false,cam='center',overlay=true,visibility=true
const sides=['left','right'],colors=['#85ccff','#70ffcf']
function relayHeight(){
 if(window.parent!==window)window.parent.postMessage({type:'lab-height',height:Math.ceil(document.querySelector('main').getBoundingClientRect().height)+1},location.origin)
}
if('ResizeObserver' in window)new ResizeObserver(relayHeight).observe(document.querySelector('main'))
addEventListener('resize',relayHeight)
relayHeight()
const validHand=h=>Array.isArray(h)&&h.length===21&&h.every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))
async function load(){
 const [record,bottle,extra]=await Promise.all([get(dataUrl+'sample.json'),get(dataUrl+'bottle.json'),get('../hand-motion.json').catch(()=>null)])
 source=record
 const update=extra?.split==='train'&&Array.isArray(extra.rows)&&extra.rows.length===record.rows.length&&
  extra.rows.every((r,i)=>r==null||(typeof r==='object'&&(r.src==null||Number(r.src)===i)))&&
  extra.rows.some(r=>validHand(r?.left)||validHand(r?.right))
 rows=record.rows.map((r,i)=>{
  const h=update?(extra.rows[i]||{}):r
  return {...r,left:validHand(h.left)?h.left:null,right:validHand(h.right)?h.right:null}
 })
 const count=rows.filter(r=>r.left&&r.right).length
 $('origin').textContent=update?'HAND 训练片离线重建':'HAND 早期离线手部估计'
 $('source').textContent=(update?'HO-Cap 白瓶片段参与过 HAND 训练，仅展示已见片段的离线重建。':'本例采用已公开的早期 HAND 关节坐标。')+'共 '+count+' 帧两手均有估计。逐帧使用原始坐标，不插值。此例不用于评估未见数据上的精度。'
 if(update&&rows[284]?.left&&rows[285]?.left){
  const jump=Math.hypot(...rows[284].left[8].map((x,i)=>x-rows[285].left[8][i]))*1000
  $('jump').textContent=jump.toFixed(2)
  $('audit').hidden=false
 }
 renderer=sculptures(stage,rows,bottle)
 const film=document.createElement('canvas'),draw=sculptures(film,rows,bottle)
 window.renderMirrorFrame=({frame=147,width=700,height=520,...settings}={})=>{
  draw(clamp(Math.round(+frame),0,359),{...defaults,...settings,width,height},false)
  return film.toDataURL('image/png')
 }
 ready=true
 $('stageLoad').hidden=true
 init()
}
function stageDraw(moving=false){if(ready)renderer(current,opt,moving)}
load().catch(e=>{console.error(e);$('stageLoad').hidden=false;$('stageLoad').textContent='三维数据未能载入，请刷新后重试。'})
// Media and interface

const video=document.createElement('video')
video.muted=true;video.playsInline=true;video.preload='auto'
video.setAttribute('playsinline','');video.setAttribute('muted','')
const names={center:'Center',right:'Right',left:'Left',extra:'Extra'}
const cameras={center:'center',right:'main',left:'left',extra:'extra'}
const events=[0,70,133,194,245,286]
let playing=false,mediaReq=null,desired=current,raw=false,loading=true,failed=false,silentReq=0
let focus=[],viewRows=[],measures=[],peak=0
function cameraData(){
 const {K,fromRight:E}=source.geometry.views[cam]
 const project=([x,y,z])=>{
  const [a,b,c]=E.slice(0,3).map(row=>row[0]*x+row[1]*y+row[2]*z+row[3])
  return [K[0][0]*a/c+K[0][2],K[1][1]*b/c+K[1][2]]
 }
 const frameSizes=[]
 viewRows=rows.map(r=>{
  const points=sides.map(s=>r[s]?.map(project)),o=project(r.object)
  const list=points.flatMap(v=>v||[])
  const [x,y]=[0,1].map(i=>{
   const arr=list.map(p=>p[i])
   return [Math.min(...arr,o[i]-(i===0?36:69)),Math.max(...arr,o[i]+(i===0?36:62))]
  })
  frameSizes.push([(x[0]+x[1])/2,(y[0]+y[1])/2,x[1]-x[0],y[1]-y[0]])
  return points
 })
 focus=frameSizes.map((v,i)=>{
  const nearby=frameSizes.slice(Math.max(i-8,0),i+9)
  return v.map((_,k)=>nearby.reduce((a,b)=>a+b[k],0)/nearby.length)
 })
}
function inspect(){
 if($('audit').hidden||!document.querySelector('details').open)return
 const board=$('crop'),cc=board.getContext('2d')
 const w=board.width,h=board.height
 cc.fillStyle='#09121a';cc.fillRect(0,0,w,h)
 const hand=viewRows[current]?.[0],p=hand?.[opt.digit]
 const label='F'+String(current).padStart(3,'0')+' · '+names[cam]+' · 左'+$('digit').selectedOptions[0].textContent
 $('cropTag').textContent=label
 if(!p||!hasVideo||failed||loading||video.readyState<2||video.seeking){
  $('cropTag').textContent=label+(!p?'缺失':failed?'画面不可用':'载入中')
  return
 }
 const k=3.5
 const anchor=hand[0].map((v,j)=>v*.19+p[j]*.81)
 const ox=clamp(w/2-anchor[0]*k,w-640*k,0),oy=clamp(h/2-anchor[1]*k,h-480*k,0)
 cc.drawImage(video,ox,oy,640*k,480*k)
 const x=p[0]*k+ox,y=p[1]*k+oy
 if(x<0||x>w||y<0||y>h){$('cropTag').textContent=label+' · 画面外';return}
 cc.beginPath();cc.arc(x,y,11,0,2*Math.PI);cc.lineWidth=6;cc.strokeStyle='#091d2bcc';cc.stroke()
 cc.lineWidth=3.5;cc.strokeStyle='#85ccff';cc.stroke()
 cc.fillStyle='#ffffff';cc.beginPath();cc.arc(x,y,2.8,0,Math.PI*2);cc.fill()
}
function angleDraw(){
 inspect()
 if(!hasVideo||video.readyState<2||video.seeking||loading)return
 const width=rgb.clientWidth,height=rgb.clientHeight
 if(!width||!height)return
 const ratio=Math.min(window.devicePixelRatio||1.7,2.5)
 const w=Math.round(width*Math.max(1.5,ratio)),h=Math.round(height*Math.max(1.5,ratio))
 if(rgb.width!==w||rgb.height!==h){rgb.width=w;rgb.height=h}
 const c=rctx,ar=w/h
 const [x,y,dx,dy]=focus[current]
 const cw=raw?Math.max(640,480*ar):Math.min(640,Math.max(229,dx*1.32,dy*ar*1.24))
 const ch=cw/ar
 const sx=cw>=640?(640-cw)/2:clamp(x-cw/2,0,640-cw),sy=ch>=480?(480-ch)/2:clamp(y-ch/2,0,480-ch)
 const k=w/cw,d=w/width
 c.fillStyle='#030608';c.fillRect(0,0,w,h)
 c.drawImage(video,-sx*k,-sy*k,640*k,480*k)
 if(!overlay)return
 c.lineCap='round';c.lineJoin='round'
 function chain(points,color,t){
  c.beginPath();points.forEach((p,i)=>c[i===0?'moveTo':'lineTo'](...p));c.strokeStyle=color;c.lineWidth=d*t;c.stroke()
 }
 viewRows[current].forEach((hand,i)=>{
  if(!hand)return
  const pts=hand.map(p=>[(p[0]-sx)*k,(p[1]-sy)*k])
  const drawLine=(ids,thick)=>{
   const line=ids.map(j=>pts[j]);chain(line,'#06151dc4',thick+1.5);chain(line,colors[i]+'d9',thick)
  }
  drawLine([0,1,5,9,13,17,0],1.1)
  for(let j=1;j<=17;j+=4)drawLine([j,j+1,j+2,j+3],1.55)
  pts.forEach((p,j)=>{
   const tip=j===opt.digit
   const radius=tip?3.65:j===0?2.75:1.8
   c.beginPath();c.arc(...p,d*radius,0,Math.PI*2)
   c.lineWidth=d*1.2;c.strokeStyle='#042127';c.stroke();c.fillStyle=tip?'white':colors[i];c.fill()
   if(tip){c.beginPath();c.arc(...p,d*5.8,0,Math.PI*2);c.strokeStyle=colors[i];c.lineWidth=d*1.3;c.stroke()}
  })
 })
}
function distanceData(){
 measures=sides.map(s=>rows.map(r=>r[s]?Math.hypot(...r[s][opt.digit].map((v,j)=>v-r.object[j]))*1000:null))
 peak=Math.max(1,...measures.flat())
}
function chartDraw(){
 const w=chart.clientWidth,h=chart.clientHeight
 if(!w||!h)return
 const c=chart.getContext('2d')
 if(chart.width!==2*w||chart.height!==2*h){chart.width=w*2;chart.height=h*2}
 c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,w,h)
 const x=i=>w*i/359,y=d=>h-6-(h-12)*d/peak
 for(let i=0;i<360;i+=15){
  c.fillStyle=i%30===0?'#324957':'#203644'
  c.fillRect(x(i),0,1,i%30===0?5:3)
 }
 for(const i of events){c.fillStyle='#243841';c.fillRect(x(i),0,1,h)}
 measures.forEach((line,k)=>{
  c.strokeStyle=colors[k];c.lineWidth=1.65;c.beginPath()
  let gap=true
  line.forEach((d,i)=>{
   if(d==null){gap=true;return}
   c[gap?'moveTo':'lineTo'](x(i),y(d));gap=false
  })
  c.stroke()
  $(sides[k]).textContent=line[current]==null?'缺失':Math.round(line[current])+' mm'
 })
 const now=x(current)
 c.fillStyle='#c0e3ff0b';c.fillRect(0,0,now,h)
 c.fillStyle='#efffff';c.fillRect(clamp(now-.68,0,w-1.36),0,1.36,h)
 measures.forEach((line,i)=>{
  if(line[current]==null)return
  c.fillStyle=colors[i];c.beginPath();c.arc(now,y(line[current]),4,0,2*Math.PI);c.fill();c.strokeStyle='#14222d';c.lineWidth=1.25;c.stroke()
 })
}
function display(frame,moving=false){
 current=clamp(frame,0,359);desired=current
 angleDraw();stageDraw(moving);chartDraw()
 $('when').textContent=(current/30).toFixed(2).padStart(5,'0')+' s'
 $('frame').textContent='F'+String(current).padStart(3,'0')+' / 359'
 each('[data-check]',b=>b.setAttribute('aria-current',String(+b.dataset.check===current)))
 $('scrub').value=current
 $('scrub').setAttribute('aria-valuetext','第 '+current+' 帧，'+(current/30).toFixed(2)+' 秒')
 const phase=events.filter(n=>n<=current).length-1
 each('#events button',(b,i)=>b.setAttribute('aria-current',String(i===phase)))
}
function updatePlay(){
 $('play').setAttribute('aria-label',playing?'暂停':'播放')
 $('play').querySelector('path').setAttribute('d',playing?'M5 4H10V20H5ZM14 4H19V20H14Z':'M7 4L20 12L7 20Z')
}
function stop(){
 playing=false;video.pause();updatePlay()
 if(mediaReq!=null){
  if(video.cancelVideoFrameCallback)video.cancelVideoFrameCallback(mediaReq)
  else cancelAnimationFrame(mediaReq)
  mediaReq=null
 }
 cancelAnimationFrame(silentReq)
}
function advance(){
 if(!playing||document.hidden||!visibility)return
 const callback=(_,metadata)=>{
  mediaReq=null
  if(!playing)return
  const frame=metadata?Math.round(metadata.mediaTime*30):Math.floor(video.currentTime*30)
  if(!video.seeking&&frame!==current)display(frame,true)
  advance()
 }
 mediaReq=video.requestVideoFrameCallback?video.requestVideoFrameCallback(callback):requestAnimationFrame(callback)
}
function silentPlay(){
 const start=performance.now(),index=current
 const tick=t=>{
  if(!playing||!visibility||document.hidden)return
  const frame=index+Math.floor((t-start)*.03*+$('speed').value)
  if(frame>=359){stop();display(359);return}
  if(frame!==current)display(frame,true)
  silentReq=requestAnimationFrame(tick)
 }
 silentReq=requestAnimationFrame(tick)
}
function play(){
 if(!visibility||!ready||document.hidden)return
 if(playing){pause();return}
 if(current===359){seek(0);if(hasVideo){video.addEventListener('seeked',play,{once:true});return}}
 playing=true;updatePlay()
 if(failed){silentPlay();return}
 video.playbackRate=+$('speed').value
 video.play().then(()=>{if(playing&&mediaReq==null)advance()}).catch(e=>{
  if(e.name==='AbortError')return
  if(playing){stop();$('rgbLoad').hidden=false;$('rgbLoad').textContent='播放未能启动。可以拖动曲线逐帧查看。'}
 })
}
function pause(){
 stop();if(ready)stageDraw()
 if(hasVideo&&!failed&&!video.seeking&&Math.floor(video.currentTime*30)!==current)seek(current)
}
function seek(frame){
 stop()
 desired=clamp(Math.round(+frame),0,359)
 $('scrub').value=desired
 if(failed){display(desired);return}
 if(!video.readyState)return
 const target=(desired+.28)/30
 if(!video.seeking&&Math.abs(video.currentTime-target)<.0001){settled();return}
 video.currentTime=target
}
function settled(){
 if(video.seeking||video.readyState<2||!ready)return
 if(playing)return
 if(Math.floor(video.currentTime*30+1e-6)!==desired){video.currentTime=(desired+.28)/30;return}
 hasVideo=true;loading=false;failed=false;$('play').disabled=false
 $('rgbLoad').hidden=true;display(desired)
}
function setCamera(key){
 stop()
 hasVideo=false;loading=true;failed=false;cam=key
 cameraData();$('rgbTag').textContent=names[cam];$('play').disabled=true
 each('#angles button',b=>b.setAttribute('aria-pressed',String(b.dataset.c===cam)))
 $('rgbLoad').hidden=false;$('rgbLoad').textContent='正在读取画面…'
 video.src=dataUrl+cameras[cam]+'.mp4';video.load()
}
function refresh(){if(!ready)return;angleDraw();stageDraw(playing);chartDraw();relayHeight()}
function init(){
 distanceData();display(current)
 video.addEventListener('loadedmetadata',()=>{video.currentTime=(desired+.28)/30})
 video.addEventListener('seeked',settled)
 video.addEventListener('loadeddata',()=>{if(loading&&!video.seeking)settled()})
 video.addEventListener('ended',()=>{stop();display(359)})
 video.addEventListener('error',()=>{
  stop();hasVideo=false;failed=true;loading=false
  $('rgbLoad').hidden=false;$('rgbLoad').textContent='此机位暂不可用。请切换相机，或单独播放三维重建。'
  $('play').disabled=false;display(desired)
 })
 document.querySelector('details').ontoggle=()=>{inspect();relayHeight()}
 each('[data-check]',b=>b.onclick=()=>{
  const f=+b.dataset.check
  opt.digit=f>=272&&f<=274?4:8;$('digit').value=opt.digit
  overlay=true;raw=false;$('overlay').setAttribute('aria-pressed','true');$('wide').setAttribute('aria-pressed','false')
  distanceData()
  if(cam!=='right'||failed){desired=f;setCamera('right');inspect()}
  else seek(f)
 })
 $('play').onclick=play
 $('next').onclick=()=>seek(desired+1)
 $('prev').onclick=()=>seek(desired-1)
 $('scrub').oninput=e=>seek(e.target.value)
 $('speed').onchange=()=>{video.playbackRate=+$('speed').value;if(failed&&playing){stop();play()}}
 each('#angles button',b=>b.onclick=()=>{if(b.dataset.c!==cam||failed)setCamera(b.dataset.c)})
 each('#events button',b=>b.onclick=()=>seek(+b.dataset.start))
 each('#modes button',b=>b.onclick=()=>{
  opt.mode=b.dataset.mode
  each('#modes button',a=>a.setAttribute('aria-pressed',String(a===b)))
  $('trail').hidden=opt.mode==='object'
  document.querySelector('.key .gold').hidden=opt.mode==='hand'
  for(const k of sides)document.querySelector('.key .'+k).hidden=opt.mode==='object'
  stageDraw(playing)
 })
 $('digit').onchange=()=>{opt.digit=+$('digit').value;distanceData();refresh()}
 $('overlay').onclick=()=>{$('overlay').setAttribute('aria-pressed',String(overlay=!overlay));angleDraw()}
 $('wide').onclick=()=>{$('wide').setAttribute('aria-pressed',String(raw=!raw));angleDraw()}
 $('trail').onclick=()=>{$('trail').setAttribute('aria-pressed',String(opt.trail=!opt.trail));stageDraw(playing)}
 function adjust(factor){opt.zoom=clamp(opt.zoom*factor,.55,2.45);stageDraw(playing)}
 $('larger').onclick=()=>adjust(1.16);$('smaller').onclick=()=>adjust(1/1.16)
 $('reset').onclick=()=>{opt.yaw=defaults.yaw;opt.tilt=defaults.tilt;opt.zoom=1;stageDraw(playing)}
 stage.onkeydown=e=>{
  const delta={ArrowLeft:[-.11,0],ArrowRight:[.11,0],ArrowDown:[0,-.11],ArrowUp:[0,.11]}[e.key]
  if(delta){
   e.preventDefault();opt.yaw+=delta[0];opt.tilt=clamp(opt.tilt+delta[1],-1.48,1.48);stageDraw(playing)
  }else if(e.key==='+'||e.key==='=')adjust(1.1)
  else if(e.key==='-')adjust(1/1.1)
  else if(e.key===' '){e.preventDefault();play()}
 }
 const pointers=new Map()
 const distance=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
 let drawRequest
 stage.onpointerdown=e=>{
  if(e.button!==0)return
  stage.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 }
 stage.onpointermove=e=>{
  const prev=pointers.get(e.pointerId)
  if(!prev)return
  const before=pointers.size===2?distance():0
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(before>0)opt.zoom=clamp(opt.zoom*distance()/before,.55,2.45)
  else{
   opt.yaw+=(e.clientX-prev.x)*.0105
   opt.tilt=clamp(opt.tilt+(e.clientY-prev.y)*.009,-1.48,1.48)
  }
  if(!drawRequest)drawRequest=requestAnimationFrame(()=>{drawRequest=null;stageDraw(true)})
 }
 stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{
  if(pointers.delete(e.pointerId)&&!pointers.size){cancelAnimationFrame(drawRequest);drawRequest=null;stageDraw(playing)}
 }
 if('IntersectionObserver' in window){
  new IntersectionObserver(([entry])=>{visibility=entry.isIntersecting;if(!visibility&&playing)pause()}).observe($('duet'))
 }
 addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&e.data?.type==='lab-suspend'&&playing)pause()})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause()})
 addEventListener('pagehide',stop)
 let timer
 addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(refresh,80)})
 setCamera(cam)
}
