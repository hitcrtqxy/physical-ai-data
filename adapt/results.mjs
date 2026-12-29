import {surface} from '../push/replay.mjs'
const $=id=>document.getElementById(id),qs=s=>Array.from(document.querySelectorAll(s))
const names={base36:'36 点 · 固定',learn36:'36 点 · 在线',base44:'44 点 · 固定',tuned44:'44 点 · 校准',learn44:'44 点 · 在线',known44:'44 点 · 已知'}
const pairs=[['base44','learn44'],['learn36','learn44'],['tuned44','learn44'],['known44','learn44']]
const colors=['#ffc17a','#6ff0d0'],levels=[150,300,750,1500,3000,0]
const q=new URLSearchParams(location.search)
const safe=(v,l,h,fallback)=>v!=null&&Number.isInteger(+v)&&+v>=l&&+v<=h?+v:fallback
let level=q.has('k')&&levels.includes(+q.get('k'))?+q.get('k'):150
let offset=safe(q.get('seed'),level?7300:7400,level?7399:7499,level?7317:7400)%100
let l=Object.hasOwn(names,q.get('l'))?q.get('l'):'base44',r=Object.hasOwn(names,q.get('r'))?q.get('r'):'learn44'
let index=()=>levels.indexOf(level)*100+offset,seed=()=>(level?7300:7400)+offset
let data,active,serial=0,playing=0,time=0,elapsed=0,pos=0,until=0,summary='all'
const cache={},pct=v=>Math.abs(v-.95)<.00051?(v>.95?'>95%':v<.95?'<95%':'95%'):(v*100).toFixed(1)+'%'
const clean=v=>v.toLocaleString('en-US',{maximumFractionDigits:1,useGrouping:false})
const controls=['time','jump']
const url=()=>'?k='+level+'&seed='+seed()+'&l='+l+'&r='+r+'&step='+pos
function updateLink(){
 history.replaceState(null,'',url()+location.hash)
}
for(const select of [$('left'),$('right')]){
 for(const [id,n] of Object.entries(names))select.add(new Option(n,id))
}
const text=(id,value)=>$(id).textContent=value
function selection(){
 $('left').value=l;$('right').value=r;$('level').value=level
 $('seed').min=level?7300:7400;$('seed').max=level?7399:7499;$('seed').value=seed()
 qs('[data-i]').forEach((b,i)=>b.setAttribute('aria-pressed',l===pairs[i][0]&&r===pairs[i][1]))
}
function stop(){
 if(playing)cancelAnimationFrame(playing)
 playing=0;text('play','播放')
}
function toggle(){
 if(!active)return
 if(playing){stop();return}
 if(pos>=until)draw(0)
 time=performance.now();elapsed=0
 text('play','暂停')
 function advance(t){
  elapsed+=Math.max(0,t-time)*+$('speed').value/100
  time=t
  if(elapsed>=1){
   const d=Math.floor(elapsed)
   elapsed-=d;draw(pos+d)
  }
  if(pos>=until)stop()
  else playing=requestAnimationFrame(advance)
 }
 playing=requestAnimationFrame(advance)
}
function jump(i){
 if(!active)return
 stop()
 draw(i);updateLink()
}
function chart(){
 const el=$('plot'),g=el.getContext('2d')
 const W=el.width,H=el.height
 const x=t=>12+t*(W-24)/until
 const y=k=>H-12-(H-24)*Math.log(k/active.min)/Math.log(active.max/active.min)
 g.clearRect(0,0,W,H)
 g.lineWidth=3
 for(let j=0;j<2;j++){
  const {rows}=active.pair[j]
  g.strokeStyle=colors[j];g.beginPath()
  for(let i=0;i<rows.length;i++)g.lineTo(x(i),y(rows[i][6]))
  g.stroke()
 }
 g.strokeStyle='#d2e3ed';g.setLineDash([12,8]);g.lineWidth=2
 g.beginPath();g.moveTo(3,y(active.k));g.lineTo(W,y(active.k));g.stroke()
 g.setLineDash([])
 g.beginPath();g.moveTo(x(pos),0);g.lineTo(x(pos),H);g.stroke()
 for(let j=0;j<2;j++){
  const {rows}=active.pair[j],i=Math.min(pos,rows.length-1)
  g.beginPath();g.arc(x(i),y(rows[i][6]),8,0,Math.PI*2)
  g.fillStyle=colors[j];g.fill()
 }
}
function draw(n){
 pos=Math.max(0,Math.min(Math.round(n),until))
 $('track').value=pos;text('tick',pos+' / '+until)
 for(const [j,x] of ['l','r'].entries()){
  const {rows,run}=active.pair[j],i=Math.min(pos,run.steps)
  surface($(x),rows,i,j)
  text('c'+x,pct(i===run.steps?run.final:rows[i][5]))
  text('s'+x,i===run.steps?(run.ok?'到位':'超时')+' · '+i+' 步':'第 '+i+' 步')
  text('k'+x,'K '+clean(rows[i][6])+(rows[i][7]?' · 规划 '+rows[i][7]+' 号点':rows[i][8]?' · 更新':''))
 }
 chart()
}
async function fetchChecked(path,binary){
 const res=await fetch(path)
 if(!res.ok)throw Error(path)
 return binary?res.arrayBuffer():res.text()
}
async function read(){
 const raw=(await fetchChecked('episodes.csv')).trim().split(/\r?\n/).slice(1)
 const d=Object.fromEntries(Object.keys(names).map(n=>[n,[]]))
 if(raw.length!==3600)throw Error('count')
 for(const line of raw){
  const cols=line.split(','),name=cols.shift(),v=cols.map(Number)
  if(!d[name]||v.length!==16||!v.every(Number.isFinite))throw Error('row')
  const [k,seed,real,ok,steps,peak,final,estimate,measure,plan,count]=v
  const i=d[name].length
  if(levels[Math.floor(i/100)]!==k||seed!==(k?7300:7400)+i%100)throw Error('pair')
  d[name].push({name,k,seed,real,ok,steps,peak,final,estimate,measure,plan,count})
 }
 if(Object.values(d).some(x=>x.length!==600))throw Error('missing')
 return d
}
async function trace(name,idx){
 const run=data[name][idx]
 cache[name]??=fetchChecked(name+'.bin',true).catch(e=>{delete cache[name];throw e})
 const b=new DataView(await cache[name]),base=601*4
 const start=base+b.getUint32(idx*4,true),stop=base+b.getUint32((idx+1)*4,true)
 if(stop-start!==16*(1+run.steps))throw Error('invalid')
 const rows=[]
 for(let p=start;p<stop;p+=16){
   rows.push([...[0,2,4,6].map(j=>b.getInt16(p+j,true)/32),b.getUint16(p+8,true)/1e4,b.getUint16(p+10,true)/6e4,b.getUint16(p+12,true)/5,b.getUint8(p+14),b.getUint8(p+15)])
 }
 return {rows,run}
}
function options(){
 const [a,b]=active.pair.map(v=>v.run)
 const ref=b.measure>=0?b:a
 active.ref=ref
 $('measure').disabled=ref.measure<0
 $('plan').disabled=ref.plan<0
 const k=String(b.real.toFixed(1)).replace(/\.0$/,'')
 text('real','真实 K　'+k)
 const desc=run=>run.steps+' 步'+(run.ok?'到位':'超时')
 const leader=ref===b?'右':'左'
 let hint='左侧 '+desc(a)+'，右侧 '+desc(b)+'。'
 if(ref.measure>=0){
  hint+=leader+'侧在第 '+ref.measure+' 步首次估计'
  hint+=ref.plan>=0?'，第 '+ref.plan+' 步重新规划。':'，本回合没有再次规划。'
  if(ref.measure<=2)hint+='重置后的初始接触已经带来位移。'
 }else hint+='两侧都使用固定参数。'
 if(a.name===b.name)hint='两侧选择了相同策略，动作完全相同。'
 text('caption',hint)
 const losses=[]
 for(let i=0;i<100;i++){
   const j=100*levels.indexOf(level)+i
   if(data[r][j].steps>data[l][j].steps)losses.push(i)
 }
 $('loss').disabled=!losses.length
 text('loss',losses.length?'右侧较慢的例子 · '+losses.length:'本档右侧未更慢')
 $('loss').onclick=()=>{offset=losses.find(v=>v>offset)??losses[0];select('end')}
}
async function select(t=0){
 const ticket=++serial
 stop();selection()
 const box=$('views')
 box.setAttribute('aria-busy','true');box.classList.remove('failed')
 for(const id of controls)$(id).disabled=true
 active=null;text('notice','正在载入两条轨迹…');text('caption','')
 try{
  if(!data){data=await read();summaryTable()}
  if(ticket!==serial)return
  const pair=await Promise.all([l,r].map(n=>trace(n,index())))
  if(ticket!==serial)return
  if(pair[0].rows[0].slice(0,6).join()!==pair[1].rows[0].slice(0,6).join()||pair[0].run.real!==pair[1].run.real)throw Error('mismatch')
  const k=pair[0].run.real
  const estimates=pair.flatMap(x=>x.rows.map(a=>a[6]))
  active={pair,k,min:Math.min(100,k,...estimates)*.88,max:Math.max(3000,k,...estimates)*1.15}
  until=Math.max(...pair.map(a=>a.run.steps))
  $('track').max=until
  box.removeAttribute('aria-busy')
  for(const id of controls)$(id).disabled=false
  text('notice','')
  options()
  draw(t==='end'?until:t==='key'?Math.max(0,active.ref.plan):t)
  if(location.hash==='#compare'||q.get('seed')!==null)updateLink()
 }catch(e){
  if(ticket!==serial)return
  active=null
  box.removeAttribute('aria-busy');box.classList.add('failed')
  for(const id of controls)$(id).disabled=true
  text('notice','未能载入这组数据。')
  const b=document.createElement('button');b.textContent='重新加载';b.onclick=()=>select(t)
  $('notice').append(b)
 }
}
$('left').onchange=()=>{l=$('left').value;select()}
$('right').onchange=()=>{r=$('right').value;select()}
$('level').onchange=()=>{level=+$('level').value;select()}
$('prev').onclick=()=>{offset=(offset+99)%100;select()}
$('next').onclick=()=>{offset=(offset+1)%100;select()}
$('seed').onchange=()=>{offset=(safe($('seed').value,+$('seed').min,+$('seed').max,seed()))%100;select()}
$('play').onclick=toggle
$('track').oninput=()=>{if(active){stop();draw(+$('track').value)}}
$('track').onchange=updateLink
$('measure').onclick=()=>jump(active.ref.measure)
$('plan').onclick=()=>jump(active.ref.plan)
$('end').onclick=()=>jump(until)
$('plot').onclick=e=>{const box=$('plot').getBoundingClientRect();jump(((e.clientX-box.left)/box.width*1260-12)/1236*until)}
$('copy').onclick=async()=>{
 stop();history.replaceState(null,'',url()+'#compare')
 const link=location.href
 try{await navigator.clipboard.writeText(link);text('copy','已复制');setTimeout(()=>text('copy','复制此刻 ↗'),1700)}
 catch{prompt('复制回放链接',link)}
}
for(const b of qs('[data-i]'))b.onclick=()=>{[l,r]=pairs[+b.dataset.i];select('key')}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
new IntersectionObserver(([e])=>{if(!e.isIntersecting)stop()}).observe($('views'))
function summaryTable(){
 const root=$('table')
 const title=document.createElement('h3')
 const tabs=document.createElement('div')
 tabs.className='buttons'
 for(const s of ['all', ...levels]){
  const b=document.createElement('button')
  b.textContent=s==='all'?'五档合计':s===0?'连续随机':s
  b.setAttribute('aria-pressed',s===summary)
  b.onclick=()=>{summary=s;summaryTable();document.querySelector('#table button[aria-pressed=true]').focus({preventScroll:true})}
  tabs.append(b)
 }
 title.textContent='改变真实 K，复核全部策略'
 const tb=document.createElement('table')
 tb.innerHTML='<thead><tr><th>策略 ↗</th><th>成功</th><th>平均步数</th><th>估计误差</th></tr></thead>'
 const body=document.createElement('tbody')
 const stats=[]
 for(const [k,n] of Object.entries(names)){
  const rows=data[k].filter(row=>summary==='all'?row.k!==0:row.k===summary)
  const ok=rows.reduce((s,x)=>s+x.ok,0),steps=rows.reduce((s,x)=>s+x.steps,0)/rows.length
  const errors=rows.map(x=>Math.abs(x.estimate/x.real-1)*100).sort((a,b)=>a-b)
  const error=(errors[rows.length/2]+errors[rows.length/2-1])/2
  stats.push({ok,steps,error,count:rows.length})
  let tr=document.createElement('tr')
  if(k==='learn44')tr.className='best'
  const err=k==='known44'?'已知':error<.005?'<0.01%':error.toFixed(2)+'%'
  tr.innerHTML='<td><button>'+n+' ↑</button></td><td>'+ok+'/'+rows.length+'</td><td>'+steps.toFixed(2)+'</td><td>'+err+'</td>'
  tr.querySelector('button').onclick=()=>{
   level=summary==='all'?150:summary
   l=k==='learn44'?'base44':k;r='learn44'
   history.replaceState(null,'',url()+'#compare')
   $('compare').scrollIntoView()
   select('key')
  }
  body.append(tr)
 }
 tb.append(body)
 const note=document.createElement('p')
 note.className='fine'
 note.textContent='平均步数包含超时。误差是每回合末次估计相对真实 K 的绝对百分比，再取中位数。固定组按采用的常量计算。点策略名称，回到上方比较。'
 const t=document.createElement('p')
 const a=stats[2],b=stats[4],diff=a.steps-b.steps
 t.textContent=(summary==='all'?'五档合计':summary===0?'100 个连续随机条件':'K 为 '+summary)+'，同用 44 个候选位置，在线组与原固定组相比'+(b.ok===a.ok?'成功次数相同':'多成功 '+(b.ok-a.ok)+' 次')+'，每回合平均'+(diff>=0?'少':'多')+'用 '+Math.abs(diff).toFixed(2)+' 步。'
 root.replaceChildren(title,tabs,tb,note,t)
}
function geometry(show){
 const c=$('sites').getContext('2d')
 c.setTransform(2.45,0,0,2.45,225,82)
 c.clearRect(-94,-40,192,203)
 c.fillStyle='#223d4d';c.strokeStyle='#85a2b2';c.lineWidth=1
 c.beginPath()
 for(let p of [[-60,0],[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]])c.lineTo(...p)
 c.closePath();c.fill();c.stroke()
 function line(x,y,X,Y,col){
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=col;c.stroke()
 }
 c.setLineDash([2,2])
 line(0,-20,0,140,'#7893a7')
 line(-65,45,65,45,'#7893a7')
 c.setLineDash([])
 const dot=(x,y,clr,r=1.5)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=clr;c.fill()}
 const base='#adbfcc',green=colors[1]
 for(let x of [-55,-45,-30,-15,0,15,30,45,55])dot(x,0,base)
 for(let sign of [-1,1]){
  for(let v of [4,16,26])dot(sign*60,v,base)
  for(let x of [40,48,55])dot(sign*x,30,base)
  for(let v of [54,65,80,95,105,115])dot(sign*15,v,base)
  if(show){
   for(let v of [45.5,48])dot(sign*15,v,green,1.13)
   for(let y of [0,120])dot(sign*3,y,green,1.4)
   let x=sign*20
   line(sign*49,45.5,x,45.5,green)
   line(x,45.5,x+sign*5,42,green)
   line(x,45.5,x+sign*5,49,green)
  }
 }
 for(let x of [-11,0,11])dot(x,120,base)
 dot(0,45,'#fff',2.7)
 $('toggle').setAttribute('aria-pressed',show)
 text('toggle',show?'隐藏新增位置':'显示新增位置')
}
$('toggle').onclick=()=>geometry($('toggle').getAttribute('aria-pressed')!=='true')
geometry(true)
select(safe(q.get('step'),0,300,'key'))
