import {mediaTime,nearest,clamp} from './core.mjs'
import {drawArm} from './control/arm.mjs'
import {portrait} from './portrait.mjs'
const $=s=>document.getElementById(s),all=s=>Array.from(document.querySelectorAll(s)),val=(s,t)=>$(s).textContent=t,F=(x,n=2)=>Number(x).toFixed(n)
const aqua='#6ff0d0',gold='#ffc480',cache={}
const get=url=>cache[url]??=fetch(url).then(r=>{if(!r.ok)throw Error(url);return r.json()}).catch(e=>{delete cache[url];throw e})
import {loadRecord as sample} from './records/io.mjs'
const cases={
 hoi:['力与触觉',3.663142,[0,3,1,2],'拉开柜门，受力如何变化？','对照柜门画面、深度和两侧指垫。拖动时间轴，观察力和力矩怎样同时变化。','深度为着色预览。光学触觉显示形变，补偿力仍可能含有惯性分量。'],
 hand:['手物空间',5.33334,[2,4,5,6],'双手如何交接白瓶？','同时看手指和瓶子的位置。两条曲线分别记录左右食指到瓶子参考原点的距离。','HO-Cap 物体参考位姿与 HAND 离线预测。到原点的距离不代表到表面的间隙。'],
 emg:['双腕肌电',7.2,[0,1],'整理衣物，哪只手更活跃？','两条曲线显示双腕表面肌电的均方根。可以在工作区继续对照腕部惯性信号。','EMG-1 公开样例。肌电描述肌肉活动，不能直接换算成抓握力。'],
 umi:['人类示范',8.1,[0,1],'折衣服时，两侧如何配合？','双夹具分别记录视频、位置、姿态和开度。对照两条曲线，看一侧固定时另一侧如何移动。','人手操纵夹具的示范。与机器人执行记录分开采集。'],
 robot:['机器人执行',6.5,[0,1,2,3],'发出的指令，夹爪做到了吗？','从四个视角看双臂摆放烛台。对照左夹指位置和目标，观察执行与命令之间的差异。','FineART 公开真机示范，保留源数据的状态与动作标度。'],
 sim:['双臂仿真',4.7,[0],'交接方块时，右爪何时打开？','在仿真中同时查看右夹爪状态与动作命令，寻找交接前后的变化。','ALOHA Sim 仿真记录，与真机数据分别展示。'],
 bare:['徒手对照',1.74,[0,1],'同一扇柜门，换成徒手呢？','从两个视角看手腕移动和指尖间距变化。与工具关门对照，可以比较操作方式。','独立的一次徒手关门，未与工具操作逐帧配对。']
}
const film=$('film'),dialog=$('cinema')
for(const b of all('[data-time]'))b.onclick=e=>{
 e.preventDefault();stop()
 if(!dialog.open){notify('lab-suspend');dialog.showModal()}
 film.currentTime=+b.dataset.time
 film.play().catch(()=>{})
}
$('close').onclick=()=>dialog.close()
dialog.onclose=()=>{film.pause();notify('lab-resume')}
dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}}
function hero(d,m){
 const draw=portrait(d.rows[160],m),can=$('model'),ctx=can.getContext('2d')
 let yaw=-.76,tilt=.16,p=null,r=0
 function paint(){
  if(r)return
  r=requestAnimationFrame(()=>{
   r=0;can.width=Math.min(1360,Math.round(can.clientWidth*Math.min(devicePixelRatio,1.65)));can.height=can.width*928/1360
   draw(ctx,can.width,can.height,yaw,tilt,-.14,.91)
   can.previousElementSibling.style.visibility='hidden'
  })
 }
 $('reset').onclick=()=>{yaw=-.76;tilt=.16;can.previousElementSibling.style.visibility='visible';if(r)cancelAnimationFrame(r);r=0;ctx.clearRect(0,0,can.width,can.height)}
 can.onpointerdown=e=>{can.setPointerCapture(e.pointerId);p=[e.clientX,e.clientY,yaw,tilt]}
 can.onpointermove=e=>{if(p){yaw=p[2]+(e.clientX-p[0])*.01;tilt=clamp(p[3]-(e.clientY-p[1])*.009,-1.4,1.4);paint()}}
 can.onpointerup=can.onpointercancel=()=>{p=null}
 can.onkeydown=e=>{if(e.key==='Enter')$('reset').click();else if(e.key.startsWith('Arrow')){e.preventDefault();yaw+=e.key==='ArrowLeft'?-.24:e.key==='ArrowRight'?.24:0;tilt=clamp(tilt+(e.key==='ArrowDown'?-.18:e.key==='ArrowUp'?.18:0),-1.4,1.4);paint()}}
}
sample('hand').then(d=>get('data/hand/bottle.json').then(m=>hero(d,m))).catch(()=>{$('reset').textContent='F160'})
function graph(canvas,labels,max,min,lines,mark,points=[]){
 const w=Math.max(canvas.clientWidth,1),h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2)
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h)
 const x0=labels?33:1,x1=w-4,y0=labels?12:4,y1=h-(labels?10:4),yy=v=>y1-(v-min)*(y1-y0)/(max-min||1),xx=t=>x0+t*(x1-x0)
 c.font='11px monospace';c.textBaseline='middle'
 for(let i=0;i<3;i++){
  let y=y0+(y1-y0)*i/2
  c.fillStyle='#25353f';c.fillRect(x0,y,x1-x0,1)
  if(labels){c.fillStyle='#91a4b0';c.fillText(String(max-i*(max-min)/2),0,y)}
 }
 for(let [arr,col,weight] of lines){
  c.beginPath();c.strokeStyle=col;c.lineWidth=weight||1.5;c.lineJoin='round';let move=true
  for(let j=0;j<arr.length;j++){
   let v=arr[j]
   if(!Number.isFinite(v)){move=true;continue}
   c[move?'moveTo':'lineTo'](xx(j/(arr.length-1)),yy(v));move=false
  }
  c.stroke()
 }
 if(mark!=null){
  const x=xx(mark)
  c.fillStyle='#e2f8ffad';c.fillRect(x,2,1,h-4)
  for(let [arr,col] of lines){let v=arr[Math.round(mark*(arr.length-1))];if(Number.isFinite(v))points.push([mark,v,col])}
 }
 for(let [t,y,col] of points){c.fillStyle=col;c.beginPath();c.arc(xx(t),yy(y),3.5,0,Math.PI*2);c.fill();c.lineWidth=1;c.strokeStyle='#0c181d';c.stroke()}
}
function pick(canvas,l,fn){
 function pos(e){const r=canvas.getBoundingClientRect();fn(clamp((e.clientX-r.left-l)/(r.width-l-4),0,1))}
 canvas.style.touchAction='pan-y'
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pos(e)}
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))pos(e)}
}
const tab=$('tabs'),slider=$('scrub'),play=$('play'),speed=$('speed'),angle=$('angle')
const spec={
 hoi:['工具开门','力 · 触觉','person'],
 hand:['交接白瓶','手物 3D','person'],
 emg:['整理衣物','肌电 · 惯性','person'],
 umi:['夹具折衣','双侧位姿','person'],
 bare:['徒手关门','指间距','person'],
 battery:['安装电池','精细装配','arm',4.26,'电池靠近插槽时，夹爪张开了吗？'],
 tape:['胶带封盒','工具使用','arm',6.68,'取下胶带，哪只夹爪先松开？'],
 towel:['撕厨房纸','柔性物体','arm',4.96,'撕纸时，两只夹爪如何分工？'],
 fork:['餐叉摆盘','拾取放置','arm',5.66,'餐叉什么时候离开桌面？'],
 cabinet:['双臂提锅','双臂协作','arm',4.48,'两只夹爪同步合拢了吗？'],
 robot:['摆放烛台','四机真机','arm'],
 sim:['交接方块','仿真','sim'],
 mine:['我的搬运','本页生成','mine']
}
const phaseNames={approach:'靠近',grasp:'夹取',lift:'抬起',move:'搬运',place:'放置',done:'完成'}
const newer=id=>spec[id][3]!=null
const base=id=>(newer(id)?'atlasx/':'data/')+id+'/'
const btn=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b}
let active,request=0,playing=false,raf=0,personal=null,pointing=0
function pressed(kind,which){all((kind==='id'?'#tabs ':kind==='n'?'#experiment ':'')+'[data-'+kind+']').forEach(b=>b.setAttribute('aria-pressed',b.dataset[kind]===String(which)))}
const modes={
 hoi:'RGB-D　/　六维力与力矩　/　双侧光学触觉',hand:'四路 RGB　/　双手关节　/　瓶体位姿',emg:'视频　/　双腕肌电　/　六轴惯性信号',
 umi:'双路操作画面　/　夹具位姿与开度',robot:'四机画面　/　双臂状态与指令',sim:'仿真画面　/　动作与状态',bare:'双视角　/　手腕与指尖运动'
}
let lastArm='robot'
function cards(){
 for(const [i,id] of ['hand','hoi','emg','umi','bare','robot','sim'].entries()){
  const b=btn('',()=>choose(id==='robot'?lastArm:id));b.dataset.id=id
  b.innerHTML='<small>0'+(i+1)+'</small>'+cases[id][0]+(id==='robot'?'<sup>6</sup>':'')
  const cover=new Image();cover.src=id==='hand'?'f160.webp':'data/'+id+'/cover.jpg';cover.alt='';cover.loading='lazy'
  const label=document.createElement('span');label.append(...b.childNodes);b.append(cover,label)
  tab.append(b)
 }
 for(const id of ['robot','battery','tape','towel','fork','cabinet']){
  const b=btn(spec[id][0],()=>choose(id));b.dataset.arm=id;$('arms').append(b)
 }
}
function markSelected(id){
 const arm=spec[id][2]==='arm'
 pressed('id',arm?'robot':id)
 if(arm){pressed('arm',id);lastArm=id;requestAnimationFrame(paintStrips)}
 $('arms').hidden=$('gaps').hidden=!arm
 document.querySelector('#records .download').hidden=id!=='hoi'
 val('modality',modes[id]||'真机视频　/　双臂状态与指令')
}
function overlay(d,v,el){
 const can=document.createElement('canvas'),g=can.getContext('2d')
 can.width=640;can.height=480;can.className='project';el.append(can)
 const K=d.geometry.views.right.K
 function draw(time){
  g.clearRect(0,0,640,480)
  const r=d.rows[clamp(Math.floor(time*30+.0001),0,359)]
  for(const [side,color] of [['left','#86baff'],['right','#76ffe1']]){
   if(!r[side])continue
   const xy=r[side].map(([x,y,z])=>[K[0][0]*x/z+K[0][2],K[1][1]*y/z+K[1][2]])
   g.lineCap='round';g.lineJoin='round';g.beginPath()
   for(const root of [1,5,9,13,17]){
    g.moveTo(...xy[0]);for(let j=root;j<root+4;j++)g.lineTo(...xy[j])
   }
   g.moveTo(...xy[5]);for(const j of [9,13,17])g.lineTo(...xy[j])
   g.strokeStyle='#011723b0';g.lineWidth=6;g.stroke();g.strokeStyle=color;g.lineWidth=3;g.stroke()
   g.fillStyle='#fff';for(const [x,y] of xy){g.beginPath();g.arc(x,y,2.8,0,7);g.fill()}
  }
 }
 if(v.requestVideoFrameCallback){
  const tick=(_,m)=>{if(!el.isConnected)return;draw(m.mediaTime);v.requestVideoFrameCallback(tick)}
  v.requestVideoFrameCallback(tick)
 }else v.ontimeupdate=()=>draw(v.currentTime)
 v.onseeked=()=>draw(v.currentTime)
}

for(let b of all('[data-look]'))b.onclick=()=>choose(b.dataset.look,true)
function stop(){
 if(active)active.precise=false;playing=false;cancelAnimationFrame(raf)
 active?.vs.forEach(v=>v.pause())
 play.textContent='▶';play.setAttribute('aria-label','播放样本')
}
function show(time,seek=false){
 if(!active)return
 let {d,vs,views,plots}=active
 const t=clamp(time,0,d.duration),row=nearest(d,t)
 active.t=t;onRow(d,row);slider.value=t;val('now',F(t,3)+' s')
 if(seek)vs.forEach((v,i)=>{
  let tm=mediaTime(d,views[i],Math.min(t,d.duration-.001))+.00015
  if(v.readyState>=1)v.currentTime=Math.min(v.duration-.002,tm)
 })
 if(d.id==='mine'){
   const i=d.rows.indexOf(row),arr=d.commands,canvas=$('echo'),ctx=canvas.getContext('2d')
   drawArm(ctx,canvas.width,canvas.height,arr[i],arr.slice(Math.max(0,i-90),i+1),.28,.32)
   val('phase','虚拟轨迹　/　'+phaseNames[row.phase])
 }
 for(let {values,channel,canvas,out,color,min,max} of plots){
  let value=row[channel.key];out.textContent=Number.isFinite(value)?F(value,channel.unit==='mm'||channel.unit==='N'?2:3)+' '+channel.unit:'缺失'
  graph(canvas,false,max,min,[[values,color]],t/d.duration)
 }
 for(let b of $('marks').children)b.setAttribute('aria-pressed',t>=+b.dataset.from&&t<+b.dataset.until)
}
function go(t){if(active){active.stopAt=null;stop();show(t,true)}}
function loop(){
 if(!playing||!active)return
 if(active.precise){
  const t=(performance.now()-pointing)*speed.value/1000
  if(t>=active.stopAt){go(active.stopAt);return}
  show(t,true);raf=requestAnimationFrame(loop);return
 }
 const {d,vs,views}=active,t=d.id==='mine'?(performance.now()-pointing)*speed.value/1000:vs[0].currentTime
 if(vs.length && (vs[0].readyState<2||vs[0].seeking)){raf=requestAnimationFrame(loop);return}
 if(active.stopAt!=null&&t>=active.stopAt){const dest=active.stopAt;active.stopAt=null;stop();show(dest,true);return}
 if(vs[0]?.ended||t>=d.duration){const end=active.stopAt??d.duration;active.stopAt=null;stop();show(end,true);return}
 vs.slice(1).forEach((v,i)=>{if(v.readyState>=2&&Math.abs(v.currentTime-mediaTime(d,views[i+1],t))>.09&&!v.seeking)v.currentTime=mediaTime(d,views[i+1],t)})
 if(Math.abs(t-active.t)>.018)show(t)
 raf=requestAnimationFrame(loop)
}
play.onclick=()=>{
 if(!active)return
 if(playing){go(active.t);return}
 let a=active;if(a.stopAt==null&&a.t>=a.d.duration-.025)show(0,true)
 playing=true;play.textContent='Ⅱ';play.setAttribute('aria-label','暂停样本')
 pointing=performance.now()-a.t*1000/speed.value
 if(a.stopAt!=null&&a.stopAt-a.t<.16){a.precise=true;loop();return}
 Promise.all(a.vs.map(v=>v.play())).catch(err=>{if(a===active&&playing&&err.name!=='AbortError'){stop();val('limit','视频未能播放，请重试。')}})
 loop()
}
speed.onchange=()=>{if(!active)return;pointing=performance.now()-active.t*1000/speed.value;active.vs.forEach(v=>v.playbackRate=+speed.value)}
slider.oninput=()=>go(slider.valueAsNumber)
function setVideos(){
 stop()
 let a=active,{d}=a,media=$('media')
 a.vs.forEach(v=>{v.onerror=null;v.onloadedmetadata=null;v.removeAttribute('src');v.load()})
 media.replaceChildren()
 if(d.id==='mine'){
  media.className='media one'
  media.innerHTML='<div class="view"><canvas id="echo" width="896" height="580"></canvas><span id="phase"></span></div>'
  show(a.t);return
 }
 const views=angle.value==='all'?a.defaultViews:[Number(angle.value)]
 a.views=views
 media.className='media '+({1:'one',2:'two',4:'four'})[views.length]
 a.vs=views.map((i,j)=>{
  let el=document.createElement('div'),v=document.createElement('video'),txt=document.createElement('span')
  el.className='view';txt.textContent=d.views[i].label
  v.muted=true;v.playsInline=true;v.preload='auto';v.setAttribute('aria-label',txt.textContent)
  v.onloadedmetadata=()=>{if(a===active){v.defaultPlaybackRate=+speed.value;v.playbackRate=+speed.value;v.currentTime=mediaTime(d,i,Math.min(active.t,d.duration-.001))+.00015}}
  v.onerror=()=>{el.classList.remove('pending');if(a===active){stop();val('limit','视频加载失败，点击样本重试。')}}
  el.classList.add('pending')
  v.onloadeddata=()=>el.classList.remove('pending')
  v.defaultPlaybackRate=+speed.value;v.src=base(d.id)+d.views[i].file
  el.append(v);if(d.current&&i===2)overlay(d,v,el);el.append(txt);media.append(el);return v
 })
 show(a.t,true)
}
angle.onchange=()=>{if(active)setVideos()}
function makePlots(){
 const {d,index}=active,holder=$('plots')
 holder.replaceChildren()
 active.plots=index.map((ix,j)=>{
  let channel=d.channels[ix],el=document.createElement('div'),title=document.createElement('div'),out=document.createElement('output'),canvas=document.createElement('canvas'),sel=document.createElement('select')
  el.className='plot';title.className='pair';sel.setAttribute('aria-label','信号 '+(j+1))
  d.channels.forEach((c,k)=>sel.add(new Option(c.label,k)));sel.value=ix
  sel.onchange=()=>{const k=sel.selectedIndex;if(index[1-j]===k)index[1-j]=index[j];index[j]=k;makePlots();show(active.t)}
  title.append(sel,out)
  el.append(title,canvas);holder.append(el);canvas.setAttribute('aria-label',channel.label+'，点击定位')
  const values=Array.from({length:Math.min(1200,Math.max(100,d.rows.length))},(_,k)=>nearest(d,k*d.duration/(Math.min(1200,Math.max(100,d.rows.length))-1))[channel.key])
  const valid=d.rows.map(r=>r[channel.key]).filter(Number.isFinite),color=j?gold:aqua;out.style.color=color
  pick(canvas,1,k=>go(k*d.duration))
  return {channel,values,out,canvas,color,min:Math.min(...valid,0),max:Math.max(...valid,0)}
 })
 const [l,r]=active.plots
 if(l.channel.unit===r.channel.unit){
  l.min=r.min=Math.min(l.min,r.min)
  l.max=r.max=Math.max(l.max,r.max)
 }
}
function markers(d){
 let list=$('marks');list.replaceChildren()
 function mark(label,t,end=t+.045){
  let b=btn(label,()=>go(t));b.dataset.from=t;b.dataset.until=end;list.append(b)
 }
 for(const e of d.events||[])if(d.events.length>1)mark(e.label+' · '+F(e.start,1)+'s',e.start,e.end)
 const key={hoi:'fn',hand:'lift',bare:'speed',emg:'left',umi:'apart',mine:'y'}[d.id]||'gap'
 let max=d.rows.reduce((a,b)=>Number.isFinite(b[key])&&(!Number.isFinite(a[key])||b[key]>a[key])?b:a)
 const txt={fn:'力峰值',lift:'瓶身最高点',speed:'手腕最快',left:'左腕肌电峰值',apart:'夹具最远',y:'最高点',gap:d.id==='robot'?'左夹指最大差值':'右夹爪最大差值'}[key]
 $('peak').hidden=!Number.isFinite(max[key]);val('peak',txt+' ⌖')
 $('peak').onclick=()=>{if(newer(d.id)){active.index=[0,1];makePlots()}go(max.t)}
 if(!list.childElementCount){
  for(let c of d.channels.slice(0,2)){
    let largest=d.rows.reduce((a,b)=>b[c.key]>a[c.key]?b:a)
    mark(c.label+'峰值 · '+F(largest.t)+'s',largest.t)
  }
 }
}
async function choose(id,jump=false,start){
 if(!spec[id]||id==='mine'&&!personal)return
 stop()
 const ticket=++request, ext=newer(id),mine=id==='mine', card=spec[id]
 markSelected(id)
 if(jump)$('viewer').scrollIntoView({block:'start'})
 let d
 $('viewer').setAttribute('aria-busy','true')
 try{d=mine?personal:ext?await get(base(id)+'sample.json'):await sample(id)}
 catch{if(ticket===request){val('limit','记录暂时无法加载，请点击该样本重试。');$('viewer').removeAttribute('aria-busy');markSelected(active?.d.id||'hoi')}return}
 if(ticket!==request)return
 $('viewer').removeAttribute('aria-busy')
 stop()
 active?.vs.forEach(v=>{v.onerror=null;v.onloadedmetadata=null;v.removeAttribute('src');v.load()})
 const [,t,views,task,story,limit]=mine?['',0,[],'你是怎样搬起圆柱的？','点下方的动作阶段，或拖动曲线，看看夹爪是在上升前还是上升后闭合的。','本次虚拟操作仅保存在当前页面，重置或刷新即清除。未记录相机画面。']:ext?['',card[3],[0],card[4],d.summary,d.limit]:cases[id]
 val('source',mine?'本次操作':d.source+(ext?' · 50 Hz':''))
 val('task',task);val('story',story);val('limit',limit+(ext?' 原片起点 '+d.rows[0].src+' 秒。':''))
 if(d.current)val('limit','公开训练片离线重建。食指到瓶体参考原点的距离只描述位置，不能判断接触或受力。')
 angle.replaceChildren()
 if(views.length>1)angle.add(new Option('多画面联动','all'))
 d.views.forEach((v,i)=>angle.add(new Option(v.label,i)))
 angle.hidden=d.views.length<2
 $('inspect').hidden=id!=='hand'
 $('feedthrough').replaceChildren()
 if(ext||id==='sim'||id==='hoi'||id==='bare'){
  const a=document.createElement('a')
  a.textContent=ext?'用这项任务做一次开度预测 ↓':id==='sim'?'从这组示范到双臂仿真 ↓':'看看受力与触觉告诉了我们什么 ↓'
  a.href=ext?'#policy':id==='sim'?'#training':'#experiment'
  if(ext)a.onclick=()=>changeChallenge(id)
  $('feedthrough').append(a)
 }
 if(id==='hand'){val('inspect','在三维中看这一帧 ↓');$('inspect').href='#mirror'}
 active={d,t:start??t,vs:[],views,defaultViews:views,plots:[],index:['cabinet','tape','towel'].includes(id)?[0,2]:[0,1]}
 resetClip();slider.max=d.duration;val('duration',F(d.duration,mine?3:2)+' s');markers(d);makePlots();setVideos()
}
$('csv').onclick=()=>{
 if(!active)return
 let {d}=active
 let keys=d.id==='mine'?['x','y','z','grip','phase']:d.channels.map(c=>c.key)
 let first=d.id==='mine'?['t_s','x_mm','y_mm','z_mm','grip_01','phase']:['t_s',...d.channels.map(c=>c.label+' ('+c.unit+')')]
 let vals=d.rows.map(r=>[r.t,...keys.map(k=>r[k]??'')])
 if(newer(d.id)){
  first.push('source_frame','source_t_s',...['state','action'].flatMap(n=>Array.from({length:14},(_,k)=>n+'_'+k)))
  vals.forEach((vs,i)=>vs.push(d.rows[i].frame,d.rows[i].src,...d.rows[i].state,...d.rows[i].action))
 }
 const csv=[first,...vals].map(row=>row.join(',')).join('\r\n')+'\r\n'
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}))
 a.download='physical-ai-'+d.id+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
const armTile=$('armTile')
drawArm(armTile.getContext('2d'),armTile.width,armTile.height,{x:.95,y:.16,z:.46,grip:.67},[],.18,.28)
const guides={
 mirror:['四机位与三维双手','金圈标出可能被瓶子挡住的指尖。换台相机，看同一帧能补回多少。','白瓶来自 HO-Cap 训练片段，双手为 HAND 离线预测，瓶体位姿由数据集提供。','mirror/angles.html'],
 tele:['同帧驱动机械臂','看同一只右手如何控制机械臂。播放录像，或选择触控、摄像头，亲自接管。','手掌位置和指间距经运动学映射控制虚拟机械臂。未模拟抓持力，未连接实机。','control/replay.html'],
 fitlab:['双手装配','点「动手试试」，同时调整插头和套筒，让两侧轴线重合，再试着插入。','独立的几何装配体验。摄像头输入可选，单目识别在本机运行。','fitlab/'],
 fieldlab:['引力工坊','双掌靠近触发爆发，转腕改变倾角，张合手指改变大小。也可用双指拖动。','手势驱动的视觉创作。','fieldlab/']
}
let station,topic,lastFrame=160,teleSize
function notify(type){
 if(station?.contentWindow)station.contentWindow.postMessage({type},location.origin)
 if(topic==='tele'&&type==='lab-suspend'){
  station.contentWindow.handStudio?.stop()
  const d=station.contentDocument
  if(d?.getElementById('webcam')?.getAttribute('aria-pressed')==='true')d.getElementById('stop').click()
 }
}
window.addEventListener('message',e=>{
 if(!station||e.origin!==location.origin||e.source!==station.contentWindow)return
 const {type,height}=e.data||{}
 if(type==='lab-height'&&Number.isFinite(height))station.style.height=clamp(height,250,2200)+'px'
})
function currentFrame(){
 if(topic==='mirror'||topic==='tele'){
  if(topic==='tele'&&!station?.contentWindow?.handStudio)return lastFrame
  const x=station?.contentDocument?.getElementById(topic==='tele'?'seek':'scrub')
  if(x&&!x.disabled&&x.max==='359')return Number(x.value)
 }
 if(topic==='fieldlab')return station?.contentWindow?.fieldLab?.frame??lastFrame
 return lastFrame
}
function openLab(name='mirror',frame){
 if(!Object.hasOwn(guides,name))return
 if(station&&topic===name&&frame===undefined)return
 if(station||frame!=null)stop()
 const n=frame??(!station&&active?.d.id==='hand'?nearest(active.d,active.t).src:currentFrame())
 if(Number.isInteger(n)&&n>=0&&n<360)lastFrame=n
 notify('lab-suspend');teleSize?.disconnect()
 topic=name
 const [title,msg,lim,link]=guides[name]
 const query=()=>name==='fitlab'?'':(name==='fieldlab'?'start=':'frame=')+currentFrame()
 val('guide',msg);val('limits',lim)
 $('auditFrame').hidden=name==='fitlab'||name==='fieldlab'
 $('carry').hidden=name==='fitlab'
 val('carry',name==='mirror'?'用这帧驱动机械臂 →':'回到同帧双手 →')
 $('expand').onclick=()=>{$('expand').href=link+(query()?'?'+query():'')}
 pressed('lab',name)
 station=document.createElement('iframe')
 station.title=title;station.allow='camera';station.id='station'
 if(name==='tele')station.onload=()=>{
   const s=station,d=s.contentDocument,main=d?.querySelector('main')
   if(topic!=='tele'||!main)return
   const css=d.createElement('style')
   css.textContent='header,.top>div,footer,.actions a{display:none!important}main{width:96%;padding:12px 0}.top{margin:0 0 14px;align-items:center}nav{margin:auto}details{margin:12px 0 0}.console{border:0}@media(max-width:760px){#frame{display:block;min-width:34px;color:#6ff0d0}#seek{min-width:24px}}@media(max-width:390px){#time{display:none}}'
   d.head.append(css)
   teleSize=new ResizeObserver(()=>{s.style.height=Math.ceil(main.getBoundingClientRect().height+2)+'px'})
   teleSize.observe(main)
 }
 $('expand').href=link+(query()?'?'+query():'')
 station.src=link+'?embed=1'+(query()?'&'+query():'')
 $('mount').replaceChildren(station)
}
const goLab=(k,n)=>{
 openLab(k,n)
 history.replaceState(null,'','#'+k)
}
function route(){
 const k=location.hash.slice(1)
 if(k==='grip'||k==='interaction'||k==='handsPlay'){if(!station)openLab()}
 else if(Object.hasOwn(guides,k))openLab(k)
 else if(k==='bottle'){choose('hand');$('records').scrollIntoView();return}
 else if(Object.hasOwn(spec,k)&&k!=='hand'&&k!=='mine'){choose(k);$('records').scrollIntoView();return}
 else if(k==='credit'){$('credit').open=true;return}
 else return
 $('grip').scrollIntoView()
}
for(const b of all('[data-lab]'))b.onclick=e=>{
 e.preventDefault()
 goLab(b.dataset.lab)

}
$('inspect').onclick=e=>{
 e.preventDefault()
 if(active?.d.id!=='hand')return
 goLab('mirror',nearest(active.d,active.t).src)
 $('grip').scrollIntoView()
}
$('auditFrame').onclick=()=>{$('auditFrame').href='inspect/?frame='+currentFrame()}
$('carry').onclick=e=>{
 e.preventDefault();goLab(topic==='mirror'?'tele':'mirror')
 document.querySelector('.modebar').scrollIntoView()
}
$('studioLink').onclick=()=>{if(active){go(active.t);$('studioLink').href='records/'+new URL(here()).search}}
new IntersectionObserver(([e])=>{if(!e.isIntersecting&&topic==='tele')notify('lab-suspend')}).observe($('mount'))
function movieFrame(){
 const q=Math.floor(film.currentTime*24+.00001)
 return q>=564&&q<780?53+Math.floor((q-564)*30/24):160
}
film.addEventListener('timeupdate',()=>{val('fromFilm',film.currentTime>=23.5&&film.currentTime<32.5?'接管当前帧 · 三维重放 →':'三维重放白瓶交接 →')})
$('fromFilm').onclick=()=>{
 film.pause()
 const target=movieFrame()
 dialog.close();openLab('mirror',target)
 history.pushState(null,'','#mirror')
 $('grip').scrollIntoView()
}
for(const a of all('a[href="#bottle"]'))a.onclick=e=>{e.preventDefault();history.pushState(null,'','#bottle');route()}
window.addEventListener('hashchange',route)

const observeLabs=window.IntersectionObserver&&new IntersectionObserver(entries=>{
 if(entries[0].isIntersecting){if(!station)openLab();observeLabs.disconnect()}
},{rootMargin:'360px'})
if(observeLabs)observeLabs.observe($('grip'));else if(!station)openLab()

document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)go(active.t)})
import('./observe/study.mjs').then(m=>m.mount($('viewStudy'))).catch(()=>val('viewStudy','视角实验暂时无法载入，请刷新重试。'))

function interp(x,X,Y){
 if(x<=X[0])return Y[0];if(x>=X.at(-1))return Y.at(-1)
 let a=0,b=X.length-1
 while(b-a>1){let m=(a+b)>>1;if(X[m]<=x)a=m;else b=m}
 return Y[a]+(Y[b]-Y[a])*(x-X[a])/(X[b]-X[a])
}
let n=16,archive,offset=1.2
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length
function experiment(){
 if(!archive)return
 const rows=archive.rows.filter(x=>x.t>=offset&&x.t<offset+6),t=rows.map(x=>x.t),f=rows.map(x=>x.fn)
 const diff=t.map(s=>Math.abs(interp(s+.06,t,f)-interp(s-.06,t,f))),sm=diff.map((v,i)=>(diff.slice(Math.max(0,i-5),i+6).reduce((a,b)=>a+b,0)/11)**2),floor=mean(sm)*.08
 let sum=0,prob=sm.map(k=>{sum+=k+floor;return sum-(k+floor)/2});prob=prob.map(p=>p/sum)
 function test(adapt){
  const X=Array.from({length:n},(_,i)=>adapt?interp((i+.5)/n,prob,t):offset+6*(i+.5)/n)
  const Y=X.map(s=>interp(s,t,f)),estimate=t.map(s=>interp(s,X,Y))
  const err=mean(f.map((x,i)=>Math.abs(x-estimate[i]))),pk=Math.max(...Y),col=adapt?aqua:gold
  graph($(adapt?'adaptive':'uniform'),true,Math.ceil(Math.max(...f)/4)*4,0,[[f,'#8297a3',1.5],[estimate,col,2]],null,X.map((x,i)=>[(x-offset)/6,Y[i],col]))
  val(adapt?'metricsB':'metricsA','峰值 '+F(pk)+' N　 ·　平均绝对误差 '+F(err)+' N')
  return {err,pk}
 }
 const a=test(false),b=test(true)
 const peakWinner=a.pk>b.pk?'均匀取样':'加密取样',avgWinner=a.err<b.err?'均匀取样':'加密取样'
 val('verdict','原曲线峰值 '+F(Math.max(...f))+' N。取 '+n+' 个点时，'+peakWinner+'更接近峰值，'+(peakWinner===avgWinner?'整段误差也更小。':avgWinner+'的整段误差更小。'))
 $('alltests').href='trials/?case='+(offset<5?'open':'close')+'&n='+n;val('num',n);pressed('n',n)
}
sample('hoi').then(d=>{archive=d;experiment()})
for(let b of all('[data-n]'))b.onclick=()=>{n=+b.dataset.n;experiment()}
let rs;window.addEventListener('resize',()=>{clearTimeout(rs);rs=setTimeout(()=>{if(active)show(active.t);experiment()},90)})

for(let b of all('[data-w]'))b.onclick=()=>{offset=+b.dataset.w;pressed('w',offset);experiment()}
$('forceJump').onclick=()=>{if(archive)choose('hoi',true,archive.rows.filter(x=>x.t>=offset&&x.t<offset+6).reduce((a,b)=>a.fn>b.fn?a:b).t)}
const panels=[]
function paintStrips(){
 for(const {canvas,values,i} of panels){
  graph(canvas,false,values[i]*1.15,0,[[values,'#74dcca',1.6]],null,[[i/(values.length-1),values[i],gold]])
 }
}
function loadStrips(){
 for(const id of Object.keys(spec).filter(newer)){
  const button=btn('',null),row=document.createElement('span'),stamp=document.createElement('small'),canvas=document.createElement('canvas')
  row.textContent=spec[id][0];stamp.textContent='…';row.append(stamp);button.append(row,canvas);$('strips').append(button)
  const fill=()=>get(base(id)+'sample.json').then(d=>{
   const values=d.rows.map(r=>Math.abs(r.rs-r.rc)),i=values.indexOf(Math.max(...values)),t=d.rows[i].t
   stamp.textContent=F(t)+' s'
   panels.push({canvas,values,i});paintStrips()
   button.setAttribute('aria-label',spec[id][0]+'，慢放右夹爪差值峰值附近，'+F(t)+' 秒')
   button.onclick=async()=>{
     await choose(id,true,Math.max(0,t-.5))
     if(active?.d.id!==id)return
     speed.value='.25';speed.onchange();active.index=[0,1];makePlots();show(active.t,true)
     active.stopAt=Math.min(t+.5,d.duration);play.click()
   }
  }).catch(()=>{stamp.textContent='重试';button.onclick=fill})
  fill()
 }
}
if(window.IntersectionObserver){
 const observe=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observe.disconnect();loadStrips()}},{rootMargin:'550px'})
 observe.observe($('gaps'))
}else loadStrips()
window.addEventListener('resize',paintStrips)

// Per-record review. URLs refer to the published source, never to a user's note.
const qs=new URLSearchParams(location.search)
let bounds=[null,null]
function selection(){
 if(!active)return
 const d=active.d,rows=d.rows
 $('clipped').hidden=bounds.every(v=>v==null)
 const [a,b]=bounds
 const two=a!=null&&b!=null
 for(const k of ['again','saveClip'])$(k).disabled=!two||(k==='again'&&a===b)
 val('extent',bounds.map(i=>i==null?'…':F(rows[i].t,3)+' s').join(' – ')+(two?'　'+(b-a+1)+' 行':''))
}
function resetClip(){bounds=[null,null];$('remark').value='';selection()}
function onRow(d,row){
 const i=d.rows.indexOf(row)
 val('rown',(i+1)+' / '+d.rows.length)
 $('minus').disabled=i===0;$('plus').disabled=i===d.rows.length-1
 $('share').hidden=d.id==='mine'
 const rev=$('review')
 rev.hidden=true
 if(d.id==='hand'){
  rev.href='inspect/?frame='+row.src;rev.textContent='复核 F'+row.src+' ↗';rev.hidden=false
 }else if(d.id==='hoi'){
  rev.href='trials/?case='+(row.t>9?'close':'open')+'&n=16';rev.textContent='比较采样 ↗';rev.hidden=false
 }
}
const indexAt=()=>active.d.rows.indexOf(nearest(active.d,active.t))
for(let [i,k] of ['setA','setB'].entries())$(k).onclick=()=>{
 if(!active)return
 go(active.t);bounds[i]=indexAt()
 if(!bounds.includes(null)&&bounds[0]>bounds[1])bounds[1-i]=null
 selection()
}
for(const [key,direction] of [['minus',-1],['plus',1]])$(key).onclick=()=>{
 if(!active)return
 const r=active.d.rows
 go(r[clamp(indexAt()+direction,0,r.length-1)].t)
}
$('again').onclick=()=>{
 const r=active.d.rows;go(r[bounds[0]].t)
 active.stopAt=r[bounds[1]].t
 play.click()
}
$('clearClip').onclick=()=>{if(active)go(active.t);resetClip()}
function here(){
 const url=new URL('.',location.href)
 const a=active
 url.search=new URLSearchParams({record:a.d.id,t:a.t,view:angle.value,plot:a.index.join(','),speed:speed.value})
 if(!bounds.includes(null))url.searchParams.set('span',bounds.join(','))
 url.hash='viewer'
 return url.href
}
$('share').onclick=async()=>{
 if(!active)return
 go(active.t)
 const url=here()
 try{await navigator.clipboard.writeText(url);val('share','已复制');setTimeout(()=>val('share','复制此刻'),1750)}
 catch{prompt('复制该记录和时刻的链接',url)}
}
$('saveClip').onclick=()=>{
 if(bounds.includes(null))return
 const d=active.d,[a,b]=bounds,rows=d.rows.slice(a,b+1)
 const item={format:'physical-ai.review/1',record:d.id,source:d.source,sourceURL:d.url,
 license:d.license,origin:d.id==='hand'?'HO-Cap train · offline HAND prediction and object reference':d.id==='mine'?'virtual':'published excerpt',
 permalink:d.id==='mine'?null:here(),range:[a,b],timeSeconds:[rows[0].t,rows.at(-1).t],count:rows.length,
 note:$('remark').value.trim(),channels:d.channels,rows}
 const tag=document.createElement('a')
 tag.href=URL.createObjectURL(new Blob([JSON.stringify(item,null,2)],{type:'application/json'}))
 tag.download=d.id+'-'+a+'-'+b+'.json';tag.click()
 setTimeout(()=>URL.revokeObjectURL(tag.href),30000)
}
async function boot(){
 cards()
 const key=qs.get('record')
 if(!Object.hasOwn(spec,key)||key==='mine'){const k=location.hash.slice(1);if(k!=='bottle'&&(!Object.hasOwn(spec,k)||k==='hand'||k==='mine'))choose('hand');route();return}
 const time=+qs.get('t')
 await choose(key,false,Number.isFinite(time)&&time>=0?time:0)
 if(active?.d.id!==key)return
 const d=active.d,valid=(a,b,n)=>Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>=0&&b<n&&a<n
 const [l,r]=(qs.get('plot')||'').split(',').map(Number)
 if(valid(l,r,d.channels.length)&&l!==r){active.index=[l,r];makePlots();show(active.t)}
 const [a,b]=(qs.get('span')||'').split(',').map(Number)
 if(valid(a,b,d.rows.length)&&a<=b){bounds=[a,b];selection()}
 for(const [el,id] of [[angle,'view'],[speed,'speed']])if([...el.options].some(o=>o.value===qs.get(id))&&el.value!==qs.get(id)){el.value=qs.get(id);el.onchange()}
 if(location.hash==='#viewer')$('viewer').scrollIntoView({behavior:'instant'})
 else route()
}
$('sourceView').onclick=()=>{
 const raw=$('raw'),vis=raw.hidden;raw.hidden=!vis
 $('model').inert=vis;$('reset').hidden=vis
 $('sourceView').setAttribute('aria-pressed',vis)
 val('sourceView',vis?'回到三维重建':'看同帧实拍')
}
for(const link of [$('thread')])link.onclick=()=>{
 const i=currentFrame();link.href='weave/'+(i!=null&&i>=0?'?frame='+i:'')
}
const menu=$('menukey')
function setNav(open){menu.setAttribute('aria-expanded',open);$('nav').classList.toggle('shown',open);menu.textContent=open?'×':'☰'}
menu.onclick=()=>setNav(menu.getAttribute('aria-expanded')!=='true')
document.addEventListener('click',e=>{if(!menu.contains(e.target))setNav(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')setNav(false)})
for(const el of all('a[href="#credit"]'))el.addEventListener('click',()=>{$('credit').open=true})
const areas=all('#nav a')
function progress(){
 let id=areas.findLast(a=>document.querySelector(a.hash).getBoundingClientRect().top<innerHeight*.35)
 for(let a of areas)if(a===id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')
}
addEventListener('scroll',progress,{passive:true});progress();boot()

// Predicted vs measured robot motion. Only the selected two clips are decoded.
let memory, pad='fork',ahead=1,flip=false,phase=0,choice=-1,offsetFrames=0,loadedClips=false
const pair=$('twins'),namesById=Object.fromEntries(Array.from($('challenge').options,x=>[x.value,x.text]))
const part=(i)=>memory.tasks[pad].cases[flip?1-i:i]
const horizon=()=>memory.horizons[ahead]/20
function totals(){
 const s=memory.overall[ahead],delta=100*s.gain/s.now
 val('metricTime','五项任务轮流留出　 /　预测 '+s.ms/1000+' 秒后')
 $('finding').innerHTML='加入历史变化，平均绝对误差比只看当前开度低 <strong>'+F(delta,1)+'%</strong>。与根据最近速度匀速外推相比，误差低 '+F(100*(1-s.history/s.trend),1)+'%。'
 val('statline',s.wins+' / '+memory.episodes+' 条示范中，加入历史后误差更小。')
 const keys=['hold','now','trend','history']
 const max=Math.max(...keys.map(k=>s[k]))
 $('ranking').innerHTML=keys.map((k,i)=>'<div><label>'+['保持不变','只看当前','匀速外推','加入历史'][i]+'</label><i style="--value:'+s[k]*100/max+'%"></i><b>'+F(s[k],5)+'</b></div>').join('')
 $('bytask').innerHTML='<thead><tr><th>'+s.ms+' ms</th><th>示范</th><th>保持不变</th><th>只看当前</th><th>匀速外推</th><th>加入历史</th></tr></thead><tbody>'+Object.entries(memory.tasks).map(([k,r])=>'<tr><td>'+namesById[k]+'</td><td>'+r.episodes+'</td>'+keys.map(key=>'<td>'+F(r.metrics[ahead][key],5)+'</td>').join('')+'</tr>').join('')+'</tbody>'
 val('uncertain','与只看当前相比，加入历史后绝对误差的平均降幅为 '+F(s.gain,5)+'，95% 区间为 '+s.ci.map(x=>F(x,5)).join(' 至 ')+'。在每项任务内按完整轨迹配对重采样 10,000 次，反映这五项任务内的波动。')
}
// Inspect the displayed frame without seeking either recording or starting a new stream.
const viewer=$('detailView'),still=$('still')
let magnified=false
function inspectStill(i){
 const el=all('.instant')[i],v=el.querySelector('video')
 if(v.readyState<2 || v.seeking || !v.videoWidth) return
 pausePair()
 still.width=v.videoWidth;still.height=v.videoHeight
 still.getContext('2d').drawImage(v,0,0)
 val('stillTime',el.querySelector('.timecap span').textContent)
 pressed('still',String(i))
 if(!viewer.open)viewer.showModal()
}
for(const b of all('[data-still]'))b.onclick=()=>inspectStill(+b.dataset.still)
$('enlarged').onclick=e=>{
 const r=e.currentTarget.getBoundingClientRect()
 const x=e.detail?(e.clientX-r.left)/r.width:0.5,y=e.detail?(e.clientY-r.top)/r.height:0.5
 magnified=!magnified
 still.style.transformOrigin=100*x+'% '+100*y+'%'
 still.style.transform=magnified?'scale(2.5)':''
 e.currentTarget.classList.toggle('zoomed',magnified)
}
$('stillClose').onclick=()=>viewer.close()
viewer.onclose=()=>{magnified=false;still.style.transform='';$('enlarged').classList.remove('zoomed')}
viewer.onclick=e=>{
 if(e.target!==viewer)return
 const r=viewer.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)viewer.close()
}
function initPair(){
 pair.innerHTML=['A','B'].map((l,i)=>'<div class="instant"><div class="timecap"><b>'+l+'</b><span></span><a href="#viewer">看原记录 ↑</a></div><div class="frames"><button type="button" class="bigFrame" aria-label="放大画面 '+l+'" aria-haspopup="dialog"><video playsinline muted preload="metadata" aria-label="右夹爪时刻 '+l+'"></video><span class="pendingVid">正在定位画面…</span><span class="zoomIcon" aria-hidden="true"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 8V2H8M12 2H18V8M18 12V18H12M8 18H2V12"/></svg></span></button><div class="openval"></div><div class="trendbox"><canvas aria-label="实测开度随时间的变化"></canvas><div class="timeticks"><span>−0.4 s</span><span>现在</span><span>+0.4 s</span></div></div></div><div class="modelvals"></div></div>').join('')
 pair.insertAdjacentHTML('afterend','<div id="twinTime" hidden><button id="playTwin">慢放 ▷</button><input id="both" type="range" aria-label="同步查看两个片段" min="-20" max="0" step="1" value="0"><output id="whenPair"></output><button id="present">回到现在</button></div>')
 $('both').oninput=e=>{pausePair();move(+e.target.value)}
 $('playTwin').onclick=()=>{
  if(flight)return pausePair()
  move(-20);val('playTwin','暂停 Ⅱ')
  flight=setInterval(()=>{
   if(document.hidden||offsetFrames>=Number($('both').max))return pausePair()
   if(all('.instant video').some(v=>v.seeking&&!v.error))return
   move(offsetFrames+1)
  },95)
 }
 $('present').onclick=()=>{pausePair();move(0)}
 all('.instant').forEach((el,i)=>{
  el.querySelector('.bigFrame').onclick=()=>inspectStill(i)
  all('[data-answer]')[i].onclick=()=>{choice=i;revealPair()}
  el.querySelector('a').onclick=e=>{
   pausePair()
   e.preventDefault()
   const v=part(i).t+offsetFrames/50
   choose(pad,true,v);history.pushState(null,'','?record='+pad+'&t='+F(v,2)+'#viewer')
  }
 })
}
function seekClip(v,i){
 const t=part(i).t+offsetFrames/50+.003
 if(v.readyState>0&&Math.abs(v.currentTime-t)>.0001)v.currentTime=t
}
function setClips(){
 loadedClips=true
 all('.instant video').forEach((v,i)=>{
  const wait=v.nextElementSibling
  if(v.dataset.sample===pad){seekClip(v,i);return}
  v.dataset.sample=pad;wait.hidden=false;wait.textContent='正在定位画面…'
  v.onloadedmetadata=()=>seekClip(v,i)
  v.onseeked=()=>wait.hidden=true
  v.onerror=()=>{wait.hidden=false;wait.textContent='画面无法载入，可查看右夹爪实测值。'}
  v.src='atlasx/'+pad+'/main.mp4'
 })
}
function plotPair(){
 if(!memory)return
 const current=20,end=current+horizon()
 const max=phase===2?end:20
 const values=[part(0),part(1)].flatMap(r=>[...r.trace.slice(phase===0?20:0,max+1),...(phase===2?[r.now[ahead],r.history[ahead]]:[])])
 const lo=Math.min(0,...values)-.05,hi=Math.max(1,...values)+.05
 all('.instant canvas').forEach((can,i)=>{
  const w=can.clientWidth,h=can.clientHeight
  if(w<10)return
  const px=Math.min(devicePixelRatio,2)
  can.width=w*px;can.height=h*px
  const g=can.getContext('2d');g.scale(px,px)
  const x=k=>6+k/40*(w-12),y=v=>h-5-(h-10)*(v-lo)/(hi-lo)
  const line=(a,b,c,d,color,thick=1,dash=[])=>{g.beginPath();g.setLineDash(dash);g.moveTo(a,b);g.lineTo(c,d);g.lineWidth=thick;g.strokeStyle=color;g.stroke()}
  const dot=(k,v,color,sz=4)=>{g.fillStyle=color;g.beginPath();g.arc(x(k),y(v),sz,0,Math.PI*2);g.fill()}
  const r=part(i)
  g.fillStyle='#14272e';g.fillRect(w/2,0,x(end)-w/2,h)
  for(const p of [0,.5,1])line(0,y(p),w,y(p),'#29404b')
  line(w/2,0,w/2,h,'#788d97',1,[3,4])
  if(phase>0){
   for(let k=0;k<max;k++)line(x(k),y(r.trace[k]),x(k+1),y(r.trace[k+1]),k<20?'#acc1c9':aqua,2.4)
   if(phase===2){
    for(const [m,color] of [['now','#bbacf8'],['history',gold]]){
     const v=r[m][ahead];line(x(end),y(v),x(end),y(r.truth[ahead]),color,1,[2,3]);dot(end,v,color,4)
    }
    dot(end,r.truth[ahead],aqua,3.4)
   }
   line(x(20+offsetFrames),1,x(20+offsetFrames),h,'#e0f3ff69')
  }
  dot(20+offsetFrames,r.trace[20+offsetFrames],'#f3fbff')
 })
}
function move(delta){
 offsetFrames=delta
 $('both').value=delta
 val('whenPair',delta?(delta>0?'+':'')+F(delta/50)+' s':'现在')
 all('.instant').forEach((el,i)=>{
  const r=part(i)
  if(loadedClips)seekClip(el.querySelector('video'),i)
  el.querySelector('.timecap span').textContent='F'+(r.frame+delta)+'　'+F(r.t+delta/50)+' s'
  el.querySelector('.openval').innerHTML='实测开度 <b>'+F(r.trace[20+delta],3)+'</b>'
 })
 plotPair()
}
let flight
function pausePair(){
 if(flight)clearInterval(flight)
 flight=0
 if($('playTwin'))val('playTwin','慢放 ▷')
}
function showPair(){
 pausePair()
 if(!memory)return
 const done=phase===2,s=memory.horizons[ahead]/1000
 const best=Number(part(1).truth[ahead]>part(0).truth[ahead]),letter='AB'[best]
 $('picks').hidden=done
 $('twinTime').hidden=phase===0
 $('both').max=done?horizon():0
 all('.instant').forEach((el,i)=>{
  const r=part(i)
  el.querySelector('.trendbox').hidden=phase===0
  el.classList.toggle('rightanswer',done&&i===best)
  const vals=el.querySelector('.modelvals')
  vals.hidden=!done
  if(done)vals.innerHTML=['now','history','truth'].map((k,j)=>'<div>'+['只看当前','加入历史','实际开度'][j]+'<b>'+F(r[k][ahead],3)+'</b></div>').join('')
 })
 val('ask',done?(choice<0?'实测结果':choice===best?'猜对了':'你选了 '+'AB'[choice])+'，'+s+' 秒后 '+letter+' 张得更开。':s+' 秒后，哪一次右夹爪会张得更开？')
 val('talk',done?(pad==='battery'&&ahead===2?'看 '+letter+' 的绿色曲线，夹爪已经停止张开。历史模型预测 '+F(part(best).history[2],3)+'，实测只有 '+F(part(best).truth[2],3)+'。':'拖动滑杆看两段实拍。白点跟随时间，紫色和金色是两种预测，绿色是实测。'):phase?'灰线是过去 0.4 秒的开度。拖动滑杆回看两段实拍。':'模型只读开度，实拍画面给你作参考。')
 val('past',done?'再猜一组':phase?'隐藏轨迹':'先看运动轨迹')
 val('reveal',done?'重新猜这组':'看预测与实测')
 move(done?horizon():0)
 pressed('timeout',s*1000)
 totals()
}
function revealPair(){
 phase=2;showPair()
 const result=$('decision')
 if(result.getBoundingClientRect().bottom>innerHeight)result.scrollIntoView({block:'end'})
}
function changeChallenge(k){
 pad=k;$('challenge').value=k;phase=0;choice=-1;offsetFrames=0;flip=Math.random()<.5
 if(memory){if(loadedClips)setClips();showPair()}
}
get('memory/result.json').then(r=>{
 memory=r;initPair();changeChallenge(pad)
 $('challenge').onchange=e=>changeChallenge(e.target.value)
 $('past').onclick=()=>{
  if(phase===2){const tasks=Object.keys(namesById);changeChallenge(tasks[(tasks.indexOf(pad)+1)%tasks.length]);$('memory').scrollIntoView();return}
  phase=phase?0:1;showPair()
  if($('decision').getBoundingClientRect().bottom>innerHeight)$('decision').scrollIntoView({block:'end'})
 }
 $('reveal').onclick=()=>{if(phase===2){changeChallenge(pad);$('memory').scrollIntoView();return}revealPair()}
 $('failure').onclick=()=>{ahead=2;changeChallenge('battery');phase=2;showPair();$('memory').scrollIntoView()}
 for(const b of all('[data-timeout]'))b.onclick=()=>{ahead=r.horizons.indexOf(+b.dataset.timeout);choice=-1;showPair()}
 new ResizeObserver(plotPair).observe(pair)
 const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();setClips()}},{rootMargin:'450px'})
 observer.observe(pair)
}).catch(()=>{pair.innerHTML='<p>预测暂时无法载入。<a href="memory/result.json">查看原始结果 ↗</a></p>'})
// Paired interventions. The aggregate counts use the same run log as the player.
const lesson=$('lesson'),startSelect=$('runId')
let stats=[],problem='transfer_cube',lag='fresh',lessonReady=false
for(let j=8001;j<8100;j++)startSelect.add(new Option(j,j))
function renderLesson(replay,manual=false){
 const seed=Number(startSelect.value),cube=problem==='transfer_cube'
 if(lessonReady&&replay)lesson.contentWindow.postMessage({kind:'aloha',task:problem,policy:lag,seed,replay:manual||!matchMedia("(prefers-reduced-motion: reduce)").matches},location.origin)
 $('fullLearn').href='learn/?'+new URLSearchParams({task:problem,policy:lag,seed})
 pressed('lag',lag);pressed('problem',problem)
 const count=(k,col=17)=>stats.length?stats.filter(r=>r[0]===problem&&r[2]===k&&Number(r[col])===1).length:'…'
 const c=count('blind'),m=count(lag)
 const last=count(lag,19)
 const record=stats.find(r=>r[0]===problem&&r[2]===lag&&+r[1]===seed)
 val('ending','改查末段的'+(cube?'悬空持物':'插入位置')+'，A 有 '+count('blind',19)+' 局、B 有 '+last+' 局达标。'+(record?'当前 B 组在最后 25 步中，有 '+record[18]+' 步符合条件。':'')+(problem==='insertion'&&lag==='fresh'&&seed===8025?'插销尖端已在指定区域内，但没有碰到内销。':''))
 val('whyRun',problem==='insertion'&&lag==='fresh'&&seed===8025?'重放起点 8025 ↑':'看一次判据分歧 · 起点 8025 ↑')
 $('score').innerHTML='<div>A　沿用计划<b>'+c+'</b></div><div>B　补看后修正<b>'+m+'</b></div>'
 val('criterion',(cube?'交接要求左侧指定夹指碰到离桌方块。':'装配要求插销碰到套筒的内销。')+
 (lag==='delay100'?(cube?'等两秒后，右夹爪已开始闭合，调整来不及挽回多数失误。':'等两秒后，双臂仍在向下靠近，尚有调整空间。'):'这里统计曾经发生的接触，持续时间和最终位置另行记录。'))
 val('delaydemo',lag!=='delay100'?'如果等两秒再修正呢？ ↑':'同样等两秒，换成'+(cube?'插销装配':'双臂交接')+' ↑')
}
window.addEventListener('message',e=>{
 if(e.source===lesson.contentWindow&&e.origin===location.origin&&e.data?.kind==='aloha-ready'){
  lessonReady=true;renderLesson(problem!=='transfer_cube'||lag!=='fresh'||startSelect.value!=='8000')
 }
})
fetch('learn/runs.csv').then(r=>r.text()).then(s=>{
 const data=s.trim().split(/\r?\n/).slice(1).map(row=>row.split(','))
 if(data.length!==1600)throw Error()
 stats=data;renderLesson(false)
}).catch(()=>val('score','请打开完整实验复核结果。'))
for(const b of all('[data-problem]'))b.onclick=()=>{problem=b.dataset.problem;renderLesson(true)}
for(const b of all('[data-lag]'))b.onclick=()=>{lag=b.dataset.lag;renderLesson(true)}
$('rerun').onclick=()=>renderLesson(true,true)
startSelect.onchange=()=>renderLesson(true)
$('whyRun').onclick=()=>{
 problem='insertion';lag='fresh';startSelect.value='8025'
 renderLesson(true,true);document.querySelector('.simbar').scrollIntoView()
}
$('sampleRun').onclick=()=>{startSelect.selectedIndex=(startSelect.selectedIndex+1)%100;renderLesson(true)}
$('delaydemo').onclick=()=>{
 if(lag==='delay100')problem=problem==='transfer_cube'?'insertion':'transfer_cube'
 lag='delay100';renderLesson(true);document.querySelector('.simbar').scrollIntoView()
}
renderLesson(false)
