import {mediaTime,nearest,clamp} from './core.mjs'
import {drawArm} from './control/arm.mjs'
import {portrait} from './portrait.mjs'
const $=s=>document.getElementById(s),all=s=>Array.from(document.querySelectorAll(s)),val=(s,t)=>$(s).textContent=t,F=(x,n=2)=>Number(x).toFixed(n)
const aqua='#6ff0d0',gold='#ffc480',cache={}
const get=url=>cache[url]??=fetch(url).then(r=>{if(!r.ok)throw Error(url);return r.json()}).catch(e=>{delete cache[url];throw e})
const sample=async id=>{
 const original=get('data/'+id+'/sample.json')
 if(id!=='hand')return original
 const [d,m]=await Promise.all([original,get('hand-motion.json')])
 if(m.split!=='train')return d
 if(m.rows.length!==360||m.rows.some((r,i)=>r.src!==i||!r.left||!r.right))throw Error('incomplete hand sequence')
 return {...d,views:d.views.map((v,i)=>i===2?{label:'关节投影 · 俯拍',file:'main.mp4'}:v),current:true,rows:d.rows.map(({quality,...r},i)=>({...r,...m.rows[i]}))}
}
const cases={
 hand:['手物空间',5.33334,[0,2,4,5],'双手如何交接白瓶？','同时看手指和瓶子的位置。两条曲线分别记录左右食指到瓶子参考原点的距离。','HO-Cap 物体参考位姿 × HAND 早期重建样例。到原点的距离不代表到表面的间隙。'],
 hoi:['力与触觉',3.663142,[0,3,1,2],'拉开柜门，受力如何变化？','对照柜门画面、深度和两侧指垫。拖动时间轴，观察力和力矩怎样同时变化。','深度为着色预览。光学触觉显示形变，补偿力仍可能含有惯性分量。'],
 emg:['双腕肌电',7.2,[0,1],'整理衣物，哪只手更活跃？','两条曲线显示双腕表面肌电的均方根。可以在工作区继续对照腕部惯性信号。','EMG-1 公开样例。肌电描述肌肉活动，不能直接换算成抓握力。'],
 umi:['人类示范',8.1,[0,1],'折衣服时，两侧如何配合？','双夹具分别记录视频、位置、姿态和开度。对照两条曲线，看一侧固定时另一侧如何移动。','人手操纵夹具的示范。与机器人执行记录分开采集。'],
 robot:['机器人执行',6.5,[0,1,2,3],'发出的指令，夹爪做到了吗？','从四个视角看双臂摆放烛台。对照左夹指位置和目标，观察执行与命令之间的差异。','FineART 公开真机示范，保留源数据的状态与动作标度。'],
 sim:['双臂仿真',4.7,[0],'交接方块时，右爪何时打开？','在仿真中同时查看右夹爪状态与动作命令，寻找交接前后的变化。','ALOHA Sim 仿真记录，与真机数据分别展示。'],
 bare:['徒手对照',1.74,[0,1],'同一扇柜门，换成徒手呢？','从两个视角看手腕移动和指尖间距变化。与工具关门对照，可以比较操作方式。','独立的一次徒手关门，未与工具操作逐帧配对。']
}
const film=$('film'),dialog=$('cinema')
for(const b of all('[data-time]'))b.onclick=e=>{
 e.preventDefault();stop()
 if(!dialog.open){tellArena('lab-suspend');notify('lab-suspend');dialog.showModal()}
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
 for(const [i,id] of Object.keys(cases).entries()){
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
 $('inspect').hidden=mine;$('inspect').href=ext?'#credit':'workbench.html?sample='+id+(id==='hoi'?'&clip=force':'')+'#studio'
 val('inspect',ext?'来源与许可 ↓':'工作区复核 ↗')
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
const guides={
 mirror:['双手重放','播放白瓶交接，旋转三维模型，从相机看不到的角度检查手指位置。'],
 fieldlab:['引力工坊','摄像头模式下，双掌靠近触发爆发，转腕改变倾角，张合手指改变大小。也可用双指拖动。'],
 fitlab:['双手装配','切到手动操作或摄像头。先固定右侧套筒，再转动左侧插头，沿轴线推入。']
}
let station,topic,frameKey
const arena=$('liveArena')
const options={
 grip:['pass/','切到「过早」或「过晚」，比较金色瓶子与白色参考轮廓的距离。拖动进度条，找出偏差是从哪里开始的。','从手势推算瓶子轨迹'],
 takeover:['pass/?mode=live','选「手动」拖动双手，也可以开启摄像头。完成后展开下方的九组对照，同一段动作能送达几种瓶子？','双手交接，改变质量与摩擦'],
 catch:['drape/','先固定双手接一次球，再让双手跟着球下沉。比较冲击大小，用动作搜索找出适合当前条件的接法。','双手和柔性织物缓冲']
}
let currentStage='grip',currentLab='pass'
function tellArena(type){arena.contentWindow?.postMessage({type},location.origin)}
function changeStage(k,fromFrame=false){
 const [u,tip,title]=options[k],lab=u.split('/')[0]
 if(!fromFrame&&k!==currentStage){
  if(lab==='pass'&&currentLab===lab&&arena.contentDocument?.getElementById('source')&&arena.contentWindow?.readyForInput){
   tellArena(k==='grip'?'change-source':'change-live')
  }else{
   tellArena('lab-suspend')
   arena.contentWindow.location.replace(new URL(u+(u.includes('?')?'&':'?')+'embed=1',location.href))
  }
 }
 currentStage=k;currentLab=lab
 pressed('stage',k);$('ext').href=u;arena.title=title;val('tip',tip)
}
for(const b of all('[data-stage]'))b.onclick=()=>{
 const k=b.dataset.stage
 changeStage(k)
 history.replaceState(null,'','#'+k)
}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==arena.contentWindow)return
 const {type,height}=e.data||{}
 if(type==='lab-height'&&Number.isFinite(height)&&height>80)arena.style.height=clamp(Math.ceil(height)+2,320,4800)+'px'
 if(currentLab==='pass'&&(type==='current-source'||type==='current-live')){
  let k=type==='current-source'?'grip':'takeover'
  if(k!==currentStage){changeStage(k,true);if(Object.hasOwn(options,location.hash.slice(1)))history.replaceState(null,'','#'+k)}
 }
})
new IntersectionObserver(([e])=>tellArena(e.isIntersecting?'lab-resume':'lab-suspend')).observe(arena)

addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==$('twins').contentWindow||e.data?.type!=='duet-height')return
 if(Number.isFinite(e.data.height))$('twins').style.height=clamp(e.data.height+2,210,1050)+'px'
})
function notify(type){if(dialog?.open||type==='lab-resume')tellArena(type);if(station?.contentWindow)station.contentWindow.postMessage({type},location.origin)}
window.addEventListener('message',e=>{
 if(!station||e.origin!==location.origin||e.source!==station.contentWindow)return
 const {type,height}=e.data||{}
 if(type==='lab-height'&&Number.isFinite(height))station.style.height=clamp(height,250,2200)+'px'
})
function openLab(name='mirror',frame){
 $('past').open=true
 if(!Object.hasOwn(guides,name))return
 if(station&&topic===name&&frame===undefined)return
 if(station||frame!=null)stop();notify('lab-suspend')
 topic=name;frameKey=frame
 const after=frame==null?'':(name==='fieldlab'?'start=':'frame=')+frame, link=name+'/'
 val('guide',guides[name][1])
 $('carry').hidden=name==='fitlab'
 val('carry',name==='mirror'?'用这帧驱动星云 →':'在三维中看原帧 →')
 val('armLink',name==='fitlab'?'查看虚拟机械臂 ↗':'同帧控制机械臂 ↗')
 $('expand').href=link+(after?'?'+after:'')
 $('expand').onclick=()=>{
  const n=currentFrame()
  if(n!=null&&n>=0)$('expand').href=link+'?'+(name==='fieldlab'?'start=':'frame=')+n
 }
 pressed('lab',name)
 station=document.createElement('iframe')
 station.title=guides[name][0];station.allow='camera';station.id='station'
 station.src=link+'?embed=1'+(after?'&'+after:'')
 $('mount').replaceChildren(station)
}
function route(){
 const k=location.hash.slice(1)
 if(['grip','catch','takeover'].includes(k)){changeStage(k);$('grip').scrollIntoView();return}
 if(k==='training'){location.replace('previous.html#training');return}
 else if(Object.hasOwn(guides,k))openLab(k)
 else if(k==='bottle'){choose('hand');$('records').scrollIntoView();return}
 else if(Object.hasOwn(spec,k)&&k!=='hand'&&k!=='mine'){choose(k);$('records').scrollIntoView();return}
 else return
 $('handsPlay').scrollIntoView()
}
for(const b of all('[data-lab]'))b.onclick=()=>{
 const k=b.dataset.lab
 openLab(k);history.replaceState(null,'','#'+k)
}
$('inspect').onclick=e=>{
 if(active&&newer(active.d.id))$('credit').open=true
 if(active?.d.id!=='hand')return
 e.preventDefault();const f=nearest(active.d,active.t).src
 openLab('mirror',f);history.pushState(null,'','#mirror');$('handsPlay').scrollIntoView()
}
function currentFrame(){
 const f=station?.contentWindow
 if(!f)return null
 if(topic==='mirror')return Number(f.document.querySelector('#scrub')?.value??147)
 return topic==='fieldlab'?f.fieldLab?.frame:null
}
$('armLink').onclick=()=>{
 const n=currentFrame()
 $('armLink').href='control/replay.html'+(n!=null&&n>=0?'?frame='+n:'')
}
$('carry').onclick=()=>{
 const n=currentFrame(),next=topic==='mirror'?'fieldlab':'mirror'
 openLab(next,n!=null&&n>=0?n:147)
 history.replaceState(null,'','#'+next)
}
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
 $('handsPlay').scrollIntoView()
}
for(const a of all('a[href="#bottle"]'))a.onclick=e=>{e.preventDefault();history.pushState(null,'','#bottle');route()}
window.addEventListener('hashchange',route)

const observeLabs=window.IntersectionObserver&&new IntersectionObserver(entries=>{
 if(entries[0].isIntersecting){if(!station)openLab();observeLabs.disconnect()}
},{rootMargin:'360px'})
if(observeLabs)observeLabs.observe($('handsPlay'));else if(!station)openLab()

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
 if(!Object.hasOwn(spec,key)||key==='mine'){choose('hand');route();return}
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
const intro=$('opening'),motionPref=matchMedia('(prefers-reduced-motion:reduce)')
let topVisible=false,freeze=motionPref.matches||navigator.connection?.saveData
function continueClip(){
 if(topVisible&&!intro.hidden&&!freeze&&!document.hidden)intro.play().catch(()=>{})
 else intro.pause()
}
new IntersectionObserver(([e])=>{topVisible=e.isIntersecting;continueClip()}).observe(document.querySelector('.visual'))
document.addEventListener('visibilitychange',continueClip)
intro.onplay=intro.onpause=()=>{val('hold',intro.paused?'▶':'Ⅱ');$('hold').setAttribute('aria-label',intro.paused?'播放三维片段':'暂停三维片段')}
$('hold').onclick=()=>{freeze=!intro.paused;continueClip()}
function look(which){
 const raw=which==='raw',still=which==='rotate',clip=which==='clip'
 $('raw').hidden=!raw;$('model').inert=!still;$('reset').hidden=!still
 intro.hidden=$('hold').hidden=!clip
 $('againClip').hidden=clip;$('tagMovie').hidden=!clip
 $('sourceView').setAttribute('aria-pressed',raw)
 $('rotate').setAttribute('aria-pressed',still)
 val('stamp',clip?'HAND　×　HO-Cap':raw?'HO-Cap　/　F160':'F160　/　拖动旋转')
 continueClip()
}
$('rotate').onclick=()=>look('rotate')
$('sourceView').onclick=()=>look('raw')
$('againClip').onclick=()=>look('clip')
look('clip')
$('compression').ontoggle=()=>{if($('compression').open)window.dispatchEvent(new Event('resize'))}
$('past').ontoggle=()=>{if(!$('past').open)notify('lab-suspend')}

for(const link of [$('thread'),document.querySelector('.silkbox')])link.onclick=()=>{
 const i=currentFrame();link.href='weave/'+(i!=null&&i>=0?'?frame='+i:'')
}
const menu=$('menukey')
function setNav(open){menu.setAttribute('aria-expanded',open);$('nav').classList.toggle('shown',open);menu.textContent=open?'×':'☰'}
menu.onclick=()=>setNav(menu.getAttribute('aria-expanded')!=='true')
document.addEventListener('click',e=>{if(!menu.contains(e.target))setNav(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')setNav(false)})
const areas=all('#nav a')
function progress(){
 let id=areas.findLast(a=>document.querySelector(a.hash).getBoundingClientRect().top<innerHeight*.35)
 for(let a of areas)if(a===id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')
}
addEventListener('scroll',progress,{passive:true});progress();boot()
const modal=$('short'),cut=$('guideFilm')
function cutPoint(){
 const f=Math.floor(cut.currentTime*24+.000001),t=f/24
 if(t<5)return ['查看白瓶交接 · F160',160]
 if(t<12){const n=84+Math.floor((t-5)*12);return ['接管这一帧 · F'+n,n]}
 if(t<18){const n=168+Math.floor((t-12)*18);return ['用 F'+n+' 继续织形','weave/?frame='+n]}
 if(t<24)return ['检查 F285','inspect/?frame=285']
 if(t<32)return ['重选 16 个点','trials/?case=open&n=16']
 if(t>=38&&t<45)return ['比较两组训练样本','push/#training']
 if(t>=55)return ['查看 300 对起点','push/']
 const n=t<38?Math.floor((t-32)*62/6):Math.min(300,Math.floor((t-45)*32))
 return ['复核第 '+n+' 步','push/?l=wide-17&r=mixed-17&seed=5000&step='+n]
}
function activeCue(){
 val('continue',cutPoint()[0]+' →')
 const buttons=all('[data-cue]')
 buttons.forEach((el,i)=>el.setAttribute('aria-pressed',cut.currentTime>=+el.dataset.cue&&(!buttons[i+1]||cut.currentTime<+buttons[i+1].dataset.cue)))
}
for(let button of all('[data-cue]'))button.onclick=()=>{cut.currentTime=+button.dataset.cue+.21;cut.play().catch(()=>{});activeCue()}
cut.ontimeupdate=cut.onseeked=cut.onpause=activeCue
$('shortOpen').onclick=e=>{e.preventDefault();stop();tellArena('lab-suspend');notify('lab-suspend');modal.showModal();if(cut.ended)cut.currentTime=0;activeCue();cut.play().catch(()=>{})}
modal.onclose=()=>{cut.pause();notify('lab-resume')}
modal.onclick=e=>{if(e.target===modal&&(!modal.getBoundingClientRect().toJSON||!document.elementsFromPoint(e.clientX,e.clientY).some(a=>a!==modal&&modal.contains(a)))){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}}
$('exitShort').onclick=()=>modal.close()
$('continue').onclick=()=>{
 cut.pause();const dest=cutPoint()[1];modal.close()
 if(typeof dest==='number'){openLab('mirror',dest);history.pushState(null,'','#mirror');$('handsPlay').scrollIntoView()}
 else location.href=dest
}
