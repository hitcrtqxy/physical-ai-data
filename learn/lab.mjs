import {create,trajectories} from './stage.mjs'
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s))
const url=new URLSearchParams(location.search),embed=url.has('embed'),modes=['nearest','affine','poly','blind','fresh','delay60','delay100','delay125']
const captions=['最近示范','仿射回归','四次回归','保持首帧计划','立即修正','等 1.2 秒','等 2 秒','等 2.5 秒']
const cache={}, data={};let task='insertion',policy='fresh',seed=8000,mode='move',renderer,trace,gen=0,t=0,last=0,angle=.17,elev=.50,zoom=false,playing=false,visible=true,dirty=true,initialized=false
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const position=()=>[mode==='move'?3:modes.indexOf(policy),mode==='move'?modes.indexOf(policy):2]
function caption(i){return captions[i]}
function rate(task,i){return data[task].filter((x,j)=>j%8===i&&x.hit===1).length}
function text(sel,str){$(sel).textContent=str}
function mark(sel,v){$$(sel).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.task===v||b.dataset.mode===v||b.dataset.policy===v)))}
function tell(){
 if(!initialized)return
 const moved=mode==='move',cube=task==='transfer_cube',inds=position()
 const dt=[0,0,0,0,0,1.2,2,2.5][inds[1]]
 if(embed) $('.embedlink').href='./?task='+task+'&policy='+policy+'&seed='+seed
 text('#hint',moved?'0.50 s 移位 35 mm　·　0.70 s 补拍　·　'+(dt+.70).toFixed(2)+' s 开始修正':'同一顶视画面　·　两种生成双臂动作的方法')
 text('#question',moved?(cube?'方块':'插销')+'被挪开，机器人来得及调整吗？':'只看首帧，哪种策略能完成任务？')
 text('#l0',caption(inds[0]));text('#l1',moved?(dt?'补拍后'+caption(inds[1]):'补拍后立即修正'):'四次回归')
 text('#criterion',cube?'交接的成功判据为左侧指定夹指接触到悬空方块。':'插销的成功判据为红色插销触及蓝色套筒内部的销。')
 text('#headline','A 组 '+rate(task,inds[0])+' 次成功，B 组 '+rate(task,inds[1])+' 次。'+(moved?'比较的是一次额外观测带来的调整机会。':'两者使用同一批示范，改变从画面到动作的映射。'))
 let aOnly=0,bOnly=0,both=0
 for(let n=0;n<100;n++){
  const a=data[task][n*8+inds[0]].hit,b=data[task][n*8+inds[1]].hit
  if(a&&b)both++
  else if(a)aOnly++
  else if(b)bOnly++
 }
 text('#paired','仅 A 成功 '+aOnly+'　·　仅 B 成功 '+bOnly+'　·　都成功 '+both+'　·　都失败 '+(100-both-aOnly-bOnly))
 text('#failure',rate(task,inds[1])<100?'找一次 B 组失败 ↗':'找一次 A 组失败 ↗')
 $('#seeds').value=seed
 mark('#tasks button',task);mark('#topics button',mode)
 const show=moved?[3,4,5,6,7]:[0,1,2]
 $('#params').innerHTML=show.filter(i=>i!==2&&i!==3).map(i=>'<button data-policy="'+modes[i]+'">'+caption(i)+'</button>').join('')
 mark('#params button',policy)
 $('#series').innerHTML=show.map(i=>{
  let html='<div class="scores"><span>'+caption(i)+'<strong>'+rate(task,i)+' / 100</strong></span><div class="cells">'
  for(let n=0;n<100;n++){
   let r=data[task][n*8+i],lbl=caption(i)+' · '+r.seed+' · '+(r.hit?'成功':'未触发')
   html+='<button class="dot '+(r.hit?'':'off ')+(seed===r.seed&&inds.includes(i)?'sel':'')+'" data-n="'+r.seed+'" data-i="'+i+'" title="'+lbl+'" aria-label="'+lbl+'"></button>'
  }
  return html+'</div></div>'
 }).join('')
}
let renderPromise
function updateControls(){
 text('#play',playing?'暂停':t>=400?'重放':'播放')
 $('#scrub').value=Math.min(t,400);text('#clock',(Math.min(t,400)*.02).toFixed(2)+' s')
 text('#zoom',zoom?'全景':'特写')
}
function render(){
 if(!renderer||!trace)return
 const inds=position(),frame=Math.min(400,t)
 renderer(inds.map(i=>trace((seed-8000)*8+i,frame)),angle,elev,zoom)
 for(let j=0;j<2;j++){
  const row=data[task][(seed-8000)*8+inds[j]],contact=row.hit===1&&frame>=row.hitFrame
  let label=contact?'触发成功　'+(row.hitFrame*.02).toFixed(2)+' s':frame>=400?'未触发成功':frame>=row.liftFrame&&row.liftFrame>0?'已抬起':mode==='move'&&t>25&&j===0?'沿原计划执行':mode==='move'&&t>25&&j===1?(t<35?'等待补拍':t<35+[0,0,0,0,0,60,100,125][inds[1]]?'等待修正':'执行修正轨迹'):'接近物体'
  text('#s'+j,label);$('#s'+j).dataset.hit=contact?'1':frame>=400?'0':''
 }
 updateControls()
 dirty=false
}
function loop(now){
 if(visible&&trace&&renderer){
  if(playing){
   if(last)t+=Math.min(200,now-last)/20
   if(t>400&&!embed){t=400;playing=false}
   if(t>458&&embed)t=0
   dirty=true
  }
  if(dirty)render()
 }
 last=now;requestAnimationFrame(loop)
}
function error(e){
 console.error(e);$('#loading').hidden=false;$('#loading').textContent='轨迹读取失败。请更新浏览器或刷新重试。'
}
async function change(opt={}){
 const version=++gen
 if(['insertion','transfer_cube'].includes(opt.task))task=opt.task
 if(Number.isInteger(+opt.seed)&&+opt.seed>=8000&&+opt.seed<=8099)seed=+opt.seed
 if(modes.includes(opt.policy)&&!['blind','poly'].includes(opt.policy)){
  policy=opt.policy;mode=modes.indexOf(policy)<2?'static':'move'
 }
 if(!initialized)return
 t=opt.frame??(reduced&&!opt.replay?400:0);playing=opt.frame==null&&(!reduced||opt.replay);dirty=true;last=0;trace=null
 $('#play').disabled=true;$('#loading').hidden=false
 tell();updateControls()
 try{
  const [f,r]=await Promise.all([cache[task]??=trajectories(task),renderPromise])
  if(version!==gen)return
  renderer=r;trace=f;render();$('#play').disabled=false;$('#loading').hidden=true
 }catch(e){error(e)}
}
function jump(opt){change(opt);$('#trial').scrollIntoView({block:'start'})}
$('#topics').onclick=e=>{if(e.target.dataset.mode)change({policy:e.target.dataset.mode==='static'?'nearest':'fresh'})}
$('#params').onclick=e=>{if(e.target.dataset.policy)change(e.target.dataset)}
$('#tasks').onclick=e=>{if(e.target.dataset.task)change(e.target.dataset)}
$('#series').onclick=e=>{const {n,i}=e.target.dataset;if(n)jump({seed:n,policy:modes[i]})}
$('#failure').onclick=()=>{
 const i=position().reverse().find(i=>rate(task,i)<100)
 if(i!=null){
  const a=data[task].filter((r,j)=>j%8===i&&!r.hit)
  jump({seed:(a.find(r=>r.seed>seed)||a[0]).seed})
 }
}
$('#see').onclick=()=>jump({task:policy==='delay100'?(task==='insertion'?'transfer_cube':'insertion'):task,policy:'delay100',frame:135})
$('#seeds').innerHTML=Array.from({length:100},(_,n)=>'<option>'+(n+8000)+'</option>').join('')
$('#seeds').onchange=e=>change({seed:e.target.value})
$('#play').onclick=()=>{if(!playing&&t>=400)t=0;playing=!playing;last=0;dirty=true}
$('#scrub').oninput=e=>{playing=false;t=+e.target.value;dirty=true}
$('#zoom').onclick=()=>{zoom=!zoom;dirty=true}
$('#reset').onclick=()=>{angle=.17;elev=.50;zoom=false;change()}
const canvas=$('canvas')
let start=null
canvas.onpointerdown=e=>{start=[e.clientX,e.clientY,angle,elev];canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{if(start){angle=start[2]-(e.clientX-start[0])*.008;elev=Math.max(.05,Math.min(1.56,start[3]+(e.clientY-start[1])*.008));dirty=true}}
canvas.onlostpointercapture=()=>{start=null}
new ResizeObserver(()=>dirty=true).observe(canvas)
new IntersectionObserver(es=>{visible=es[0].isIntersecting;last=0;dirty=true}).observe(canvas)
window.addEventListener('message',e=>{
 if(e.origin===location.origin&&e.source===parent&&e.data?.kind==='aloha')change({task:e.data.task,seed:e.data.seed,policy:e.data.policy,replay:e.data.replay===true})
})
async function init(){
 change(Object.fromEntries(url));renderPromise=create(canvas);cache[task]=trajectories(task)
 const raw=await (await fetch('runs.csv')).text()
 for(const line of raw.trim().split(/\r?\n/).slice(1)){
  let r=line.split(','),rows=data[r[0]]??=[]
  if(+r[1]!==8000+Math.floor(rows.length/8)||modes[rows.length%8]!==r[2])throw Error('试验数据顺序异常')
  rows.push({seed:+r[1],liftFrame:+r[15],hitFrame:+r[16],hit:+r[17]})
 }
 if(data.insertion.length!==800||data.transfer_cube.length!==800)throw Error('不完整')
 $('#compare').innerHTML=[4,5,6,7].map(i=>'<div class="chart"><span>'+['立即','1.2 秒','2.0 秒','2.5 秒'][i-4]+'</span>'+['insertion','transfer_cube'].map(k=>'<div class="bar" style="--w:'+rate(k,i)+'%">'+rate(k,i)+' / 100</div>').join('')+'</div>').join('')
 initialized=true
 await change()
 if(embed)parent.postMessage({kind:'aloha-ready'},location.origin)
 requestAnimationFrame(loop)
}
init().catch(error)
if(!embed)import('./fit.mjs').catch(e=>{console.warn(e);text('#footnote','小实验读取失败，请刷新重试。')})
