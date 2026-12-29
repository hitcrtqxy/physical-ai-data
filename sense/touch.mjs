const $=id=>document.getElementById(id), all=s=>Array.from(document.querySelectorAll(s))
const objects=['焊锡丝卷','刷子','螺丝刀'], names=['当前幅值','法向时序','切向时序','融合时序']
const tags=['空载或静止未滑','静止中滑动','释放','抓取','运动中未滑','运动中滑动','其他事件']
const fmt=n=>n.toLocaleString('en-US'), minmax=(n,m)=>Math.max(0,Math.min(m,n))
const key=(t,i)=>[t.group,t.pose,t.exp,i].join('-')
let trials,rows,t,i,model=3,playing=false,threshold=.5,clock,stamp
const cache=new Map(),normal='#72f5d4',shear='#ffc480'
const valid=r=>r.y===0||r.y===4||r.y===5||r.y===1
async function asset(path){
 const res=await fetch(path)
 if(!res.ok) throw Error(path)
 return res
}
function read(x,k){
 const b=k*12,y=x.getUint16(b+4,true),a=x.getUint16(b+6,true),d=x.getUint16(b+8,true)
 return {y,t:x.getUint32(b,true)/1e6,pos:y===1||y===5,s:[x.getUint16(b+10,true)/1e4,a/1e4,d/1e4,(a+d)/2e4]}
}
const g=$('pad').getContext('2d'), W=1440,H=760
const centers=Array.from({length:18},(_,p)=>[W/2+(2.5-Math.floor(p/3))*212,H/2+(1-p%3)*210])
const ring=(c,x,y,r,color,line=0)=>{
 c.beginPath();c.arc(x,y,r,0,2*Math.PI)
 if(line){c.strokeStyle=color;c.lineWidth=line;c.stroke()}else{c.fillStyle=color;c.fill()}
}
function metal(c,x,y,r,palette,light=0){
 const a=c.createRadialGradient(x-light*r/3,y-light*r/2,0,x,y,r)
 palette.forEach((v,j)=>a.addColorStop(j/(palette.length-1),v))
 ring(c,x,y,r,a)
}
function backing(){
 const c=document.createElement('canvas')
 c.width=W;c.height=H;const a=c.getContext('2d')
 const frame=(d,r,colors)=>{
  let grad=a.createLinearGradient(0,d,0,H-d)
  colors.forEach((v,j)=>grad.addColorStop(j/(colors.length-1),v));a.fillStyle=grad
  a.beginPath();a.roundRect(d+8,d,W-2*d-16,H-2*d,r);a.fill()
 }
 frame(14,100,['#57676F','#1a303c','#35454e']);frame(17,98,['#364853','#172c34','#0b1018'])
 frame(30,88,['#03070b','#0b1318','#32464e']);frame(34,84,['#24353d','#18272e','#101b22'])
 for(let x=78;x<W-70;x+=12)for(let y=76;y<H-70;y+=12)ring(a,x,y,1.4,'#97b2bb26')
 for(let x of [81,W-81])for(let y of [75,H-75]){
  metal(a,x,y,22,['#465961','#3b505c','#091117','#00070c','#3b4650'],1)
  ring(a,x,y,8,'#081116');ring(a,x,y,8,'#a4bdc95e',1.5)
 }
 for(const [x,y]of centers){
  metal(a,x,y,95,['#000f12','#000f12','#020d12','#00090D','#132129','#000b0f','#283e49'])
  ring(a,x,y,95,'#52666a',1.25)
  metal(a,x,y,79,['#365662','#294450','#213740','#152a35','#0d1b22'],1)
  ring(a,x,y,79,'#839fa945',1.8);ring(a,x,y,56,'#91abb448',1.5)
  for(let j=0;j<60;j++){
   let f=j*Math.PI/30
   ring(a,x+86*Math.cos(f),y+86*Math.sin(f),j%5?1.15:2.3,'#93a9b673')
  }
 }
 return c
}
const base=backing()
function draw(){
 const source=cache.get(t.file)
 g.clearRect(0,0,W,H);g.drawImage(base,0,0)
 if(!(source instanceof DataView)){
  $('counts').textContent=source===false?'触点载入失败，切换记录重试':'读取 54 路信号…'
  return
 }
 const value=(p,k)=>source.getUint16(2*((t.offset+i)*54+p*3+k),true)-t.baseline[p*3+k]
 for(const [p,[x,y]]of centers.entries()){
  let z=Math.abs(value(p,2)),u=Math.min(1,Math.sqrt(z/6500))
  g.save();g.globalCompositeOperation='lighter'
  if(u>.025){
   let halo=g.createRadialGradient(x,y,0,x,y,155)
   halo.addColorStop(0,'rgba(40,154,106,'+u+')');halo.addColorStop(.48,'rgba(22,92,74,'+u+')');halo.addColorStop(1,'rgba(8,40,24,0)')
   ring(g,x,y,155,halo)
  }
  g.restore()
  metal(g,x,y,7+69*u,['#e6fff8','#79f8d6','#50dab8','#2db69b','#238371'],.8)
  ring(g,x,y,7+69*u,'#abffea',2)
  if(+$('pin').value===p){g.setLineDash([24,12]);ring(g,x,y,100,'#e8f7ff',4);g.setLineDash([])}
  const a=value(p,0),b=-value(p,1),mag=Math.hypot(a,b)
  if(mag>175){
   const len=20+79*Math.min(1,Math.sqrt(mag/18000))
   g.save();g.translate(x,y);g.rotate(Math.atan2(b,a));g.lineJoin='round';g.lineCap='round'
   const arrow=new Path2D();arrow.moveTo(0,0);arrow.lineTo(len,0);arrow.moveTo(len-18,-13);arrow.lineTo(len,0);arrow.lineTo(len-18,13)
   g.strokeStyle='#401d04b0';g.lineWidth=14;g.stroke(arrow);g.strokeStyle=shear;g.lineWidth=9;g.stroke(arrow)
   g.restore()
  }
 }
 $('counts').innerHTML=['X','Y','Z'].map((k,j)=>'<span>'+k+' <b>'+value(+$('pin').value,j)+'</b></span>').join('')
}
$('pad').onclick=e=>{
 const r=e.target.getBoundingClientRect(),d=centers.findIndex(([x,y])=>Math.hypot((e.clientX-r.left)*W/r.width-x,(e.clientY-r.top)*H/r.height-y)<108)
 if(d>=0){$('pin').value=d;draw()}
}
$('pin').onchange=draw
const plot=$('plot').getContext('2d')
function curve(){
 const x=row=>8+2104*(row.t-t.data[0].t)/(t.data[t.n-1].t-t.data[0].t)
 const y=row=>172-154*row.s[model]
 const c=plot;c.clearRect(0,0,2120,218)
 c.fillStyle='#263b45';c.fillRect(8,193,2104,17)
 for(let k=0;k<=10;k++) c.fillRect(8+2104*k/10,10,1.6,164)
 t.data.forEach((r,k)=>{
  const a=(x(r)+x(t.data[k-1]||r))/2,b=(x(r)+x(t.data[k+1]||r))/2
  if(r.active){c.fillStyle=shear;c.fillRect(a,179,b-a+1,9)}
  if(r.pos){c.fillStyle='#e0ebef';c.fillRect(a,193,b-a+1,17)}
  if(!valid(r)){c.fillStyle='#a8b5c51c';c.fillRect(a,10,b-a+1,165);c.fillStyle='#081117';c.fillRect(a,193,b-a+1,17)}
 })
 const path=new Path2D()
 for(const r of t.data)path.lineTo(x(r),y(r))
 c.lineWidth=4;c.strokeStyle=normal;c.lineJoin='round';c.stroke(path);path.lineTo(2112,174);path.lineTo(8,174);path.closePath()
 let grad=c.createLinearGradient(0,0,0,178);grad.addColorStop(0,'#6feccc53');grad.addColorStop(1,'#6feccc05');c.fillStyle=grad;c.fill(path)
 c.beginPath();c.setLineDash([15,11]);c.strokeStyle=shear;c.lineWidth=2;c.moveTo(8,172-154*threshold);c.lineTo(2112,172-154*threshold);c.stroke();c.setLineDash([])
 const r=t.data[i]
 c.fillStyle='#fff';c.fillRect(x(r)-1.5,0,3,218);ring(c,x(r),y(r),10,'#e2faf6');ring(c,x(r),y(r),6,'#176658')
}
function move(e){
 stop()
 const box=$('plot').getBoundingClientRect(),f=minmax((e.clientX-box.left)/box.width,1)
 const target=t.data[0].t+f*(t.data[t.n-1].t-t.data[0].t)
 i=t.data.reduce((acc,r,n)=>Math.abs(r.t-target)<Math.abs(t.data[acc].t-target)?n:acc,0);refresh()
}
$('plot').onpointerdown=e=>{e.target.setPointerCapture(e.pointerId);move(e)}
$('plot').onpointermove=e=>{if(e.target.hasPointerCapture(e.pointerId))move(e)}
$('seek').oninput=()=>{stop();i=+$('seek').value;refresh()}
$('prev').onclick=()=>{stop();i=Math.max(0,i-1);refresh()}
$('next').onclick=()=>{stop();i=Math.min(t.n-1,i+1);refresh()}
function stop(){
 playing=false;$('play').textContent='播放 ▷';cancelAnimationFrame(clock)
}
function tick(tms){
 if(!playing)return
 const prev=i
 while(i+1<t.n && tms-stamp>=(t.data[i+1].t-t.data[i].t)*1000/+$('speed').value){
  stamp+=(t.data[i+1].t-t.data[i].t)*1000/+$('speed').value;i++
 }
 if(i!==prev)refresh()
 if(i===t.n-1){stop();return}
 clock=requestAnimationFrame(tick)
}
$('play').onclick=()=>{
 if(playing)return stop()
 if(i===t.n-1){i=0;refresh()}
 playing=true;stamp=performance.now();$('play').textContent='暂停 Ⅱ';clock=requestAnimationFrame(tick)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
function disagree(r){return valid(r)&&r.pos!==(r.s[model]>=threshold)}
$('alarm').onclick=()=>{
 stop()
 for(let c=1;c<t.n;c++){
  let other=(i+c)%t.n
  if(disagree(t.data[other])){i=other;refresh();return}
 }
}

function refresh(){
 const r=t.data[i],alarm=r.s[model]>=threshold,ok=valid(r),err=disagree(r)
 $('record').textContent=objects[t.group]+' · 摆位 '+t.pose+' · 第 '+t.exp+' 次'
 $('time').textContent=r.t.toFixed(2)+' / '+t.data.at(-1).t.toFixed(2)+' s'
 $('split').textContent=(t.exp%2?'开发记录':'测试记录')+'　·　人工标注为'+tags[r.y]
 $('result').textContent=!ok?'不计分':err?alarm?'误报':'漏报':'一致'
 $('result').className=!ok?'':err?'gold':'mint'
 $('answer').textContent=!ok?tags[r.y]+'阶段':alarm?'模型判断正在滑动':'模型判断没有滑动'
 const a=r.s[1]>=threshold,b=r.s[2]>=threshold
 $('why').textContent=!ok?'此处只展示读数变化，模型没有学习这个类别。':
  (a!==b?a?'法向报警，切向没有报警。':'切向报警，法向没有报警。':a?'法向和切向都在报警。':'法向和切向都没有报警。')+
  (model===3?'两者平均为 ':names[model]+'分数为 ')+r.s[model].toFixed(3)+(alarm?'，达到阈值。':'，低于阈值。')
 all('#indicators button').forEach((el,j)=>{
  el.setAttribute('aria-pressed',j===model)
  el.querySelector('i').style.setProperty('--s',r.s[j]*100+'%')
  el.querySelector('b').textContent=r.s[j].toFixed(3)
 })
 $('ruleState').textContent='规则需 '+$('window').value+' 次，已连续达标 '+r.count+' 次　·　'+(r.active?'已报警':'未报警')+' ↓'
 $('model').textContent=names[model];$('seek').value=i;$('sourceIndex').textContent='源索引 '+(36+6*i)
 $('alarm').disabled=!t.data.some((row,j)=>j!==i&&disagree(row))
 $('prev').disabled=i<=0;$('next').disabled=i>=t.n-1
 all('[data-example]').forEach(el=>el.setAttribute('aria-pressed',key(t,i)===el.dataset.example&&model===3&&threshold===.5))
 draw();curve()
}
async function load(k){
 const [o,p,n,m]=k.split('-').map(Number)
 const record=trials.find(tr=>tr.group===o&&tr.pose===p&&tr.exp===n)
 if(!record||!Number.isInteger(m)||m<0||m>=record.n)return load('2-1-10-396')
 stop();t=record;i=m
 $('object').value=o;$('pose').value=p;$('exp').value=n;$('seek').max=t.n-1
 $('pin').value=o===0?(p===3?11:7):4
 refresh()
 if(!cache.get(t.file)){
  const f=t.file;cache.set(f,true)
  try{
   const buf=await (await asset('pad'+f+'.bin')).arrayBuffer()
   if(buf.byteLength!==trials.filter(r=>r.file===f).reduce((s,t)=>s+t.n*108,0))throw Error('pad')
   cache.set(f,new DataView(buf))
  }catch(e){cache.set(f,false)}
  if(f===t.file)draw()
 }
}
function ap(data,m){
 const ranked=[...data].sort((a,b)=>b.s[m]-a.s[m]);let pos=0,sum=0
 for(let k=0;k<ranked.length;){
  const score=ranked[k].s[m];let p=0
  while(k<ranked.length&&ranked[k].s[m]===score)p+=ranked[k++].pos
  pos+=p;sum+=pos/k*p
 }
 return sum/pos
}
let test=[],p=0,apScores=[]
function filter(){
 test=trials.filter(t=>t.exp%2===0&&(+$('scope').value<0||t.group===+$('scope').value)).flatMap(t=>t.data).filter(r=>valid(r)&&(!+$('motion').value||r.y>=4))
 p=test.filter(r=>r.pos).length
 apScores=names.map((_,m)=>ap(test,m))
}
function board(){
 rulePanel()
 $('cut').value=Math.round(100*threshold)
 document.documentElement.style.setProperty('--cut',threshold*100+'%')
 all('.threshold').forEach(el=>el.textContent=threshold.toFixed(2))
 const n=test.length-p
 $('board').innerHTML='<div class="score"><span>所用信号</span><span>平衡准确率</span><span>AP</span><span>漏报</span><span>误报</span></div>'+
 names.map((title,m)=>{
  let fn=0,fp=0
  for(const r of test){if(r.pos&&r.s[m]<threshold)fn++;if(!r.pos&&r.s[m]>=threshold)fp++}
  const ba=100-50*(fn/p+fp/n)
  if(m===model){$('fail').disabled=!fn;$('fp').disabled=!fp}
  return '<button class="score" aria-pressed="'+(m===model)+'"><span>'+title+'</span><span><strong>'+ba.toFixed(1)+'%</strong><i style="--s:'+ba+'%"></i></span><span>'+apScores[m].toFixed(3)+'</span><span>'+fmt(fn)+'</span><span>'+fmt(fp)+'</span></button>'
 }).join('')
 all('#board button').forEach((el,j)=>el.onclick=()=>{choose(j);all('#board button')[j].focus({preventScroll:true})})
 $('totals').textContent=names[model]+'　/　'+fmt(test.length)+' 个时刻中，人工标注滑动 '+fmt(p)+' 个、未滑动 '+fmt(n)+' 个。'
}
function choose(j){model=j;board();refresh()}
function rules(n){
 const results={events:[],fp:0,prompt:0,late:0}
 for(const tr of trials){
  let count=0,episode
  const include=!(tr.exp%2)&&(+$('scope').value<0||tr.group===+$('scope').value)
  for(const r of tr.data){
   count=r.s[model]>=threshold?count+1:0
   r.active=count>=n
   r.count=count
   if(!include)continue
   if(!valid(r)||(+$('motion').value&&r.y<4)){episode=null;continue}
   if(!r.pos){
    episode=null
    if(r.active)results.fp++
   }else{
    if(!episode){episode={start:r,state:'miss'};results.events.push(episode)}
    if(r.active&&episode.state==='miss'){
     const lag=r.t-episode.start.t
     episode.state=lag<=.20000001?'prompt':'late'
     results[episode.state]++
    }
   }
  }
 }
 return results
}
function rulePanel(){
 const n=+$('window').value
 const unit=rules(1),res=n===1?unit:rules(n)
 const count=res.events.length
 const pct=v=>(100*v/(test.length-p)).toFixed(1)+'%'
 const metric=(v,k)=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>'
 $('config').textContent=names[model]+' · 阈值 '+threshold.toFixed(2)+' · '+$('scope').selectedOptions[0].textContent+' · '+$('motion').selectedOptions[0].textContent
 $('duration').textContent=n+' 次'
 $('eventmetrics').innerHTML=metric((res.prompt+res.late)+' / '+count,'覆盖滑动片段')+metric(res.prompt+' 段','200 ms 内覆盖')+metric(pct(res.fp),'未滑误报比例')
 $('explain').textContent=n===1?'当前只要一次达标就响应。试着调到连续 3 次，观察误报和覆盖数量。':
 '从 1 次调到 '+n+' 次，需要再等约 '+Math.round((n-1)*1000/30)+' ms。未滑误报比例从 '+pct(unit.fp)+' 变为 '+pct(res.fp)+'，前 200 ms 内覆盖到的片段从 '+unit.prompt+' 段变为 '+res.prompt+' 段。'
 $('dots').innerHTML=res.events.map(({start,state},index)=>{
  const tr=start.record
  const name='第 '+(index+1)+' 段 · '+objects[tr.group]+' · 摆位 '+tr.pose+' · 抓取 '+tr.exp+' · '+start.t.toFixed(2)+' s · '+({miss:'未覆盖',prompt:'200 ms 内覆盖',late:'之后才覆盖'})[state]
  return '<button class="'+state+'" title="'+name+'" aria-label="'+name+'" data-key="'+key(tr,start.index)+'"></button>'
 }).join('')
}
$('dots').onclick=e=>{
 const k=e.target.dataset.key
 if(k){load(k);$('case').scrollIntoView()}
}
$('window').oninput=()=>{rulePanel();refresh()}

function jump(pos){
 const other=test.find(r=>r.pos===pos&&disagree(r))
 if(other){load(key(other.record,other.index));$('case').scrollIntoView()}
}
$('fail').onclick=()=>jump(true)
$('fp').onclick=()=>jump(false)
$('cut').oninput=e=>{threshold=+e.target.value/100;board();refresh()}
$('motion').onchange=$('scope').onchange=()=>{filter();board()}
$('reset').onclick=()=>{$('scope').value=-1;$('motion').value=0;$('window').value=3;threshold=.5;filter();choose(3)}
$('download').onclick=e=>{
 const lines=['object,pose,trial,index0,seconds,tag,slip,snapshot,normal,shear,fusion,model,threshold,prediction,consecutive_required,alert']
 for(const r of test){
  const tr=r.record
  lines.push([['SpoolSolder','brush','screwDriver'][tr.group],tr.pose,tr.exp,36+r.index*6,r.t,r.y,+r.pos,...r.s,['snapshot','normal','shear','fusion'][model],threshold,+(r.s[model]>=threshold),$('window').value,+r.active].join(','))
 }
 const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}))
 e.currentTarget.href=url;setTimeout(()=>URL.revokeObjectURL(url),60000)
}
$('share').onclick=async()=>{
 stop()
 const url=new URL(location.href)
 url.search=new URLSearchParams({case:key(t,i),model,cut:Math.round(threshold*100),pin:$('pin').value,need:$('window').value})
 url.hash='case'
 try{
  await navigator.clipboard.writeText(url.href);$('share').textContent='已复制 ✓'
  setTimeout(()=>$('share').textContent='复制这一刻 ↗',2500)
 }catch{prompt('复制这一刻的链接',url.href)}
}
async function init(){
 const [meta,scores]=await Promise.all([asset('trials.json'),asset('scores.bin')])
 trials=await meta.json()
 const blob=new DataView(await scores.arrayBuffer())
 trials.forEach(tr=>tr.data=Array.from({length:tr.n},(_,index)=>({...read(blob,tr.start+index),index,record:tr})))
 for(const [name,size] of [['pin',18],['pose',3],['exp',10]]){
  for(let j=0;j<size;j++){
   const pin='C'+(1+Math.floor(j/3))+'·'+(1+j%3)
   $(name).add(new Option(name==='pin'?pin:j+1,name==='pin'?j:j+1))
  }
 }
 for(const el of [$('object'),$('pose'),$('exp')])el.onchange=()=>load([$('object').value,$('pose').value,$('exp').value,0].join('-'))
 $('indicators').innerHTML=names.map(v=>'<button><span>'+v+'</span><i></i><b></b></button>').join('')
 all('#indicators button').forEach((e,j)=>e.onclick=()=>choose(j))
 $('folds').innerHTML=objects.map((v,n)=>'<div>'+objects.filter(o=>o!==v).join(' + ')+' 训练 <span>→</span> <strong>'+v+' 测试</strong></div>').join('')
 all('[data-example]').forEach(el=>el.onclick=()=>{threshold=.5;model=3;$('window').value=3;board();load(el.dataset.example)})
 const q=new URLSearchParams(location.search)
 if(/^[0-3]$/.test(q.get('model')))model=+q.get('model')
 if(/^([0-9]{1,2}|100)$/.test(q.get('cut')))threshold=+q.get('cut')/100
 if(/^([1-9]|1[0-2])$/.test(q.get('need')))$('window').value=+q.get('need')
 filter();board()
 const loading=load(q.get('case')||'2-1-10-396')
 if(/^([0-9]|1[0-7])$/.test(q.get('pin'))){$('pin').value=+q.get('pin');draw()}
 await loading
}
init().finally(()=>window.labReady?.()).catch(e=>{$('record').textContent='读取失败，请刷新重试';$('answer').textContent='暂时无法打开这份数据';console.error(e)})
