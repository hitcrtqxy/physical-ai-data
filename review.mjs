import {nearest,create,phase,mediaTime,esc,clamp,action,setRange,pack,restore,stats,matrix,panel,mods} from './core.mjs'
import {scene} from './spatial.mjs'
const $=id=>document.getElementById(id),url=(id,f)=>'data/'+id+'/'+f
const json=async f=>{const r=await fetch(f);if(!r.ok)throw Error('读取失败 '+r.status);return r.json()}
const fail=e=>$('err').textContent=e.message||String(e)
const option=(v,label)=>'<option value="'+esc(v)+'">'+esc(label)+'</option>'
const link=(href,title)=>'<a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+esc(title)+'</a>'
let cat=[],s,v,slaves=[],canvas,geometry=null,tick,tab=0,params={},press=false,release,mode3D,table,seq=0,cache=new Map()
const extra=['hand','bare','umi']
function licence(d){
 const l=d.id==='sim'?'credits/apache.txt':d.id==='umi'?'credits/umi.txt':'https://creativecommons.org/licenses/by/4.0/'
 return link(d.url,d.source)+'　'+link(l,d.license)
}
const sample=id=>{if(!cache.has(id))cache.set(id,json(url(id,'sample.json')).catch(e=>{cache.delete(id);throw e}));return cache.get(id)}
function list(){
 const filtered=cat.filter(d=>Object.entries(params).every(([k,x])=>!x||(k==='modalities'?d[k].includes(x):d[k]===x)))
 $('counts').textContent=filtered.length+' / '+cat.length+' 条记录　·　'+new Set(filtered.map(a=>a.source)).size+' 个来源'
 $('cards').innerHTML=filtered.map(d=>'<button class="card'+(d.id===s?.d.id?' on':'')+'" data-act="open-'+d.id+'"><img alt="" loading="lazy" src="'+url(d.id,'cover.jpg')+'"><time>'+d.duration.toFixed(1)+' s</time><div><strong>'+esc(d.title)+'</strong><small>'+esc(d.source)+' · '+d.body+'</small></div></button>').join('')||'<p>当前组合没有样例。点击重置筛选查看全部。</p>'
 $('matrix').innerHTML=matrix(filtered,s?.d.id)
}
function filters(){
 $('filters').replaceChildren()
 for(const [k,label] of Object.entries({task:'任务',body:'本体',modalities:'模态',source:'来源'})){
  const sel=document.createElement('select')
  const vals=k==='modalities'?mods:new Set(cat.map(x=>x[k]))
  sel.setAttribute('aria-label',label)
  sel.innerHTML=option('','全部'+label)+Array.from(vals).map(x=>option(x,x==='力矩'?'力与力矩':x)).join('')
  sel.onchange=()=>{params[k]=sel.value;list()}
  $('filters').append(sel)
 }
 const reset=document.createElement('button');reset.textContent='重置筛选'
 reset.onclick=()=>{params={};filters();list()};$('filters').append(reset)
}
// Sites can return 200 for Range requests. Keep the selected clips locally seekable.
const clips=new Map()
function clip(path){
 if(!clips.has(path)){
  const task=fetch(path).then(res=>{if(!res.ok)throw Error('HTTP '+res.status);return res.blob()})
   .catch(()=>{clips.delete(path);return null})
  clips.set(path,task)
  if(clips.size>8)clips.delete(clips.keys().next().value)
 }
 return clips.get(path)
}
async function attach(a,path){
 const blob=await clip(path)
 if(!a.isConnected)return
 a.src=blob?URL.createObjectURL(blob):path
}
function video(f){
 const a=document.createElement('video');a.muted=true;a.playsInline=true;a.preload='auto'
 a.dataset.channel=s.d.views.findIndex(e=>e.file===f);if(+a.dataset.channel===0)a.poster=url(s.d.id,'cover.jpg');attach(a,url(s.d.id,f));a.playbackRate=parseFloat($('rate').value)
 a.onloadedmetadata=()=>{
  if(a!==v&&!slaves.includes(a))return
  a.playbackRate=parseFloat($('rate').value)
  a.currentTime=Math.min(mediaTime(s.d,+a.dataset.channel,s.t),Math.max(0,a.duration-.001))
  if([v,...slaves].every(k=>k.readyState>0))$('synced').textContent=''
 }
 a.onerror=()=>fail(Error('媒体暂时无法解码。可切换视角，数值仍可读取。'))
 a.onclick=()=>dispatch('play')
 return a
}
function pause(){
 cancelAnimationFrame(tick)
 if(s)s.playing=false
 v?.pause();slaves.forEach(k=>k.pause())
}
function locate(t){
 pause();$('synced').textContent='';s.t=clamp(t,0,s.d.duration)
 for(const a of [v,...slaves])if(a)a.currentTime=Math.min(mediaTime(s.d,+a.dataset.channel,s.t),(a.duration||s.d.duration)-.0001)
 draw(true)
}
function play(){
 if([v,...slaves].some(e=>!e.readyState)){
  $('synced').textContent='正在载入所选镜头，准备好后可定位和播放。';return
 }
 if(s.playing){locate(Math.min(s.d.duration,v.currentTime));return}
 if(s.t>=s.d.duration-.02||v.ended)locate(0)
 s.playing=true
 const main=v
 v.play().catch(e=>{if(main===v&&e.name!=='AbortError'){pause();fail(e);draw(true)}})
 for(const k of slaves)k.play().catch(e=>{if(e.name!=='AbortError'&&main===v)fail(Error('触觉视频未能连续播放，暂停可查看对应源帧。'))})
 let prev=-100
 function step(now){
  if(main!==v||!s.playing)return
  if(!press&&now-prev>=31){
   s.t=Math.min(v.currentTime,s.d.duration)
   let lag=false
   for(const k of slaves){
    const delta=Math.abs(k.currentTime-s.t)
    if(delta>.085||k.readyState<2)lag=true
    if(!k.seeking&&(delta>.048||k.paused&&!k.ended))k.currentTime=mediaTime(s.d,+k.dataset.channel,s.t)
   }
   $('synced').textContent=lag?'触觉视频正在追赶，暂停可按时间戳定位。':''
   draw();prev=now
  }
  tick=requestAnimationFrame(step)
 }
 tick=requestAnimationFrame(step)
}
function showMedia(){
 pause()
 for(const el of [v,...slaves])if(el?.src.startsWith('blob:'))URL.revokeObjectURL(el.src)
 slaves=[];geometry=null
 const d=s.d,el=$('media'),is3=s.view===d.views.length
 $('mobilepick').textContent=d.candidates?'定位候选':'选择区间'
 v=video((d.views[s.view]||d.views[0]).file)
 el.replaceChildren(v)
 v.onended=()=>{pause();s.t=d.duration;draw(true)}
 if(is3){
  canvas=document.createElement('canvas');canvas.setAttribute('aria-label','可旋转三维记录')
  v.style.flex='0 0 32%';el.append(canvas)
  geometry=scene(canvas,d,mode3D,()=>geometry?.(nearest(d,s.t)))
 }else if(d.id==='hoi'&&!s.view){
  const side=document.createElement('aside')
  for(let j=1;j<=2;j++){
   const node=document.createElement('div'),k=video(d.views[j].file);k.removeAttribute('poster')
   node.innerHTML='<span>'+(j===1?'左触觉':'右触觉')+'</span>';node.prepend(k);side.append(node);slaves.push(k)
  }
  el.append(side)
 }
 const labels=d.views.map(e=>e.label)
 if(extra.includes(d.id))labels.push('三维视图')
 $('views').innerHTML=labels.map((x,i)=>'<button data-act="v'+i+'" class="'+(i===s.view?'on':'')+'">'+esc(x)+'</button>').join('')
 $('hint').textContent=is3?({hand:'青色为左模板，淡紫为右模板，金色为物体参考。',bare:'右手为 MPS 估计，末段跟踪缺失。',umi:'青色为左，淡紫为右，三色短轴为末端朝向，浅线为后续路径。'}[d.id]+'拖动旋转，滚轮缩放。'):'点按画面播放或暂停。点击曲线或阶段条定位，拖动下方滑杆微调。'+(d.id==='hoi'?' 双侧 DIGIT 为光学图像，未标定压力。':'')
 locate(s.t)
 $('synced').textContent='载入所选镜头…'
}
function draw(full=false){
 if(!s)return
 $('mobileplay').textContent=s.playing?'暂停':'播放'
 const d=s.d,r=nearest(d,s.t),a=$('panel'),before=document.activeElement?.dataset?.act
 table=panel(s,a.clientWidth<790)
 a.innerHTML=table.svg
 if(before&&a.querySelector('[data-act="'+before+'"]'))a.querySelector('[data-act="'+before+'"]').focus({preventScroll:true})
 const [x,y,w,h]=table.media
 Object.assign($('media').style,{left:x/table.W*100+'%',top:y/table.H*100+'%',width:w/table.W*100+'%',height:h/table.H*100+'%'})
 geometry?.(r)
 $('position').value=s.t
 $('timeNow').textContent=s.t.toFixed(3)+' / '+d.duration.toFixed(2)+' s'
 if(full||$('raw').parentElement.open)$('raw').textContent=JSON.stringify(r,null,2)
 if(full){
  const st=stats(s)
  $('stat').textContent='选区最高'+st.desc+'  '+(st.peak===null?'缺失':Number(st.peak.toPrecision(6))+' '+st.unit)+'　·　有效 '+st.valid+' / '+st.n+' 行'
  $('from').value=s.start;$('to').value=s.end
 }
}
async function open(id,imported=null,jump=true,spatial=false){
 if(!cat.some(d=>d.id===id))throw Error('目录中没有这条记录')
 const number=++seq;pause()
 const d=await sample(id)
 const next=imported?restore(d,imported):create(d,cat.find(a=>a.id===id).cover)
 const mesh=id==='hand'?await json(url(id,'bottle.json')):null
 if(number!==seq)return
 mode3D=mesh;s=next
 if(spatial)s.view=d.views.length
 $('loading').hidden=true;$('loaded').hidden=false;$('choose').value=id;$('position').max=d.duration
 $('label').value=s.mark?.label||'';$('err').textContent=''
 $('brief').textContent=d.summary
 for(const [i,k] of ['cha','chb'].entries()){
  $(k).innerHTML=d.channels.map((e,j)=>option(j,e.label+' · '+e.unit)).join('')
  $(k).value=s.channels[i]
  $(k).onchange=()=>{s.channels[i]=Number($(k).value);s.mode='信号';draw(true)}
 }
 $('steps').innerHTML=d.events.map((e,i)=>'<button data-act="e'+i+'" title="'+esc(e.original||e.kind)+'">'+e.start.toFixed(2)+' s　'+esc(e.label)+' · '+esc(e.kind)+'</button>').join('')
 $('clock').textContent=d.clock;$('limit').textContent=d.limit;$('calc').textContent=d.processing;$('learn').textContent=d.learning
 $('axes').textContent=d.channels.map(e=>e.label+' ['+e.unit+'] '+e.field).join('　·　')+' '+(d.fields?JSON.stringify(d.fields):'')+(d.units||'')+' '+(d.geometry?.legend||d.space||d.order?.join(' · ')||'')
 $('origin').innerHTML=licence(d)+'　'+esc(d.record)+'<br>'+esc(d.credit)+'　'+link(url(id,'sample.json'),'完整样例 JSON')
 showMedia();list()
 if(jump)$('studio').scrollIntoView()
}
async function dispatch(op,ev){
 try{
  $('err').textContent=''
  if(op.startsWith('open-'))return await open(op.slice(5))
  if(op==='play')return play()
  if(op==='load'){pause();draw(true);return $('file').click()}
  pause()
  if(op==='timeline'||op==='seek'){
   const box=$('panel').getBoundingClientRect(),[a,b]=op==='seek'?table.graph:table.track
   const rel=ev?.clientX?(ev.clientX-box.left)/box.width*table.W:(a+b)/2
   return locate(clamp((rel-a)/(b-a),0,1)*s.d.duration)
  }
  if(/^v\d+$/.test(op)){s.view=+op.slice(1);return showMedia()}
  if(/^e\d+$/.test(op)){if(s.mark)$('label').value='';const e=s.d.events[+op.slice(1)];setRange(s,e.start,e.end);return locate(e.start)}
  if(['clear','pick','start','end','range'].includes(op)&&s.mark)$('label').value=''
  if(op==='save'){
   const x=pack(s),link=document.createElement('a')
   const blob=URL.createObjectURL(new Blob([JSON.stringify(x)],{type:'application/json'}))
   link.href=blob;link.download=s.d.id+'-'+s.start.toFixed(3)+'.json'
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(blob),30000)
   s.status='已导出 '+x.rows.length+' 行'
  }else if(op==='range'){setRange(s,$('from').valueAsNumber,$('to').valueAsNumber);return locate(s.start)}
  else{action(s,op,$('label').value);if(op==='pick')return locate(s.t);if(op==='tag')$('label').value=s.mark.label;if(op==='clear')$('label').value=''}
  draw(true)
 }catch(e){fail(e);if(s)draw(true)}
}
function bind(){
 // Keep the SVG pointer target stable while pressing or tapping during video playback.
 $('panel').addEventListener('pointerdown',()=>{clearTimeout(release);press=true})
 for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,()=>{if(press)release=setTimeout(()=>press=false,100)})
 document.addEventListener('click',e=>{const n=e.target.closest('[data-act]');if(n)dispatch(n.dataset.act,e)})
 document.addEventListener('keydown',e=>{const n=e.target.closest('g[data-act]');if(n&&['Enter',' '].includes(e.key)){e.preventDefault();dispatch(n.dataset.act)}})
 $('choose').onchange=e=>open(e.target.value,null,false).catch(fail)
 $('position').oninput=e=>locate(+e.target.value)
 $('raw').parentElement.ontoggle=()=>draw(true)
 $('rate').onchange=()=>[v,...slaves].forEach(x=>x.playbackRate=parseFloat($('rate').value))
 $('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return
  try{if(f.size>5e6)throw Error('请选择本工作区导出的选区文件');const parsed=JSON.parse(await f.text());await open(parsed.id,parsed)}catch(e){fail(e)}finally{$('file').value=''}
 }
 for(const [id,op] of Object.entries({save:'save',confirm:'tag',read:'load',range:'range'}))$(id).onclick=()=>dispatch(op)
 $('still').onclick=()=>open('hand',null,true,true).catch(fail)
 const orb=$('orbit')
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){orb.autoplay=false;orb.pause();$('freeze').textContent='▶'}
 $('freeze').onclick=()=>{if(orb.paused)orb.play();else orb.pause();$('freeze').textContent=orb.paused?'▶':'Ⅱ';$('freeze').setAttribute('aria-label',orb.paused?'继续环绕':'暂停环绕')}
 $('watch').onclick=async()=>{
  pause();draw(true);document.querySelectorAll('video').forEach(a=>a.pause());$('movie').showModal()
  const movie=$('moviePlayer')
  if(!movie.src){
   $('movieStatus').textContent='正在缓存影片，约 25 MB…'
   await attach(movie,'demo.mp4')
   $('movieStatus').textContent=''
  }
  if($('movie').open)movie.play().catch(()=>{$('movieStatus').textContent='请点击播放键开始。'})
 }
 $('close').onclick=$('attr').onclick=()=>$('movie').close()
 $('movie').onclose=()=>{$('moviePlayer').pause();$('freeze').textContent='▶'}
 window.addEventListener('resize',()=>draw())
}
async function comparison(id,t,label){
 const el=document.createElement('article');$('duo').append(el)
 const data=sample(id)
 el.innerHTML='<h3>'+label+'</h3><video playsinline controls muted preload="metadata" poster="'+url(id,'cover.jpg')+'"></video><strong></strong><p></p>'
 const a=el.querySelector('video')
 const d=await data
 a.onloadedmetadata=()=>a.currentTime=t
 a.ontimeupdate=()=>{
  const r=nearest(d,a.currentTime),c=d.channels[0]
  el.querySelector('strong').textContent='独立时钟　'+a.currentTime.toFixed(2)+' s　·　'+(phase({d,t:a.currentTime})?.label||'无阶段')
  el.querySelector('p').textContent=c.label+'　'+(r[c.key]==null?'缺失':r[c.key].toFixed(2)+' '+c.unit)
 }
 await attach(a,url(id,'main.mp4'))
}
async function start(){
 cat=await json('sample_catalog.json')
 $('choose').innerHTML=cat.map(d=>option(d.id,d.title+' · '+d.source)).join('')
 $('credits').innerHTML=cat.map(d=>'<p>'+licence(d)+'<br>'+esc(d.credit)+'<br>'+esc(d.record)+'</p>').join('')
 filters();list();bind()
 const requested=new URLSearchParams(location.search).get('sample')
 const id=cat.some(d=>d.id===requested)?requested:'hoi'
 // The sample catalogue and inspector change the page height after the initial anchor jump.
 const hash=location.hash
 let moved=false
 const cancel=()=>{moved=true}
 const inputs=['pointerdown','wheel','keydown','touchstart']
 for(const name of inputs)window.addEventListener(name,cancel,{passive:true})
 try{
  let preset=null
  if(id==='hoi' && new URLSearchParams(location.search).get('clip')==='force'){
   const d=await sample(id), q=create(d,3.66314157)
   setRange(q,3.35,4.32); action(q,'tag','开门 · 受力变化')
   preset=pack(q)
  }
  await open(id,preset,false)
  // Reserve both comparison video boxes before locating the following sections.
  const ready=Promise.all([comparison('hoi',10.7,'手持工具 · 夹爪'),comparison('bare',0,'裸手 · 右手估计')])
  if(hash==='#sources')$('sources').open=true
  if(hash&&hash===location.hash&&!moved&&['#studio','#catalog','#contrast','#research','#sources'].includes(hash)){
   $(hash.slice(1)).scrollIntoView({behavior:'instant'})
  }
  await ready
 }finally{
  for(const name of inputs)window.removeEventListener(name,cancel)
 }
}
start().catch(e=>{$('loading').textContent='未能打开记录。请通过 HTTP 服务访问。'+e.message;fail(e)})
