// Runs the browser's local model on raw initial conditions. No reference result
// is read until every episode has stopped. The server receives no outcomes.
import {createEngine} from './engine.mjs'
import {setup,simulation} from '../core.mjs'

const $=id=>document.getElementById(id)
const canvas=$('plot')
const text=(id,v)=>$(id).textContent=v
const sleep=()=>new Promise(resolve=>setTimeout(resolve,10))
const pct=v=>(v*100).toFixed(5)+'%'
let rows=[],index=0,running=false,ticket=0,compared=false

async function get(url,json=true) {
  const r=await fetch(url)
  if(!r.ok) throw Error('HTTP '+r.status)
  return json?r.json():r.text()
}
function plot() {
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.max(devicePixelRatio,1)
  if(!w||!h)return
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)
  const c=canvas.getContext('2d')
  c.scale(d,d)
  const a=30,b=w-5,k=(b-a)/300,base=h-24,scale=(base-12)/300
  c.fillStyle='#a9bdc9';c.strokeStyle='#2b4150';c.font='11px monospace';c.textAlign='right'
  for(const y of [0,100,200,300]){
    const v=base-y*scale
    c.beginPath();c.moveTo(a,v);c.lineTo(b,v);c.stroke()
    c.fillText(y,24,v+4)
  }
  for(const i of [0,100,200,299]){
    c.textAlign=i===0?'left':i===299?'right':'center'
    c.fillText(i+5000,a+k*(i+.5),h-4)
  }
  if(!rows.length){
    c.textAlign='center'
    c.font='13px sans-serif'
    c.fillText(running?'正在准备仿真…':'开始复算后，逐个显示实测步数',(a+b)/2,base-150*scale,b-a-10)
    return
  }
  for(let i=0;i<rows.length;i++){
    const v=rows[i]
    c.fillStyle=!compared?'#77acdc':v.match?'#71efce':'#ffbd81'
    c.fillRect(a+k*i,base,Math.max(k*.82,.8),-v.steps*scale)
  }
  const mid=a+k*(index+.5)
  c.beginPath();c.moveTo(mid,6);c.lineTo(mid,base);c.strokeStyle='#f3f7fb';c.stroke()
  if(rows[index]){
    c.beginPath();c.arc(mid,base-rows[index].steps*scale,3,0,2*Math.PI)
    c.fillStyle='#fff';c.fill()
  }
}
function status(msg) {
  text('status',msg)
  text('done',rows.length+' / 300')
  text('n',rows.length?rows.reduce((a,b)=>a+b.steps,0).toLocaleString('en-US'):'—')
  text('wins',rows.length?rows.filter(r=>r.ok).length:'—')
  text('matches',compared?rows.filter(r=>r.match).length:'—')
  $('save').disabled=!rows.length||running
  text('run',running?'停止计算':rows.length?'重新复算 →':'开始本机复算 →')
  info()
}
function info() {
  plot()
  const r=rows[index],v=$('detail')
  if(!r) {
    text('detail',running?'起点 '+(index+5000)+' 尚未计算。':'点击柱形图或输入编号，核对这次操作的步数和末步覆盖率。')
    return
  }
  const line=(label,x)=>label+' '+(x.ok?'成功':'超时')+' · '+x.steps+' 步 · '+pct(x.end)
  text('detail',line('本机',r))
  if(!compared)return
  const link=document.createElement('a')
  link.href='../../push/?l=direct-17&r=local-0&seed='+(index+5000)+'&step='+r.ref.steps
  link.textContent='查看 Python 右侧轨迹 ↗'
  v.append(document.createElement('br'),line('Python',r.ref),link)
}
function select(i) {
  index=Math.max(0,Math.min(299,Math.round(i)||0))
  $('seed').value=index+5000
  info()
}
canvas.onclick=e=>select((e.offsetX-30)/(canvas.clientWidth-35)*300-.5)
$('seed').onchange=()=>select(+$('seed').value-5000)
$('prev').onclick=()=>select((index+299)%300)
$('next').onclick=()=>select((index+1)%300)
new ResizeObserver(plot).observe(canvas)

$('run').onclick=async()=>{
  const id=++ticket
  if(running){running=false;status('已停止。可以导出已完成的回合。');return}
  rows=[];running=true;compared=false
  status('载入物理引擎、初始状态和局部响应系数…')
  try{
    const [e,starts,coeff]=await Promise.all([createEngine(),get('starts.json'),get('../../push/responses.json')])
    if(id!==ticket)return
    if(starts.length!==300||coeff.length!==36)throw Error('input')
    const model=setup(coeff)
    let t=performance.now()
    for(const start of starts){
      const scene=simulation(e,model,start)
      const last=scene.run(scene.init()).at(-1)
      if(!Number.isFinite(last.score))throw Error('score')
      rows.push({ok:+(last.score>.95),steps:last.i,end:last.score})
      if(performance.now()-t>22){
        status('本机正在逐步仿真，蓝色显示已完成的起点。')
        await sleep()
        if(id!==ticket)return
        t=performance.now()
      }
    }
    status('仿真完成。读取 Python 评测表，逐个起点核对。')
    const csv=await get('../../push/scores.csv',false)
    if(id!==ticket)return
    const refs=new Map()
    for(const line of csv.trim().split(/\r?\n/)){
      const [method,n,seed,ok,steps,,end]=line.split(',')
      if(method!=='local'||n!=='0')continue
      if(![seed,ok,steps,end].every(x=>x&&Number.isFinite(+x)))throw Error('invalid reference')
      refs.set(+seed,{ok:+ok,steps:+steps,end:+end})
    }
    for(const [i,r] of rows.entries()){
      const ref=refs.get(i+5000)
      if(!ref)throw Error('missing reference')
      r.ref=ref
      r.match=+(r.ok===ref.ok&&r.steps===ref.steps&&Math.abs(r.end-ref.end)<1e-6)
    }
    running=false;compared=true
    const misses=rows.filter(r=>!r.match)
    if(misses.length)select(rows.indexOf(misses[0]))
    const max=Math.max(...rows.map(r=>Math.abs(r.ref.end-r.end)))
    status((misses.length?misses.length+' 个起点有差异。':'全部回合通过核对。')+'末步覆盖率最大绝对差为 '+max.toExponential(2)+'。')
  }catch{
    if(id!==ticket)return
    running=false
    status(rows.length===300?'参考数据未能载入，仅显示本机结果，请稍后重试。':'复算未能完成。请检查网络和浏览器的 WebAssembly 支持后重试。')
  }
}
$('save').onclick=()=>{
  const data=['seed,success,steps,end_coverage,python_success,python_steps,python_end_coverage,match']
  for(const [i,r] of rows.entries()){
    data.push([i+5000,r.ok,r.steps,r.end,...(compared?[r.ref.ok,r.ref.steps,r.ref.end,r.match]:['','','',''])].join(','))
  }
  const a=document.createElement('a')
  a.download='pusht-web-'+rows.length+'.csv'
  a.href=URL.createObjectURL(new Blob([data.join('\n')+'\n'],{type:'text/csv'}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
get('verification.json').then(summary=>{
  for(const [k,r] of Object.entries(summary)){
    const tr=document.createElement('tr')
    for(const val of [k,r.runs,r.steps,r.worstError.toExponential(2),r.ctDiff]){
      const td=document.createElement('td');td.textContent=val;tr.append(td)
    }
    $('tbody').append(tr)
  }
}).catch(()=>text('note','无法加载明细，请稍后重试或下载核对结果。'))
plot()
