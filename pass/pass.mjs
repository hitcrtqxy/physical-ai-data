import {instrument} from './repeat.mjs'
import {source,studio,V,M,position} from './view.mjs'
import {create,step,clip,offset,target,rest} from './grasp.mjs'
import {Camera} from '../weave/camera.mjs'
const $=s=>document.getElementById(s),set=(s,t)=>{if($(s).textContent!==String(t))$(s).textContent=t},press=(s,b)=>$(s).setAttribute('aria-pressed',b)
const get=async url=>{let r=await fetch(url);if(!r.ok)throw Error(url);return r.json()}
const bench=instrument()
const q=new URLSearchParams(location.search),movie=$('movie'),el=$('space')
let i=162,take=144,playing=false,speed=.6,angle=.36,yaw=3.04,wire=true,net=false,src,track,view,ready=false
let mode='source',on=false,stamp,live,template,wanted=[],physical=[],handed,simTime=0,redraw=true,hold=false
const resize=()=>{redraw=true;if(parent!==window)parent.postMessage({type:'lab-height',height:document.querySelector('main').offsetHeight+2},location.origin)}
new ResizeObserver(resize).observe(document.querySelector('main'))
const current=()=>document.visibilityState==='visible'&&on
function panel(){
 const chart=$('chart'),c=chart.getContext('2d'),values=track.error.slice(65,241)
 const X=j=>6+648*(j-65)/175,max=Math.max(32,...values),Y=v=>109-v/max*99
 c.clearRect(0,0,660,116)
 c.strokeStyle='#385568';c.lineWidth=1
 for(const y of [10,60,109]){c.beginPath();c.moveTo(6,y);c.lineTo(654,y);c.stroke()}
 c.strokeStyle='#ffc480';c.lineWidth=3;c.beginPath()
 values.forEach((v,j)=>c.lineTo(X(j+65),Y(v)));c.stroke();c.lineTo(654,109);c.lineTo(6,109);c.fillStyle='#ffc48017';c.fill()
 for(const [j,col] of [[take,'#6ef3d0'],[i,'#ffffff']]){
  c.strokeStyle=col;c.beginPath();c.moveTo(X(j),1);c.lineTo(X(j),115);c.stroke()
 }
 c.beginPath();c.arc(X(i),Y(track.error[i]),6,0,2*Math.PI);c.fillStyle='white';c.fill()
}
const average=arr=>arr.reduce((a,v)=>a.add(v),new V).divideScalar(arr.length)
function update(){
 const from=track.predicted[i],reference=src.ref[i],w=el.clientWidth/Math.max(el.clientHeight,1)
 const focus=position(from).lerp(position(reference),.46)
 const zoom=.39+Math.min(.22,track.error[i]*.0009)
 view.draw({duo:src.control[i],pose:from,wire:wire?reference:null,mesh:net,yaw,angle,focus,height:Math.max(zoom,(.54+track.error[i]*.0008)/w)})
 set('counter','F'+i);set('mark',track.error[i].toFixed(1)+' mm');set('who',i<take?'跟随右手':'跟随左手')
 set('which',i<133?'右手提起':i<194?'双手交接':'左手放下')
 set('caption','拖动旋转 · 此帧偏差');$('timer').value=i
 $('raw').href='../mirror/?frame='+i
 if(!playing&&Math.abs(movie.currentTime-(i+.25)/30)>.006)movie.currentTime=(i+.25)/30
 panel()
}
function recalc(s,showcase=false){
 take=s;track=src.track(s)
 for(const btn of document.querySelectorAll('[data-f]'))btn.setAttribute('aria-pressed',s===+btn.dataset.f)
 $('swap').value=s;set('at','F'+s);set('avg',track.mean.toFixed(1)+' mm')
 if(showcase){play(false);i=240}
 set('hint','F65–240 · 瓶子平均角度偏差 '+track.angle.toFixed(1)+'°。拖动切换时刻，比较同一段动作的结果。')
 redraw=true
}
let manualClock=false,tick=0
function play(run){
 playing=run;set('play',run?'暂停 Ⅱ':'播放 ▷')
 if(!run){movie.pause();return}
 if(i>=240)i=65
 tick=i;movie.currentTime=(i+.15)/30;movie.playbackRate=speed;manualClock=false
 movie.play().catch(()=>{if(playing)manualClock=true})
}
function seek(f){play(false);i=clip(Math.round(f),65,240);redraw=true}
function home(){yaw=3.04;angle=.36;redraw=true}
function suspend(){
 play(false)
 if(mode==='cam')switchMode('drag')
}
addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&e.data?.type==='lab-suspend')suspend()})
addEventListener('pagehide',suspend);document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
$('movie').onloadedmetadata=()=>{if(!playing)movie.currentTime=(i+.1)/30}
$('timer').oninput=e=>seek(+e.target.value)
$('chart').onclick=e=>seek(65+175*e.offsetX/$('chart').clientWidth)
$('swap').oninput=e=>recalc(+e.target.value,true)
for(const b of document.querySelectorAll('[data-f]'))b.onclick=()=>recalc(+b.dataset.f,true)
$('home').onclick=home;$('orbit').onclick=()=>{angle=angle>1?.36:1.39;redraw=true}
$('net').onclick=()=>{net=!net;press('net',net);redraw=true}
$('toggle').onclick=()=>{wire=!wire;press('toggle',wire);set('toggle',wire?'参考轮廓 ✓':'参考轮廓');redraw=true}
$('speed').onclick=()=>{speed=speed===.6?1:speed===1?.25:.6;movie.playbackRate=speed;set('speed',speed+'×')}
$('play').onclick=()=>play(!playing)
function tuning(){
 live.mass=+$('mass').value/1000;live.mu=+$('mu').value
 set('massLabel',$('mass').value+' g');set('muLabel',live.mu.toFixed(2))
 $('needed').style.left=live.mass*9.81/18*100+'%';set('weight','重力 '+(live.mass*9.81).toFixed(2)+' N')
}
function reset(){
 bench.clear();live=create();tuning();wanted=live.hands.map(h=>({x:h.x,y:h.y}));handed=[{x:.2,y:.6},{x:.8,y:.6}]
 simTime=0;physical=[0,0]
}
function stage(modeName){
 if(parent!==window)parent.postMessage({type:modeName==='source'?'current-source':'current-live'},location.origin)
 const record=modeName==='source'
 $('repanel').hidden=record
 $('record').hidden=$('videoTools').hidden=!record
 $('live').hidden=$('liveTools').hidden=record
 for(let k of ['orbit','home'])$(k).hidden=!record
 press('source',record);press('take',!record)
 for(const n of ['drag','coach','cam'])press(n,modeName===n)
 $('feed').hidden=modeName!=='cam'
}
function switchMode(next,keep=false){
 if(!ready)return
 if(mode==='cam')cam.close()
 play(false);mode=next;stage(mode)
 if(mode==='source'){recalc(take);set('raw','对照原始四视角 ↗');home();return}
 if(!keep)reset()
 $('raw').href='../transfer/';set('raw','让两台机械臂试试 ↗')
 set('hint','竖直平移模型 · 金线是重力。支撑上限不足时，握住也会滑落。')
 set('help',mode==='coach'?'先看示范。把质量调到 700 克再重来，看看一只手还能不能提起。':mode==='cam'?'将拇指和食指移到瓶子上，捏合抓取，张开释放。两手上下错开。':'拖动蓝、绿圆环移动双手，点下方按钮握住或松开。可用两指同时控制。')
 if(mode==='cam')cam.start()
 redraw=true
}
function manual(){if(mode!=='drag'){
 wanted=live.hands.map(h=>({x:h.x,y:h.y}))
 switchMode('drag',true)
}}
for(let [k,id] of ['L','R'].entries())$(id).onclick=()=>{
 manual()
 const h=live.hands[k];h.want=!h.want
 if(h.want&&!h.grip)wanted[k]={x:live.x,y:live.y}
}
$('mass').oninput=$('mu').oninput=tuning
$('again').onclick=reset
for(let n of ['coach','drag','cam','source'])$(n).onclick=()=>switchMode(n)
$('take').onclick=()=>{if(mode==='source')switchMode('coach')}

let status=''
const cam=new Camera($('web'),msg=>{status=msg;set('prompt',msg)},msg=>{switchMode('drag');set('help',msg+'。请拖动手部，点按钮控制握持。')})
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function read(t){
 cam.read(handed,t)
 const c=$('finger').getContext('2d')
 c.clearRect(0,0,320,240)
 for(let k=0;k<2;k++){
  const p=cam.pts?.[k],h=live.hands[k]
  if(!p){if(t-physical[k]>300)h.want=false;continue}
  physical[k]=t
  c.strokeStyle=k?'#6ff0d0':'#94cdff';c.lineWidth=2.3
  for(let j=0;j<5;j++){
   c.beginPath();c.moveTo(p[0][0]*320,p[0][1]*240)
   for(let m=j*4+1;m<=j*4+4;m++)c.lineTo(p[m][0]*320,p[m][1]*240)
   c.stroke()
  }
  const pinch=dist(p[4],p[8])/Math.max(.03,dist(p[5],p[17]))
  h.want=pinch<(h.want?.65:.39)
  // Pinch to close. The mapping deliberately gives some reach beyond centre.
  const x=(p[4][0]+p[8][0])/2,y=(p[4][1]+p[8][1])/2
  wanted[k]={x:.86*(x-.5),y:.44*(1-y)-offset[k]-.025}
 }
}
let ratio=1,scale=.5
function height(){ratio=el.clientWidth/el.clientHeight;scale=Math.max(.405,.87/ratio);return scale}
function showLive(t,dt){
 if(mode==='cam')read(t)
 simTime+=Math.min(.075,dt)
 const s=live
 while(simTime>=1/120){
  if(mode!=='coach')for(let [k,h] of s.hands.entries()){
   const dx=clip(wanted[k].x,k?-.041:-.303,k?.303:.041)-h.x,dy=clip(wanted[k].y,rest,.296)-h.y
   const alpha=Math.min(.135,.0041/(Math.hypot(dx,dy)||.001))
   h.x+=dx*alpha;h.y+=dy*alpha
  }
  step(s,1/120,mode==='coach');bench.record(s)
  simTime-=1/120
 }
 const handles=[],duo=s.hands.map((h,k)=>{
  handles.push(new V(h.x,k?h.y+.068:h.y-.034,.01))
  return template[k].map(([x,y,z],j)=>{
   const sign=k?1:-1
   const a=j===4?.026:j>4?-.032:0
   return [x+h.x+sign*h.open*.03, y+h.y, z+a*h.open]
  })
 })
 view.draw({duo,pose:new M().makeTranslation(s.x,s.y,0),yaw:0,angle:.17,height:height(),focus:new V(0,.176,0),handles,targets:true})
 for(let [k,b] of ['L','R'].entries()){
  const h=s.hands[k];press(b,h.want);set(b,(k?'右手':'左手')+(h.want?'松开':'握住'))
 }
 set('who',s.success?'已送达':s.failed?'落桌过重':s.hands.every(h=>h.grip)?'两手同时支撑':s.hands[1].grip?'右手支撑':s.hands[0].grip?'左手支撑':'等待抓取')
 set('mark','高度 '+Math.max(0,Math.round((s.y-rest)*1000))+' mm')
 set('caption',mode==='coach'?'自动示范 · 可随时拖动接管':mode==='cam'?'本地摄像头 · 捏合抓取':'左台 ← 交接区 ← 右台')
 $('bar').style.width=(s.load/18*100)+'%';set('power','支撑上限 '+s.load.toFixed(2)+' N')
 let help=s.success?'完成！展开下方实验，让同一段动作挑战 9 种瓶子。':s.failed?'没有轻放到台面。重来一次，先用两手共同支撑。':s.mu*10<s.mass*9.81?'单手支撑不足，试试减轻瓶子或增大摩擦。':!s.wasHeld?'① 用右手握住瓶子，向上提起，再移到中央。':!s.overlap?'② 保持右手握住，左手移近并握住瓶子下半部。':s.hands[1].grip?'③ 松开右手，让左手接住。':'④ 移到蓝圈，缓慢放低，松开左手。'
 if(mode==='cam'&&!cam.model)help=status
 if(mode==='cam'&&cam.model&&!cam.n)help='请将手放入画面，移到瓶子附近，捏合拇指和食指。'
 if(s.hands.some(h=>h.blocked)&&!s.failed&&!s.success)help='握持已滑脱。松开，再靠近瓶身抓取。'
 set('prompt',help)
 if(mode==='coach'&&s.t>=9.45)reset()
}
const pointers=new Map()
el.onpointerdown=e=>{
 if(!ready)return
 const rect=el.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
 if(mode==='source'){pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,yaw,angle});play(false)}
 else{
  manual();height()
  const [a,b]=live.hands.map((h,k)=>Math.hypot(x-rect.width/2-h.x/scale*rect.height,y-rect.height/2+(h.y+offset[k]-.176)/scale*rect.height))
  const k=a<b?0:1,h=live.hands[k]
  pointers.set(e.pointerId,{k,x:e.clientX,y:e.clientY,x0:h.x,y0:h.y})
 }
 el.setPointerCapture(e.pointerId)
}
el.onpointermove=e=>{
 const p=pointers.get(e.pointerId)
 if(!p)return
 let x=e.clientX-p.x,y=e.clientY-p.y
 if(mode==='source'&&p.k==null){yaw=p.yaw-x*.009;angle=clip(p.angle+y*.008,-.4,1.47);redraw=true}
 else if(mode==='drag'&&p.k!=null)wanted[p.k]={x:p.x0+x*scale/el.clientHeight,y:p.y0-y*scale/el.clientHeight}
}
el.onlostpointercapture=el.onpointercancel=el.onpointerup=e=>pointers.delete(e.pointerId)
function render(t){
 if(!on)return
 let dt=Math.max(0,(t-(stamp||t))/1000);stamp=t
 if(mode==='source'){
  if(playing){
   tick+=dt*speed*30
   let f=manualClock?Math.floor(tick):Math.floor(movie.currentTime*30+.00001)
   if(f>=240){movie.currentTime=65/30;tick=65;f=65}
   f=clip(f,65,240)
   if(f!==i){i=f;redraw=true}
  }
  if(redraw){redraw=false;update()}
 }else showLive(t,dt)
 if(current())requestAnimationFrame(render)
}
async function start(){
 const [d,h,b]=await Promise.all([get('poses.json'),get('../hand-motion.json'),get('../data/hand/bottle.json')])
 src=source(h,d);view=studio(el,b)
 template=src.control[160].map(hand=>hand.map(p=>new V(...p).applyMatrix4(src.ref[160].clone().invert()).toArray()))
 ready=true
 window.labReady?.();window.readyForInput=true;addEventListener('message',e=>{if(parent===window||e.source!==parent||e.origin!==location.origin)return;if(e.data?.type==='change-live')switchMode('coach');if(e.data?.type==='change-source')switchMode('source')})
 recalc(d.switch)
 update()
 if(q.get('mode')==='live')switchMode('coach')
 new IntersectionObserver(([e])=>{
  if(e.isIntersecting){if(!on){on=true;stamp=0;redraw=true;requestAnimationFrame(render)}}
  else{on=false;suspend()}
 }).observe($('lab'))
 document.addEventListener('visibilitychange',()=>{if(on&&current())requestAnimationFrame(render)})
}
start().catch(e=>{window.labReady?.();console.error(e);$('lost').hidden=false;$('movie').controls=true})

