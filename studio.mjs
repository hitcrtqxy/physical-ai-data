import {records,loadRecord,folder} from './records/io.mjs'
import {mediaTime,nearest,clamp} from './core.mjs'
import {camera,cameraNames,identity,stamp,measure} from './inspect/evidence.mjs'
import {portrait} from './portrait.mjs'
const $=s=>document.getElementById(s),all=s=>Array.from(document.querySelectorAll(s)),set=(i,v)=>$(i).textContent=v
const aqua='#78efd1',amber='#ffbd7d',blue='#9ed1ff'
const press=(k,a)=>all('[data-'+k+']').forEach(el=>el.setAttribute('aria-pressed',el.dataset[k]===String(a)))
const fmt=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—'
const params=new URLSearchParams(location.search)
const signal=(f,key)=>{let s=0;return (...args)=>{const k=++s;return f(()=>s===k,...args).catch(e=>{console.error(e);if(k===s&&key)set(key,'载入失败，请点击其他选项后重试。')})}}
function near(id,init,margin='350px'){
 const ob=new IntersectionObserver(es=>{if(es[0].isIntersecting){ob.disconnect();Promise.resolve(init()).catch(e=>console.error(id,e))}},{rootMargin:margin});ob.observe($(id))
}
const moving=!matchMedia('(prefers-reduced-motion: reduce)').matches
function videoTo(v,time){
 v._goal=Math.max(0,time)
 if(!v._seeker){
  v._seeker=true
  v.addEventListener('loadedmetadata',()=>videoTo(v,v._goal))
  v.addEventListener('seeked',()=>{if(v._goal!=null&&v.paused)videoTo(v,v._goal)})
 }
 if(v.readyState>=1&&Number.isFinite(v.duration)&&!v.seeking&&Math.abs(Math.min(v._goal,v.duration-.001)-v.currentTime)>.0004){
  v.currentTime=Math.min(v._goal,v.duration-.001)
 }
}
const openMenu=v=>{$('nav').classList.toggle('show',v);$('menu').setAttribute('aria-expanded',v);$('menu').textContent=v?'✕':'☰'}
$('menu').onclick=()=>openMenu(!$('nav').classList.contains('show'))
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))openMenu(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')openMenu(false)})
const nav=all('nav a')
function updateNav(){
 const current=nav.filter(a=>$(a.hash.slice(1)).getBoundingClientRect().top<230).at(-1)
 nav.forEach(a=>a.classList.toggle('active',a===current))
}
document.addEventListener('scroll',updateNav,{passive:true});updateNav()
const film=$('film'),player=film.querySelector('video')
all('[data-film]').forEach(b=>b.onclick=()=>{
 stop(); $('bodyFrame').contentWindow?.postMessage({type:'body-stop'},location.origin)
 if(!film.open)film.showModal();player.currentTime=Number(b.dataset.film);player.play().catch(()=>{})
})
$('close').onclick=()=>film.close();film.onclose=()=>player.pause()
film.onclick=e=>{if(e.target===film)film.close()}
function hero(){
 const model=$('model'),pic=$('photo'),toggle=$('look'),cover=document.querySelector('.cloud')
 const ctx=model.getContext('2d')
 let yaw=-.76,tilt=.16,p,draw,loading
 function paint(){
  if(!draw){
   loading??=Promise.all([loadRecord('hand'),fetch('data/hand/bottle.json').then(r=>r.json())]).then(([d,m])=>{draw=portrait(d.rows[160],m);if(p||yaw!==-.76||tilt!==.16)paint()}).catch(()=>{loading=null})
   return
  }
  const w=Math.max(300,Math.min(1320,Math.round(model.clientWidth*1.45)))
  model.width=w;model.height=w*928/1360;draw(ctx,w,model.height,yaw,tilt,-.14,.91);cover.style.visibility='hidden'
 }
 const reset=()=>{yaw=-.76;tilt=.16;ctx.clearRect(0,0,model.width,model.height);cover.style.visibility='visible'}
 $('reset').onclick=reset
 toggle.onclick=()=>{
  pic.hidden=!pic.hidden;model.hidden=!pic.hidden;toggle.setAttribute('aria-pressed',!pic.hidden)
  toggle.firstElementChild.src=pic.hidden?'f160.webp':'hands.webp'
  toggle.lastElementChild.textContent=pic.hidden?'同帧实拍 ⇄':'同帧重建 ⇄'
  $('reset').hidden=!pic.hidden;set('cap',pic.hidden?'HAND　/　双手重建':'HO-Cap　/　侧面实拍')
 }
 model.onpointerdown=e=>{model.setPointerCapture(e.pointerId);p=[e.clientX,e.clientY,yaw,tilt];paint()}
 model.onpointermove=e=>{if(p){yaw=p[2]+(e.clientX-p[0])*.011;tilt=p[3]+(e.clientY-p[1])*.011;paint()}}
 model.onlostpointercapture=model.onpointercancel=()=>p=null
 model.onkeydown=e=>{if(e.key==='Enter')reset();if(!e.key.startsWith('Arrow'))return;e.preventDefault();yaw+=e.key==='ArrowLeft'?-.13:e.key==='ArrowRight'?.13:0;tilt+=e.key==='ArrowUp'?-.13:e.key==='ArrowDown'?.13:0;paint()}
 if(navigator.connection?.saveData!==true) setTimeout(()=>loadRecord('hand').catch(()=>{}),1500)
}
hero()

const groups=[
 ['力与触觉','hoi bare'],['手物空间','hand'],['双腕肌电','emg'],['人类示范','umi'],['真机操作','battery tape towel fork cabinet robot'],['双臂仿真','sim']
].map(([n,s])=>[n,s.split(' ')])
const desc={
 hoi:['拉开柜门，哪一刻最费力？','右下角是夹具两侧的触觉图，亮度与纹理随接触变化。补偿力模也可能包含惯性分量。','Hoi!　/　外部画面、深度、双侧触觉、六轴力与力矩'],
 hand:['两根食指一起靠近瓶子，哪一刻最近？','两条曲线分别表示左右食指尖到瓶体参考原点的距离。找出两者之和最小的时刻。这个距离不能直接证明接触。','HO-Cap × HAND　/　训练样例离线预测，物体来自参考标注'],
 bare:['徒手关柜门，指距怎样变化？','用右腕速度和指距对照徒手操作。部分时刻缺少有效关节，曲线在这些位置断开。','Hoi!　/　独立的徒手关门记录，与工具操作分开采集'],
 emg:['整理衣物时，哪只手更活跃？','双腕肌电显示肌肉活动，不能直接换算成力。切换手腕镜头，对照腕部动作。','EMG-1　/　100 毫秒居中窗口，离线 RMS 包括之后约 50 毫秒的信号'],
 umi:['折衣时，两只夹具怎样配合？','对比两侧的开度。看一侧固定衣物时，另一侧如何移动。','UMI　/　人手操纵夹具的示范，含位置、姿态与开度'],
 robot:['夹爪动作跟上指令了吗？','对照左夹指位置和指令，切换四个相机观察摆放烛台时的变化。','FineART　/　双臂实机记录，含状态、命令与任务阶段'],
 sim:['方块交接，右爪何时松开？','沿着右爪的指令和实际开度，定位动作切换的时刻。再看同类示范怎样训练出双臂策略。','ALOHA Sim　/　公开仿真示范第 0 局，50 Hz、14 维状态和动作']
}
const realIds=groups[4][1].slice(0,5)
const rec=$('recVid'),take=$('take'),scrub=$('scrub'),select=$('view')
let current,idx=0,view=0,opening=true,revealed=false,track
function stop(){rec.pause();set('play','▶');$('play').setAttribute('aria-label','播放')}
function media(d,v){return new URL(d.views[v].file,folder(d.id)).href}
function spark(d,key,col){
 const series=d.rows.map(r=>r[key]),a=series.filter(Number.isFinite),lo=Math.min(...a),hi=Math.max(...a)
 let path='',pen=false
 series.forEach((v,i)=>{
  if(!Number.isFinite(v)){pen=false;return}
  path+=(pen?'L':'M')+fmt(i/(series.length-1)*700,1)+' '+fmt(54-(v-lo)/(hi-lo||1)*48,1);pen=true
 })
 return '<svg viewBox="0 0 700 60" preserveAspectRatio="none"><path d="M0 30H700" stroke="#263944"/><path fill="none" d="'+path+'" vector-effect="non-scaling-stroke" stroke-width="1.4" stroke="'+col+'"/><path class="cursor" d="M0 0V60" stroke="white" stroke-width="2"/></svg>'
}
function traces(){
 const d=current
 $('signals').innerHTML=d.channels.slice(0,2).map((c,j)=>'<label>'+c.label+'<b style="color:'+[aqua,amber][j]+'"></b></label>'+spark(d,c.key,[aqua,amber][j])).join('')
 all('#signals svg').forEach(svg=>svg.onclick=e=>{stop();const r=svg.getBoundingClientRect();move(Math.round((e.clientX-r.left)/r.width*(d.rows.length-1)))})
}
function move(n,seek=true){
 const d=current;if(!d)return
 idx=clamp(+n,0,d.rows.length-1);scrub.value=idx
 const row=d.rows[idx],t=row.t
 if(seek)videoTo(rec,mediaTime(d,view,t))
 set('time',fmt(t,3));$('workrec').href='records/?record='+d.id+'&t='+t+'&view='+view
 all('#extra video').forEach(v=>videoTo(v,mediaTime(d,+v.dataset.v,t)))
 if(!$('traces').hidden){
  all('#signals b').forEach((b,i)=>{const c=d.channels[i];b.textContent=fmt(row[c.key],3)+' '+c.unit})
  all('.cursor').forEach(q=>q.setAttribute('transform','translate('+700*idx/(d.rows.length-1)+' 0)'))
 }
 const a=$('route')
 if(realIds.includes(d.id)){
  a.href='#experiment';a.textContent=idx>=d.rows.length-5||d.id==='towel'&&idx<15?'在最近可用帧预测开度 ↓':'预测这一步之后的开度 ↓'
 }else if(d.id==='hoi'){
  const ix=clamp(idx-31,0,d.rows.length-97)
  a.href='records/?record=hoi&t='+t+'&span='+ix+','+(ix+96)+'#sample'
  a.textContent='用附近 97 行做采样实验 ↗'
 }
}
function changeView(){
 stop()
 const d=current;view=Number(select.value)
 rec.poster=new URL('cover.jpg',folder(d.id)).href;rec.src=media(d,view);rec.preload='auto'
 set('recSource',d.source+' · '+d.views[view].label)
 $('extra').innerHTML=(d.id==='hoi'?[1,2]:d.id==='umi'?[1-view]:[]).filter(v=>v!==view).map(v=>'<button data-v="'+v+'"><video muted playsinline preload="auto" data-v="'+v+'" src="'+media(d,v)+'"></video>'+d.views[v].label+'</button>').join('')
 all('#extra button').forEach(b=>b.onclick=()=>{select.value=b.dataset.v;changeView()})
 move(idx)
}

function challenge(){
 revealed=false;$('traces').hidden=true;$('blind').hidden=false
 const a=opening?1.2:10.2
 track=current.rows.reduce((k,r,i)=>r.t>=a&&r.t<a+6&&(k<0||r.fn>current.rows[k].fn)?i:k,-1)
 set('question',opening?'拉开柜门，哪一刻最费力？':'关上柜门，哪一刻最费力？')
 set('hint','播放或拖动时间轴，在 '+a+'–'+fmt(a+6,1)+' 秒之间选出你认为力最大的时刻。下方两幅小图显示夹具两侧的触觉。')
 set('retry',opening?'再试关门':'再试开门')
}
function reveal(guess){
 if(current?.id!=='hoi')return
 stop();revealed=true;$('traces').hidden=false;$('blind').hidden=true
 const r=current.rows[track],t=current.rows[idx].t,a=opening?1.2:10.2
 const s=t<a||t>=a+6?'选择在窗口外。':'你选了 '+fmt(t,3)+' s，相差 '+Math.round(1000*Math.abs(t-r.t))+' ms。'
 set('hint',(guess?s:'')+'这一段的峰值是 '+fmt(r.fn)+' N，出现在 '+fmt(r.t,3)+' s。')
 move(guess?idx:track)
}
const showRec=signal(async(ok,id)=>{
 stop();const g=groups.findIndex(x=>x[1].includes(id))
 if(g<0)return
 press('g',g)
 const d=await loadRecord(id);if(!ok())return
 current=d
 take.innerHTML=groups[g][1].map(s=>'<option value="'+s+'">'+records[s][0]+'</option>').join('')
 take.value=id;take.disabled=take.length<2
 select.innerHTML=d.views.map((v,i)=>id==='hand'&&i===2?'':'<option value="'+i+'">'+v.label+'</option>').join('')
 select.disabled=select.length<2
 const [title,text,source]=desc[id]||['指令改变后，夹爪动了多少？','看右夹爪指令与状态的差异，再预测 100 毫秒后的开度。',d.source+' / 右爪实机记录，控制量沿用原标度']
 set('question',title);set('hint',text);set('origin',source)
 idx=d.rows.indexOf(nearest(d,id==='hoi'?2.58:records[id][1]))
 scrub.max=d.rows.length-1;set('dur',fmt(d.duration)+' s')
 traces();set('jump',id==='hoi'?'跳到力峰':id==='hand'?'定位最近时刻':'定位第一条曲线峰值')
 $('retry').hidden=id!=='hoi'
 if(id==='hoi'){opening=true;challenge()}
 else{$('traces').hidden=false;$('blind').hidden=true;revealed=true}
 const a=$('route')
 a.hidden=![...realIds,'hand','sim','hoi'].includes(id)
 if(id==='hand'){a.href='#interaction';a.textContent='用这段手势提起负载 ↓'}
 if(id==='sim'){a.href='#policy';a.textContent='看双臂策略 ↓'}
 changeView()
},'hint')
$('categories').innerHTML=groups.map(([title,keys],g)=>'<button data-g="'+g+'"><img loading="lazy" alt="" src="'+new URL('cover.jpg',folder(keys[0])).href+'">'+title+'</button>').join('')
for(const b of all('[data-g]'))b.onclick=()=>showRec(groups[b.dataset.g][1][0])
take.onchange=()=>showRec(take.value)
select.onchange=changeView
$('guess').onclick=()=>reveal(true);$('skip').onclick=()=>reveal(false)
$('retry').onclick=()=>{stop();opening=!opening;challenge();move(opening?200:1130)}
$('jump').onclick=()=>{stop();const d=current,k=d.channels[0].key;if(d.id==='hand'){move(d.rows.reduce((j,r,i)=>r.dR+r.dL<d.rows[j].dR+d.rows[j].dL?i:j,0));return}move(d.id==='hoi'?track:d.rows.reduce((j,r,i)=>Number.isFinite(r[k])&&(!Number.isFinite(d.rows[j][k])||r[k]>d.rows[j][k])?i:j,0))}
scrub.oninput=()=>{stop();move(+scrub.value)}
let tick
function sync(){
 if(rec.paused)return
 const d=current,v=d.views[view]
 let t=rec.currentTime
 if(v.srcNs&&['hoi','bare'].includes(d.id)){
  const i=clamp(Math.floor(t*v.fps),0,v.srcNs.length-1);t=(Number(v.srcNs[i])-Number(d.rows[0].src))*1e-9+d.rows[0].t
 }
 move(d.rows.indexOf(nearest(d,t)),false)
 tick=requestAnimationFrame(sync)
}
$('play').onclick=async()=>{
 if(!current)return
 if(!rec.paused){stop();return}
 if(rec.ended||idx>=current.rows.length-1)move(0)
 rec._goal=null
 try{await rec.play();set('play','Ⅱ');$('play').setAttribute('aria-label','暂停');cancelAnimationFrame(tick);sync()}catch{}
}
rec.onended=stop;rec.onclick=()=>$('play').click()
new IntersectionObserver(es=>{if(!es[0].isIntersecting)stop()}).observe(rec)
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
$('route').onclick=()=>{
 stop()
 if(realIds.includes(current.id))startPredict(current.id,idx)
 if(current.id==='sim'){task='transfer_cube';updateSim()}
}
near('viewer',()=>{if(!current)return showRec('hoi')},'150px')

function joints(cv,r,cam,target=null,one=false){
 const ctx=cv.getContext('2d')
 ctx.clearRect(0,0,640,480)
 for(const side of (one?['right']:['right','left'])){
  const p=r[side].map(q=>cam.project(q))
  ctx.strokeStyle=side==='right'?aqua:blue;ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=2.25
  for(let i=1;i<=20;i++){
   const a=p[i%4===1?0:i-1],b=p[i];if(!a||!b)continue
   ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()
   ctx.beginPath();ctx.arc(...b,3.1,0,Math.PI*2);ctx.fill()
  }
  if(target&&side==='left'&&p[target]){
   for(const [col,w] of [['#061016',7],['#fff',3]]){
    ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.arc(...p[target],14,0,Math.PI*2);ctx.stroke()
   }
  }
 }
}
let mode='raw',bodyReady=false,bodyIntent=false,bodyStarted=false,bodySeen=false,bodyData,bCam
const body=$('bodyFrame'),human=$('human')
function bodyAt(n){
 if(!bodyData)return
 videoTo(human,(n+.25)/30)
}
function runBody(){
 if(!bodyReady){bodyIntent=true;return}
 bodyStarted=true
 body.contentWindow.postMessage({type:'body-test',mode},location.origin)
 press('mode',mode);$('controlLink').href='bodies/?mode='+mode
 set('interpret',({
 raw:'每根手指用同样的力度，三指就有更大的总夹力。试着把两边的总夹力调成一样。',
 equal:'在这个导轨模型里，总夹力和摩擦系数相同，能提供的最大摩擦力就相同。两边都滑落了，怎样补救？',
 assist:'检测到向下滑动后，控制器过约 33 毫秒才开始增加夹力。观察两指夹爪能否重新把负载提起。'
 })[mode])
}
near('machine',async()=>{
 body.src=body.dataset.src
 bodyData=await loadRecord('hand');bCam=camera(bodyData.geometry.views.right)
 human.onseeked=()=>{
  const i=clamp(Math.floor(human.currentTime*30),0,359)
  joints($('overlay'),bodyData.rows[i],bCam,null,true);set('inframe',stamp(i))
 }
 human.preload='auto';human.src=media(bodyData,0);bodyAt(138)
})
new IntersectionObserver(es=>{bodySeen=es[0].isIntersecting;if(moving&&bodySeen&&bodyReady&&!bodyStarted)runBody()},{threshold:.26}).observe(body)
all('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;runBody()})
$('rerun').onclick=runBody
let task='insertion',policy='fresh',seed=8000,simReady=false
const sim=$('sim'),rates={insertion:[0,98,98,100,91],transfer_cube:[3,100,100,3,3]}
function updateSim(replay=true){
 const i=['fresh','delay60','delay100','delay125'].indexOf(policy)
 const words=['立即修正','等 1.2 秒再修正','等 2 秒再修正','等 2.5 秒再修正']
 const criterion=task==='insertion'?'插销触及套筒内销':'左夹指触及已离桌的方块'
 press('task',task);press('policy',policy)
 set('delayText',words[i]);set('seed',seed);set('original',rates[task][0]+' / 100');set('improved',rates[task][i+1]+' / 100')
 set('explain','100 个新起点，以'+criterion+'为达标。'+(i===2?'同样等两秒，插销 100 局达标，交接只有 3 局。切换任务，看修正时手臂到了哪里。':'同样的等待时间，在不同任务中可能错过抓取。试试两项任务都等 2 秒。'))
 $('detail').href='learn/?'+new URLSearchParams({task,policy,seed})
 if(simReady)sim.contentWindow.postMessage({kind:'aloha',task,policy,seed,replay},location.origin)
}
all('[data-policy]').forEach(b=>b.onclick=()=>{policy=b.dataset.policy;updateSim()})
all('[data-task]').forEach(b=>b.onclick=()=>{task=b.dataset.task;updateSim()})
$('newSeed').onclick=()=>{seed=8000+(seed+1)%100;updateSim()}
$('simReplay').onclick=()=>updateSim()
near('duel',()=>{sim.src=sim.dataset.src})
addEventListener('message',e=>{
 if(e.origin!==location.origin)return
 if(e.source===body.contentWindow&&e.data?.type==='body-result'){
  const {frame,two,three}=e.data
  if(!Number.isInteger(frame))return
  bodyAt(frame);set('two',two+' mm');set('three',three+' mm')
  if(!bodyReady){bodyReady=true;if(bodyIntent||moving&&bodySeen)runBody()}
 }
 if(e.source===sim.contentWindow&&e.data?.kind==='aloha-ready'){simReady=true;updateSim(false)}
})

// Linearise each calibrated projection at the estimated point, in metre coordinates.
function sensitivity(keys,views,point){
 if(keys.length<2)return Infinity
 let a=0,b=0,c=0,d=0,e=0,f=0
 for(const k of keys){
  const p=views[k].project(point)
  if(!p||p[0]<0||p[0]>640||p[1]<0||p[1]>480)return Infinity
  const j=point.map((_,i)=>views[k].project(point.map((x,l)=>x+(l===i?1e-6:0))).map((x,r)=>(x-p[r])*1e6))
  for(const u of [0,1]){
   const [x,y,z]=j.map(v=>v[u])
   a+=x*x;b+=x*y;c+=x*z;d+=y*y;e+=y*z;f+=z*z
  }
 }
 const det=a*(d*f-e*e)-b*(b*f-e*c)+c*(b*e-c*d)
 return det>0?Math.sqrt((d*f-e*e+a*f-c*c+a*d-b*b)/det)*1000:Infinity
}
function handStudy(d){
 const cams=Object.fromEntries(Object.entries(d.geometry.views).filter(([k])=>identity.cameras[k]).map(([k,c])=>[k,camera(c)]))
 const keys=['center','right','left','extra'],active=new Set(['center','right'])
 const motions=measure({rows:d.rows,split:'train',fps:30})
 const four=$('four'),frame=$('frame')
 let finger=8,best
 for(const k of keys){
  const b=document.createElement('button')
  b.innerHTML='<video preload="auto" playsinline muted src="data/hand/'+identity.cameras[k]+'.mp4"></video><canvas width="640" height="480"></canvas><span></span>'
  b.id='cam-'+k
  const v=b.querySelector('video')
  v.onseeked=()=>joints(b.querySelector('canvas'),d.rows[clamp(Math.floor(v.currentTime*30),0,359)],cams[k],finger)
  b.onclick=()=>{if(active.has(k))active.delete(k);else active.add(k);paint()}
  four.append(b)
 }
 function paint(){
  const n=+frame.value,r=d.rows[n]
  set('stamp',stamp(n));press('f',n)
  for(const k of keys){
   const b=$('cam-'+k),v=b.querySelector('video')
   b.setAttribute('aria-pressed',active.has(k));b.lastChild.textContent=(active.has(k)?'✓　':'＋　')+cameraNames[k]
   videoTo(v,(n+.28)/30)
   if(!v.seeking&&v.readyState>1)joints(b.querySelector('canvas'),r,cams[k],finger)
  }
  const p=r.left[finger],m=motions[n].metrics?.[finger/4-1]
  set('finger',finger===8?'左手食指尖':'左手拇指尖')
  set('fcase',!n?'首帧没有前一时刻可供比较。':('相邻两帧的预测位置相差 '+fmt(m.raw)+' mm。扣除手掌平移，仍相差 '+fmt(m.rel)+' mm。'+(n===285?'这是快速运动，还是重建偏差？':'位移同时包含实际运动和估计误差。')))
  const s=x=>sensitivity(x,cams,p)
  const pairs=keys.flatMap((k,i)=>keys.slice(i+1).map(j=>[k,j])).sort((x,y)=>s(x)-s(y))
  best=pairs[0]
  const list=[['当前机位',s([...active])],['最优双机',s(best)],['全部四机',s(keys)]]
  const max=Math.max(.01,...list.map(a=>a[1]).filter(Number.isFinite))
  $('geo').innerHTML='<small>几何定位不确定度估计　·　越低越好</small>'+list.map(([name,v],i)=>'<label>'+name+'<i class="barbg"><i class="barfill '+(i?'':'gold')+'" style="width:'+(Number.isFinite(v)?100*v/max:0)+'%"></i></i><b>'+fmt(v)+' mm</b></label>').join('')+
    '<small>'+(active.size<2?'请至少选两个机位。':!Number.isFinite(list[0][1])?'所选机位中有目标投影超出画面。':'最佳机位组合　'+best.map(k=>cameraNames[k]).join(' + '))+'</small>'
  $('inspect').href='inspect/?frame='+Math.max(1,n)
 }
 $('bestPair').onclick=()=>{active.clear();best.forEach(k=>active.add(k));paint()}
 $('allCam').onclick=()=>{keys.forEach(k=>active.add(k));paint()}
 $('prevF').onclick=()=>{frame.stepDown();paint()};$('nextF').onclick=()=>{frame.stepUp();paint()}
 frame.oninput=paint
 all('[data-f]').forEach(b=>b.onclick=()=>{frame.value=b.dataset.f;finger=+frame.value===273?4:8;paint()})
 $('f160').onclick=()=>all('[data-f]')[0].click()
 paint()
}
near('four',()=>loadRecord('hand').then(handStudy))

let predData,forecast,row,showTruth=false,versus=false,loaded=null,highlight=null
const predSlide=$('predSlide'),menu=$('predTask')
const label={battery:'安装电池',fork:'餐叉摆盘',cabinet:'双臂提锅',tape:'胶带封盒',towel:'撕厨房纸'}
menu.innerHTML=realIds.map(id=>'<option value="'+id+'">'+label[id]+'</option>').join('')
const startPredict=signal(async(ok,id,n)=>{
 const [d,q]=await Promise.all([loadRecord(id),loaded??=fetch('forecast/results.json').then(r=>r.json())])
 if(!ok())return
 predData=d;forecast=q.clips[id];menu.value=id
 predSlide.min=forecast.start;predSlide.max=forecast.start+forecast.pred.length-1
 $('predictVid').src=media(d,0);$('predictVid').preload='auto'
 set('predTime',d.source+' · 实机示范')
 versus=false;highlight=null
 $('predictVid').poster=new URL('cover.jpg',folder(id)).href
 if(n==null)pick(false);else predict(n)
})
function pick(bad){
 const errors=forecast.pred.map(([s,l,m],i)=>{
  const t=predData.rows[forecast.start+i+5].rs
  return Math.abs(t-s)-Math.abs(t-m)
 })
 const v=bad?Math.min(...errors):Math.max(...errors)
 highlight={index:forecast.start+errors.indexOf(v),bad}
 predict(highlight.index)
}
function predict(n,truth=false){
 showTruth=truth
 const d=predData
 row=clamp(+n,+predSlide.min,+predSlide.max);predSlide.value=row
 const now=d.rows[row],future=d.rows[row+5]
 const caption=highlight?.index===row?(highlight.bad?'片段内误差增加最多':'片段内误差下降最多'):'实机示范'
 set('predTime',d.source+' · '+caption+(truth?' · 后 5 帧':''))
 const p=forecast.pred[row-forecast.start]
 $('actLink').href='forecast/action.html?task='+d.id+'&t='+now.t
 $('predRow').href='records/?record='+d.id+'&t='+now.t
 set('predT',fmt(now.t)+' s')
 videoTo($('predictVid'),(truth?future:now).t+.002)
 set('future',truth?'隐藏实测值 ↺':'显示实测值 →')
 set('failure',versus?'看改善最大的时刻':'看一个反例')
 const values=d.rows.slice(Math.max(0,row-32),row+1)
 const vals=[...values.flatMap(a=>[a.rs,a.rc]),...p,...(truth?[future.rs]:[])]
 const lo=Math.min(...vals)-.015,hi=Math.max(...vals)+.015
 const Y=y=>fmt(92-74*(y-lo)/(hi-lo))
 const graph=(k,col)=>'<path d="'+values.map((a,i)=>(i?'L':'M')+(values.length<=1?260:5+255*i/(values.length-1))+' '+Y(a[k])).join('')+'" stroke="'+col+'" stroke-width="2" fill="none"/>'
 const colors=[blue,'#baa0ff',aqua,'#fff']
 const dot=(v,i)=>'<path d="M260 '+Y(now.rs)+' L308 '+Y(v)+'" stroke="'+colors[i]+'" stroke-width="1.4" stroke-dasharray="'+(i===3?'0':'3 3')+'"/><circle cx="308" cy="'+Y(v)+'" r="'+(i===3?6:3.2)+'" fill="'+(i===3?'none':colors[i])+'" stroke="'+colors[i]+'"/>'
 $('predPlot').innerHTML='<svg viewBox="0 0 350 119" role="img" aria-label="截至当前的状态、指令，虚线为预测结果"><rect x="260" width="70" height="101" fill="#122733"/><path d="M0 55H332M260 0V101" stroke="#3c545b"/>'+graph('rc',amber)+graph('rs','#f6fcff')+p.map(dot).join('')+(truth?dot(future.rs,3):'')+'<g font-size="11"><text x="5" y="115" fill="white">状态</text><text x="48" y="115" fill="'+amber+'">指令</text><text x="230" y="115" fill="white">现在</text><text x="284" y="115" fill="'+aqua+'">+100 ms</text></g></svg>'
 $('predVals').innerHTML=[...p,truth?future.rs:null].map((v,i)=>'<div class="predLine"><span style="color:'+colors[i]+'">'+['仅用状态','指令晚到 100 ms','加入同步指令','实测开度'][i]+'</span><b>'+fmt(v,4)+'</b></div>').join('')
}
$('failure').onclick=()=>{if(predData){versus=!versus;pick(versus);predict(row,true)}}
$('future').onclick=()=>predData&&predict(row,!showTruth)
menu.onchange=()=>startPredict(menu.value)
predSlide.oninput=()=>predData&&predict(predSlide.value,showTruth)
$('predNext').onclick=()=>predData&&predict(row+1,showTruth);$('predBack').onclick=()=>predData&&predict(row-1,showTruth)
near('predict',()=>{if(!loaded)return startPredict('battery')})
if(['#viewStudy','#training-old','#liveArena','#trial'].includes(location.hash))location.replace('previous.html'+location.hash)
if(location.hash==='#credit')document.querySelector('#credit details').open=true
document.querySelector('a[href="#credit"]').onclick=()=>document.querySelector('#credit details').open=true
