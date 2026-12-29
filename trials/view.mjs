import {cases,budgets,file,closest,insert,calc,summaryRows,detailRows} from './engine.mjs'
const $=id=>document.getElementById(id),txt=(id,s)=>$(id).textContent=s
const ids=Object.keys(cases),colours=['#acbdcd','#ffc480','#69edd0','#d5b4ff']
const video=$('movie'),scrub=$('scrub'),chart=$('chart')
const cloud=new Map(),list=[]
const param=new URLSearchParams(location.search)
if(param.has('case'))history.scrollRestoration='manual'
const plus=v=>v>0?'+':''
let row,idx=0,playing=false,frame,manual=false,custom,mediaPath='',resize,version=0
function num(v){return v.toFixed(row.force?3:5)}
function short(v){return v.toFixed(row.force?2:4)}
function lnk(href,title){
 const a=document.createElement('a')
 a.href=href;a.textContent=title
 return a
}
function download(data,name){
 const csv=data.map(line=>line.map(z=>typeof z==='number'&&!Number.isInteger(z)?z.toFixed(9):z).join(',')).join('\r\n')+'\r\n'
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
 const a=lnk(url,name);a.download=name
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),15000)
}
function renew(){
 const args=new URLSearchParams({case:row.id,n:row.n})
 if(idx!==row.p)args.set('i',idx)
 if(manual)args.set('move',custom.idx)
 history.replaceState(null,'','?'+args)
}
$('share').onclick=async e=>{
 e.preventDefault();stop();renew()
 const href=location.href
 $('share').href=href
 try{await navigator.clipboard.writeText(href);txt('share','已复制');setTimeout(()=>txt('share','复制链接'),1700)}
 catch{window.prompt('复制当前视图链接',href)}
}
function plot(){
 if(!row)return
 const {t,y,start,peak,uniform:u,change:c}=row
 const ctx=chart.getContext('2d'),w=chart.clientWidth,h=chart.clientHeight,ratio=Math.min(devicePixelRatio,2)
 if(w<2)return
 chart.width=Math.round(w*ratio);chart.height=Math.round(h*ratio)
 ctx.setTransform(ratio,0,0,ratio,0,0)
 const left=38,right=7,top=18,bottom=h-23,base=10**Math.floor(Math.log10(peak)),max=Math.ceil(peak*2/base)*base/2
 const X=x=>left+(x-start)/6*(w-left-right),Y=z=>bottom-z/max*(bottom-top)
 chart._X=X;chart._L=left;chart._R=right
 ctx.font='11px Consolas, monospace'
 ctx.fillStyle='#9fb6c2';ctx.strokeStyle='#233242';ctx.lineWidth=.8
 ctx.textAlign='right';ctx.textBaseline='middle'
 for(let i=0;i<=4;i++){
  const z=i*max/4,y=Y(z)
  ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(w-right,y);ctx.stroke()
  ctx.fillText(row.force?Number(z.toFixed(2)):z.toFixed(3),left-6,y)
 }
 ctx.textBaseline='bottom'
 for(let i=0;i<=6;i+=(w<490?2:1)){
  const x=X(start+i)
  ctx.textAlign=i===0?'left':i===6?'right':'center'
  ctx.fillText((start+i).toFixed(1)+' s',x,h-1)
  ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.stroke()
 }
 function curve(xs,ys,col,width,symbol,raw=false){
  ctx.beginPath();ctx.lineJoin='round'
  if(!raw)ctx.moveTo(left,Y(ys[0]))
  xs.forEach((s,i)=>ctx.lineTo(X(s),Y(ys[i])))
  if(!raw)ctx.lineTo(w-right,Y(ys.at(-1)))
  ctx.strokeStyle=col;ctx.lineWidth=width
  ctx.stroke()
  if(raw){
   const wash=ctx.createLinearGradient(0,top,0,bottom);wash.addColorStop(0,'#c6e6fb35');wash.addColorStop(1,'#adf2ff04')
   ctx.lineTo(X(xs.at(-1)),bottom);ctx.lineTo(X(xs[0]),bottom);ctx.closePath();ctx.fillStyle=wash;ctx.fill();return
  }
  ctx.fillStyle=col;ctx.lineWidth=1;ctx.strokeStyle='#0d1822'
  xs.forEach((x,i)=>{
   ctx.beginPath()
   if(symbol===0)ctx.rect(X(x)-2.6,Y(ys[i])-2.6,5.2,5.2)
   else ctx.arc(X(x),Y(ys[i]),3.4,0,Math.PI*2)
   ctx.fill();ctx.stroke()
  })
 }
 curve(t,y,colours[0],1.25,0,true)
 curve(u.xs,u.ys,colours[1],1.75,0)
 curve(c.xs,c.ys,colours[2],1.9,1)
 if(manual){
  const i=custom.replaced,x=X(custom.xs[i]),yy=Y(custom.ys[i])
  ctx.beginPath()
  ctx.moveTo(i===0?left:X(custom.xs[i-1]),Y(custom.ys[Math.max(0,i-1)]))
  ctx.lineTo(x,yy)
  ctx.lineTo(i===row.n-1?w-right:X(custom.xs[i+1]),Y(custom.ys[Math.min(i+1,row.n-1)]))
  ctx.strokeStyle=colours[3];ctx.lineWidth=2.6;ctx.stroke()
  ctx.beginPath();ctx.arc(x,yy,5,0,Math.PI*2);ctx.fillStyle=colours[3];ctx.fill()
 }
 updateReading()
}
function updateReading(){
 if(!row)return
 const t=row.t[idx]
 scrub.value=idx
 txt('now',t.toFixed(3)+' s')
 txt('amount',short(row.y[idx]))
 scrub.setAttribute('aria-valuetext',t.toFixed(3)+' 秒，原值 '+short(row.y[idx])+'，均匀 '+short(row.uniform.fit[idx])+'，加密 '+short(row.change.fit[idx]))
 txt('atU',num(row.uniform.fit[idx]));txt('atC',num(row.change.fit[idx]))
 if(manual)txt('atX',num(custom.fit[idx]))
 if(chart._X)$('cursor').style.left=chart._X(t)+'px'
}
function renderValues(){
 const u=row.uniform,c=row.change
 const cells=(klass,label,r,at)=>'<tr class="'+klass+'"><th scope="row">'+label+'</th><td id="'+at+'"></td><td>'+num(r.top)+'</td><td>'+num(r.loss)+'</td><td>'+num(r.mae)+'</td></tr>'
 $('results').innerHTML=cells('unif','均匀',u,'atU')+cells('adapt','加密',c,'atC')+(manual?cells('extra','换一点',custom,'atX'):'')
 const t1=c.loss<u.loss,t2=c.mae<u.mae
 const signed=delta=>(delta>0?'+':'')+delta+' ms'
 const peek=s=>s.xs[s.ys.indexOf(s.top)]
 const lag=s=>Math.round((peek(s)-row.t[row.p])*1000)
 const nu=lag(u),nc=lag(c)
 txt('uTime','均匀 '+signed(nu)+' ↗');txt('cTime','加密 '+signed(nc)+' ↗')
 for(const [k,m] of [['uTime',u],['cTime',c]]){
  const button=$(k)
  button.title='跳到最接近 '+peek(m).toFixed(3)+' 秒的原始观测'
  button.onclick=()=>{go(closest(row.t,peek(m)));renew()}
 }
 txt('moment',Math.abs(nc)>Math.abs(nu)&&t1?'峰高更接近，时间却偏得更远。点击上方偏移量，对照两个峰顶附近的画面。':'点按上方偏移量，查看各自最高点附近的画面。负值表示比原峰更早。')
 const verdict=t1===t2?(t1?'换成加密取样，峰值更准，整段误差也更小。':'加密取样这次丢掉了更多峰值，整段误差也更大。'):t1?'加密取样保住了更多峰高，但整段误差更大。':'均匀取样抓住了更高的峰值，但整段误差更大。'
 txt('verdict',verdict)
 for(const b of document.querySelectorAll('[data-pick]'))b.setAttribute('aria-pressed',b.dataset.pick===row.id+':'+row.n)
 for(const b of $('sizes').children)b.setAttribute('aria-pressed',Number(b.value)===row.n)
 for(const b of document.querySelectorAll('[data-key]'))b.setAttribute('aria-pressed',b.dataset.key===row.id+':'+row.n)
 $('trial').hidden=$('personal').hidden=!manual
 $('manual').setAttribute('aria-expanded',manual)
 txt('manual',manual?'− 收起换点实验':'＋ 动手换一个点')
 txt('swap','第 '+(custom.replaced+1)+' 点　'+u.xs[custom.replaced].toFixed(3)+' → '+custom.xs[custom.replaced].toFixed(3)+' s')
 const dl=custom.loss-u.loss,dm=custom.mae-u.mae,unit=row.force?' N':''
 txt('cost','与均匀方案相比，峰值损失变化 '+plus(dl)+num(dl)+unit+'，整段误差变化 '+plus(dm)+num(dm)+unit+'。')
 plot()
}
function mediaAt(i){
 if(!row.force)return row.t[i]+.002
 const view=row.d.views[0],frame=view.srcNs.indexOf(row.rows[i].rgbNs)
 return (frame+.1)/view.fps
}
function seek(){
 if(video.readyState>0&&!video.error&&mediaPath===row.src)video.currentTime=mediaAt(idx)
}
function stop(){
 playing=false;version++;video.pause();cancelAnimationFrame(frame);txt('play','▶ 播放')
}
function go(i){
 stop();idx=Math.max(0,Math.min(row.t.length-1,Math.round(i)));seek();updateReading()
}
function tick(){
 if(!playing)return
 const f=Math.floor(video.currentTime*(row.force?30:50)+1e-6)
 if(video.ended||video.currentTime>=row.end){go(row.t.length-1);return}
 const t=row.force?(Number(row.d.views[0].srcNs[f])-945000000000)/1e9:f/50
 if(Number.isFinite(t))idx=closest(row.t,t)
 updateReading()
 frame=requestAnimationFrame(tick)
}
$('play').onclick=async()=>{
 if(playing){stop();return}
 if(video.readyState===0)return
 if(idx>=row.t.length-2)go(0)
 const token=++version
 playing=true;txt('play','Ⅱ 暂停');video.playbackRate=Number($('speed').value)
 try{await video.play();if(token===version)tick()}
 catch{if(token===version){stop();txt('play','重试')}}
}
$('speed').onchange=()=>video.playbackRate=Number($('speed').value)
video.onloadedmetadata=()=>{$('play').disabled=false;seek()}
video.onerror=()=>{stop();$('play').disabled=true;$('videoError').hidden=false}
video.onended=()=>go(row.t.length-1)
video.onclick=()=>$('play').click()
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
function open(id,n,i,chosen,scroll=false){
 stop()
 row=list.find(d=>d.id===id&&d.n===n)||list[1]
 $('case').value=row.id
 scrub.max=row.t.length-1
 idx=Number.isInteger(i)&&i>=0&&i<row.t.length?i:row.p
 manual=Number.isInteger(chosen)&&chosen>=0&&chosen<row.t.length
 custom=manual?insert(row,chosen):row.insert_peak
 if(mediaPath!==row.src){
  mediaPath=row.src
  $('play').disabled=true;$('videoError').hidden=true
  video.src='../'+row.src.replace('sample.json','main.mp4')
  video.load()
 }else seek()
 txt('source',row.d.source+'　/　'+cases[row.id])
 txt('scale',row.force?'牛顿 N':'原标度')
 txt('signal',row.force?'当前补偿力模':'右夹爪指令与状态的绝对差')
 txt('unit',row.force?'N':'原标度')
 txt('summary',row.t.length+' → '+row.n+' 点　原峰值 '+num(row.peak)+(row.force?' N':''))
 txt('warning',row.force?'画面按对应源时间戳匹配。补偿力模可能仍包含惯性与偏差，峰顶不一定对应接触瞬间。':'保留该记录的原标度。指令与状态的差值可能来自延时或机构特性，不能用来推断接触力。')
 renderValues()
 if(scroll)$('bench').scrollIntoView({block:'start'})
}
function direct(e){
 const x=e.clientX-chart.getBoundingClientRect().left
 go(closest(row.t,row.start+(x-chart._L)*6/(chart.clientWidth-chart._L-chart._R)))
}
chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);direct(e)}
chart.onpointermove=e=>{if(chart.hasPointerCapture(e.pointerId))direct(e)}
chart.onpointerup=renew
scrub.oninput=()=>go(+scrub.value)
scrub.onchange=renew
$('case').onchange=()=>{open($('case').value,row.n);renew()}
$('peak').onclick=()=>{go(row.p);renew()}
$('jumpU').onclick=()=>{go(row.uniform.worst);renew()}
$('jumpC').onclick=()=>{go(row.change.worst);renew()}
$('manual').onclick=()=>{stop();manual=!manual;renderValues();renew()}
$('apply').onclick=()=>{stop();custom=insert(row,idx);renderValues();renew()}
$('best').onclick=()=>{go(row.p);custom=row.insert_peak;renderValues();renew()}
for(const b of document.querySelectorAll('[data-pick]')){
 b.onclick=()=>{const [id,n]=b.dataset.pick.split(':');open(id,+n,undefined,undefined,innerWidth<820);renew()}
}
$('currentCsv').onclick=()=>download(detailRows(row,manual?custom:row.insert_peak),row.id+'-'+row.n+'-curves.csv')
$('statsCsv').onclick=()=>download(summaryRows(list),'physical-ai-trials.csv')
new ResizeObserver(()=>{cancelAnimationFrame(resize);resize=requestAnimationFrame(plot)}).observe(chart)
function overview(){
 const win=r=>r.change.loss<r.uniform.loss,high=r=>r.change.mae>r.uniform.mae
 for(const [k,d,f] of [['peakWins','dotsA',win],['maeLoss','dotsB',high]]){
  $(k).innerHTML=list.filter(f).length+'<small> / '+list.length+'</small>'
  for(const r of list){const node=document.createElement('b');node.classList.toggle('on',f(r));$(d).append(node)}
 }
 for(const id of ids){
  const tr=document.createElement('tr'),th=document.createElement('th')
  th.scope='row';th.textContent=cases[id];tr.append(th)
  for(const r of list.filter(z=>z.id===id)){
   const td=document.createElement('td'),b=document.createElement('button')
   b.dataset.key=r.id+':'+r.n
   const tag=isChange=>isChange?'<span class="adapt">加密</span>':'<span class="unif">均匀</span>'
   b.innerHTML=tag(win(r))+'<i></i>'+tag(!high(r))
   b.setAttribute('aria-label',cases[r.id]+' '+r.n+' 点，峰值损失更小为'+(win(r)?'加密':'均匀')+'，整段误差更小为'+(high(r)?'均匀':'加密'))
   b.onclick=()=>{open(r.id,r.n,undefined,undefined,true);renew();$('case').focus({preventScroll:true})}
   td.append(b);tr.append(td)
  }
  $('matrix').append(tr)
 }
 const counts=force=>{
  const all=list.filter(r=>r.force===force)
  return (force?'补偿力模':'右夹爪差值')+'的 '+all.length+' 组对照中，加密后 '+all.filter(win).length+' 组峰值更准，'+all.filter(high).length+' 组整段误差更大。'
 }
 txt('groupSummary',counts(true)+counts(false)+'其中共有 '+list.filter(r=>win(r)&&high(r)).length+' 组峰高更准、整段误差却更大。两种量纲不混合求均值。六条记录只覆盖有限场景，同一片段的三档点数不属于独立重复，不能据此估计泛化能力。')
 for(const [path,d] of cloud){
  const p=document.createElement('p')
  p.append(lnk(d.url,d.title+' ↗'),lnk('../'+path,'样本 JSON'),lnk(d.licenseUrl,d.license+' ↗'))
  $('sources').append(p)
 }
}
async function init(){
 for(const k of ids)$('case').add(new Option(cases[k],k))
 for(const n of budgets){
  const b=document.createElement('button');b.value=n;b.textContent=n
  b.onclick=()=>{open(row.id,n,idx,manual?custom.idx:undefined);renew()};$('sizes').append(b)
 }
 const paths=[...new Set(ids.map(file))]
 const records=await Promise.all(paths.map(async path=>{
  const res=await fetch('../'+path).then(r=>r.ok?r:fetch('../'+path,{cache:'reload'}),()=>fetch('../'+path,{cache:'reload'}))
  if(!res.ok)throw Error('无法获取 '+path)
  return res.json()
 }))
 paths.forEach((path,i)=>cloud.set(path,records[i]))
 for(const id of ids)for(const n of budgets)list.push(calc(id,cloud.get(file(id)),n))
 overview()
 $('busy').hidden=true;$('bench').hidden=false;$('statsCsv').disabled=false
 const k=param.get('case'),n=Number(param.get('n'))
 open(Object.hasOwn(cases,k)?k:'open',budgets.includes(n)?n:16,param.has('i')?+param.get('i'):undefined,param.has('move')?+param.get('move'):undefined)
 if(['#all','#method','#bench'].includes(location.hash))document.querySelector(location.hash).scrollIntoView()
 else if(param.has('i')||param.has('move'))$('bench').scrollIntoView()
}
init().catch(e=>{txt('busy','原始记录载入失败，请刷新重试。仍可下载脚本复算。');const retry=document.createElement('button');retry.textContent='重试';retry.onclick=()=>location.reload();$('busy').append(retry);console.error(e)})
