import {path,createStage} from './traces.mjs'
const $=id=>document.getElementById(id)
const all=q=>[...document.querySelectorAll(q)],put=(id,x)=>{if($(id).textContent!==x)$(id).textContent=x}
const pressed=(b,ok)=>b.setAttribute('aria-pressed',ok)
const query=new URLSearchParams(location.search)
const valid=s=>Number.isInteger(s)&&(s>=12000&&s<12100||s>=13000&&s<13100)
const reports=new Map(),extras=[]
async function preview(){
 const [v,tr]=await Promise.all([createStage(document.querySelector('#preview canvas')),path('learn',12001)])
 let run=!matchMedia('(prefers-reduced-motion: reduce)').matches,visible=false,i=88,handle,prev
 v.draw(tr[i])
 function tick(t){
  if(!visible||!run||document.hidden){handle=0;return}
  if(t-prev>=50){
   const steps=Math.min(3,Math.floor((t-prev)/50))
   prev=t-(t-prev)%50
   i=(i+steps)%155;v.draw(tr[Math.min(i,135)])
  }
  handle=requestAnimationFrame(tick)
 }
 function start(){
  put('toggle',run?'暂停 Ⅱ':'播放 ▷')
  if(run&&visible&&!document.hidden&&!handle){prev=performance.now();handle=requestAnimationFrame(tick)}
 }
 $('toggle').onclick=()=>{run=!run;start()}
 document.addEventListener('visibilitychange',start)
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;start()}).observe($('preview'))
 start()
}
const labels={fixed:'固定点定时',aim:'学习对准',wait:'保守等待',teacher:'解析教师',learn:'接触放行'}
const manual=[12001,12006,12000,13016]
const table=async file=>{
 const r=await fetch(file);if(!r.ok)throw Error(file)
 return (await r.text()).trim().split('\n').slice(1).map(line=>{
  const [s,k,x,y,d,ok,shared,confirm,r]=line.split(',')
  return {s:+s,k,x:+x,y:+y,delay:+d,ok:+ok,shared:+shared,confirm:+confirm,t:+r}
 })
}
const wrapIndex=(v,m=135)=>Math.max(0,Math.min(m,Math.round(v)))
function drawForce(cv,r,i,x){
 const c=cv.getContext('2d'),w=cv.width,h=cv.height
 c.clearRect(0,0,w,h);c.lineWidth=1.25
 for(let k of [.1,.5,.9]){
  c.strokeStyle='#395364';c.beginPath();c.moveTo(0,k*h);c.lineTo(w,k*h);c.stroke()
 }
 for(const [j,color] of [[23,'#79beff'],[21,'#6ff0d0']]){
   c.strokeStyle=color;c.lineWidth=3.5;c.beginPath()
   r.forEach((a,k)=>c.lineTo(k*w/135,h*(.9-.08*Math.min(a[j],a[j+1],10))))
   c.stroke()
 }
 for(const [t,color] of [[(x.t/.04-1)*w/135,'#ffc480'],[i*w/135,'#fff']]){
  c.lineWidth=3;c.strokeStyle=color;c.beginPath();c.moveTo(t,0);c.lineTo(t,h);c.stroke()
 }
}
let step=88,seed=12001,left='aim',right='learn',manualTime=328,pass=0,loading=true,raf=0,bounds,stages=[],both=[],list=[]
function view(){
 const t=(step+1)*.04
 $('time').value=step
 put('clock',t.toFixed(2)+' s')
 for(let i=0;i<2;i++){
  const {r,x}=both[i],row=r[step]
  stages[i].draw(row)
  const lf=Math.min(row[21],row[22]),rf=Math.min(row[23],row[24])
  put('left'+i,lf.toFixed(1)+' N');put('right'+i,rf.toFixed(1)+' N')
  let stage='接近'
  if(lf>1&&rf>1)stage='共同夹持'
  else if(lf>1)stage='左臂持棒'
  else if(rf>1)stage='右臂持棒'
  else if(row[25]>.1)stage=t<2?'桌上':'落回桌面'
  else if(t>2)stage='失去夹持'
  put('phase'+i,stage+' · '+Math.round(row[16]*1000)+' mm')
  drawForce($('curve'+i),r,step,x)
 }
}
function pause(){cancelAnimationFrame(raf);raf=0;put('play','播放 ▷')}
function at(i){
 if(loading)return
 pause();step=wrapIndex(i);view()
}
function play(i){
 if(loading)return
 pause();step=wrapIndex(i)
 put('play','暂停 Ⅱ')
 let prev=performance.now(),cursor=step
 view()
 const tick=t=>{
  cursor+=Math.max(0,t-prev)*Number($('speed').value)/40;prev=t
  const n=wrapIndex(cursor)
  if(n!==step){step=n;view()}
  if(n===135)pause()
  else raf=requestAnimationFrame(tick)
 }
 raf=requestAnimationFrame(tick)
}
function choices(){
 const m=left==='timing'
 $('seed').replaceChildren(...(m?manual:list).map(n=>new Option(n,n)))
 $('seed').value=seed
 $('timing').hidden=!m
 $('mode0').value=left;$('mode1').value=right;$('mode1').disabled=m
 $('release').value=manualTime
 put('when',(manualTime/100).toFixed(2)+' s')
 for(const b of all('[data-case]'))pressed(b,({
  delay:seed===12001&&left==='aim',space:seed===12006&&left==='fixed',wait:seed===12000&&left==='wait',wide:seed===13016&&left==='wait',manual:m
 })[b.dataset.case]&&right==='learn')
}
function report(seed,mode){
 return reports.get(seed+':'+mode)
}
const scatter=$('scatter')
let plotted=[],chosenPoint=0,chartBox
function plot(wide){
 plotted=list.filter(n=>(n>=13000)===wide).map(n=>report(n,'learn')).sort((a,b)=>a.delay-b.delay)
 chosenPoint=plotted.findIndex(p=>p.s===seed)
 if(chosenPoint<0)chosenPoint=plotted.findIndex(p=>p.s===(wide?13016:12001))
 drawChart()
}
function drawChart(){
 if(!plotted.length)return
 const w=scatter.clientWidth,h=scatter.clientHeight,scale=Math.min(2,devicePixelRatio)
 const c=scatter.getContext('2d')
 scatter.width=w*scale;scatter.height=h*scale
 c.scale(scale,scale)
 const xmax=plotted[0].s>=13000?.8:.45
 const x0=54,x1=w-18
 const x=d=>x0+d*(x1-x0)/xmax, y=t=>h-30-(t-3.1)*(h-50)/.9
 chartBox={x0,x1,xmax}
 c.font='12px Consolas,monospace'
 c.textBaseline='middle'
 const line=(x0,y0,x1,y1,col,dashed=false)=>{
  c.strokeStyle=col;c.setLineDash(dashed?[5,5]:[]);c.lineWidth=1.2
  c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke()
 }
 for(let i=0;i<5;i++){
  const d=xmax*i/4
  line(x(d),y(3.1),x(d),y(4),'#203341')
  c.fillStyle='#93aabb';c.textAlign=i===4?'right':'center'
  c.fillText(Math.round(d*1000)+' ms',x(d),h-12)
 }
 c.textAlign='right'
 for(let [t,col] of [[4,'#90a6b5'],[3.72,'#b7c4de'],[3.5,'#90a6b5'],[3.27,'#ffc480'],[3.1,'#90a6b5']]){
  const fixed=t===3.72||t===3.27
  line(x0,y(t),x1,y(t),fixed?col:'#223847',fixed)
  c.fillStyle=col;c.fillText(t.toFixed(2)+' s',x0-7,y(t))
 }
 for(let p of plotted){
  c.beginPath();c.arc(x(p.delay),y(p.t),w<500?2.8:3.5,0,2*Math.PI)
  c.fillStyle='#6ff0d09f';c.fill()
 }
 const sel=plotted[chosenPoint]
 line(x(sel.delay),y(3.1),x(sel.delay),y(4),'#e4fff87f')
 c.beginPath();c.arc(x(sel.delay),y(sel.t),6,0,2*Math.PI)
 c.fillStyle='#071820';c.strokeStyle='#98ffdd';c.lineWidth=2.7;c.fill();c.stroke()
 const desc='第 '+sel.s+' 局　延迟 '+Math.round(sel.delay*1000)+' ms　放行 '+sel.t.toFixed(2)+' s'
 put('hover',desc)
 scatter.setAttribute('aria-valuemin','1');scatter.setAttribute('aria-valuemax',plotted.length)
 scatter.setAttribute('aria-valuenow',chosenPoint+1);scatter.setAttribute('aria-valuetext',desc)
}
function pointAt(e){
 if(!chartBox)return
 const d=(e.clientX-scatter.getBoundingClientRect().left-chartBox.x0)*chartBox.xmax/(chartBox.x1-chartBox.x0)
 let j=0
 plotted.forEach((v,i)=>{if(Math.abs(v.delay-d)<Math.abs(plotted[j].delay-d))j=i})
 if(chosenPoint!==j){chosenPoint=j;drawChart()}
}
scatter.onpointerdown=e=>{scatter.setPointerCapture(e.pointerId);pointAt(e)}
scatter.onpointermove=e=>{if(scatter.hasPointerCapture(e.pointerId))pointAt(e)}
scatter.onkeydown=e=>{
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  e.preventDefault()
  chosenPoint=wrapIndex(chosenPoint+(e.key==='ArrowLeft'?-1:1),plotted.length-1);drawChart()
 }
}
new ResizeObserver(drawChart).observe(scatter)
$('compare').onclick=()=>{
 const p=plotted[chosenPoint]
 const reference=report(p.s,'wait').ok?'aim':'wait'
 change(p.s,reference,'learn',wrapIndex(p.t/.04)-1)
 selectView('full');$('cases').scrollIntoView()
}

function showResults(wide){
 plot(wide);lastGroup=wide
 pressed($('test'),!wide);pressed($('wide'),wide)
 put('range',wide?'模拟范围　横向 ±44.2 mm · 纵向 ±53.8 mm · 延迟 0–722 ms':'模拟范围　横向 ±34 mm · 纵向 ±42 mm · 延迟 0–420 ms')
 $('table').innerHTML='<div class="cols">控制方式<div></div><span>成功</span><span>平均放行</span></div>'
 for(const [k,label] of Object.entries(labels)){
  const arr=list.filter(n=>(n>=13000)===wide).map(n=>report(n,k))
  const success=arr.reduce((s,v)=>s+v.ok,0),release=arr.reduce((s,v)=>s+v.t,0)/arr.length
  const b=document.createElement('button')
  b.innerHTML=label+' ↗<span><i style="width:'+success+'%"></i></span><b>'+success+'/100</b><b>'+release.toFixed(3)+' s</b>'
  b.onclick=()=>{
   const ref=k==='learn'?'wait':k
   const trial=arr.find(x=>report(x.s,ref).ok===0)?.s??arr[0].s
   change(trial,ref,'learn',wide?97:88);$('cases').scrollIntoView()
  }
  $('table').append(b)
 }
 put('reading',wide?'扩大交接偏移和接收延迟后，保守等待有 1 局掉落。第 13016 局，接收臂迟到约 722 毫秒。学习策略等到 3.94 秒才让送出臂张开。':'常规扰动下，保守等待与接触放行都接稳了 100 局。接触放行平均早发出 278 毫秒的张开指令。这里观察到的优势是减少固定等待。')
}
const label=k=>labels[k]||'自己定时'
let lastGroup
async function change(n,a,b,i,tryNow=false){
 pause();const key=++pass
 if(!valid(n))return
 seed=n;left=a;right=b;step=i
 if(a==='timing'){if(!manual.includes(seed))seed=12001;right='learn'}
 const manualIdx=manual.indexOf(seed)*31+(manualTime-300)/4
 choices();loading=true;$('play').disabled=true
 if(lastGroup!==(seed>=13000))showResults(seed>=13000);else plot(lastGroup)
 const r=report(seed,'learn')
 put('setting','偏移 X '+(1000*r.x).toFixed(1)+' mm · Y '+(1000*r.y).toFixed(1)+' mm · 接收臂延迟 '+Math.round(r.delay*1000)+' ms')
 put('copy','复制对照链接')
 for(const j of [0,1]){put('status'+j,'加载中');$('status'+j).className=''}
 try{
  const data=await Promise.all([left,right].map(async k=>{
   const x=k==='timing'?extras[manualIdx]:report(seed,k)
   return {r:await path(k,k==='timing'?manualIdx:seed),x}
  }))
  if(key!==pass)return
  both=data
  for(let j=0;j<2;j++){
   const x=both[j].x
   put('status'+j,x.ok?'交接成功':'交接失败')
   $('status'+j).className=x.ok?'done':''
   put('release'+j,'放行 '+x.t.toFixed(2)+' s')
  }
  const first=both[0].x,second=both[1].x
  let sentence
  if(left==='timing'){
   const idx=manual.indexOf(seed)*31
   const subset=extras.slice(idx,idx+31),earliest=subset.find(x=>x.ok)
   const diff=Math.round((first.t-earliest.t)*1000)
   sentence=(first.ok?'接稳了。':'这一次没接稳。')+'在本局试过的 31 个时刻中，最早成功的是 '+earliest.t.toFixed(2)+' 秒。你选的时刻'+(diff===0?'与它相同。':(diff>0?'晚 ':'早 ')+Math.abs(diff)+' 毫秒。')+'过早张开可能让棒掉下去，继续等待则增加了交接时间。'
  }else if(seed===12001&&left==='aim'&&right==='learn'){
   sentence='接收臂迟到 360 毫秒。左图按计划在 3.27 秒开始张开，此时接收臂还没夹住棒。右图等到四片指垫都持续受力，3.58 秒才放行。拖动模型或切换「跟随棒」看清接触。'
  }else if(seed===12006&&left==='fixed'&&right==='learn'){
   sentence='这次交接点沿 Y 轴偏了约 33 毫米。固定点组仍去原位，接收臂没能对准。把右图换成「学习对准」，两边都在 3.27 秒放行，就可以单独检查位置修正的作用。'
  }else if(first.t!==second.t){
   const d=Math.round((first.t-second.t)*1000)
   sentence='两组都从同一起点出发。'+(d>0?'右':'左')+'图先发出放行指令，相差 '+Math.abs(d)+' 毫秒。'+(first.ok&&second.ok?'两组均成功，但等待成本不同。':'比较放行前后的双侧夹持力与棒心高度，找出动作分歧。')
  }else sentence='两组都在 '+first.t.toFixed(2)+' 秒发出放行指令。可切到俯视观察对准情况，也可以比较「保守等待」与「接触放行」。'
  put('explain',sentence)
  loading=false;$('play').disabled=false;view()
  if(tryNow)play(64)
 }catch(e){
  if(key!==pass)return
  put('explain','回放载入失败。请重新选择回合，或在下方查看实验结果与原始记录。')
  for(let j=0;j<2;j++)put('status'+j,'回放不可用')
 }
}
function selectView(v){
 for(const s of stages)s.view(v)
 for(const b of all('[data-view]'))pressed(b,b.dataset.view===v)
}
async function full(){
 for(let i of [0,1]){
  const panel=document.createElement('section')
  panel.className='panel'
  panel.innerHTML='<div class="wrap panelhead"><select id="mode'+i+'" aria-label="'+(i?'右':'左')+'图控制方法"></select><span id="status'+i+'">读取中</span></div><div class="face"><canvas class="stage" aria-label="双臂三维回放，拖动旋转"></canvas></div><div class="caption"><span>左臂 <b id="left'+i+'"></b></span><span>右臂 <b id="right'+i+'"></b></span></div><canvas width="880" height="96" class="signal" id="curve'+i+'" aria-label="两侧夹持力，点按定位"></canvas><div class="wrap phase"><span id="phase'+i+'"></span><span id="release'+i+'"></span></div>'
  $('views').append(panel)
  for(let [k,l] of Object.entries(labels))$('mode'+i).add(new Option(l,k))
  if(i===0)$('mode0').add(new Option('自己定时','timing'))
  $('mode'+i).onchange=()=>{
    let a=$('mode0').value,b=$('mode1').value
    if(a===b){if(i)b===left&&(a=right);else a===right&&(b=left==='timing'?'wait':left)}
    if(a===b)b=a==='learn'?'wait':'learn'
    change(seed,a,b,step)
  }
  $('curve'+i).onclick=e=>at(e.offsetX/e.currentTarget.clientWidth*135)
 }
 const [views,cases,manualRows]=await Promise.all([Promise.all(all('#views canvas.stage').map(createStage)),table('results.csv'),table('timing.csv')])
 stages=views
 if(views.some(v=>v.fallback))for(const b of all('[data-view]'))b.disabled=true
 for(const x of cases)reports.set(x.s+':'+x.k,x)
 extras.push(...manualRows)
 list=[...new Set(cases.map(r=>r.s))]
 const n=Number(query.get('seed'))
 const chosen=valid(n)?n:12001
 const a=[...Object.keys(labels),'timing'].includes(query.get('left'))?query.get('left'):'aim'
 const b=Object.hasOwn(labels,query.get('right'))&&query.get('right')!==a?query.get('right'):a==='learn'?'wait':'learn'
 if(query.has('tick'))manualTime=300+4*wrapIndex((Number(query.get('tick'))||28)/4-75,30)
 let frame=query.has('frame')?wrapIndex(+query.get('frame')||0):88
 const preset={delay:[12001,'aim','learn',88],space:[12006,'fixed','learn',78],wait:[12000,'wait','learn',90],wide:[13016,'wait','learn',98],manual:[12001,'timing','learn',87]}
 for(const b of all('[data-case]'))b.onclick=()=>{
   if(b.dataset.case==='manual')manualTime=328
   change(...preset[b.dataset.case])
   selectView('full')
   focus('both')
 }
 function focus(n){
   $('views').dataset.focus=n
   for(const b of all('[data-focus]'))pressed(b,n===b.dataset.focus)
 }
 for(const b of all('[data-focus]'))b.onclick=()=>focus(b.dataset.focus)
 for(const b of all('[data-view]'))b.onclick=()=>selectView(b.dataset.view)
 $('seed').onchange=()=>change(+$('seed').value,left,right,step)
 $('play').onclick=()=>raf?pause():play(step===135?0:step)
 $('time').oninput=()=>at(+$('time').value)
 $('start').onclick=()=>play(0);$('end').onclick=()=>at(135)
 $('approach').onclick=()=>at(63)
 $('handover').onclick=()=>at((Math.max(...both.map(x=>x.x.t))/.04)-1)
 $('test').onclick=()=>showResults(false);$('wide').onclick=()=>showResults(true)
 $('release').oninput=()=>{manualTime=+$('release').value;change(seed,left,right,Math.min(135,Math.floor(manualTime/4)+4))}
 $('try').onclick=()=>play(63)
 $('copy').onclick=async()=>{
  const u=new URL('.',location.href)
  u.search=new URLSearchParams({seed,left,right,frame:step,tick:manualTime})
  history.replaceState(null,'',u.href)
  try{await navigator.clipboard.writeText(u.href);put('copy','已复制')}catch{put('copy','请复制地址栏链接')}
 }
 selectView('full')
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 await change(chosen,a,b,frame)
 if(location.hash==='#results')$('results').scrollIntoView()
}
const embed=query.has('embed')
;(embed?preview():full()).finally(()=>window.labReady?.()).catch(e=>{
 if(embed)$('preview').innerHTML='<img src="cover.webp" style="width:100%;height:100%;object-fit:contain" alt="双机械臂交接">'
 else put('setting','加载失败，请刷新页面或查看下方的实验数据。')
 console.error(e)
})
