import {createEngine} from './physics/engine.mjs'
import {simulation,setup} from './core.mjs'
import {paint} from './draw.mjs'
const $=id=>document.getElementById(id), put=(id,x)=>$(id).textContent=x
const pct=x=>(100*x).toFixed(1)+'%'
const csv=async path=>(await(await fetch(path)).text()).trim().split('\n').slice(1).map(v=>v.split(',').map(Number))
const json=async path=>(await fetch(path)).json()
let engine,model,starts,examples,test,seq,ids,cut,end,raf,frame=0,first=false
function pause(){cancelAnimationFrame(raf);raf=null;put('run','播放全程 ▷')}
function draw(t){
 first=t===null;frame=first?Math.max(...cut):t
 $('scrub').value=frame
 for(let i=0;i<2;i++){
  let k=first?cut[i]:Math.min(frame,seq[i].length-1)
  const r=seq[i][k]
  paint($('board'+i),seq[i],k,{})
  put('state'+i,'第 '+k+' 步'+(k===seq[i].length-1?' · 达标':''))
  put('val'+i,pct(r.score))
 }
 put('clock',first?'各自首推后':frame+' / '+end)
}
function choose(seed){
 pause()
 const q=examples.slice((seed-5000)*36,(seed-4999)*36)
 const best=q.reduce((a,b)=>a[2]>=b[2]?a:b),fast=q.reduce((a,b)=>a[6]<=b[6]?a:b)
 const sim=simulation(engine,model,starts[seed-5000]),z=sim.init()
 ids=[best[1],fast[1]];seq=ids.map(x=>sim.run(z,{id:x-1,length:20}))
 cut=seq.map(r=>r.findLastIndex(x=>x.move===1));end=Math.max(...seq.map(r=>r.length-1))
 for(let i=0;i<2;i++)put('p'+i,'#'+ids[i])
 $('seed').value=seed;$('scrub').max=end;$('run').disabled=false
 $('change').href='./?seed='+seed+'&point='+ids[0]+'&length=20'
 const delta=best[6]-fast[6]
 put('verdict',delta?'第 '+best[1]+' 号点让覆盖率达到 '+pct(best[2])+'，全程用了 '+best[6]+' 步。第 '+fast[1]+' 号点第一推后覆盖 '+pct(fast[2])+'，只用 '+fast[6]+' 步就达标，节省 '+delta+' 步。':'这次首推覆盖率最高的推法也能用最少的 '+best[6]+' 步完成。')
 if(q.filter(x=>x[2]===best[2]).length>1)$('verdict').append(' 本局有多个位置并列首推最高。')
 const link=new URL(location.href);link.searchParams.set('seed',seed);history.replaceState(null,'',link)
 draw(null)
}
function plot(id){
 const cv=$('chart'),g=cv.getContext('2d')
 $('test').value=id
 g.clearRect(0,0,1500,210)
 g.fillStyle='#4f636f';g.fillRect(0,90,1500,1)
 test.forEach(([seed,,a,,b,,c],i)=>{
  g.fillStyle=a>b?'#70efd0':'#ffbf78'
  g.fillRect(i*5,90,4,(b-a)*1.45)
  if(seed===id){
   g.fillStyle='white';g.fillRect(i*5,0,3,210)
   put('res','起点 '+seed+'　原策略 '+a+' 步 · 排序 '+b+' 步 · 四路 '+c+' 步')
  }
 })
}
let worker
function stop(){worker?.terminate();worker=null;put('train','重新训练并测试 300 局 →')}
function failed(){stop();put('result','未完成，请检查网络和浏览器的 WebAssembly 支持。也可下载测试表和源码离线复算。')}
$('train').onclick=()=>{
 if(worker){stop();put('result','已停止，可重新运行。');return}
 $('track').value=0;put('train','停止计算');put('result','载入 10,800 条训练样本，拟合岭回归…')
 try{worker=new Worker('rerun.mjs',{type:'module'})}catch{failed();return}
 worker.onerror=failed
 worker.onmessage=({data:{n,sums,ok,match,fail}})=>{
  if(fail){failed();return}
  $('track').value=n
  const score=sums.map(v=>(v/n).toFixed(2)).join(' / ')
  put('result',n+' / 300 局　平均步数 '+score+'　成功数 '+ok.join(' / ')+(match!=null?'　逐局核对一致 '+match+' / 300。':''))
  if(match!=null)stop()
 }
}
async function start(){
 ;[engine,model,starts,examples,test]=await Promise.all([createEngine(),json('../push/responses.json').then(setup),json('physics/starts.json'),csv('first.csv'),csv('holdout.csv')])
 for(let i=5000;i<5300;i++)$('seed').add(new Option(i,i))
 $('seed').onchange=()=>choose(+$('seed').value)
 for(let b of document.querySelectorAll('[data-seed]'))b.onclick=()=>choose(+b.dataset.seed)
 for(let b of document.querySelectorAll('[data-test]'))b.onclick=()=>plot(+b.dataset.test)
 $('test').oninput=()=>plot(+$('test').value)
 $('chart').onclick=e=>plot(10000+Math.min(299,Math.floor(e.offsetX/$('chart').clientWidth*300)))
 $('scrub').oninput=()=>{pause();draw(+$('scrub').value)}
 $('cut').onclick=()=>{pause();draw(null)}
 $('end').onclick=()=>{pause();draw(end)}
 $('run').onclick=()=>{
  if(raf){pause();return}
  let t0=performance.now(),start=first||frame>=end?0:frame
  put('run','暂停 Ⅱ')
  const tick=t=>{
   draw(Math.min(end,start+Math.floor((t-t0)/55)))
   if(frame>=end)pause();else raf=requestAnimationFrame(tick)
  }
  raf=requestAnimationFrame(tick)
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 const seed=+new URLSearchParams(location.search).get('seed')
 choose(Number.isInteger(seed)&&seed>=5000&&seed<5300?seed:5006);plot(10175)
}
start().then(comparison).catch(e=>{console.error(e);put('verdict','未能加载回放。请检查连接后刷新，或在下方查看统计和分支表。')})
import {fit,improved,planFour} from './learn.mjs'
const query=new URLSearchParams(location.search)
async function comparison(){
 const [test1,test2,sheet]=await Promise.all([json('holdout.json'),json('replication.json'),csv('ablation.csv')])
 const dec=fit(examples,model,engine,starts),learn=improved(model,dec)
 const zeroCost=new Float64Array(model.coeff.length),rule=improved(model,()=>zeroCost)
 let replay=0,paths,max,divergence
 function halt(){cancelAnimationFrame(replay);replay=0;put('watch','播放 ▷')}
 function update(i){
  $('moment').value=i
  for(let k=0;k<2;k++){
   const key=k?'new':'base',path=paths[k],j=Math.min(i,path.length-1)
   const m=path[j]
   paint($(key+'board'),path,j,{})
   put(key+'id',j===path.length-1?'已达标':m.id<0?'稳定推杆':'选点 #'+(m.id+1)+' · 行程 '+m.length.toFixed(1))
   put(key+'val',pct(m.score));put(key+'Cost',path.at(-1).i+' 步')
  }
  put('time',i+' / '+max)
 }
 function reload(){
  halt()
  const id=+$('checkseed').value,isNew=id>=20000,n=id%10000,selector=$('which'),method=selector.value
  const state=(isNew?test2:test1)[n]
  const s=simulation(engine,model,state),z=s.init(),ref=s.run(z)
  const alt=method==='four'?planFour(s,z,model,dec)[0].path:simulation(engine,method==='rule'?rule:learn,state).run(z)
  const delta=ref.length-alt.length
  paths=[ref,alt];divergence=ref.findIndex((x,i)=>x.id!==alt[i]?.id||x.length!==alt[i]?.length)
  max=$('moment').max=Math.max(ref.length,alt.length)-1
  put('newlabel',selector.selectedOptions[0].text)
  $('split').disabled=divergence<0
  const record=sheet[(isNew?300:0)+n]
  let msg=divergence<0?'两条路线的选点与行程完全相同。':'第 '+divergence+' 步开始选择不同的动作。'+(delta?'右侧全程'+(delta>0?'节省 ':'多用 ')+Math.abs(delta)+' 步。':'两条路线用步相同。')
  if(method==='four')msg+=' 试走四条路线合计 '+test[n][7]+' 步。'
  if(record[2]!==ref.length-1||(method==='four'?test[n][6]:method==='rule'?record[4]:record[6])!==alt.length-1)msg+=' 此设备复算与公开表有差异，请以原表为准。'
  put('trace','起点 '+id+'　'+msg)
  $('intervene').href='./?seed='+id; $('deep').href='?trial='+id+'&mode='+method+'#compare'
  update(divergence<0?Math.floor(max*.55):Math.min(max,divergence+6))
 }
 function load(id){
  const next=id>=20000,base=next?20000:10000
  $('four').disabled=next
  if(next&&$('which').value==='four')$('which').value='learn'
  $('group').value=next?1:0
  if(+$('checkseed').options[0]?.value!==base){
   $('checkseed').replaceChildren()
   for(let j=0;j<300;j++)$('checkseed').add(new Option(j+base,j+base))
  }
  $('checkseed').value=id
  reload()
 }
 $('watch').onclick=()=>{
  if(replay){halt();return}
  pause()
  const first=performance.now(),offset=+$('moment').value===max?0:+$('moment').value
  put('watch','暂停 Ⅱ')
  const go=t=>{
   const step=Math.min(max,offset+Math.max(0,Math.floor((t-first)/50)))
   update(step)
   if(step<max)replay=requestAnimationFrame(go);else halt()
  }
  replay=requestAnimationFrame(go)
 }
 $('split').onclick=()=>{halt();update(divergence)}
 $('final').onclick=()=>{halt();update(max)}
 $('moment').oninput=()=>{halt();update(+$('moment').value)}
 $('group').onchange=()=>load(+$('group').value?20294:10175)
 $('checkseed').onchange=$('which').onchange=reload
 const sync=id=>{plot(id);$('which').value='learn';load(id)}
 $('test').oninput=()=>sync(+$('test').value)
 $('chart').onclick=e=>sync(10000+Math.min(299,Math.floor(e.offsetX/$('chart').clientWidth*300)))
 for(const b of document.querySelectorAll('[data-test]'))b.onclick=()=>sync(+b.dataset.test)
 for(const b of document.querySelectorAll('[data-extra]'))b.onclick=()=>{
  $('which').value='learn';load(+b.dataset.extra);$('compare').scrollIntoView()
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)halt()})
 $('run').addEventListener('click',halt)
 const key=+query.get('trial')
 if(['four','learn','rule'].includes(query.get('mode')))$('which').value=query.get('mode')
 const trial=Number.isInteger(key)&&(key>=10000&&key<10300||key>=20000&&key<20300)?key:10175
 if(trial<20000)plot(trial)
 load(trial)
 if(location.hash==='#compare')$('compare').scrollIntoView()
}
