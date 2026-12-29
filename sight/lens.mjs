import {surface} from '../push/replay.mjs'
const $=id=>document.getElementById(id),all=sel=>Array.from(document.querySelectorAll(sel))
const text=(id,value)=>$(id).textContent=value
const names={single:'单张',periodic:'定期补拍',always:'每次补拍',selective:'按需补拍',clear:'无遮挡'}
const methods=Object.keys(names), figures=all('figure'), archives={},stats={}
const kinds=['都超时','仅右成功','仅左成功','都成功']
const valid=s=>s>=8000&&s<=8099&&Number.isInteger(s),clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
let token=0,records,seed,left,right,step,limit,branch,mode='fit',timer=0,full=false,extra=false,events,split
const cached=method=>archives[method]??=fetch(method+'.bin').then(r=>{
 if(!r.ok)throw Error('archive')
 return r.arrayBuffer()
}).catch(e=>{delete archives[method];throw e})
async function read(method,n){
 const bytes=await cached(method),file=new DataView(bytes)
 let i=(n-8000)*4,p=file.getUint32(i,true),end=file.getUint32(i+4,true),size=file.getUint32(p,true);p+=4
 const [row,vis]=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,p,size)));p+=size
 if(row[0]!==n||row[1]!==method||row[3]!==stats[method][n-8000].ok)throw Error('row mismatch')
 const frames=[]
 for(let j=0;j<=row[4];j++){
  frames.push([0,2,4,6].map(k=>file.getUint16(p+k,true)/64-128).concat(file.getUint16(p+8,true)/10000,file.getUint16(p+10,true)/60000))
  p+=12
 }
 let count=0
 const ds=vis.map(([a,t,area,b,pose,point,pe,ae])=>{
  const f=count;count+=b===1?2:1
  return {a,t,area,b,pose,point,pe,ae,f}
 })
 if(count!==row[8])throw Error('exposure mismatch')
 const image=new Image(),url=URL.createObjectURL(new Blob([bytes.slice(p,end)],{type:'image/png'}))
 try{image.src=url;await image.decode()}finally{URL.revokeObjectURL(url)}
 return {row,ds,frames,image,mask:row[2],steps:row[4],shots:count,ok:row[3]}
}
const raw=document.createElement('canvas');raw.width=raw.height=128
const pen=raw.getContext('2d',{willReadFrequently:true})
let contacts
fetch('../push/responses.json').then(r=>r.json()).then(a=>{
 if(a.length===36){contacts=a;draw()}
}).catch(()=>{})
function cue(c,pose,id,color){
 if(!contacts?.[id])return
 const [u,v,n,m]=contacts[id],[x,y,t]=pose
 c.save();c.translate((x+.5)/4,(y+.5)/4);c.rotate(t);c.scale(.25,.25)
 c.translate(u,v);c.rotate(Math.atan2(m,n));c.lineCap='round';c.lineJoin='round'
 for(const [w,col] of [[8,'#07111b'],[4,color]]){
  c.beginPath();c.moveTo(-9,0);c.lineTo(21,0);c.moveTo(13,-7);c.lineTo(21,0);c.lineTo(13,7)
  c.strokeStyle=col;c.lineWidth=w;c.stroke()
 }
 c.restore()
}
function tint(){
 const image=pen.getImageData(0,0,128,128),p=image.data
 for(let i=0;i<p.length;i+=4){
  const r=p[i],g=p[i+1],b=p[i+2]
  if(r===20&&g===34&&b===49){const h=((i>>2)+(i>>9))%4===0?11:0;p[i]=26+h;p[i+1]=44+h;p[i+2]=58+h}
  else if(r===255){p[i]=10;p[i+1]=23;p[i+2]=33}
  else if(g>r+35){p[i]=37;p[i+1]=93;p[i+2]=78}
  else if(b>r+70){p[i]=100;p[i+1]=158;p[i+2]=255}
  else if(r===g){p[i]=51;p[i+1]=75;p[i+2]=88}
  else if(r<200){p[i]=66;p[i+1]=102;p[i+2]=128}
  else{p[i]=26;p[i+1]=49;p[i+2]=60}
 }
 pen.putImageData(image,0,0)
}
function overlay(c,x,y,a,color,ref=false){
 c.save();c.translate((x+.5)/4,(y+.5)/4);c.rotate(a);c.scale(.25,.25)
 c.beginPath();for(const v of [[-60,0],[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]])c.lineTo(...v)
 c.closePath()
 if(ref)c.setLineDash([4,4])
 c.lineWidth=ref?2:3.5;c.strokeStyle='#0a111bbb';c.stroke()
 c.lineWidth=ref?1.25:2.1;c.strokeStyle=color;c.stroke()
 if(!ref){
  c.fillStyle=color+'2e';c.fill()
  c.beginPath();c.arc(0,0,3.2,0,Math.PI*2);c.fillStyle=color;c.fill()
 }
 c.restore()
}
function view(cv,rec,d,j){
 const c=cv.getContext('2d')
 c.save();c.fillStyle='#101c25';c.fillRect(0,0,cv.width,cv.height)
 if(!d){c.fillStyle='#b4c3cd';c.font='28px sans-serif';c.textAlign='center';c.fillText('稳定推杆，等待首次观测',350,350);c.restore();return}
 const shot=(k,lo=0,w=128)=>pen.drawImage(rec.image,k%16*128+lo,Math.floor(k/16)*128,w,128,lo,0,w,128)
 shot(d.f)
 if(d.b===1){
  if(extra)shot(d.f+1)
  else if(mode==='fit')shot(d.f+1,rec.mask,16)
 }
 const [x,y,a]=rec.frames[d.t].slice(2)
 const span=full?128:80
 // Crop only for the review UI. The model uses the entire 128x128.
 const l=clamp(Math.round((x-Math.sin(a)*45)/4-span/2),0,128-span)
 const t=clamp(Math.round((y+Math.cos(a)*45)/4-span/2),0,128-span)
 c.scale(cv.width/span,cv.height/span);c.translate(-l,-t)
 if(mode==='fit')tint()
 c.imageSmoothingEnabled=false;c.drawImage(raw,0,0)
 if(mode==='fit'){
  c.fillStyle='#83a7c42a'
  for(let u=4;u<128;u+=6)for(let v=4;v<128;v+=6)c.fillRect(u,v,.35,.35)
  if(d.pose)overlay(c,...d.pose,j?'#31ffcb':'#ffba59')
  overlay(c,x,y,a,'#fff',true)
  if(d.pose)cue(c,d.pose,d.point,j?'#76ffe0':'#ffcb88')
 }
 c.restore()
}
function pause(){clearInterval(timer);timer=0;text('play','看执行 ▶')}
function draw(){
 if(!records)return
 text('position',step+' / '+limit);$('step').value=step
 all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
 const ds=records.map(r=>r.ds.findLast(d=>d.t<=step))
 const any=ds.some(d=>d?.b===1)
 $('full').hidden=mode==='run';$('second').hidden=!any||mode!=='raw'
 text('full',full?'放大局部':'看全图')
 text('second',extra?'看首拍 A':'看补拍 B')
 text('key',mode==='run'?'白点为推杆，虚线为目标。到位后停在末步。':mode==='raw'?'原始像素 · 蓝色推杆、灰色积木、浅绿目标':'伪彩显示 · 实线为估计，白虚线为真值'+(contacts?'，箭头为拟推方向':''))
 text('foot',mode==='run'?'显示逐步覆盖率':'显示该步之前最近一次规划')
 $('last').disabled=step<=events[0];$('next').disabled=step>=events.at(-1)
 for(const [j,r] of records.entries()){
  const d=ds[j],fig=figures[j],cv=fig.querySelector('canvas'),i=Math.min(r.steps,step)
  const label=fig.querySelector('strong'),cap=fig.querySelector('.caption')
  fig.querySelector('span').textContent=names[r.row[1]]
  if(mode==='run'){
   surface(cv,r.frames,i,j)
   const v=r.frames[i][5]
   label.textContent=Math.abs(v-.95)<.00051?(v>.95?'>95%':'≤95%'):(100*v).toFixed(1)+'%'
   cap.textContent='第 '+i+' 步'+(i===r.steps?(r.ok?' · 成功':' · 超时'):'')
   continue
  }
  view(cv,r,d,j)
  label.textContent=!d?'—':mode==='raw'?d.area+' px':d.pose?d.ae.toFixed(2)+'°':'—'
  const what=mode==='raw'?(extra&&d?.b===1?'补拍 B':'首拍 A'):d?.b===1?'A + B':'单张 A'
  cap.textContent=!d?'还未规划':d.b<0?'预算已用完，未拍到 B':mode==='raw'?'第 '+(extra&&d.b===1?d.t:d.a)+' 步 · '+what:what+' · '+d.t+' 步 · '+d.pe.toFixed(2)+' px'
  if(mode==='raw'&&extra&&d?.b===1)label.textContent='B'
 }
 if(mode==='raw')text('foot','数字为首拍中检出的积木像素数')
 else if(mode==='fit')text('foot','最近决策 · 误差用角度和像素表示')
}
function move(t,m=mode){
 if(!records)return
 pause();step=clamp(Math.round(t),0,limit);mode=m;extra=false;draw()
}
function interact(){
 if(!records)return
 if(timer)return pause()
 if(step===limit)step=0
 mode='run';draw();text('play','暂停')
 const from=performance.now()-step*50
 timer=setInterval(()=>{const p=Math.min(limit,Math.floor((performance.now()-from)/50));if(p!==step){step=p;draw()}if(p>=limit)pause()},32)
}
function explain(){
 const pair=[left,right].sort().join()==='selective,single'
 text('readout','起点 '+seed+'　 /　 '+(pair&&split?'首处分歧':'整段结果'))
 text('focus',split&&pair?'回到分歧点':'回到开始')
 if(pair&&split){
  const a=records.find(r=>r.row[1]==='single').ds.find(x=>x.a===split.a)
  text('title','第 '+split.a+' 步，先推还是补拍？')
  text('reason','两侧同时看到 '+split.area+' 个积木像素，低于 395 的补拍阈值。单张策略直接规划，角度误差 '+a.ae.toFixed(2)+'°。按需策略等一步，用第二张图补上缺口，误差为 '+split.ae.toFixed(2)+'°。')
 }else if(pair){
  text('title','这次，始终只用一张图')
  text('reason','在这个起点，按需策略没有触发额外观测。两侧沿着同一条路径完成对位。可切换到“误判角度”，对比有遮挡干扰时的结果。')
 }else{
  text('title',left===right?'同一策略，轨迹重合':'从相同起点出发')
  text('reason','每次规划先拍 A。定期组从第一次规划开始每隔三次补拍，按需组只在可见面积不足时补拍。额外的每张 B 都花掉一步。画面显示最近完成的规划，各组拍摄时刻可能不同。')
 }
 const lines=[['整段结果',r=>r.ok?'成功':'超时'],['总步数',r=>r.steps],['共用画面',r=>r.shots+' 张'],['等待补拍',r=>r.row[9]+' 步']]
 $('score').innerHTML=[['策略',r=>names[r.row[1]]],...lines].map(([key,fn])=>'<div class="row"><label>'+key+'</label>'+records.map(r=>'<span>'+fn(r)+'</span>').join('')+'</div>').join('')
}
function pointGrid(){
 const count=kinds.map(()=>[])
 text('names','左侧 · '+names[left]+'　　 右侧 · '+names[right])
 $('points').replaceChildren()
 for(let i=0;i<100;i++){
  const n=8000+i,z=2*stats[left][i].ok+stats[right][i].ok
  const b=document.createElement('button');b.className='z'+z
  b.textContent=''+i;b.title=n+'　'+kinds[z];b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',n===seed)
  b.onclick=()=>jump(n);$('points').append(b);count[z].push(n)
 }
 $('legend').replaceChildren()
 for (const z of [1,2,3,0]){
  const b=document.createElement('button'),ids=count[z]
  b.disabled=!ids.length
  b.innerHTML='<i class="z'+z+'"></i>'+kinds[z]+' <b>'+ids.length+'</b>'
  b.onclick=()=>jump(ids.find(n=>n>seed)??ids[0])
  $('legend').append(b)
 }
}
function jump(n){choose(n,left,right);$('studio').scrollIntoView()}
function locationFor(share=false){
 const args={seed,l:left,r:right}
 if(share)Object.assign(args,{step,mode,full:+full,b:+extra})
 return '?'+new URLSearchParams(args)
}
async function choose(n,l,r,opts){
 const turn=++token;pause();records=null;seed=n;left=l;right=r;extra=false
 $('seed').value=n;$('left').value=l;$('right').value=r
 $('viewer').setAttribute('aria-busy','true');$('viewer').classList.remove('error');text('loading','正在读取画面与决策…')
 text('reason','正在加载记录…');text('title','');text('score','');text('readout','起点 '+n)
 pointGrid()
 try{
  const pair=await Promise.all([read(l,n),read(r,n)])
  if(turn!==token)return
  if(pair[0].frames[0].join()!==pair[1].frames[0].join())throw Error('paired')
  records=pair
  limit=Math.max(...pair.map(x=>x.steps));$('step').max=limit
  events=Array.from(new Set(pair.flatMap(r=>r.ds.map(x=>x.t)))).sort((a,b)=>a-b)
  split=[l,r].sort().join()==='selective,single'?pair.find(v=>v.row[1]==='selective').ds.find(v=>v.b===1):null
  branch=split?.t??Math.max(...pair.map(r=>r.ds[0].t))
  step=clamp(opts?.has('step')?Math.floor(+opts.get('step')||0):branch,0,limit)
  mode=['fit','run','raw'].includes(opts?.get('mode'))?opts.get('mode'):'fit'
  full=opts?.get('full')==='1';extra=opts?.get('b')==='1'
  explain();draw()
  history.replaceState(null,'',locationFor(!!opts?.has('step'))+location.hash)
  $('viewer').setAttribute('aria-busy','false')
 }catch(e){
  if(turn!==token)return
  records=null;$('viewer').classList.add('error');$('viewer').removeAttribute('aria-busy');text('loading','画面加载失败，可重新选择或刷新。');text('reason','请重试')
 }
}
function budget(){
 const q=+$('budgetRange').value
 text('quota',q)
 const counts={}
 $('bars').innerHTML=methods.filter(m=>m!=='clear').map(m=>{
   const n=stats[m].filter(x=>x.ok&&x.shots<=q).length;counts[m]=n
   return '<div class="line '+m+'"><span>'+names[m]+'</span><i><s style="width:'+n+'%"></s></i><b>'+n+' / 100</b></div>'
 }).join('')
 text('explanation',q+' 张图以内，按需补拍完成 '+counts.selective+' 次，每次补拍完成 '+counts.always+' 次。')
}
async function init(){
 const res=await fetch('vision.csv');if(!res.ok)throw Error('csv')
 for(const m of methods)stats[m]=[]
 for(const line of (await res.text()).trim().split(/\r?\n/).slice(1)){
  const [n,m,col,ok,steps,peak,last,decs,shots,wait]=line.split(',')
  stats[m][+n-8000]={ok:+ok,steps:+steps,shots:+shots}
 }
 for(const m of methods){
  if(stats[m].filter(Boolean).length!==100)throw Error('missing')
  for(const id of ['left','right'])$(id).add(new Option(names[m],m))
 }
 $('summary').innerHTML=methods.map(m=>{
  const sum=k=>stats[m].reduce((s,x)=>s+x[k],0)
  return '<div class="grid '+(m==='selective'?'chosen':'')+'">'+[names[m],sum('ok')+' / 100',(sum('shots')/100).toFixed(2),(sum('steps')/100).toFixed(2)].map(x=>'<span>'+x+'</span>').join('')+'</div>'
 }).join('')
 $('budgetRange').oninput=budget;budget()
 $('left').onchange=$('right').onchange=()=>choose(seed,$('left').value,$('right').value)
 $('prevSeed').onclick=()=>choose(seed===8000?8099:seed-1,left,right)
 $('nextSeed').onclick=()=>choose(seed===8099?8000:seed+1,left,right)
 $('seed').onchange=()=>{const n=+$('seed').value;if(valid(n))choose(n,left,right);else $('seed').value=seed}
 all('[data-seed]').forEach(b=>b.onclick=()=>{choose(+b.dataset.seed,'single','selective');$('studio').scrollIntoView()})
 all('[data-mode]').forEach(b=>b.onclick=()=>move(step,b.dataset.mode))
 $('step').oninput=e=>move(+e.target.value)
 $('last').onclick=()=>move(events.findLast(t=>t<step)??events[0])
 $('next').onclick=()=>move(events.find(t=>t>step)??events.at(-1))
 $('focus').onclick=()=>{move(branch,'fit');$('studio').scrollIntoView()}
 $('full').onclick=()=>{full=!full;draw()}
 $('second').onclick=()=>{extra=!extra;draw()}
 $('play').onclick=interact
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 $('share').onclick=async()=>{
   if(!records)return
   pause()
   const link=new URL(locationFor(true),location.href)
   history.replaceState(null,'',link)
   try{await navigator.clipboard.writeText(link.href);text('share','已复制');setTimeout(()=>text('share','复制此刻'),1600)}
   catch{prompt('复制链接',link.href)}
 }
 $('export').onclick=e=>{
   e.preventDefault();if(!records)return
   const body={seed,step,format:'sight/1',note:'Frame coordinates in 512-unit world; pe is in 128px image, ae in deg. Decision a = first observation step, t = planning step, b = 1 extra image, -1 budget exhausted. Reference poses used only to score.',records:records.map(r=>({method:r.row[1],maskColumn:r.mask,frames:r.frames,columns:['robotX','robotY','blockX','blockY','yaw','coverage'],decisions:r.ds}))}
   const u=URL.createObjectURL(new Blob([JSON.stringify(body)],{type:'application/json'}))
   const a=document.createElement('a');a.href=u;a.download='sight-'+seed+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),15000)
 }
 const q=new URLSearchParams(location.search)
 await choose(valid(+q.get('seed'))?+q.get('seed'):8009,methods.includes(q.get('l'))?q.get('l'):'single',methods.includes(q.get('r'))?q.get('r'):'selective',q)
}
function link(where,href,title){
 const a=document.createElement('a');a.href=href;a.download=href.split('/').pop();a.textContent=title+' ↓';$(where).append(a)
}
for(const path of ['../push/requirements.txt','../push/experiment.py','../push/refine.py','../push/dynamics.py','vision.py','study.py','bundle.py','audit.py'])link('sources',path,path.split('/').pop())
for(const m of methods)link('packages',m+'.bin',names[m]+'.bin')
init().catch(()=>text('loading','记录读取失败，请刷新页面。'))
