import {first,last,dt,sequence,clamp,run,pass,reset,step,load,friction} from './rig.mjs'
import {Camera} from '../weave/camera.mjs'
const $=id=>document.getElementById(id),all=s=>Array.from(document.querySelectorAll(s)),txt=(id,t)=>{if($(id).textContent!==String(t))$(id).textContent=t}
const args=new URLSearchParams(location.search),embed=args.get('embed')==='1'
const make=mode=>({m:.30,mu:.55,fixed:mode==='fixed',assist:mode==='assist',balance:mode==='equal'})
let options=make(args.get('mode')),rows,tape=[],record=[],frames=[],index=0,angle=.06,playing=false,lastTime=0,drift=0,dirty=true
let draw,started=false,pending,mode='demo',capture=false,moving=false,command={},sim,seen=0
let gl=$('machine'),rgb=$('rgb'),web=$('web'),graph=$('plot'),pad=$('pad')
const mm=x=>Math.round(x*1000),fix=x=>x.toFixed(2),timeAt=i=>fix(i*dt)+' s'
const pressed=(el,flag)=>el.setAttribute('aria-pressed',String(flag))
const ui=()=>document.querySelector('.bench').scrollIntoView({block:window.innerWidth<=620&&mode!=='demo'?'start':'nearest'})
const initial='目标是把负载提升 130 mm，在高处停稳 0.4 秒。虚拟筒的运动由仿真计算。'
const defaultTip='从三维关节读取指距和掌心行程，映射为夹紧与上提。'
const readyTip='手放在画面下半部，捏合拇指与食指，再慢慢上抬。只伸出一只手。'
let camera=new Camera(web,m=>txt('tip',camera.model?readyTip:m),m=>{if(mode==='camera'){enter('manual');txt('tip',m+'，已切换触控板。先向右收紧，再向上拖。')}})
function adjust(){
 $('fixed').hidden=!options.fixed
 for(let [id,vals,x] of [['mass',load,options.m],['surface',friction,options.mu]])all('#'+id+' button').forEach((b,i)=>pressed(b,vals[i]===x))
 for(let k of ['assist','balance'])$(k).checked=options[k]
}
function cost(){
 const el=$('compare')
 el.innerHTML='<div><span>控制方式</span><span>达标执行</span><span>平均夹力累计</span></div>'
 const outcomes=[]
 const active=options.fixed?2:options.assist?1:0
 for(const [i,name] of ['跟随手势','下滑时加力','始终夹紧'].entries()){
   let wins=0,eff=0
   const opt={balance:options.balance,assist:i===1,fixed:i===2}
   for(const mu of friction)for(const m of load){
    const s=run(record,{...opt,mu,m})
    for(const x of s.hands){wins+=+pass(x);eff+=x.effort/18}
   }
   outcomes.push({wins,eff})
   const btn=document.createElement('button')
   btn.innerHTML='<span>'+name+'</span><span>'+wins+' / 18</span><span>'+eff.toFixed(1)+' N·s</span>'
   pressed(btn,i===active)
   btn.onclick=()=>{Object.assign(options,opt);change();ui()}
   el.append(btn)
 }
 const [,a,b]=outcomes
 txt('trade',a.wins===b.wins&&b.eff>a.eff&&a.wins>0?'下滑时加力与始终夹紧都达标 '+a.wins+' 次。前者平均夹力累计低 '+((1-a.eff/b.eff)*100).toFixed(1)+'%。这衡量了施力负担，不等同于省电。':'夹力累计是实际夹力对时间的积分。未夹起或较早滑落也可能让它变小，需要结合达标次数理解。')
}
function matrix(){
 let a=0,b=0
 const grid=$('grid')
 grid.innerHTML='<span>μ　↓</span>'+load.map(m=>'<span>'+mm(m)+' g</span>').join('')
 for(const mu of friction){
   grid.insertAdjacentHTML('beforeend','<span>'+fix(mu)+'</span>')
   for(const m of load){
     const [x,y]=run(record,{...options,m,mu}).hands.map(pass)
     const button=document.createElement('button')
     a+=+x;b+=+y
     button.setAttribute('aria-label',mm(m)+' 克，摩擦系数 '+mu+'，两指'+(x?'达标':'未达标')+'，三指'+(y?'达标':'未达标'))
     button.innerHTML=[x,y].map(ok=>'<i class="'+(ok?'ok':'')+'"></i>').join('')
     pressed(button,m===options.m&&mu===options.mu)
     button.onclick=()=>{options.m=m;options.mu=mu;change();ui()}
     grid.append(button)
   }
 }
 txt('score','九种条件下，两指达标 '+a+' 次，三指达标 '+b+' 次。'+(options.balance?'把总夹力调成相同后，两条曲线重合。':'默认按每指分配夹力，三指能给出更大的总夹力。试着限制总夹力，再看两台是否还会分出高下。'))
}
let slipAt=-1
function analyse(){
 if(embed)return
 matrix();cost()
 slipAt=frames.findIndex(s=>s.hands.some(x=>x.slip>.003&&x.f>0))
 const lastFrame=frames.at(-1)
 const p=lastFrame.hands.map(x=>mm(x.max))
 const phrase=slipAt>=0?'第 '+fix(slipAt*dt)+' 秒首次检测到每秒超过 3 mm 的相对下滑。':'没有检测到每秒超过 3 mm 的接触下滑。'
 txt('explain',phrase+' 两指最高到 '+p[0]+' mm，三指最高到 '+p[1]+' mm。'+(options.fixed?'收紧量一过阈值，就使用允许的最大夹力。':options.assist?'启用反馈后，测得下滑才会增加夹力。':'反馈关闭，运动中指距稍微放宽，就可能让承载能力下降。'))
 txt('moment',slipAt<0?'查看最高点 ↑':'回看首次下滑 ↑')
 $('moment').disabled=$('csv').disabled=$('allCSV').disabled=false
}
function headline(){
 const [x,y]=frames.at(-1).hands,[a,b]=[pass(x),pass(y)]
 const phrase=(options.fixed?'始终夹紧　':'')+(a&&b?'两台都达标。':b?'只有三指达标。':a?'只有两指达标。':'两台都未达标。')
 let tip=options.balance?'总夹力相同时，两边表现相同。':a&&b?'试试换成更重的负载或更滑的表面。':!options.assist&&!options.fixed?'打开「滑动时自动加力」，用同一动作再试。':'夹力调节有延时和上限。试试增大摩擦，或减轻负载。'
 if(mode==='demo'&&!a&&b&&!options.assist&&!options.fixed&&x.drop)tip='两指升至 '+mm(x.max)+' mm 后落回。打开「滑动时自动加力」，重放这段动作。'
 if(mode==='demo'&&a&&b&&options.assist&&x.boost>.01)tip='两指检测到下滑，每指再加 '+fix(x.boost)+' N。试试更滑的表面。'
 if(mode!=='demo'&&(!a||!b)&&record.every(c=>c.grip<.34||c.height<.55))tip='从右下角向右上角慢慢拖，停在最高处。'
 return phrase+tip
}
function toggle(p){
 playing=p;dirty=true;lastTime=performance.now();drift=0
 if(!p)rgb.pause()
 txt('play',p?'Ⅱ 暂停':index>=frames.length-1?'▶ 重放':'▶ 继续')
}
function play(play=true,from=0){
 capture=false;index=from
 frames=run(record,options,true)
 $('time').max=frames.length-1;$('time').disabled=$('play').disabled=false
 if(!embed){$('fixed').hidden=!options.fixed;analyse();txt('summary',index===frames.length-1?headline():options.fixed?'始终夹紧模式。收紧量一旦超过阈值，就输出允许的最大夹力。':initial)}
 toggle(play)
 if(embed&&draw)render(performance.now())
}
function change(){
 adjust()
 if(!started)return
 if(capture){enter(mode);return}
 play()
}
function seek(i){
 if(capture||!frames.length)return
 index=clamp(Math.round(i),0,frames.length-1)
 toggle(false)
 txt('summary',index===frames.length-1?headline():'已暂停在 '+timeAt(index)+'。拖动时间轴，比较两个负载的高度与下滑时刻。')
}
const press=(el,fn)=>{
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);fn(e)}
 el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))fn(e)}
}
function xy(e){
 const r=e.currentTarget.getBoundingClientRect()
 return [clamp((e.clientX-r.left)/r.width),clamp(1-(e.clientY-r.top)/r.height)]
}
function enter(next){
 const keep=next==='camera'&&mode===next&&camera.model
 if(!keep)camera.close()
 mode=next
 document.body.classList.toggle('operating',mode!=='demo')
 for(let b of all('#modes button'))pressed(b,b.id===mode)
 web.hidden=mode!=='camera';rgb.hidden=mode!=='demo';pad.hidden=mode!=='manual';$('tag').hidden=mode==='manual'
 $('joints').hidden=mode==='manual'
 txt('tag',mode==='demo'?'HO-Cap　·　HAND 离线重建':'MediaPipe　·　仅本机')
 if(mode==='demo'){
  txt('tip',defaultTip);txt('inputtitle','右手动作')
  record=tape;play();return
 }
 txt('inputtitle',mode==='manual'?'二维触控板':'手势输入')
 if(mode==='manual')txt('tip','点右下角收紧，再沿右侧慢慢上拖。停稳后按「结束」，试试重放同一动作。')
 else if(!keep)queueMicrotask(()=>{if(mode==='camera')camera.start()})
 else txt('tip',readyTip)
 cameraMarks=[];capture=true;moving=false;seen=0;sim=reset();index=0;command={grip:0,height:0};record=[];frames=[]
 toggle(false)
 for(let id of ['time','moment','csv','allCSV'])$(id).disabled=true
 $('play').disabled=true
 txt('play','等待操作')
 txt('summary','先收紧再上提，在 130 mm 以上停留 0.4 秒。最长记录 12 秒，结束后可换条件重放。')
 $('time').max=2880;$('time').value=0
 txt('compare','');txt('trade','结束后可比较三种规则。');txt('grid','');txt('explain','');txt('score','结束操作后计算九组结果。')
}
function move(grip,height){
 if(!capture)return
 command={grip:clamp(grip),height:clamp(height)}
 if(!moving){
   moving=true;lastTime=performance.now();drift=0;txt('play','结束');$('play').disabled=false
 }
}
function end(){
 if(!record.length)return
 if(mode==='camera'){
  camera.close();web.hidden=true;pad.hidden=false;$('joints').hidden=true;$('tag').hidden=true;txt('inputtitle','手势指令回放')
 }
 txt('tip','记录已保留在本页，可改条件重放。按 ↺ 重新操作。')
 play(false,record.length-1)
}
let cameraMarks=[]
function sampleCamera(now){
 if(!capture||mode!=='camera'||!camera.model)return
 const anchor=[{x:.4,y:.4},{x:.6,y:.4}]
 camera.read(anchor,now)
 const p=camera.pts.find(Boolean)
 if(!p||now-camera.seen>300){
  cameraMarks=[];if(moving)txt('tip','手已离开画面。保持上一指令，请重新入镜。')
  if(now-camera.seen>2300&&moving)end()
  return
 }
 cameraMarks=p
 const gap=(a,b)=>Math.hypot(p[a][0]-p[b][0],p[a][1]-p[b][1])
 const g=clamp((1.08-gap(4,8)/Math.max(.02,gap(5,17)))/.8)
 const h=clamp((.63-p[9][1])/.32)
 if(!moving&&g<.48){txt('tip',readyTip);return}
 txt('tip','保持捏合并上提，停稳后按「结束」。手离开画面两秒会停止记录。')
 move(g,h)
}
function renderInput(c){
 const ctx=$('joints').getContext('2d')
 ctx.clearRect(0,0,640,480)
 if(mode==='manual'||(mode==='camera'&&!capture)){
  const dot=pad.querySelector('i').style
  dot.left=(5+90*c.grip)+'%';dot.top=(90-80*c.height)+'%'
  txt('frame',capture?'控制中':'回放')
  return
 }
 let pts=[]
 if(mode==='demo'){
  const f=c.frame
  txt('frame','F '+String(f).padStart(3,'0'))
  $('srcLink').href='../mirror/?frame='+f
  if(rgb.readyState>0&&Math.abs(rgb.currentTime-(f+.45)/30)>(playing&&!rgb.dataset.manual?.074:.015))rgb.currentTime=(f+.45)/30
  if(playing&&rgb.paused&&!rgb.error&&!rgb.dataset.manual)rgb.play().catch(e=>{if(e.name==='NotAllowedError')rgb.dataset.manual='1'})
  pts=rows[f].right.map(([x,y,z])=>[380.46676636*x/z+320.47305298,380.02731323*y/z+238.19136047])
 }else{
  pts=cameraMarks.map(([x,y])=>[x*640,y*480])
  txt('frame',pts.length?'已识别':'本机')
 }
 if(!pts.length)return
 ctx.lineJoin='round';ctx.lineCap='round'
 ctx.shadowColor='#00111b';ctx.shadowBlur=4
 for(let i=1;i<=17;i+=4){
  ctx.strokeStyle=i===1?'#ffcc82':'#87ffdc';ctx.lineWidth=4
  ctx.beginPath();ctx.moveTo(...pts[0])
  for(let j=i;j<i+4;j++)ctx.lineTo(...pts[j])
  ctx.stroke()
 }
 pts.forEach(([x,y],j)=>{ctx.fillStyle=(j%4===0?'#ffe796':'white');ctx.beginPath();ctx.arc(x,y,j%4===0?5:3,0,Math.PI*2);ctx.fill()})
}
function renderGraph(){
 const w=graph.clientWidth,h=graph.clientHeight
 if(!w||!h)return
 if(graph.width!==2*w||graph.height!==2*h){graph.width=2*w;graph.height=2*h}
 const ctx=graph.getContext('2d')
 ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,w,h)
 const x=i=>i*(w-1)/Math.max(1,capture?2880:frames.length-1),y=v=>h-24-v*(h-40)/Math.max(6,options.mu*20)
 ctx.font='11px monospace';ctx.fillStyle='#92adb6'
 for(let i=0;i<=4;i++){
  const t=Math.round((capture?2880:frames.length-1)*i/4)
  ctx.textAlign=i===0?'left':i===4?'right':'center';ctx.fillText(timeAt(t),x(t),h-5)
  ctx.fillRect(x(t),13,.25,h-37)
 }
 ctx.setLineDash([4,4]);ctx.strokeStyle='#ffc282';ctx.lineWidth=1.3
 ctx.beginPath();ctx.moveTo(0,y(options.m*9.81));ctx.lineTo(w,y(options.m*9.81));ctx.stroke()
 ctx.setLineDash([])
 for(let k=0;k<2;k++){
  ctx.strokeStyle=k?'#7cead1':'#94caff';ctx.lineWidth=k?1.8:2.6;ctx.beginPath()
  for(let i=0;i<frames.length;i+=2)ctx.lineTo(x(i),y(frames[i].hands[k].capacity))
  ctx.stroke()
 }
 ctx.fillStyle='#eefafa';ctx.fillRect(x(index),9,1.2,h-28)
}
let lastReport=-1e4,prevPaused
function render(now){
 const s=capture?sim:frames[index], c=capture?command:record[index]
 if(!s||!c)return
 draw(s,angle,playing||capture)
 for(const [k,x] of s.hands.entries()){
  const id=k?'b':'a'
  txt(id,mm(x.y));txt('f'+k,fix(x.capacity))
  const label=pass(x)?'达标':x.drop&&x.y===0?'落回':x.slip>.003?'下滑':x.y>=.130?'停稳中':x.y>.001?(x.v<-.002?'下降':'提升'):x.f>0?'夹紧':s.h>.05?'脱离':'就位'
  txt('s'+id,label);$('s'+id).classList.toggle('fail',['落回','下滑','脱离'].includes(label))
 }
 if(embed){
  const done=index===frames.length-1
  if(now-lastReport>59||prevPaused!==!playing||done||!playing||index===0){
   lastReport=now;prevPaused=!playing
   parent.postMessage({type:'body-result',frame:c.frame,two:mm(s.hands[0].y),three:mm(s.hands[1].y),done,paused:!playing},location.origin)
  }
  return
 }
 $('time').value=index;txt('clock',timeAt(index));txt('weight',fix(options.m*9.81))
 all('#meters i').forEach((bar,i)=>bar.style.width=(100*(i?c.height:c.grip))+'%')
 renderInput(c);renderGraph()
}
function advance(now){
 if(document.hidden){lastTime=now;return}
 sampleCamera(now)
 if(playing||capture&&moving){
  drift+=clamp((now-lastTime)/1000,0,.4)
  let jumps=Math.floor(drift/dt);drift-=jumps*dt
  if(playing){
   index=Math.min(frames.length-1,index+jumps)
   if(index===frames.length-1){toggle(false);txt('summary',headline())}
  }else{
   while(jumps-->0&&record.length<2880){
     step(sim,command,options);record.push({...command})
     frames.push({hands:sim.hands.map(x=>({capacity:x.capacity}))})
   }
   index=Math.max(0,record.length-1)
   if(record.length>=2880)end()
  }
  dirty=true
 }
 lastTime=now
 if(dirty||capture&&mode==='camera'){dirty=false;render(now)}
}
function loop(now){advance(now);requestAnimationFrame(loop)}
function receive(data){
 if(!started){pending=data;return}
 if(data.type==='body-stop'){toggle(false);return}
 options=make(data.mode)
 if(load.includes(data.m))options.m=data.m
 if(friction.includes(data.mu))options.mu=data.mu
 play()
}
if(embed)addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&['body-stop','body-test'].includes(e.data?.type))receive(e.data)})
function download(lines,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'}))
 a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),4000)
}
async function init(){
 for(const b of all('button,input'))b.disabled=true
 let drag=null
 gl.onpointerdown=e=>{gl.setPointerCapture(e.pointerId);drag=e.clientX}
 gl.onpointermove=e=>{if(!gl.hasPointerCapture(e.pointerId)||drag==null)return;angle+=(e.clientX-drag)*.012;drag=e.clientX;dirty=true}
 $('turn').onclick=()=>{angle+=.55;dirty=true}
 $('time').oninput=e=>seek(+e.target.value)
 $('play').onclick=()=>{if(capture)end();else if(index===frames.length-1){play()}else {toggle(!playing);if(playing)txt('summary',initial)}}
 $('restart').onclick=()=>enter(mode)
 $('fixed').onclick=()=>{options.fixed=false;change()}
 $('defaults').onclick=()=>{options=make();change()}
 for(const id of ['assist','balance'])$(id).onchange=()=>{options[id]=$(id).checked;if(id==='assist')options.fixed=false;change()}
 for(let [id,vals,key] of [['mass',load,'m'],['surface',friction,'mu']])all('#'+id+' button').forEach((b,i)=>b.onclick=()=>{options[key]=vals[i];change()})
 for(let b of all('#modes button'))b.onclick=()=>{enter(b.id);ui()}
 press(pad,e=>{if(!capture){enter(mode);if(mode==='camera')return}const [x,y]=xy(e);move((x-.05)/.90,(y-.10)/.8)})
 pad.onkeydown=e=>{
   if(!e.key.startsWith('Arrow')||!capture)return
   e.preventDefault()
   move(command.grip+.1*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),command.height+.075*((e.key==='ArrowUp')-(e.key==='ArrowDown')))
 }
 press(graph,e=>seek(xy(e)[0]*(frames.length-1)))
 $('moment').onclick=()=>{seek(slipAt<0?frames.findIndex(s=>s.hands[0].y>=frames.at(-1).hands[0].max):slipAt);ui()}
 $('csv').onclick=()=>{
  const head='source,frame,t_s,mass_kg,mu,always_max,assist,equal_force,grip,lift_command,guide_m,two_height_m,two_limit_N,two_vertical_N,two_boost_N,three_height_m,three_limit_N,three_vertical_N,three_boost_N'
  const body=frames.map((s,i)=>[mode,record[i].frame??'',i*dt,options.m,options.mu,+options.fixed,+options.assist,+options.balance,record[i].grip,record[i].height,s.h,...s.hands.flatMap(x=>[x.y,x.capacity,x.load,x.boost])].join(','))
  download([head,...body],'bodies-'+mode+'.csv')
 }
 $('allCSV').onclick=()=>{
  const lines=['source,steps,balanced,rule,mass_kg,mu,fingers,success,maximum_m,end_m,contact_normal_integral_Ns']
  for(const rule of ['gesture','assist','fixed'])for(const mu of friction)for(const m of load){
    const s=run(record,{...make(rule),m,mu,balance:options.balance})
    s.hands.forEach((x,k)=>lines.push([mode,record.length,+options.balance,rule,m,mu,k+2,+pass(x),x.max,x.y,x.effort].join(',')))
  }
  download(lines,'bodies-grid-'+mode+'.csv')
 }
 new ResizeObserver(()=>dirty=true).observe($('world'))
 rgb.onloadedmetadata=()=>dirty=true
 document.addEventListener('visibilitychange',()=>{lastTime=performance.now();if(document.hidden){rgb.pause();if(mode==='camera'&&capture)enter('manual')}else dirty=true})
 addEventListener('pagehide',()=>camera.close())
 let renderer=import('./machine.mjs').then(m=>m.plant(gl)).catch(()=>fallback())
 if(!embed){
  rgb.src='../data/hand/main.mp4'
  rgb.onerror=()=>{txt('tag','仅骨架 · 原视频暂不可用');rgb.hidden=true}
 }
 const data=await fetch('../hand-motion.json').then(r=>r.json())
 rows=data.rows;tape=sequence(rows);record=tape
 draw=await renderer
 for(const b of all('button,input'))b.disabled=false
 $('machine').addEventListener('webglcontextlost',()=>{draw=fallback();dirty=true},{once:true})
 adjust()
 let f=+args.get('frame'),staticView=args.has('frame')||matchMedia('(prefers-reduced-motion: reduce)').matches
 play(!staticView,staticView?(clamp(Math.round(f||138),first,last)-first)*8:0)
 started=true
 if(pending)receive(pending)
 window.bodyReady=true
 requestAnimationFrame(loop)
}
init().catch(e=>{txt('summary','实验暂未载入。请刷新后再试。');console.error(e)})
function fallback(){
 const isLost=gl.getContext('2d')===null
 if(isLost){
   const fresh=document.createElement('canvas')
   fresh.id='machine';gl.replaceWith(fresh);gl=fresh
 }
 txt('tech','SIM　/　二维侧视')
 $('turn').hidden=true
 gl.style.cursor='default'
 const ctx=gl.getContext('2d')
 function rect(x,y,w,h,c,r=0){ctx.fillStyle=c;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
 function band(x,y,w,h,stops){
   const g=ctx.createLinearGradient(x,y,x+w,y)
   stops.forEach((c,i)=>g.addColorStop(i/(stops.length-1),c))
   rect(x,y,w,h,g,3)
 }
 function line(x,y,X,Y,w,c){
  ctx.lineWidth=w;ctx.strokeStyle=c;ctx.lineCap='round'
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke()
 }
 return s=>{
  const w=gl.clientWidth,h=gl.clientHeight
  if(gl.width!==w*2||gl.height!==h*2){gl.width=w*2;gl.height=h*2}
  ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,w,h)
  const r=Math.min(w/383,h/370)
  const black='#07151d',silver='#e6f3f6',metal=['#617785','#edf4f5','#7497a5','#33414a']
  for(let i=0;i<2;i++){
   const color=i?'#7cead1':'#94caff',x=s.hands[i]
   const delta=31+Math.max(x.contact>0?0:-4,(1/3-s.g)*45),y=-mm(s.h)
   ctx.save();ctx.translate(w*(i?.75:.25),h*.808);ctx.scale(r,r)
   band(-74,42,148,16,['#102633','#466470','#0b1b25'])
   ctx.fillStyle='#122933';ctx.beginPath();ctx.ellipse(0,43,73,11,0,0,2*Math.PI)
   ctx.fill();ctx.lineWidth=1;ctx.strokeStyle=color;ctx.stroke()
   band(-15,-335,30,245+y,metal)
   band(-25,y-121,50,46,metal)
   rect(-25,y-111,50,6,black);rect(-24,y-105,48,3,color)
   rect(i?-42:-68,y-92,i?84:136,33,black,8)
   band(i?-42:-68,y-88,i?84:136,21,metal)
   rect(-20,y-81,40,6,black,3);rect(-16,y-79,32,2,color)
   const Y=-mm(x.y)
   band(-31,Y-38,62,76,['#b25409','#ffb957','#ffd788','#f48419','#a04203'])
   for(let t of [-1,1]){
    rect(-30,Y+t*29,60,2,'#ffe4b0',0)
    rect(-24,Y+t*36-2,48,4,black,1)
   }
   rect(-8,Y-15,16,30,'#fed993',3);rect(-5,Y-6,10,3,black);rect(-1.5,Y-9,3,10,black)
   for(let j=0;j<5;j++)rect(-5,Y+4+j*1.8,10,1,black)
   if(i)rect(-7,y-60,14,35,'#617785',4)
   for(let t of [-1,1]){
    const px=t*(delta+13),ax=i?t*31:px,bx=i?px+t*6:px
    line(ax,y-60,bx,y-33,20,silver);line(bx,y-33,px,y,18,'#bfced3')
    line(ax,y-60,bx,y-33,6,'#4c6978');line(ax,y-60,bx,y-33,2,color)
    if(i){rect(bx-9,y-42,18,18,black,9);rect(bx-5,y-38,10,10,silver,5)}
    rect(px-9,y-12,18,24,black,4);rect(px-4,y-4,8,8,silver,4)
    rect(t*delta+(t===1?0:-8),y-13,8,26,black);rect(px-t*8-1,y-12,2,24,color)
   }
   ctx.restore()
  }
 }
}
