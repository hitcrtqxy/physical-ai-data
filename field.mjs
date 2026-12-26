import {analyse,flags,START} from './relay.mjs'
import {setup} from './scene.mjs'
const $=id=>document.getElementById(id)
const json=async p=>{let r=await fetch(p);if(!r.ok)throw Error(String(r.status));return r.json()}
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const fixed=v=>v==null?'–':v.toFixed(1)
function surface(id){
 const el=$(id),ctx=el.getContext('2d')
 const dpi=Math.min(2,devicePixelRatio||1)
 const width=Math.max(1,el.clientWidth),height=Math.max(1,el.clientHeight)
 const W=Math.round(width*dpi),H=Math.round(height*dpi)
 if(el.width!==W||el.height!==H){el.width=W;el.height=H}
 ctx.setTransform(dpi,0,0,dpi,0,0)
 return [ctx,width,height]
}
function rotate(id,cam,cb){
 const el=$(id);let drag
 el.onpointerdown=e=>{drag=[e.clientX,e.clientY,...cam];el.setPointerCapture(e.pointerId)}
 el.onpointermove=e=>{if(!drag)return;cam[0]=drag[2]+(e.clientX-drag[0])*.012;cam[1]=clamp(drag[3]+(e.clientY-drag[1])*.01,-1.34,1.34);cb()}
 el.onpointercancel=el.onpointerup=el.onlostpointercapture=()=>drag=null
}
const fail=()=>{$('loadmsg').hidden=false;$('loadmsg').innerHTML='未能载入全部实验数据。请刷新重试，或<a href="relay.mp4">直接看 36 秒短片 ↗</a>。'}
async function main(){
 const [sample,mesh,dist]=await Promise.all(['data/hand/sample.json','data/hand/bottle.json','relay-data.json'].map(json))
 const rows=sample.rows
 if(rows.length!==360||dist.length!==360||rows.slice(START).some(r=>!r.left))throw Error('缺少轨迹')
 const draw=setup(rows,mesh),cam=[.35,.34],cam2=[-.6,.33]
 let exp=analyse(rows),threshold=100,mode='rigid',i=START,j=160,side=false,geom='d',span=15,gate
 let running=false,raf,rate=1,origin=0,loopStart=START,videoBad=false
 const v=$('movie'),seek=$('seek')
 function status(){
  const a=exp.motion[i-START]
  $('hint').textContent=mode==='rigid'?(i>=275?'手离开了，瓶子却跟着走。切换「张手释放」看同一帧。':'先看一直跟手的结果，再切换「张手释放」。'):
    ('指尖张开 '+fixed(a.span)+' mm　·　'+(a.released?'已在 F'+a.released+' 固定虚拟瓶':(exp.released?'F'+exp.released+' 将触发释放':'本段未触发释放')))
  $('instant').textContent=fixed(a.err[mode])
  $('jump').textContent=i>=298?'从交接重播 ↺':'看松手后 →'
  $('stamp').textContent=(i/30).toFixed(2)+' s'
  $('frame').textContent='F'+i;seek.value=i
 }
 function scene(){draw(...surface('model'),i,exp,mode,...cam)}
 function chart(){
  const [ctx,w,h]=surface('plot')
  ctx.clearRect(0,0,w,h)
  const series=exp.motion.slice(1),max=Math.max(300,Math.ceil(Math.max(...series.flatMap(x=>Object.values(x.err)))/100)*100)
  const y=v=>h-5-v/max*(h-14),x=k=>k/198*(w-4)+2
  ctx.strokeStyle='#dbe1df';ctx.lineWidth=1;ctx.font='10px Arial';ctx.fillStyle='#627570'
  for(let v=0;v<=max;v+=100){ctx.beginPath();ctx.moveTo(0,y(v));ctx.lineTo(w,y(v));ctx.stroke();if(v)ctx.fillText(v+'',0,y(v)-1)}
  for(const key of ['translate','rigid','open']){
   ctx.strokeStyle=colors[key];ctx.beginPath();ctx.lineWidth=key===mode?2.8:1.5
   series.forEach((a,k)=>ctx.lineTo(x(k),y(a.err[key])));ctx.stroke()
  }
  const px=x(Math.max(0,i-161));ctx.strokeStyle='#13262873';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(px,0);ctx.lineTo(px,h);ctx.stroke()
  if(i>160){ctx.fillStyle=colors[mode];ctx.beginPath();ctx.arc(px,y(exp.motion[i-START].err[mode]),4,0,2*Math.PI);ctx.fill()}
 }
 const colors={translate:'#96a2af',rigid:'#dc6c2c',open:'#1e7964'}
 function stats(){
  $('results').innerHTML=[['translate','只平移'],['rigid','一直跟手 · 平移和旋转'],['open','张手释放 · '+threshold+' mm']].map(([key,label])=>'<div class="result '+(mode===key?'active':'')+'"><span><i style="background:'+colors[key]+'"></i>'+label+'</span><b>'+fixed(exp.means[key])+' mm</b></div>').join('')
  $('find').textContent=(exp.released?'当前阈值在 F'+exp.released+'（'+(exp.released/30).toFixed(2)+' 秒）触发。':'当前阈值没有触发释放。')+'同一段录像用于选择和检查阈值，结果仅适用于本段。'
 }
 function render(){scene();status();chart()}
 function sync(){
  if(v.readyState>=1&&!videoBad){try{v.currentTime=(i+.04)/30}catch{}}
 }
 function stop(){
  running=false;cancelAnimationFrame(raf);v.pause();$('play').textContent=i===359?'↺　重播':'▶　播放'
 }
 function at(k){stop();i=clamp(Math.round(k),START,359);sync();render();stop()}
 function tick(t){
  if(!running)return
  const next=clamp(videoBad?Math.floor(loopStart+Math.max(0,t-origin)*.03*rate):Math.floor(v.currentTime*30+.002),START,359)
  if(i!==next){i=next;render()}
  if(i===359||(!videoBad&&v.ended)){stop();return}
  raf=requestAnimationFrame(tick)
 }
 function noVideo(){
  videoBad=true;$('unavailable').hidden=false;v.style.opacity='.15';loopStart=i;origin=performance.now()
 }
 async function start(){
  if(i===359)at(START)
  running=true;$('play').textContent='Ⅱ　暂停';v.playbackRate=rate
  loopStart=i;origin=performance.now()
  if(!videoBad){
   try{if(v.readyState<1||Math.abs(v.currentTime*30-i)>1)sync();await v.play()}catch(e){if(e.name==='AbortError'||!running)return;noVideo()}
  }
  if(running){cancelAnimationFrame(raf);raf=requestAnimationFrame(tick)}
 }
 v.addEventListener('error',noVideo)
 v.addEventListener('loadedmetadata',()=>{videoBad=false;$('unavailable').hidden=true;v.style.opacity=1;sync()})
 if(v.error)noVideo();else sync()
 $('view').onclick=()=>{
  stop();side=!side;v.src='data/hand/'+(side?'center':'main')+'.mp4'
  $('vlabel').textContent=side?'侧拍 · HO-Cap':'实拍 · HO-Cap'
  v.load()
 }
 $('play').onclick=()=>running?stop():start()
 $('play').disabled=false
 $('speed').onclick=()=>{
  loopStart=i;origin=performance.now();rate=rate===1?.5:rate===.5?.25:1;v.playbackRate=rate;$('speed').textContent=rate+'×'
 }
 seek.oninput=()=>at(+seek.value)
 $('jump').onclick=()=>{if(i<298)at(300);else{at(START);start()}}
 $('reset').onclick=()=>{cam[0]=.35;cam[1]=.34;scene()}
 rotate('model',cam,scene)
 function choose(which){
  mode=which
  for(const btn of document.querySelectorAll('[data-mode]'))btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode))
  $('adjust').hidden=mode!=='open';stats();render()
 }
 for(const btn of document.querySelectorAll('[data-mode]'))btn.onclick=()=>{
  if(i<200&&!running&&btn.dataset.mode==='open')at(300)
  choose(btn.dataset.mode)
 }
 function set(t){
  threshold=t;$('threshold').value=t;$('value').textContent=t+' mm';exp=analyse(rows,t);choose('open')
 }
 $('threshold').oninput=e=>set(+e.target.value)
 $('low').onclick=()=>{set(90);at(300)}
 $('normal').onclick=()=>{set(100);at(300)}
 $('test90').onclick=()=>{set(90);at(245);$('panel').scrollIntoView({block:'center'})}
 $('plot').onclick=e=>{at(161+198*e.offsetX/e.currentTarget.clientWidth);$('panel').scrollIntoView({block:'center'})}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 function detail(){
  const row=dist[j]
  const opt={row,mode:geom,flags:gate[j]}
  draw(...surface('detail'),j,exp,mode,...cam2,opt)
  const num=d=>d?fixed(d[geom])+' mm':'缺失'
  $('df').textContent='F'+j
  $('near').textContent='左 '+num(row.l)+'　右 '+num(row.r)
 }
 function probe(){
  gate=flags(dist,geom,span)
  const hits=gate.map((v,k)=>v.both?k:null).filter(v=>v!==null)
  const ranges=[]
  for(const k of hits){const last=ranges.at(-1);if(last&&last[1]===k-1)last[1]=k;else ranges.push([k,k])}
  $('lines').innerHTML=ranges.map(([a,b])=>'<span style="left:'+a/3.6+'%;width:'+(b-a+1)/3.6+'%"></span>').join('')
  $('rule').textContent=(hits.length?'同时亮起 '+hits.length+' 帧（'+ranges.map(([a,b])=>'F'+a+'–'+b).join('，')+'）。':'没有同时亮起的帧。试试把原点阈值调到 60 mm。')+'每侧取五指最短无符号距离，连续三帧达标才亮起。两种定义的阈值不可直接等同。'
  detail()
 }
 for(const b of document.querySelectorAll('[data-geo]'))b.onclick=()=>{
  geom=b.dataset.geo;for(const btn of document.querySelectorAll('[data-geo]'))btn.setAttribute('aria-pressed',String(btn===b));probe()
 }
 $('sample').oninput=e=>{j=+e.target.value;detail()}
 $('radius').onchange=e=>{span=+e.target.value;probe()}
 rotate('detail',cam2,detail)
 $('export').onclick=()=>{
  const result={version:'relay-1',source:sample.record,credit:sample.credit,licence:sample.licenseUrl,url:sample.url,seed:160,eval:[161,359],fps:30,driver:'left hand only after initial pose / Right camera, m / basis columns',threshold_mm:threshold,consecutive:3,release_frame:exp.released,mean_origin_distance_mm:exp.means,computed:exp.motion.map((a,k)=>({frame:k+START,aperture_mm:a.span,reference_m:rows[k+START].object,virtual:a.open,error_mm:a.err})),warning:'One selected replay; no force, physical simulation, or robot training evaluation.'}
  const el=document.createElement('a');el.href=URL.createObjectURL(new Blob([JSON.stringify(result)],{type:'application/json'}));el.download='HAND-relay-'+threshold+'mm.json';el.click();setTimeout(()=>URL.revokeObjectURL(el.href),5000)
 }
 render();stats();probe()
 if('ResizeObserver' in window){const ob=new ResizeObserver(()=>{render();detail()});['model','plot','detail'].forEach(k=>ob.observe($(k)))}
 else window.addEventListener('resize',()=>{render();detail()})
 document.body.dataset.ready='yes'
}
main().catch(e=>{console.error(e);fail()})
