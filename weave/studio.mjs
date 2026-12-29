import {clamp,ink,lines,mapPalm,project,shuttle,Silk,Theatre} from './silk.mjs'
import {Camera} from './camera.mjs'
const $=id=>document.getElementById(id)
const set=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v}
const toggle=(id,show)=>$(id).hidden=!show
const pad=(n,c=2)=>String(n).padStart(c,'0')
const patterns=[...document.querySelectorAll('[data-style]')]
const movie=$('movie'),loom=$('loom'),position=$('position')
const silk=new Silk(),theatre=new Theatre(loom)
const modes=['demo','touch','cam']
const touchDefault=()=>[shuttle(.145,.49,0),shuttle(.855,.49,1)]
const camera=new Camera($('live'),notice,msg=>{select('touch');notice(msg+'。可直接拖动光丝',4300)})
const start=new URL(location.href).searchParams.get('frame')
let mode='demo',rows=null,f=0,playing=false,style=0,hands=touchDefault()
let pending=false,flash=0,manual=[false,false],armed=[false,false]
let record=false,tape=null,idx=0,timer,prev=0,carry=0,speed=1
const keys=new Set(),pointers=new Map()
function notice(msg='',duration=0){
 clearTimeout(timer);set('message',msg);toggle('message',!!msg)
 if(duration)timer=setTimeout(()=>notice(),duration)
}
function clearInputs(){
 pointers.clear();keys.clear();manual=[false,false];armed=[false,false]
}
function drawHand(){
 const overlay=$('skeleton'),c=overlay.getContext('2d'),demo=mode==='demo'
 if(!(demo||mode==='cam'))return
 const w=demo?640:$('live').videoWidth||640,h=demo?480:$('live').videoHeight||480
 if(overlay.width!==w||overlay.height!==h){overlay.width=w;overlay.height=h}
 c.clearRect(0,0,w,h)
 if(demo){
  if(movie.seeking||movie.readyState<2)return
  c.drawImage(movie,0,0,w,h)
 }
 const pts=demo&&rows?[rows[f].left.map(project),rows[f].right.map(project)]:camera.pts
 pts?.forEach((p,i)=>{
  const vec=demo?p:p.map(([x,y])=>[x*w,y*h])
  lines(c,vec,'#0206108f',w*.008)
  lines(c,vec,ink[i],w*.0036)
  for(const k of [4,8,12,16,20]){
   c.fillStyle='white';c.beginPath();c.arc(...vec[k],w*.005,0,6.3);c.fill()
  }
 })
}
let chart
function drawGapChart(){
 const graph=$('gaps')
 if(!rows||mode!=='demo'||!graph.clientWidth)return
 const w=graph.clientWidth*2,h=graph.clientHeight*2
 if(!chart||chart.width!==w||chart.height!==h){
  chart=document.createElement('canvas')
  chart.width=graph.width=w;chart.height=graph.height=h
  const g=chart.getContext('2d')
  for(let y=0;y<3;y++)g.fillStyle='#273642',g.fillRect(0,y*(h-1)/2,w,1)
  for(let j=0;j<2;j++){
   g.beginPath()
   rows.forEach((r,i)=>{
    const a=r[j?'right':'left'],gap=Math.hypot(...a[4].map((x,k)=>x-a[8][k]))
    g.lineTo(w*i/359,(1-clamp(gap/.115))*h)
   })
   g.lineWidth=2;g.strokeStyle=ink[j];g.stroke()
  }
 }
 const c=graph.getContext('2d')
 c.clearRect(0,0,w,h);c.drawImage(chart,0,0)
 c.fillStyle='#ecfafa';c.fillRect(f*w/359,0,2,h)
}
function draw(){
 theatre.draw(silk,hands,mode==='replay'?tape.source!=='demo':mode==='touch'||mode==='cam')
 drawHand();drawGapChart()
 const demo=mode==='demo',rep=mode==='replay'
 if(demo){
  set('frame',rows?'F'+pad(f,3):'载入中');set('time',(f/30).toFixed(2)+' s')
  position.value=f;$('mirror').href='../mirror/?frame='+f
 }else if(rep){
  set('frame','×'+tape.frames.length);set('time',(idx/30).toFixed(2)+' s')
  position.value=idx
 }else if(mode==='cam'){
  set('frame',camera.model?camera.n+' / 2':'…');set('time',camera.n===2?'双手':camera.n?'单手':'等待')
 }else{set('frame',pointers.size+' / 2');set('time','触控')}
 for(let j=0;j<2;j++){
  const h=hands[j],bar=j?'b':'a'
  $(bar).style.width=(100*clamp(demo?(h.gap||0)/.115:h.spread))+'%'
  set(bar+'x',demo?(rows?(h.gap*1000).toFixed(1):'—'):Math.round(h.spread*100)+'%')
 }
 if(record)set('elapsed','00:'+pad(Math.floor(tape.frames.length/30)))
 $('pluck').classList.toggle('active',silk.time-flash<.35&&flash>0)
}
function recorder(){
 const size=tape?.frames.length||0
 set('elapsed','00:'+pad(Math.ceil(size/30)))
 $('record').disabled=mode==='replay'||(mode==='demo'&&!rows)
 $('record').classList.toggle('active',record);$('record').querySelector('span').textContent=record?'停止录制':'录下动作'
 $('replay').disabled=$('csv').disabled=!size||record
 set('replay',mode==='replay'?'退出回放':'回放作品')
 set('recNote',record?'录制中 · 切换输入会结束录制':size?size+' 步 · 重新录制会替换作品':'最多 30 秒，只记录控制轨迹')
}
function ui(){
 const demo=mode==='demo',cam=mode==='cam',rep=mode==='replay',seekable=demo||rep
 for(const id of modes)$(id).setAttribute('aria-pressed',mode===id)
 set('webcam',cam?'关闭镜头':'开摄像头')
 for(const b of patterns){b.setAttribute('aria-pressed',Number(b.dataset.style)===style);b.disabled=rep}
 $('pluck').disabled=rep
 $('demo').disabled=!rows
 $('play').disabled=demo&&!rows
 $('cmd').setAttribute('d',playing?'M7 5v14m10-14v14':'M6 4v16l13-8Z')
 $('play').setAttribute('aria-label',cam?'结束拍摄':playing?'暂停':'播放')
 toggle('gaps',demo);toggle('movie',demo);toggle('live',cam);toggle('preview',cam||demo)
 toggle('manual',!cam&&!demo);toggle('mirror',demo)
 set('src',demo?'双手交接白瓶':cam?'本机双手':rep?'作品回放':'双点控制')
 set('origin',demo?'HO-Cap × HAND':cam?'MediaPipe':rep?'REPLAY':'TOUCH')
 set('hint',demo?'拖动光丝即可接管':cam?'捏合指尖，触发波纹':rep?'重放已记录的动作':'拖动两端，按住收拢')
 set('metric',demo?'拇指与食指间距':'两端张开程度');set('unit',demo?'mm':'%')
 set('readme',demo?'右机画面叠加同帧预测。两手分开展示，便于观察手指的动作。':cam?'镜像显示。画面留在本机，手离开时保留上一位置。':rep?'回放保留控制点、织法和拨动时刻，不含原视频。':'电脑也可以用 WASD 和方向键移动，按空格拨动。')
 set('instructions',rep?'作品来源 · '+({touch:'触控',demo:'双手示范',cam:'本机镜头'})[tape.source]:'双指分别拖动两端。按住逐渐收拢，松开重新展开。')
 toggle('speed',seekable);toggle('marks',demo)
 position.style.visibility=seekable?'visible':'hidden'
 position.max=rep?tape.frames.length-1:359;position.disabled=!seekable||record||demo&&!rows
 position.setAttribute('aria-label',demo?'示范帧号':'录制步序')
 $('rail').style.paddingBottom=demo?'16px':'0'
 $('reset').disabled=record||demo&&!rows
 document.querySelectorAll('[data-f]').forEach(b=>b.disabled=record||!rows)
 set('speed',speed+'×')
 recorder()
}
function feed(i){
 f=clamp(i|0,0,359)
 const r=rows[f]
 hands=[mapPalm(r.left,0),mapPalm(r.right,1)]
}
function captureStep(){
 for(let j=0;j<2;j++){
  const h=hands[j]
  if(h.spread>.53)armed[j]=true
  if(h.spread<.19&&armed[j]){pending=true;armed[j]=false}
 }
 const hit=pending;pending=false
 const visible=mode==='cam'?[0,1].map(j=>Number(!!camera.pts[j])):[1,1]
 if(record)tape.frames.push({hands:structuredClone(hands),style,hit,visible,frame:mode==='demo'?f:''})
 silk.advance(hands,style,hit)
 if(hit)flash=silk.time
 if(record&&tape.frames.length>=900)stopRecord()
}
function stopRecord(){
 if(!record)return
 record=false;ui()
 notice('已保存 '+tape.frames.length+' 步，可回放或导出轨迹',3300)
}
function replay(i){
 idx=i
 const r=tape.frames[i],changed=style!==r.style
 hands=r.hands;style=r.style;silk.advance(hands,style,r.hit)
 if(r.hit)flash=silk.time
 if(changed)ui()
}
function seek(i,autoplay=false){
 if(record)return
 playing=false;carry=0;prev=0;flash=0;pending=false;clearInputs()
 if(mode==='demo'&&rows){
  movie.pause()
  feed(i)
  const target=f
  movie.currentTime=(target+.22)/30
  const start=Math.max(0,target-42)
  silk.cold=true;silk.time=start/30;silk.impact=-9
  for(let k=start;k<=target;k++){feed(k);captureStep()}
 }else if(mode==='replay'){
  silk.restore(tape.init)
  for(let k=0;k<=i;k++)replay(k)
 }
 draw();ui()
 if(autoplay)run()
}
function pause(){
 playing=false;movie.pause();clearInputs()
 if(mode==='cam'){select('touch',false);return}
 ui()
}
function run(){
 if(playing||document.hidden)return
 if(mode==='demo'&&!rows)return
 if(mode==='replay'&&idx===tape.frames.length-1)seek(0)
 playing=true;carry=0;prev=0
 if(mode==='demo'){
  movie.playbackRate=speed
  movie.play().catch(e=>{
   if(e.name!=='AbortError'&&mode==='demo'){
    pause();notice('请点播放，或直接拖动光丝。',3400)
   }
  })
 }
 ui()
}
function select(id,play=true){
 stopRecord();camera.close();playing=false;movie.pause();clearInputs();notice()
 mode=id;pending=false;flash=0;speed=1
 hands=touchDefault()
 if(mode==='demo'||mode==='replay'){seek(0,play);return}
 silk.impact=-9;silk.time=0;silk.cold=true;captureStep();ui();draw()
 if(mode==='cam')camera.start()
 if(play)run()
}
function manualStep(){
 const has=key=>Number(keys.has(key))
 hands=hands.map((h,j)=>{
  const x=clamp(h.x+.023*(j?has('ArrowRight')-has('ArrowLeft'):has('d')-has('a')),.05,.95)
  const y=clamp(h.y+.034*(j?has('ArrowDown')-has('ArrowUp'):has('s')-has('w')),.16,.84)
  const squeezed=manual[j]||has(j?'m':'q')
  return shuttle(x,y,j,clamp(h.spread+(squeezed?-.053:.11)),.84*(y-.5),(.5-y)*.24)
 })
}
// Draw the camera image and predictions onto one surface. Use mediaTime from
// decoded frames, so a slow display never advances joints independently of video.
function driveDemo(frame){
 if(!playing||mode!=='demo'||!rows||movie.seeking||movie.readyState<2)return
 if(frame===f&&!pending)return
 if(frame<f)feed(frame)
 if(frame===f)captureStep()
 else for(let k=f+1;k<=frame;k++){feed(k);captureStep()}
 draw()
}
function decoded(_,metadata){
 movie.requestVideoFrameCallback(decoded)
 driveDemo(clamp(Math.round(metadata.mediaTime*30),0,359))
}
if(movie.requestVideoFrameCallback)movie.requestVideoFrameCallback(decoded)
movie.addEventListener('seeked',()=>{if(mode==='demo'&&rows)drawHand()})
function loop(now){
 requestAnimationFrame(loop)
 if(!playing||document.hidden)return
 const demo=mode==='demo',rep=mode==='replay'
 const dt=prev?Math.min(133,now-prev):34
 prev=now
 if(demo){
  if(!movie.requestVideoFrameCallback)driveDemo(clamp(Math.floor(movie.currentTime*30+.0001),0,359))
  return
 }else{
  carry+=dt*(rep?speed:1)*.03
  if(carry<1)return
  while(carry>=1){
   carry--
   if(rep){
    if(idx>=tape.frames.length-1){pause();break}
    replay(idx+1)
   }else{
    if(mode==='cam')camera.read(hands,now)
    else manualStep()
    captureStep()
   }
  }
 }
 draw()
}
function pickPosition(e){
 const r=loom.getBoundingClientRect()
 return [clamp((e.clientX-r.left)/r.width,.05,.95),clamp((e.clientY-r.top)/r.height,.16,.84)]
}
function move(e){
 const j=pointers.get(e.pointerId)
 if(j===undefined)return
 const [x,y]=pickPosition(e)
 hands[j]=shuttle(x,y,j,hands[j].spread)
}
loom.onpointerdown=e=>{
 if(e.button!==0||pointers.size>1||mode==='replay')return
 e.preventDefault()
 if(mode!=='touch')select('touch')
 loom.focus({preventScroll:true})
 const [x,y]=pickPosition(e)
 const d=h=>Math.hypot(h.x-x,(h.y-y)*.58)
 const j=pointers.size?1-[...pointers.values()][0]:Number(d(hands[1])<d(hands[0]))
 pointers.set(e.pointerId,j);manual[j]=true;loom.setPointerCapture(e.pointerId)
 move(e);run()
}
loom.onpointermove=move
loom.onpointerup=loom.onpointercancel=loom.onlostpointercapture=e=>{
 const j=pointers.get(e.pointerId)
 if(j!==undefined)manual[j]=false
 pointers.delete(e.pointerId)
}
const regular=k=>k.length===1?k.toLowerCase():k
addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||mode==='replay'||e.target===position)return
 const k=regular(e.key)
 if(k===' '&&(e.target===loom||e.target===document.body)){e.preventDefault();$('pluck').click();return}
 if(!['w','a','s','d','m','q','ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(k))return
 e.preventDefault();if(mode!=='touch')select('touch')
 keys.add(k);run()
})
addEventListener('keyup',e=>keys.delete(regular(e.key)))
addEventListener('blur',()=>{keys.clear();manual=[false,false];pointers.clear()})
addEventListener('pagehide',leave)
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()})
function leave(){stopRecord();pause()}
for(const key of modes)$(key).onclick=()=>select(key==='cam'&&mode==='cam'?'touch':key)
$('play').onclick=()=>playing?pause():run()
$('reset').onclick=()=>{if(mode==='touch'||mode==='cam'){hands=touchDefault();silk.cold=true;clearInputs();run()}else seek(0,true)}
$('speed').onclick=()=>{speed=speed===1?.5:speed===.5?.25:1;movie.playbackRate=speed;ui()}
position.oninput=()=>seek(+position.value)
for(const b of document.querySelectorAll('[data-f]'))b.onclick=()=>seek(Number(b.dataset.f))
for(const b of patterns)b.onclick=()=>{
 style=+b.dataset.style;ui()
 if(!playing){if(!record){silk.cold=true;captureStep()}draw()}
}
$('pluck').onclick=()=>{pending=true;run()}
$('record').onclick=()=>{
 if(record){stopRecord();return}
 notice();record=true
 tape={source:mode,init:silk.save(),frames:[]}
 captureStep();ui();run()
}
$('replay').onclick=()=>select(mode==='replay'?'touch':'replay')
function download(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a')
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3500)
}
$('snapshot').onclick=()=>{
 const out=document.createElement('canvas')
 out.width=loom.width;out.height=loom.height
 const c=out.getContext('2d');c.fillStyle='#060b13';c.fillRect(0,0,out.width,out.height);c.drawImage(loom,0,0)
 out.toBlob(blob=>{if(blob)download(blob,'light-weave.png');else notice('未能保存图片，请重试',3000)})
}
$('csv').onclick=()=>{
 const header=['step','time_s','input','demo_frame','pattern','pulse']
 for(const side of ['mint','amber']){
  header.push(side+'_visible',side+'_spread')
  for(const p of ['center','thumb','index','middle','ring','little'])
   for(const k of 'xyz')header.push(side+'_'+p+'_'+k)
 }
 const rows=tape.frames.map((s,i)=>[i,(i/30).toFixed(6),tape.source,s.frame,['silk','helix','ring'][s.style],Number(s.hit),
  ...s.hands.flatMap((a,j)=>[s.visible[j],a.spread,a.x,a.y,a.z,...a.tip.flat()].map(x=>+x.toFixed(7)))])
 download(new Blob([[header,...rows].map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}),'light-weave-'+tape.source+'.csv')
}
function size(){theatre.size();draw()}
new ResizeObserver(size).observe(loom)
window.addEventListener('resize',size)
movie.loop=true;movie.muted=true
function noDemo(){
 rows=null;
 if(mode==='demo'){select('touch',!matchMedia('(prefers-reduced-motion: reduce)').matches);notice('示范载入失败。可以直接拖动光丝',4500)}
 ui()
}
movie.addEventListener('error',noDemo)
async function init(){
 ui();silk.advance(hands,style,false);size()
 requestAnimationFrame(loop)
 try{
  const [payload,clip]=await Promise.all([
   fetch('../hand-motion.json').then(r=>r.json()),
   fetch('../data/hand/main.mp4').then(r=>{if(!r.ok)throw Error('Missing recording');return r.blob()})
  ])
  movie.src=URL.createObjectURL(clip)
  if(payload.split!=='train'||payload.fps!==30||payload.rows?.length!==360||
    !payload.rows.every((r,i)=>r.src===i&&r.left?.length===21&&r.right?.length===21))throw Error('Invalid HAND sequence')
  if(movie.readyState<1&&!movie.error)await new Promise(resolve=>{
   movie.addEventListener('loadedmetadata',resolve,{once:true});setTimeout(resolve,10000)
  })
  if(movie.readyState<1||movie.error)throw Error('Missing recording')
  rows=payload.rows
  if(mode==='demo'){
   const play=start===null&&!matchMedia('(prefers-reduced-motion: reduce)').matches
   seek(clamp(Number(start)||0,0,359),play)
  }else ui()
 }catch{noDemo()}
}
init()
