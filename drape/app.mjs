import {setup} from './scene.mjs'
import {Cloth,Nx,count,width,clamp,duration,radius,step,times,distances,preset,outcome,run,respond,observe} from './cloth.mjs'
import {Camera} from '../weave/camera.mjs'
const $=id=>document.getElementById(id)
const render=setup($('physical'))
const press=(id,t)=>$(id).setAttribute('aria-pressed',!!t)
const text=(id,v)=>{if($(id).textContent!==String(v))$(id).textContent=v}
const mint='#6ff0d0',gold='#ffc480'
const modeButtons=['still','yield','adaptive','manual']
let P,hands,mode,S,t,paused,angle=false,linked=true,search,scanTimer,moving,elapsed,last,pre,event,baseline,frames,params,commands,cam=false,visible=true
let chosen={delay:260,distance:18}
const snapshot=s=>({ball:[...s.ball],pins:[...s.pins],pos:s.pos.slice(),n:s.n,peak:s.peak,yMin:s.yMin,hit:s.hit})
const shown=()=>({...frames[t],trace:S.trace.slice(0,t),drop:t>0})
function baseParams(){
 const gap=+$('gap').value/200,h=+$('height').value/100
 return {initial:[-gap,h,gap,h],off:+$('offset').value,mass:+$('mass').value}
}
function baselineRun(){
 let a=new Cloth(P.initial,P.mass,P.off);a.release()
 for(let j=0;j<duration;j++)a.advance(P.initial)
 baseline=a
}
function reset(){
 hands=[...P.initial];S=new Cloth(hands,P.mass,P.off)
 frames=[snapshot(S)];t=0;commands=[];params=P;elapsed=0;pre=0;paused=true;event={};moving=0
}
let dirty=true,suspended=false,liveHint='',downSince=0,showStrain=false
const active=new Map(),pressed=new Set()
const topButtons=()=>{for(const k of modeButtons)press(k,mode===k)}
function drop(){
 if(!S.drop) {
  params={...P,initial:[...S.pins]}
  hands=[...params.initial]
  S=new Cloth(hands,P.mass,P.off)
  frames[0]=snapshot(S)
  S.release()
 }
}
function advance(){
 if(t===duration)return
 if(t===frames.length-1){
  drop()
  const cmd=mode==='manual'?hands:mode==='adaptive'?respond(S,params.initial,event):
    preset(params.initial,t*step,chosen.delay,mode==='yield'?chosen.distance:0)
  S.advance(cmd)
  commands.push(cmd.slice())
  frames.push(snapshot(S))
 }
 if(++t===duration)paused=true
 dirty=true
}
function select(k,go=k!=='manual'){
 if(cam)closeCamera()
 reset();mode=k;topButtons()
 active.clear();pressed.clear()
 paused=!go
 pre=go?440:0;dirty=true
 text('prompt',k==='manual'?'按「放球」后拖动 L 或 R。关闭联动即可独立操控两端。':k==='still'?'夹具保持初始位置。试试顺势下沉，比较载荷与最低离地。':k==='adaptive'?'手写规则读取球与布面的间距，根据布面高度决定下沉距离。试试改变初始高度。':'放球后 '+chosen.delay+' 毫秒开始下沉 '+chosen.distance+' 厘米。拖动夹具可中途接管。')
 for(const b of $('grid').querySelectorAll('button'))b.setAttribute('aria-pressed',k==='yield'&&!b.disabled&&b.id===key(chosen.delay,chosen.distance))
}
function take(){
 if(t===duration){reset();downSince=0}
 if(mode!=='manual'||t!==frames.length-1){
  mode='manual';topButtons()
  if(t!==frames.length-1||(!t&&S.drop)){
   S=new Cloth(params.initial,params.mass,params.off)
   if(t)S.release()
   for(let i=0;i<t;i++)S.advance(commands[i])
   frames.length=t+1;commands.length=t
  }
  for(const b of $('grid').querySelectorAll('button'))b.setAttribute('aria-pressed',false)
  hands=[...frames[t].pins]
  if(!cam)text('prompt','已接管。拖动改变夹具位置，时间轴可回到刚才的任意时刻再试一次。')
 }
 pre=0;dirty=true
}
function playPause(){
 if(t===duration)t=0
 if(!t&&paused&&!S.drop)drop()
 paused=!paused;pre=0;elapsed=0;dirty=true
}
const series=rows=>{
 const ys=[]
 let sum=0
 rows.forEach((p,i)=>{sum+=p[4]-(i<9?0:rows[i-9][4]);ys.push(sum/9)})
 return ys
}
function chart(frame){
 const g=$('curve').getContext('2d')
 const top=Math.ceil(Math.max(frame.peak,baseline.peak,4)+.15)
 const y=v=>166-142*clamp(v,0,top)/top,x=t=>58+680*t/duration
 g.clearRect(0,0,760,188)
 g.font='22px monospace';g.lineWidth=1.8
 for(let j of [0,top/2,top]){
  g.fillStyle='#98afbb';g.fillText(j,0,y(j)+7)
  g.strokeStyle='#2e4755';g.beginPath();g.moveTo(x(0),y(j));g.lineTo(x(duration),y(j));g.stroke()
 }
 for(let [trace,col,dash] of [[baseline.trace,gold,[11,7]],[frame.trace,mint,[]]]){
  g.beginPath();g.moveTo(x(0),y(0))
  let ys=series(trace)
  ys.forEach((a,i)=>g.lineTo(x(i+1),y(a)))
  g.strokeStyle=col;g.lineWidth=dash.length?3:4.5;g.setLineDash(dash);g.stroke()
  if(!dash.length){
   g.lineWidth=1.5;g.beginPath();g.moveTo(x(t),y(top));g.lineTo(x(t),y(0));g.stroke()
   g.beginPath();g.arc(x(t),y(ys.at(-1)||0),6,0,Math.PI*2);g.fillStyle=col;g.fill()
  }
 }
}
function result(frame){
 let r=outcome(frame)
 if(r.ground)return '球已触地。减小下沉幅度，或试着拉开夹具，提高布面最低点。'
 if(!r.ok)return '没有接稳。检查两侧的高度差，观察球是否向较低的一端滚出。'
 const change=100*(1-r.peak/baseline.peak)
 return '接住了。'+(mode==='still'?'固定夹具时，动量主要由布面形变吸收。':!outcome(baseline).ok?'同样设置下，固定夹具未能接住。':Math.abs(change)<.5?'载荷峰值与固定对照接近。':'载荷峰值比固定对照'+(change>0?'低':'高')+Math.abs(change).toFixed(1)+'%。')
}
function strain(pos) {
 const out=new Float32Array(count)
 for(let i=0;i<count;i++){
  const col=i%(Nx+1)
  if(col===Nx)continue
  const k=i*3
  const d=Math.hypot(pos[k]-pos[k+3],pos[k+1]-pos[k+4],pos[k+2]-pos[k+5])*Nx/width-1
  out[i]+=col?.5*d:d
  out[i+1]+=col===Nx-1?d:.5*d
 }
 return out
}
function paint(){
 const f=shown()
 if(showStrain)f.stretch=strain(f.pos)
 render.draw(f,angle)
 for(const i of [0,1]){
  const [x,y]=render.project([f.pins[i*2],f.pins[i*2+1],0])
  Object.assign($('knob'+i).style,{left:x+'px',top:y+'px',visibility:'visible'})
  const [tx,ty]=render.project([hands[i*2],hands[i*2+1],0])
  $('intent'+i).hidden=mode!=='manual'||t===duration||t!==frames.length-1||Math.hypot(tx-x,ty-y)<5
  Object.assign($('intent'+i).style,{left:tx+'px',top:ty+'px'})
 }
 text('age',(t*step).toFixed(2)+' s')
 text('phase',t===duration?(outcome(f).ok?'接稳':'未接稳'):paused?(t?'暂停':'就绪'):f.hit?'触地':f.peak>0?'接触后':t?'下落中':'准备放球')
 text('peak',f.peak>0?f.peak.toFixed(2)+'×':'—')
 text('clear',t?Math.max(0,(f.yMin-radius)*100).toFixed(1)+' cm':'—')
 text('reference','固定 '+baseline.peak.toFixed(2)+'×')
 text('feedback',t===duration?result(f):f.hit?'已触地。地面冲击不计入载荷，触地直接判失败。':f.peak?'绿色曲线表示球受到的布面支撑力。观察它随夹具和形变如何变化。':'对比两种接法的支撑力。既要降低载荷峰值，也要让球远离地面。')
 text('tip',liveHint||(t===duration?'拖动时间轴回看，或换一种接法':mode==='manual'?(t&&paused?'虚线标记目标，继续后生效':'拖动 L / R 控制夹具'):'拖动任一夹具即可接管'))
 if(mode==='adaptive'){
  const triggered=event.at!==undefined&&t*step*1000>event.at
  text('tip',triggered?
   Math.round(event.at)+' 毫秒触发 · '+(event.distance>0?'目标下沉 '+event.distance.toFixed(1)+' 厘米':'余量不足，保持不动'):
   '球底距布面 '+(100*observe(f).gap).toFixed(1)+' 厘米 · 低于 16 时触发')
 }
 text('play',!paused?'暂停':t===duration?'回放':t?'继续':S.drop?'播放':'放球')
 $('play').disabled=false;$('export').disabled=!t
 $('timeline').max=duration
 $('timeline').disabled=frames.length===1
 $('timeline').value=t
 chart(f);dirty=false
}
function link(on){
 linked=on;press('link',on)
 text('link',on?'双手联动 ✓':'独立控制')
}
function changePin(j,x,y){
 const i=j*2,k=2-i,sign=j?1:-1
 const low=t?.16:.45
 y=clamp(y,low,.9);x=sign*clamp(sign*x,.34,.68)
 if(linked&&active.size<2){
  const dx=clamp(Math.abs(x),.34,.60)
  hands=[-dx,y,dx,y]
 }else{
  const maxdx=Math.sqrt(1.2**2-(y-hands[k+1])**2)
  hands[i]=sign*Math.min(sign*x,Math.max(.32,maxdx-Math.abs(hands[k])))
  hands[i+1]=y
 }
 dirty=true
}
const canvas=$('physical')
canvas.addEventListener('pointerdown',e=>{
 if(active.size>=2||e.button>0)return
 if(cam)closeCamera()
 take()
 const box=canvas.getBoundingClientRect()
 const j=+(e.clientX-box.left>box.width/2)
 const used=[...active.values()].some(a=>a.j===j)
 if(used)return
 canvas.setPointerCapture(e.pointerId)
 active.set(e.pointerId,{j,ox:e.clientX,oy:e.clientY,u:hands[j*2],v:hands[j*2+1]})
 if(active.size===2)link(false)
 canvas.style.cursor='grabbing'
})
canvas.addEventListener('pointermove',e=>{
 const a=active.get(e.pointerId)
 if(!a||t===duration)return
 const [x,y]=render.delta(e.clientX-a.ox,e.clientY-a.oy)
 changePin(a.j,a.u+x,a.v+y)
})
for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,e=>{
 active.delete(e.pointerId)
 if(!active.size)canvas.style.cursor=''
})
const keysets=[['KeyA','KeyD','KeyW','KeyS'],['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']]
window.addEventListener('keydown',e=>{
 if(e.target.closest('button,input,select,summary,a')||e.altKey||e.metaKey||e.ctrlKey)return
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)playPause();return}
 if(!keysets.flat().includes(e.code))return
 e.preventDefault()
 if(!pressed.has(e.code)){take();pressed.add(e.code)}
})
window.addEventListener('keyup',e=>pressed.delete(e.code))
function keys(dt){
 for(const [j,[a,b,c,d]] of keysets.entries()){
  const dx=+pressed.has(b)-pressed.has(a),dy=+pressed.has(c)-pressed.has(d)
  if(dx||dy)changePin(j,hands[j*2]+dx*dt*.00054,hands[j*2+1]+dy*dt*.00054)
 }
}

const tracking=[{x:.25,y:.5},{x:.75,y:.5}],pinches=[null,null]
const lens=new Camera($('live'),msg=>text('prompt',msg),msg=>{
 closeCamera();text('prompt',msg+'。仍可通过鼠标、双指或键盘控制夹具。')
})
function closeCamera(){
 lens.close();cam=false
 $('live').parentElement.hidden=true;press('camera',false);text('cambtn','手势控制')
 pinches.fill(null);liveHint='';downSince=0;dirty=true
 text('prompt','摄像头已关闭。拖动 L 或 R 分别控制左右夹具。')
}
$('camera').onclick=()=>{
 if(cam)return closeCamera()
 select('manual');link(false)
 cam=true;$('live').parentElement.hidden=false;press('camera',true)
 text('cambtn','关闭相机');liveHint='等待摄像头授权…'
 lens.start()
}
const fingerEdges=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]]
function readCamera(now){
 const prev=lens.last
 lens.read(tracking,now)
 if(!cam||!lens.model||prev===lens.last)return
 const g=$('fingers').getContext('2d')
 g.clearRect(0,0,320,240)
 for(let j of [0,1]){
  const p=lens.pts[j]
  if(!p){pinches[j]=null;continue}
  g.lineWidth=3;g.strokeStyle=j?gold:mint;g.fillStyle=g.strokeStyle
  for(const chain of fingerEdges){
   g.beginPath();for(const i of chain)g.lineTo(p[i][0]*320,p[i][1]*240)
   g.stroke()
  }
  const dist=(a,b)=>Math.hypot((p[a][0]-p[b][0])*320,(p[a][1]-p[b][1])*240)
  const ratio=dist(4,8)/Math.max(1,dist(5,17))
  const x=(p[4][0]+p[8][0])/2,y=(p[4][1]+p[8][1])/2
  let a=pinches[j]
  if(ratio<(a?.64:.42)){
   if(!a)a=pinches[j]={x,y,u:hands[j*2],v:hands[j*2+1]}
   if(t!==duration) {
    if(mode!=='manual'||t<frames.length-1)take()
    changePin(j,a.u+(x-a.x)*1.36,a.v+(a.y-y)*1.15)
   }
   g.beginPath();g.arc(x*320,y*240,10,0,Math.PI*2);g.fill()
  }else pinches[j]=null
 }
 if(t===duration){liveHint='按「复位」再试一次';downSince=0}
 else if(!t&&paused&&pinches.every(Boolean)){
  if(!downSince)downSince=now
  liveHint='双手保持捏合，'+Math.max(0,(1000-(now-downSince))/1000).toFixed(1)+' 秒后放球'
  if(now-downSince>=1000){playPause();downSince=0}
 }else{
  downSince=0
  liveHint=!lens.n?'请将双手放在镜头左右两侧':t?'捏住移动，松开固定':'双手同时捏住 1 秒放球'
 }
 dirty=true
}
function key(delay,distance){return 'try'+delay+'-'+distance}
function initGrid(){
 search?.terminate();search=null
 clearTimeout(scanTimer)
 const grid=$('grid');grid.replaceChildren()
 const label=s=>{let a=document.createElement('span');a.textContent=s;grid.append(a)}
 label('');for(let q of times)label(q+' ms')
 for(let d of distances){
  label(d+' cm')
  for(let q of times){
   const b=document.createElement('button')
   b.disabled=true;b.id=key(q,d);b.textContent='·'
   b.onclick=()=>{
    chosen={delay:q,distance:d};select('yield')
    $('scene').scrollIntoView({block:'nearest'})
   }
   grid.append(b)
  }
 }
 text('scan','计算 16 种接法 →');$('scan').disabled=false
 text('summary','计算后选择任一格，回到上方回放该次动作。')
}
$('scan').onclick=()=>{
 initGrid();$('scan').disabled=true;text('scan','正在计算…')
 let best=null,count=0
 function result({trial,done}){
  if(trial){
   const {delay,distance,ok,ground,peak}=trial
   const b=$(key(delay,distance))
   b.textContent=ok?peak.toFixed(2):ground?'触地':'未稳'
   b.setAttribute('aria-label',delay+' 毫秒后下沉 '+distance+' 厘米，'+(ok?'峰值 '+peak.toFixed(2)+' 倍球重':b.textContent))
   b.disabled=false
   b.classList.toggle('bad',!ok)
   b.style.setProperty('--tone','hsl(167 54% '+clamp(45-peak*5,11,36)+'%)')
   if(ok&&(!best||peak<best.peak)){
    if(best)$(key(best.delay,best.distance)).classList.remove('best')
    best=trial;b.classList.add('best')
   }
   b.setAttribute('aria-pressed',mode==='yield'&&delay===chosen.delay&&distance===chosen.distance)
   text('summary','已模拟 '+(++count)+' / 16 次')
  }
  if(done){
   search?.terminate();search=null
   text('scan','重新计算 →');$('scan').disabled=false
   if(best){
    const diff=(1-best.peak/baseline.peak)*100
    text('summary','这组动作中，'+best.delay+' 毫秒后下沉 '+best.distance+' 厘米时峰值最低，约 '+best.peak.toFixed(2)+' 倍球重。'+(outcome(baseline).ok?'比固定对照'+(diff>0?'低':'高')+Math.abs(diff).toFixed(1)+'%。':'固定对照未接稳。')+'点格子回放。')
   }else text('summary','这 16 种动作都未能接稳。试着增加夹距或初始高度。')
  }
 }
 function fallback(){
  search?.terminate();search=null;count=0
  const loop=()=>{if(count>=16)return result({done:true})
   result({trial:run(P,times[count%4],distances[Math.floor(count/4)])});scanTimer=setTimeout(loop,12)}
  loop()
 }
 try{
  search=new Worker(new URL('./search.mjs',import.meta.url),{type:'module'})
  search.onmessage=e=>result(e.data)
  search.onerror=fallback
  search.postMessage(P)
 }catch{fallback()}
}
function settings(){
 text('spread',$('gap').value+' cm')
 text('heightCm',$('height').value+' cm')
}
function configure(){
 settings();P=baseParams();baselineRun();initGrid()
 select(mode||'yield',!!mode?mode!=='manual':!matchMedia('(prefers-reduced-motion: reduce)').matches)
}
for(const k of ['mass','gap','height','offset']){
 $(k).oninput=settings;$(k).onchange=configure
}
for(const k of modeButtons)$(k).onclick=()=>select(k)
$('link').onclick=()=>link(!linked)
$('strain').onclick=()=>{
 showStrain=!showStrain;press('strain',showStrain);dirty=true;$('scale').hidden=!showStrain
 text('strain',showStrain?'看织物':'看拉伸')
}
$('play').onclick=playPause
$('angle').onclick=()=>{angle=!angle;press('angle',angle);dirty=true;text('angle',angle?'正视':'俯视')}
$('reset').onclick=()=>{
 if(cam){reset();downSince=0;pinches.fill(null);dirty=true}
 else select(mode,false)
}
$('timeline').oninput=e=>{
 paused=true;t=Math.min(+e.target.value,frames.length-1);elapsed=0;pre=0;dirty=true
}
$('export').onclick=()=>{
 const csv=['time_s,x_m,y_m,z_m,support_over_mg,left_x_m,left_y_m,right_x_m,right_y_m,mass_kg,offset_m,peak_50ms_over_mg,ground_hit']
 for(let i=0;i<t;i++){
  const r=S.trace[i],f=frames[i+1]
  csv.push([r[0]*step,...r.slice(1),P.mass,P.off,f.peak,+f.hit].map(v=>+v.toFixed(7)).join(','))
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv.join('\n')+'\n'],{type:'text/csv;charset=utf-8'}))
 a.download='drape-'+mode+'-'+t+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function update(now){
 requestAnimationFrame(update)
 const dt=last?clamp(now-last,0,145):0;last=now
 if(document.hidden||suspended||!visible)return
 if(cam)readCamera(now)
 if(pressed.size&&t<duration)keys(dt)
 if(!paused){
  if(pre>0)pre-=dt
  else{
   elapsed+=dt*.001*+$('speed').value
   while(elapsed>=step&&!paused){advance();elapsed-=step}
  }
 }else if(!t&&mode==='manual'&&!S.drop){
  if(hands.some((v,i)=>Math.abs(S.pins[i]-v)>1e-6))moving=60
  if(moving>0){
   for(let j=0;j<3;j++)S.advance(hands)
   moving-=3;frames[0]=snapshot(S);dirty=true
  }
 }
 if(dirty)paint()
}
function suspend(){
 active.clear();pressed.clear()
 if(cam)closeCamera()
}
window.addEventListener('pagehide',suspend)
window.addEventListener('blur',()=>pressed.clear())
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
window.addEventListener('message',e=>{
 if(e.source!==parent||e.origin!==location.origin)return
 if(e.data?.type==='lab-suspend'){suspended=e.data.suspended!==false;if(suspended)suspend();else dirty=true}
 if(e.data?.type==='lab-resume'){suspended=false;dirty=true}
})
new ResizeObserver(()=>{
 if(parent!==window)parent.postMessage({type:'lab-height',height:document.body.offsetHeight},location.origin)
 dirty=true
}).observe(document.body)
new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(!visible)suspend();else dirty=true},{rootMargin:'120px'}).observe(document.body)
configure();paint();requestAnimationFrame(update);window.labReady?.()

