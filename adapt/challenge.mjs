// Simulate both bodies with identical controls. The observer only sees poses.
const $=id=>document.getElementById(id)
const colors=['#ffc17a','#6ff0d0']
const views=[$('a'),$('b')], outputs=[$('oa'),$('ob')]
const shape=[[-60,0],[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]]
const {PI,sin,cos,hypot,round,abs}=Math
const signed=a=>((a+PI*3)%(PI*2)-PI)
const end=17,offset=()=>+$('arm').value
const baseline=o=>[256+o,158,256,190,0]
let engine,pair,rounds=0,trial,raf,finished=false
const center=x=>[x[2]-45*sin(x[4]),x[3]+45*cos(x[4])]
function infer(z,x){
 const [u,v]=center(z),[p,q]=center(x)
 const dx=p-u,dy=q-v
 const rx=(x[0]+z[0]-u-p)*.5,ry=(x[1]+z[1]-v-q)*.5
 const yaw=signed(x[4]-z[4])
 if(hypot(dx,dy)>.15&&abs(yaw)>.005){
  const k=(rx*dy-ry*dx)/yaw
  if(k>10&&k<10000)return k
 }
 return null
}
function median(t){
 const a=t.slice().sort((u,v)=>u-v),i=a.length>>1
 return a.length?(a.length%2?a[i]:(a[i-1]+a[i])/2):null
}
function simulate(k,o) {
 let x=engine.reset(baseline(o),k)
 const rows=[x],samples=[]
 for(let i=0;i<=end;i++){
  const y=engine.step([256+o,158+37*Math.min(1,i/9)])
  const j=infer(x,y)
  if(j!==null)samples.push(j)
  x=y;rows.push(y)
 }
 return {rows,k:median(samples)}
}
function frame(view,id,row){
 const c=view.getContext('2d'),color=colors[id]
 const [px,py,x,y,a]=row
 c.resetTransform()
 c.clearRect(0,0,580,560)
 c.scale(2.4,2.4)
 c.translate(-256+290/2.4,-222+280/2.4)
 function line(x,y,X,Y,col,w=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.lineWidth=w;c.strokeStyle=col;c.stroke()
 }
 function tee(x,y,a,ghost=false) {
  c.save();c.translate(x,y);c.rotate(a)
  c.beginPath()
  for(let pt of shape)c.lineTo(...pt)
  c.closePath()
  if(ghost){c.setLineDash([4,3]);c.strokeStyle='#98aebf';c.lineWidth=1;c.stroke();c.restore();return}
  c.shadowColor=color+'43';c.shadowBlur=22
  const g=c.createLinearGradient(-62,0,49,119)
  g.addColorStop(0,color+'a5');g.addColorStop(.57,color+'65');g.addColorStop(1,color+'26')
  c.fillStyle=g;c.fill();c.shadowBlur=0;c.strokeStyle=color;c.lineWidth=1.2;c.stroke()
  c.save();c.clip()
  for(let j=-200;j<=200;j+=7)line(j,0,j+120,120,color+'42',.65)
  c.restore()
  line(0,15,0,109,color+'90',.6)
  c.beginPath();c.arc(0,45,6,0,2*PI);c.fillStyle='#122028';c.fill();c.strokeStyle=color;c.stroke()
  line(-3,45,3,45,color);line(0,42,0,48,color)
  c.restore()
 }
 c.setLineDash([2,2]);line(256,128,256,314,'#65809a',.7);c.setLineDash([])
 line(196,120,316,120,'#51697a',.6)
 for(let k=-60;k<=60;k+=10)line(256+k,117,256+k,120+(k%30?2:5),'#51697a',.8)
 line(256,120,px,120,color,1.6)
 if(y!==190||a!==0)tee(256,190,0,true)
 tee(x,y,a)
 line(px,129,px,py-16,'#d3e5ff',.65)
 c.beginPath();c.arc(px,py,15,0,2*PI);c.fillStyle='#edf4fc';c.fill()
 line(px,py-7,px,py+7,'#0a1922',1.6)
 line(px-5,py+2,px,py+7,'#0a1922',1.6)
 line(px+5,py+2,px,py+7,'#0a1922',1.6)
 if(abs(signed(a))>.015){
  const [h,k]=center(row)
  c.beginPath();c.arc(h,k,82,PI/2,PI/2+signed(a),signed(a)<0);c.strokeStyle=color;c.lineWidth=1.6;c.stroke()
 }
}
function draw(i){
 for(let j=0;j<2;j++){
  const row=trial?trial[j].rows[i]:baseline(offset())
  frame(views[j],j,row)
  const [x,y]=center(row)
  outputs[j].textContent=trial?abs(signed(row[4])*180/PI).toFixed(1)+'° · 平移 '+hypot(x-256,y-235).toFixed(1):'等待试推'
 }
}
function clear(){
 cancelAnimationFrame(raf)
 $('trial').disabled=!engine
 $('pickA').disabled=$('pickB').disabled=true
 $('lever').textContent=(offset()>0?'+':'')+offset()
 $('count').textContent='试推 '+rounds+' 次'
 $('status').textContent=engine?'实时仿真':'正在载入物理引擎…'
 $('guess').textContent=finished?'同一对积木。改变推杆位置，比较估计值。':'调整偏移后同时推两块积木，再作选择。'
 trial=null
 draw(0)
}
function reveal(){
 const fmt=i=>trial[i].k?'估计 '+round(trial[i].k):'无法估计'
 return '甲 K = '+pair[0]+'（'+fmt(0)+'），乙 K = '+pair[1]+'（'+fmt(1)+'）。'
}
function decide(i) {
 const correct=+(pair[1]<pair[0])
 $('guess').textContent=(i===correct?'判断正确。':'另一个更容易转动。')+reveal()
 finished=true
 $('pickA').disabled=$('pickB').disabled=true
}
function next(initial=false){
 const levels=[150,300,750,1500,3000]
 const get=()=>levels.splice(Math.floor(Math.random()*levels.length),1)[0]
 let chosen=initial?[300,3000]:[get(),get()]
 pair=Math.random()<.5?chosen:chosen.reverse()
 rounds=0;finished=false;clear()
}
function execute(){
 const o=offset()
 trial=pair.map(k=>simulate(k,o));rounds++
 $('trial').disabled=true
 $('status').textContent='施加相同指令'
 $('guess').textContent='观察转角和平移量。'
 const start=performance.now(),speed=matchMedia('(prefers-reduced-motion: reduce)').matches?0:76
 function tick(t){
  const i=speed?Math.min(end+1,Math.max(0,Math.floor((t-start)/speed))):end+1
  draw(i)
  if(i<end+1){raf=requestAnimationFrame(tick);return}
  $('trial').disabled=false
  $('count').textContent='试推 '+rounds+' 次'
  $('status').textContent='试推结束'
  if(finished)$('guess').textContent=reveal()
  else if(trial.some(a=>a.k===null)){
   $('guess').textContent='转动太小，两块积木的惯量还分不清。试着把推杆移到离中心 30 个单位的位置。'
   $('pickA').disabled=$('pickB').disabled=true
  }else{
   $('guess').textContent='平移量与转角都值得看。你可以继续试推，也可以直接选甲或乙。'
   $('pickA').disabled=$('pickB').disabled=false
  }
 }
 raf=requestAnimationFrame(tick)
}
for(const [id,v] of [['middle',0],['edge',30],['far',-45]])$(id).onclick=()=>{$('arm').value=v;clear()}
$('arm').oninput=clear
$('probe').onclick=execute
$('pickA').onclick=()=>decide(0)
$('pickB').onclick=()=>decide(1)
$('refresh').onclick=()=>next()
clear()
async function boot(){
 try{
  const {createEngine}=await import('../arena/physics/engine.mjs')
  engine=await createEngine();next(true)
 }catch{
  $('status').textContent='引擎载入失败'
  $('guess').textContent='请刷新重试，或继续查看下方已记录的策略回放。'
 }
}
boot()
