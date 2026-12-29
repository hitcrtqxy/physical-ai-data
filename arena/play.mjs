import {limit,xy,norm,wrap,error,forecast,coverage,simulation,setup,stopped} from './core.mjs'
import {paint,drawPad,nearest,graph,graphIndex} from './draw.mjs'
import {createEngine} from './physics/engine.mjs'
import {Camera} from '../weave/camera.mjs'
const $=s=>document.getElementById(s),set=(s,t)=>{if($(s).textContent!==String(t))$(s).textContent=t}
const pct=x=>Math.abs(x-.95)<.0005&&x!==.95?(x>.95?'>95%':'<95%'):(x*100).toFixed(1)+'%'
const q=new URLSearchParams(location.search),embed=q.has('embed'),page=new URL('.',location.href)
const data=async s=>{const r=await fetch(s);if(!r.ok)throw Error('file');return r.json()}
const valid=s=>Number.isInteger(s)&&[5000,10000,20000].includes(Math.floor(s/1000)*1000)&&s%1000<300
const group=s=>s<10000?5000:s<20000?10000:20000
const raw=s=>sets.get(group(s))[s%1000]
const sets=new Map()
let engine,model,starts,sim,rows,base,opts,seed,pos=0,id=17,len=20,timer=0,show=false,branches,hand=false,handRAF=0
const send=()=>{if(embed)parent.postMessage({type:'arena-height',height:document.body.offsetHeight},location.origin)}
new ResizeObserver(send).observe(document.body)
const row=()=>rows[pos],prefix=()=>rows.slice(0,pos+1)
// At the start PushT holds the pusher for three steps. Some initial overlaps
// settle in that interval. Use the same post-hold pose as the actual policy.
const pushState=()=>pos===0?base[Math.min(3,base.length-1)].x:row().x
let urlTimer,lastUrlWrite=-Infinity
function link(){
 const u=new URL(page);u.searchParams.set('seed',seed);u.searchParams.set('inertia',$('body').value)
 u.searchParams.set('point',id+1);u.searchParams.set('length',len)
 $('open').href=u.href
 if(embed)$('open').target='_blank'
 else {
  // A long slider drag can exceed the browser's history mutation rate.
  clearTimeout(urlTimer)
  const replace=()=>{if(u.href+location.hash!==location.href){history.replaceState(null,'',u.href+location.hash);lastUrlWrite=performance.now()}}
  const delay=330-(performance.now()-lastUrlWrite)
  if(delay>0)urlTimer=setTimeout(replace,delay);else replace()
  $('open').href=seed<10000?'study.html?seed='+seed:'study.html?trial='+seed+'#compare';set('open','第一推实验 →')
 }
}
function info(t){set('info',t)}
function reset(s,point=17,length=20){
 if(!sets.has(group(s))){if(!rows)return reset(5006);$('seed').value=seed;info('这组起点未能载入，请刷新重试。');return}
 stop();closeHand();seed=s;$('seed').value=seed
 for(let b of document.querySelectorAll('[data-s]'))b.setAttribute('aria-pressed',+b.dataset.s===s)
 sim=simulation(engine,model,raw(seed),+$('body').value)
 rows=sim.init();base=sim.run(rows);pos=0;id=point;len=length
 info('点积木边缘或放大图选点，调整行程。白色虚线为模型预测，金色箭头表示推动方向。')
 link();invalidate();draw()
}
let forkVersion=0
function invalidate(){closeDuel();forkVersion++;branches=null;$('take').onclick=null;$('fork').hidden=true;set('branch','比较 36 种推法 ↓');send()}
function draw(){
 if(!rows)return
 const r=row(),x=r.x,p=x.slice(2),[d,a]=error(p),done=stopped(r)
 opts=model.options(x)
 const preview=timer||done?null:sim.run(prefix(),{id,length:len},true)
 const startChoice=preview&&pos===0?model.options(pushState())[id]:opts[id]
 paint($('map'),rows,pos,{opts,id,len,preview,startChoice,compare:show?base:null})
 const moving=timer&&r.id>=0
 drawPad($('pad'),opts,moving?r.id:id,moving?r.length:len)
 graph($('curve'),rows,base,pos)
 set('spot',String((timer&&r.id>=0?r.id:id)+1).padStart(2,'0'))
 set('length',Math.round((timer&&r.id>=0?r.length:len)*10)/10)
 $('stroke').value=timer&&r.id>=0?r.length:len
 set('status',done?r.score>.95?'对位成功':'步数用完':timer?r.contact?.count?'接触中':r.src==='human'?'你的选择':r.src==='hold'?'稳定推杆':'策略执行':pos===0?'选择接触点':pos<rows.length-1?'已暂停 · 可接管':'继续下一推')
 set('frame',pos+' / 300');set('dist',d.toFixed(1));set('angle',Math.abs(a).toFixed(1)+'°');set('pct',pct(r.score))
 $('timeline').max=Math.max(1,rows.length-1);$('timeline').value=pos;set('clock',pos+' / '+(rows.length-1))
 $('timeline').disabled=$('play').disabled=$('export').disabled=rows.length<2
 $('undo').disabled=pos===0
 for(let s of ['hint','back','forth','stroke','camera','push','branch','duel'])$(s).disabled=!!timer||done
 $('auto').disabled=done
 set('play',timer?'暂停':'回放')
 set('auto',timer?'暂停并接管':'让策略接力')
 set('push',pos<rows.length-1?'从这里改推 →':'执行这一推 →')
 set('mine','本局 '+(rows.length-1)+' 步')
 set('origin','原策略 '+(base.length-1)+' 步'+(base.at(-1).score>.95?'':' · 超时'))
 if(done)info(r.score>.95?'用 '+pos+' 步完成。'+(base.at(-1).score>.95?pos===base.length-1?'与原策略步数相同。':'比原策略'+(pos<base.length-1?'少':'多')+'用 '+Math.abs(base.length-1-pos)+' 步。':'原策略未在预算内完成。')+'拖回时间轴可以从中途重试。':'300 步内未对齐。拖动时间轴回到关键位置，再换一种推法。')
}
function edit(n=id,v=len){
 if(!rows||timer||stopped(row()))return
 id=(n+36)%36;len=limit(v,.5,35);invalidate()
 const c=model.options(pushState())[id],f=forecast(c,len),a=wrap(f[2]-c.p[2])*180/Math.PI
 info('模型预估这一推将使积木'+(a>0?'顺':'逆')+'时针转动 '+Math.abs(a).toFixed(1)+'°，覆盖率变为 '+pct(coverage(f))+'。执行后可核对实际结果。')
 draw();if(!hand)link()
}
function stop(){clearInterval(timer);timer=0}
function finish(){
 stop();draw()
 if(stopped(row()))return
 const r=row(),start=rows.find(x=>x.move===r.move&&x.src!=='hold')
 if(!start||start.id<0)return
 const before=rows[start.i-1],c=model.options(before.x)[r.id],f=forecast(c,r.length)
 info('这一推预测覆盖 '+pct(coverage(f))+'，执行后为 '+pct(r.score)+'。质心与预测相差 '+norm(xy(f,[0,45]),xy(r.x.slice(2),[0,45])).toFixed(1)+' 单位。可撤回或让策略继续。')
}
function pause(){
 stop();draw()
 const r=row()
 if(!stopped(r)){
  const at=r.id>=0?'　'+(r.src==='human'?'你':'策略')+'选了 '+(r.id+1)+' 号点，行程 '+Number(r.length.toFixed(1))+'。':r.src==='hold'?'正在稳定推杆。':''
  info('停在第 '+pos+' 步。'+at+'可换一个接触点，从这里重试。')
 }
}
function animate(){
 stop();closeHand();invalidate()
 if(pos>=rows.length-1)pos=0
 let last=performance.now(),cursor=pos
 timer=setInterval(()=>{
  const t=performance.now();cursor+=(t-last)*$('speed').value/100;last=t
  const step=Math.min(rows.length-1,Math.floor(cursor))
  if(step!==pos){pos=step;draw()}
  if(pos>=rows.length-1)finish()
 },24)
 info('观察推杆的绕行、接触和转动。随时暂停，可以从当前状态接管。')
 draw()
}
function commit(mode){
 if(timer)return pause()
 if(!rows||stopped(row()))return
 closeHand();rows=sim.run(prefix(),mode?{id,length:len}:null,mode)
 const board=$('map').getBoundingClientRect()
 if(!embed&&board.bottom<board.height*.6)scrollToPart('work')
 animate()
}
function jump(i){
 if(!rows)return
 pos=limit(i,0,rows.length-1);invalidate();closeHand();pause()
}
function scrollToPart(s){
 if(embed)parent.postMessage({type:'arena-jump',offset:$(s).offsetTop,height:document.body.offsetHeight},location.origin)
 else $(s).scrollIntoView({block:'start'})
}
let selectedBranch=0
function chooseBranch(j){
 if(!branches)return
 selectedBranch=j
 for(let [k,b] of [...$('bars').children].entries())b.setAttribute('aria-pressed',j===k)
 const a=branches[j]
 drawPad($('forkPad'),model.options(pushState()),j,len)
 set('which',String(j+1).padStart(2,'0')+' 号点')
 set('picked','推后覆盖 '+pct(a.first)+' · '+(a.ok?a.i+' 步完成':'300 步超时'))
 $('take').onclick=()=>{rows=a.path;id=j;link();scrollToPart('bar');animate()}
}
function fork(){
 closeDuel();closeHand()
 const from=prefix(),v=++forkVersion
 set('branch','正在计算…')
 $('branch').disabled=true
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(v!==forkVersion||from.at(-1)!==row()||timer)return
  branches=opts.map(c=>{
   const path=sim.run(from,{id:c.id,length:len})
   const r=path.at(-1),first=path.findLast(x=>x.move===row().move+1)
   return {path,i:r.i,first:(first||r).score,ok:r.score>.95,j:c.id}
  })
  // Match the ten-decimal precision used by first.csv and the study page.
  const rank=a=>+a.first.toFixed(10)
  const best=branches.reduce((a,b)=>rank(a)>=rank(b)?a:b)
  const fast=branches.reduce((a,b)=>a.ok!==b.ok?b.ok?b:a:a.i<=b.i?a:b)
  const tie=branches.filter(b=>rank(b)===rank(best)).length
  for(let [k,v] of [['peak',best],['fast',fast]]){
   $(k).innerHTML=(k==='peak'?'推后覆盖最高'+(tie>1?' · 并列':''):v.ok?'全程完成最快':'全部超时')+' <span class="pointLabel">'+(v.j+1)+' 号点</span><b>'+pct(v.first)+' / '+(v.ok?v.i+' 步':'超时')+'</b>'
   $(k).onclick=()=>chooseBranch(v.j)
  }
  const timed=branches.filter(a=>!a.ok).length
  set('how','从第 '+pos+' 步分叉，行程固定为 '+Number(len.toFixed(1))+'。只改变下一次的接触点，之后由同一策略接力。步数包含此前动作和绕行。'+(timed?'有 '+timed+' 条分支超时，图中以斜纹标出。':''))
  const max=Math.max(...branches.map(b=>b.i))
  $('bars').replaceChildren(...branches.map(a=>{
   const b=document.createElement('button'),i=document.createElement('i')
   i.style.height=(100*a.i/max)+'%'
   if(!a.ok)b.dataset.timeout=''
   else if(a===fast||a===best)i.style.background=a===fast?'var(--a)':'var(--b)'
   b.title=(a.j+1)+' 号 · '+pct(a.first)+' · '+(a.ok?a.i+' 步':'超时');b.setAttribute('aria-label',b.title)
   b.append(i);b.onclick=()=>chooseBranch(a.j);return b
  }))
  $('fork').hidden=false;chooseBranch(id);send()
  set('branch','比较 36 种推法 ↓');$('branch').disabled=false
  requestAnimationFrame(()=>{if(v===forkVersion)scrollToPart('fork')})
 }))
}
const cam=new Camera($('live'),msg=>set('visual',msg),msg=>{closeHand();info(msg+'。可改用图上选点。')})
function closeHand(){
 if(!hand)return
 hand=false;cancelAnimationFrame(handRAF);cam.close()
 $('live').parentElement.hidden=true;set('camera','手势选点');link()
}
function startHand(){
 if(hand){closeHand();return}
 hand=true;set('camera','关闭镜头');$('live').parentElement.hidden=false
 const hands=[{x:.25,y:.5},{x:.75,y:.5}]
 let last=0,tip=.5,gap=.5
 function next(t){
  if(!hand)return
  if(t-last>90&&cam.model){
   last=t;cam.read(hands,t)
   const k=cam.pts.findIndex(Boolean)
   if(k>=0&&cam.n&&hand){
    tip=.5*tip+.5*cam.pts[k][8][0];gap=.5*gap+.5*hands[k].spread
    const spot=limit(Math.floor(36*(tip-.15)/.70),0,35)
    const amount=limit(Math.round(gap*35),1,35)
    set('visual','食指横移选点，拇指与食指张开增加行程。按执行键确认。')
    if(spot!==id||amount!==len)edit(spot,amount)
   }else set('visual','请将一只手完整放进画面。')
  }
  if(hand)handRAF=requestAnimationFrame(next)
 }
 cam.start();handRAF=requestAnimationFrame(next)
}
function save(){
 const log={format:'physical-ai-push/1',seed,raw:raw(seed),moment:+$('body').value,hz:10,shownStep:pos,
 fields:'x = pusher xy, T origin xy, radians. cmd = absolute PD target. id = zero-based planned contact (-1 otherwise). score = polygon coverage. All units simulated.',
 trajectory:rows}
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(log)],{type:'application/json'}))
 a.href=url;a.download='PushT-'+seed+'-'+(rows.length-1)+'.json';document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),5000)
}
let localLearned,revision=0
function closeDuel(){
 revision++
 $('handoff').hidden=true
 set('duel','比较接力策略 ↓')
 for(const k of ['localPath','rankPath'])$(k).onclick=null
}
async function prepare(){
 const [{fit,improved},r]=await Promise.all([import('./learn.mjs'),fetch('first.csv')])
 if(!r.ok)throw Error('table')
 const examples=(await r.text()).trim().split('\n').slice(1).map(v=>v.split(',').map(Number))
 if(examples.length!==10800)throw Error('missing rows')
 return improved(model,fit(examples,model,engine,starts))
}
async function comparePolicies(){
 closeHand();invalidate()
 const v=revision
 set('duel','计算中…')
 try{
  const learned=await(localLearned??=prepare())
  if(v!==revision||timer||stopped(row()))return
  const from=prefix(),origin=sim.run(from),pred=simulation(engine,learned,raw(seed),+$('body').value).run(from)
  for(let i=from.length;i<pred.length;i++)if(pred[i].src==='policy')pred[i].src='ranking'
  const delta=origin.length-pred.length
  const extra=+$('body').value!==3000?'惯量已改变，超出排序训练设置。':seed<10000?'起点来自模型的训练集合。':'起点未用于训练。'
  const text=origin.at(-1).score>.95&&pred.at(-1).score>.95?(!delta?'两条路线用步相同。':'学习排序'+(delta>0?'节省 ':'多用 ')+Math.abs(delta)+' 步。'):'有路线未能在 300 步内完成。'
  set('context','保留前 '+pos+' 步，从这里重新选点。'+text+extra+'点选一条路线，回到操作台继续。')
  for(const [key,path,label] of [['localPath',origin,'原策略'],['rankPath',pred,'学习排序']]){
   const r=path.at(-1),pick=path.slice(from.length).find(x=>x.id>=0)
   const b=document.createElement('b')
   b.textContent=(r.score>.95?'全程 '+r.i+' 步':'300 步超时')+' →'
   $(key).replaceChildren(label+(pick?' · '+(pick.id+1)+' 号点':''),b)
   $(key).onclick=()=>{rows=path;scrollToPart('bar');animate()}
  }
  graph($('follow'),pred,origin,pos)
  $('explain').href='study.html'+(seed<10000?'?seed='+seed+'#learn':'?trial='+seed+'#compare')
  $('handoff').hidden=false
  set('duel','比较接力策略 ↓')
  requestAnimationFrame(()=>{if(revision===v)scrollToPart('handoff')})
 }catch{localLearned=null;closeDuel();info('未能载入训练表，仍可使用原策略。请刷新后重试。')}
}
async function restore(){
 const file=$('file').files?.[0]
 if(!file)return
 $('file').value=''
 if(timer)pause()
 closeHand()
 function check(ok){if(!ok)throw Error('invalid trace')}
 try{
  check(file.size<1048576)
  const log=JSON.parse(await file.text())
  const {seed:s,trajectory:t,moment:m}=log
  check(valid(s)&&sets.has(group(s))&&log.format==='physical-ai-push/1'&&[3000,1500,750,300,150].includes(m))
  check(Array.isArray(t)&&t.length>=2&&t.length<=301&&log.hz===10&&JSON.stringify(raw(s))===JSON.stringify(log.raw))
  let x=engine.resetRaw(raw(s),m),previous=null
  const rebuilt=t.map(({cmd,id,move,length,score,x:old,src},i)=>{
   check(!previous||!stopped(previous))
   check(Number.isInteger(id)&&id>=-1&&id<36&&Number.isInteger(move)&&move>=0&&move<=i&&Number.isFinite(length)&&Math.abs(length)<=100)
   check(['reset','human','hold','policy','ranking'].includes(src))
   if(i){
    check(Array.isArray(cmd)&&cmd.length===2&&cmd.every(n=>Number.isFinite(n)&&n>=16&&n<=496))
    x=engine.step(cmd)
   }else check(cmd===null)
   const actual=coverage(x.slice(2))
   check(Array.isArray(old)&&old.length===5&&x.every((n,j)=>Number.isFinite(old[j])&&Math.abs(n-old[j])<1e-6))
   check(Number.isFinite(score)&&Math.abs(actual-score)<1e-7)
   return previous={i,cmd,id,move,length,src,x,score:actual,contact:i?engine.contact():null}
  })
  $('body').value=m;reset(s);rows=rebuilt
  jump(Number.isInteger(log.shownStep)?log.shownStep:0)
  info('本机重放核对通过，共 '+(rows.length-1)+' 步。拖动回看，或从任一步继续。')
 }catch{info('未导入。请选择本站导出的完整轨迹，确保每一步的位姿与覆盖率都能通过复算。')}
}

async function start(){
 const [e,d,list]=await Promise.all([createEngine(),data('../push/responses.json'),data('physics/starts.json')])
 engine=e;model=setup(d);starts=list;sets.set(5000,list)
 await Promise.all([[10000,'holdout.json'],[20000,'replication.json']].map(async ([n,file])=>{try{sets.set(n,await data(file))}catch{}}))
 $('duel').onclick=comparePolicies
 $('reload').onclick=()=>$('file').click()
 $('file').onchange=restore
 if([3000,1500,750,300,150].includes(+q.get('inertia')))$('body').value=String(+q.get('inertia'))
 for(let b of document.querySelectorAll('[data-s]'))b.onclick=()=>reset(+b.dataset.s)
 $('body').onchange=()=>reset(seed,id,len)
 $('prev').onclick=()=>reset(seed%1000===0?seed+299:seed-1)
 $('next').onclick=()=>reset(seed%1000===299?seed-299:seed+1)
 $('seed').onchange=()=>{const s=+$('seed').value;if(valid(s))reset(s);else{$('seed').value=seed;info('请选择 5000–5299、10000–10299 或 20000–20299。')}}
 $('seed').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
 $('shuffle').onclick=()=>reset(5000+Math.floor(300*Math.random()))
 $('reset').onclick=()=>reset(seed)
 $('play').onclick=()=>timer?pause():animate()
 $('timeline').oninput=()=>jump(+$('timeline').value)
 // Leave vertical scrolling to the page. Horizontal drags select even the
 // narrow bars on a phone, or scrub the current (possibly shorter) trace.
 function scrub(el,onX){
  let startX=null,dragged=false,lastX
  el.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return
   startX=e.clientX;dragged=false
  }
  el.onpointermove=e=>{
   if(startX===null||!e.isPrimary||!(e.buttons&1))return
   if(!dragged&&Math.abs(e.clientX-startX)<4)return
   if(!dragged){dragged=true;el.setPointerCapture(e.pointerId)}
   lastX=e.clientX;onX(lastX)
  }
  el.onpointerup=e=>{
   if(!e.isPrimary)return
   startX=null
   if(dragged&&lastX!==e.clientX)onX(e.clientX)
  }
  el.onpointercancel=()=>{startX=null;dragged=false}
 }
 const seek=x=>{
  if(rows.length<2)return
  const n=graphIndex($('curve'),x,rows,base)
  if(n!==pos||timer)jump(n)
 }
 $('curve').onclick=e=>seek(e.clientX)
 scrub($('curve'),seek)
 scrub($('bars'),x=>{
  const r=$('bars').getBoundingClientRect()
  const j=limit(Math.floor(36*(x-r.left)/r.width),0,35)
  if(selectedBranch!==j)chooseBranch(j)
 })
 $('bars').onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
  e.preventDefault()
  const index=[...$('bars').children].indexOf(e.target)
  const j=e.key==='Home'?0:e.key==='End'?35:(index+(e.key==='ArrowLeft'?35:1))%36
  chooseBranch(j);$('bars').children[j].focus({preventScroll:true})
 }
 $('prevBranch').onclick=()=>chooseBranch((selectedBranch+35)%36)
 $('nextBranch').onclick=()=>chooseBranch((selectedBranch+1)%36)
 $('forkPad').onclick=e=>{
  const j=nearest(e,$('forkPad'),model.options(pushState()),true)
  if(j!==null)chooseBranch(j)
 }
 $('back').onclick=()=>edit(id-1);$('forth').onclick=()=>edit(id+1)
 $('stroke').oninput=()=>edit(id,+$('stroke').value)
 $('hint').onclick=()=>{const c=model.best(pushState());edit(c.id,c.length)}
 $('push').onclick=()=>commit(true)
 $('auto').onclick=()=>commit(false)
 $('undo').onclick=()=>{
  const last=row().move
  const n=last>1?prefix().findLastIndex(r=>r.move<last):0
  jump(n);rows=prefix();draw();info('已退回第 '+pos+' 步。尝试换一个接触位置。')
 }
 $('ghost').onclick=()=>{show=!show;$('ghost').setAttribute('aria-pressed',show);draw()}
 $('branch').onclick=fork
 $('export').onclick=save;$('camera').onclick=startHand
 for(const el of [$('map'),$('pad')]){
  el.onclick=e=>{if(timer)return pause();const n=nearest(e,el,opts,el===$('pad'));if(n!==null)edit(n)}
 }
 $('map').onkeydown=e=>{
  if(timer||stopped(row()))return
  const keys={ArrowLeft:()=>edit(id-1),ArrowRight:()=>edit(id+1),ArrowUp:()=>edit(id,len+1),ArrowDown:()=>edit(id,len-1),Enter:()=>commit(true)}
  if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]()}
 }
 function suspend(){if(timer)pause();closeHand()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
 window.addEventListener('pagehide',suspend)
 window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&e.data?.type==='lab-suspend')suspend()})
 new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)suspend()}).observe($('work'))
 const pt=+q.get('point'),amount=+q.get('length')
 reset(valid(+q.get('seed'))?+q.get('seed'):5006,Number.isInteger(pt)&&pt>0&&pt<=36?pt-1:17,amount>=.5&&amount<=35?amount:20)
}
start().catch(e=>{
 set('status','未能启动仿真')
 info('浏览器没有成功加载物理引擎或数据。请刷新重试，也可以在策略页查看已完成的回放。')
 $('open').href='../push/';set('open','策略回放 ↗')
 for(const b of document.querySelectorAll('main button,main input,main select'))b.disabled=true
 console.warn(e)
})
