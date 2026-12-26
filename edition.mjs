import {mediaTime,nearest,clamp} from './core.mjs'
import {command,drawArm} from './control/arm.mjs'
import {portrait} from './portrait.mjs'
const $=s=>document.getElementById(s),all=s=>Array.from(document.querySelectorAll(s)),val=(s,t)=>$(s).textContent=t,F=(x,n=2)=>Number(x).toFixed(n)
const aqua='#6ff0d0',gold='#ffc480',steel='#8da8c4',palette={Orbit:aqua,M6:steel,Witness:gold},cache={}
const get=url=>cache[url]??=fetch(url).then(r=>{if(!r.ok)throw Error(url);return r.json()}).catch(e=>{delete cache[url];throw e})
const sample=id=>get('data/'+id+'/sample.json')
const cases={
 hoi:['力与触觉',3.663142,[0,3,1,2],'拉开柜门，受力如何变化？','对照柜门画面、深度和两侧指垫。拖动时间轴，观察力和力矩怎样同时变化。','深度为着色预览。光学触觉显示形变，补偿力仍可能含有惯性分量。'],
 hand:['手物空间',5.33334,[0,2,4,5],'双手如何交接白瓶？','同时看手指和瓶子的位置。两条曲线分别记录左右食指到瓶子参考原点的距离。','HO-Cap 物体参考位姿 × HAND Witness 历史预测。到原点的距离不代表到表面的间隙。'],
 emg:['双腕肌电',7.2,[0,1],'整理衣物，哪只手更活跃？','两条曲线显示双腕表面肌电的均方根。可以在工作区继续对照腕部惯性信号。','EMG-1 公开样例。肌电描述肌肉活动，不能直接换算成抓握力。'],
 umi:['人类示范',8.1,[0,1],'折衣服时，两侧如何配合？','双夹具分别记录视频、位置、姿态和开度。对照两条曲线，看一侧固定时另一侧如何移动。','人手操纵夹具的示范。与机器人执行记录分开采集。'],
 robot:['机器人执行',6.5,[0,1,2,3],'发出的指令，夹爪做到了吗？','从四个视角看双臂摆放烛台。对照左夹指位置和目标，观察执行与命令之间的差异。','FineART 公开真机示范，保留源数据的状态与动作标度。'],
 sim:['双臂仿真',4.7,[0],'交接方块时，右爪何时打开？','在仿真中同时查看右夹爪状态与动作命令，寻找交接前后的变化。','ALOHA Sim 仿真记录，与真机数据分别展示。'],
 bare:['徒手对照',1.74,[0,1],'同一扇柜门，换成徒手呢？','从两个视角看手腕移动和指尖间距变化。与工具开门对照，可以比较操作方式。','独立的一次徒手关门，未与工具操作逐帧配对。']
}
const film=$('film'),dialog=$('cinema')
for(const b of all('[data-time]'))b.onclick=e=>{
 e.preventDefault();stop()
 if(!dialog.open)dialog.showModal()
 film.currentTime=+b.dataset.time
 film.play().catch(()=>{})
}
$('close').onclick=()=>dialog.close()
dialog.onclose=()=>film.pause()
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
function renderArm(d){
 let a=$('arm'),seq=d.rows.map(r=>command(r.right)),hist=seq.slice(45,106).filter(Boolean)
 drawArm(a.getContext('2d'),a.width,a.height,seq[105],hist,.25,.30)
 val('aperture','F105   /   开度 '+Math.round(seq[105].grip*100)+'%')
 $('armFrame').src='feed.jpg'
}
sample('hand').then(d=>{renderArm(d);get('data/hand/bottle.json').then(m=>hero(d,m))}).catch(()=>{$('reset').textContent='F160'})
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
const tab=$('tabs'),slider=$('scrub'),play=$('play')
let active,request=0,playing=false,raf=0
function stop(){
 playing=false;cancelAnimationFrame(raf)
 active?.vs.forEach(v=>v.pause())
 play.textContent='▶';play.setAttribute('aria-label','播放样本')
}
function show(time,seek=false){
 let {d,vs,views,plots}=active
 const t=clamp(time,0,d.duration),row=nearest(d,t)
 active.t=t;slider.value=t;val('now',F(t,3)+' s')
 if(seek)vs.forEach((v,i)=>{
  let tm=mediaTime(d,views[i],Math.min(t,d.duration-.001))
  if(v.readyState>=1)v.currentTime=Math.min(v.duration-.002,tm)
 })
 for(let {values,channel,canvas,out,color,min,max} of plots){
  let value=row[channel.key];out.textContent=Number.isFinite(value)?F(value,channel.unit==='mm'||channel.unit==='N'?2:3)+' '+channel.unit:'缺失'
  graph(canvas,false,max,min,[[values,color]],t/d.duration)
 }
}
function go(t){if(active){stop();show(t,true)}}
function loop(){
 if(!playing||!active)return
 const {d,vs,views}=active,t=vs[0].currentTime
 if(vs[0].ended||t>=d.duration-.002){stop();show(d.rows.at(-1).t,true);return}
 vs.slice(1).forEach((v,i)=>{if(v.readyState>=2&&Math.abs(v.currentTime-mediaTime(d,views[i+1],t))>.09&&!v.seeking)v.currentTime=mediaTime(d,views[i+1],t)})
 if(Math.abs(t-active.t)>.022)show(t)
 raf=requestAnimationFrame(loop)
}
play.onclick=()=>{
 if(!active)return
 if(playing){go(active.vs[0].currentTime);return}
 let a=active;if(a.t>=a.d.duration-.05)show(0,true)
 playing=true;play.textContent='Ⅱ';play.setAttribute('aria-label','暂停样本')
 Promise.all(a.vs.map(v=>v.play())).catch(err=>{if(a===active&&playing&&err.name!=='AbortError'){stop();val('limit','视频未能播放，请打开工作区或重试。')}})
 loop()
}
slider.oninput=()=>go(slider.valueAsNumber)
$('peak').onclick=()=>go(3.66314157)
async function select(id){
 stop()
 const ticket=++request, [label,t,views,task,story,limit]=cases[id]
 all('#tabs button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.id===id))
 let d
 try{d=await sample(id)}catch{if(ticket===request)val('limit','记录暂时无法加载，请重试。');return}
 if(ticket!==request)return
 active?.vs.forEach(v=>{v.removeAttribute('src');v.load()})
 const media=$('media'),holder=$('plots')
 media.replaceChildren();holder.replaceChildren();media.className='media '+({1:'one',2:'two',4:'four'})[views.length]
 val('source',d.source);val('task',task);val('story',story);val('limit',limit)
 $('peak').hidden=id!=='hoi'
 $('inspect').href='workbench.html?sample='+id+(id==='hoi'?'&clip=force':'')+'#studio'
 const vs=views.map((i,j)=>{
  let el=document.createElement('div'),v=document.createElement('video'),txt=document.createElement('span')
  el.className='view';txt.textContent=d.views[i].label
  v.muted=true;v.playsInline=true;v.preload='auto';v.setAttribute('aria-label',txt.textContent)
  v.onloadedmetadata=()=>{if(ticket===request)v.currentTime=mediaTime(d,i,Math.min(active.t,d.duration-.001))}
  v.onerror=()=>{if(ticket===request)val('limit','个别视频加载失败，可重试或进入工作区。')}
  v.src='data/'+id+'/'+d.views[i].file
  el.append(v,txt);media.append(el);return v
 })
 const plots=d.channels.slice(0,2).map((channel,j)=>{
  let el=document.createElement('div'),title=document.createElement('div'),out=document.createElement('output'),canvas=document.createElement('canvas')
  el.className='plot';title.className='pair';title.textContent=channel.label;title.append(out)
  el.append(title,canvas);holder.append(el);canvas.setAttribute('aria-label',channel.label+'，点击定位')
  const values=d.rows.map(r=>r[channel.key]),valid=values.filter(Number.isFinite),color=j?gold:aqua;out.style.color=color
  pick(canvas,1,k=>go(k*d.duration))
  return {channel,values,out,canvas,color,min:Math.min(...valid,0),max:Math.max(...valid)}
 })
 active={d,t,vs,views,plots}
 slider.max=d.duration;val('duration',F(d.duration,1)+' s');show(t,true)
}
Object.entries(cases).forEach(([id,[name]],i)=>{
 const b=document.createElement('button');b.innerHTML='<small>0'+(i+1)+'</small>'+name;b.dataset.id=id;b.onclick=()=>select(id);tab.append(b)
})
select('hoi')
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)go(active.vs[0].currentTime)})
let evidence,gate='A',pos=$('orbitPos'),clip=$('clip')
function pressed(kind,which){all('[data-'+kind+']').forEach(b=>b.setAttribute('aria-pressed',b.dataset[kind]===String(which)))}
function scores(){
 if(!evidence)return
 const set=evidence.summary[gate]
 let bars='',table=''
 for(let [n,s]of Object.entries(set)){
  bars+='<div class="meter"><div class="pair"><b style="color:'+palette[n]+'">'+n+'</b><output>'+F(s.mpjpe)+' mm</output></div><div class="rail"><div style="width:'+s.mpjpe*6+'%;background:'+palette[n]+'"></div></div></div>'
  table+='<tr><td>'+n+'</td>'+[s.mpjpe,s.mpvpe,s.relativeMpvpe,s.tip50].map(x=>'<td>'+F(x)+'</td>').join('')+'<td>'+s.matched+'</td></tr>'
 }
 $('scores').innerHTML=table;$('bars').innerHTML=bars
 val('takeaway','本轮 Orbit 匹配 '+set.Orbit.matched+' 手次，较 Witness 多 '+(set.Orbit.matched-set.Witness.matched)+' 手次。匹配手次的平均关节误差降低 '+F((1-set.Orbit.mpjpe/set.Witness.mpjpe)*100,1)+'%。')
 curve()
}
function curve(){
 if(!evidence)return
 const c=evidence.clips[gate][clip.value]
 pos.max=c.Orbit.curve.length-1
 const i=pos.valueAsNumber
 graph($('series'),true,50,0,['Witness','M6','Orbit'].map(n=>[c[n].curve,palette[n],1.25]),i/+pos.max)
 all('[data-jump]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.jump===clip.value&&Math.abs(i-Number(b.dataset.frame))<=14))
 $('tip').innerHTML='<b>F'+i+'</b>'+Object.entries(c).map(([k,s])=>'<b style="color:'+palette[k]+'">'+k+' '+(s.matches[i]==='0'?'缺失':F(s.curve[i],1))+'</b>').join('')
}
get('evaluation.json').then(d=>{evidence=d;scores()}).catch(()=>val('takeaway','评测数据暂时无法加载。'))
clip.onchange=()=>{pos.value=0;curve()};pos.oninput=curve
pick($('series'),33,t=>{pos.value=Math.round(t*pos.max);curve()})
for(let b of all('[data-g]'))b.onclick=()=>{gate=b.dataset.g;pressed('g',gate);scores()}
for(let b of all('[data-jump]'))b.onclick=()=>{clip.value=b.dataset.jump;curve();pos.value=b.dataset.frame;curve()}
function interp(x,X,Y){
 if(x<=X[0])return Y[0];if(x>=X.at(-1))return Y.at(-1)
 let a=0,b=X.length-1
 while(b-a>1){let m=(a+b)>>1;if(X[m]<=x)a=m;else b=m}
 return Y[a]+(Y[b]-Y[a])*(x-X[a])/(X[b]-X[a])
}
let n=8,archive
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length
function experiment(){
 if(!archive)return
 const rows=archive.rows.filter(x=>x.t>=1.2&&x.t<7.2),t=rows.map(x=>x.t),f=rows.map(x=>x.fn)
 const diff=t.map(s=>Math.abs(interp(s+.06,t,f)-interp(s-.06,t,f))),sm=diff.map((v,i)=>(diff.slice(Math.max(0,i-5),i+6).reduce((a,b)=>a+b,0)/11)**2),floor=mean(sm)*.08
 let sum=0,prob=sm.map(k=>{sum+=k+floor;return sum-(k+floor)/2});prob=prob.map(p=>p/sum)
 function test(adapt){
  const X=Array.from({length:n},(_,i)=>adapt?interp((i+.5)/n,prob,t):1.2+6*(i+.5)/n)
  const Y=X.map(s=>interp(s,t,f)),estimate=t.map(s=>interp(s,X,Y))
  const err=mean(f.map((x,i)=>Math.abs(x-estimate[i]))),pk=Math.max(...Y),col=adapt?aqua:gold
  graph($(adapt?'adaptive':'uniform'),true,24,0,[[f,'#8297a3',1.5],[estimate,col,2]],null,X.map((x,i)=>[(x-1.2)/6,Y[i],col]))
  val(adapt?'metricsB':'metricsA','峰值 '+F(pk)+' N　 ·　平均绝对误差 '+F(err)+' N')
  return {err,pk}
 }
 const a=test(false),b=test(true)
 const peakWinner=a.pk>b.pk?'均匀取样':'加密取样',avgWinner=a.err<b.err?'均匀取样':'加密取样'
 val('verdict','原曲线峰值 '+F(Math.max(...f))+' N。取 '+n+' 个点时，'+peakWinner+'更接近峰值，'+(peakWinner===avgWinner?'整段误差也更小。':avgWinner+'的整段误差更小。'))
 val('num',n);pressed('n',n)
}
sample('hoi').then(d=>{archive=d;experiment()})
for(let b of all('[data-n]'))b.onclick=()=>{n=+b.dataset.n;experiment()}
let rs;window.addEventListener('resize',()=>{clearTimeout(rs);rs=setTimeout(()=>{if(active)show(active.t);curve();experiment()},90)})
