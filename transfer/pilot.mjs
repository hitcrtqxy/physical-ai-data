import {path,createStage} from './traces.mjs'
const $=id=>document.getElementById(id),set=(id,v)=>$(id).textContent=v
const seeds=[12001,12006,12000,13016]
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
const post=()=>{if(window.parent!==window)parent.postMessage({type:'duet-height',height:document.querySelector('main').offsetHeight+1},location.origin)}
new ResizeObserver(post).observe(document.querySelector('main'))
const rows=async url=>{
 const r=await fetch(url);if(!r.ok)throw Error(url)
 return (await r.text()).trim().split(/\r?\n/).slice(1).map(line=>line.split(','))
}
const intro='观察绿色左爪的受力。点「你来松爪」，在慢放中等对方接稳，再按一次松开蓝色右爪。'
async function boot(){
 const [view,table,pol]=await Promise.all([createStage(document.querySelector('canvas')),rows('timing.csv'),rows('results.csv')])
 let idx=0,state='model',go=false,frames,t=88,prev,handle,visible=false,score='',human,token=0
 const teacher=()=>Math.round(+pol.find(r=>r[1]==='learn'&&+r[0]===seeds[idx])[8]*100)
 const sec=n=>(n/100).toFixed(2)+' s'
 function draw(){
  if(!frames)return
  const i=Math.min(135,Math.floor(t)),r=frames[i]
  view.draw(r)
  set('clock',sec(i*4));set('force','左爪受力　'+Math.min(r[21],r[22]).toFixed(2)+' N')
  set('phase',state==='model'?'反馈策略 · '+sec(teacher())+' 放行':state==='judge'?'你来决定 · ¼ 倍速':state==='your'?'你的选择 · '+sec(human)+' 放行':'未选择')
 }
 function display(){
  set('pause',go?'暂停 Ⅱ':'播放 ▷')
  set('go',state==='judge'?'现在松爪':'你来松爪')
  $('go').classList.toggle('stop',state==='judge')
  schedule()
 }
 function schedule(){
  if(!handle&&visible&&go&&!document.hidden){prev=performance.now();handle=requestAnimationFrame(step)}
 }
 function step(now){
  handle=0;if(!visible||!go||document.hidden)return
  let prevIndex=Math.floor(t)
  t+=Math.min(130,now-prev)/(state==='judge'?160:state==='your'?78:57);prev=now
  if(state==='judge'&&t>=106){
   t=105;state='miss';go=false;set('result','已超过 4.20 秒的选择范围。再试一次，在左爪合拢时点「现在松爪」。');display()
  }
  if(state==='your'&&t>=127){set('result',score);if(t>=135){go=false;display()}}
  if(t>=150)t=0
  if(prevIndex!==Math.floor(t))draw()
  if(go)handle=requestAnimationFrame(step)
 }
 function link(){
  $('more').href='./?seed='+seeds[idx]+'&left=timing&right=learn&frame=86&tick='+(human||328)+'#cases'
 }
 async function load(mode,first,play){
  const k=++token;go=false;$('go').disabled=true
  const tr=mode==='model'?await path('learn',seeds[idx]):await path('timing',idx*31+(mode==='judge'?30:(human-300)/4))
  if(token!==k)return
  frames=tr;t=first;state=mode;go=play;link();draw();$('go').disabled=false;display()
 }
 function model(first=64,start=true){
  set('result',human?'同一个起点。策略在 '+sec(teacher())+' 放行，你选的是 '+sec(human)+'。点「同局并排看」比较两条轨迹。':intro)
  return load('model',first,start)
 }
 $('which').onchange=()=>{idx=+$('which').value;human=null;model()}
 $('model').onclick=()=>model()
 $('go').onclick=()=>{
  if(state!=='judge'){
   set('result','等绿色左爪靠近，观察左下角的受力。请在 3.00 到 4.20 秒内松爪。')
   return load('judge',75,true)
  }
  human=Math.floor(t)*4
  const trial=table[idx*31+(human-300)/4]
  if(+trial[0]!==seeds[idx]||+trial[1]!==human)throw Error('Timing mismatch')
  const ok=trial[5]==='1',diff=(human-teacher())*10
  const text=diff===0?'与策略同时':('比策略'+(diff>0?'晚 ':'早 ')+Math.abs(diff)+' 毫秒')
  score=(ok?'交接成功。':'交接失败。')+'你在 '+sec(human)+' 松爪，'+text+'。'+(ok?'换一种延迟再试。':'看看策略如何等到接稳。')
  set('result','已选择 '+sec(human)+'，正在回放这次独立仿真。')
  return load('your',human/4,true)
 }
 $('pause').onclick=()=>{if(state==='miss')return $('go').click();if(!go&&state==='your'&&t>=134)t=69;go=!go;display()}
 document.addEventListener('visibilitychange',schedule)
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;schedule()}).observe(document.querySelector('article'))
 await model(88,!reduced)
 for(const key of ["which","model","pause"])$(key).disabled=false
 path('timing',0).catch(()=>{})
}
boot().catch(e=>{set('result','无法载入回放。请打开并排对照页。');console.error(e)})
