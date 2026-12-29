import {identity,cameras,cameraNames,digits,decisions,thresholds,stamp,assert,get,measure,camera,triangulate,format,validate} from './evidence.mjs'
import {panes} from './frames.mjs'
const $=id=>document.getElementById(id)
const all=key=>Array.from(document.querySelectorAll('[data-'+key+']'))
const toggle=(key,value)=>all(key).forEach(b=>b.setAttribute('aria-pressed',b.dataset[key]===value))
const pressed=(id,v)=>$(id).setAttribute('aria-pressed',v)
const number=n=>Number.isFinite(n)?n.toFixed(2):'—'
const labels={raw:'总位移',rel:'扣除掌部平移',palm:'掌部平移'}
const colors={raw:'#ffc478',rel:'#7df2cf',palm:'#97ccff'}
const clamp=n=>Math.max(0,Math.min(359,Math.round(n)))
const params=new URLSearchParams(location.search)
const storeKey=format+'/'+identity.hashes['hand-motion.json']
let frame=285,view='right',finger=1,rule='raw',limits={raw:20,rel:15}
let geometry,metrics,drawer,candidates=[],pending=[],memory={},show='trace',zoom=true,manual=false,filter='all'
let delayed,drawTimer,banner,storeFailed=false
function flash(s){
 clearTimeout(banner)
 $('message').textContent=s;$('message').hidden=false
 banner=setTimeout(()=>$('message').hidden=true,3300)
}
function saveDraft(){
 try{localStorage.setItem(storeKey,JSON.stringify({format,source:identity,settings:settings(),records:memory}));storeFailed=false}
 catch{storeFailed=true}
 $('saved').textContent=storeFailed?'仅存内存，请导出':memory[frame]?'已存本机':'仅保存在本机'
}
function settings(){return {frame,view,finger,rule,limits:{...limits}}}
function change(edit){
 const item=memory[frame]||{decision:null,atVerdict:null,note:'',manual:{}}
 edit(item)
 item.changed=new Date().toISOString()
 if(item.decision||item.note||Object.keys(item.manual).length)memory[frame]=item
 else delete memory[frame]
 saveDraft()
}
function resetFilter(){
 candidates=metrics.map((r,i)=>i).filter(i=>i&&peak(i)>=limits[rule])
 $('limit').value=limits[rule]
 toggle('rule',rule)
}
function peak(i){return i?metrics[i].metrics[metrics[i][rule]][rule]:null}
function pivot(i){return metrics[i][rule]??1}
function pendingFrame(i){
 return memory[i]?.atVerdict?.finger??(filter==='mine'&&memory[i]?.manual&&Object.keys(memory[i].manual).length?Number(Object.keys(memory[i].manual)[0]):pivot(i))
}
function move(i,d=finger){
 if(!Number.isFinite(i))return
 frame=clamp(i);finger=d
 update()
}
function bringToView(){
 const pane=document.querySelector('.visual')
 if(pane.getBoundingClientRect().top<0)pane.scrollIntoView({block:'start'})
}
function next(which,step=1){
 if(!which.length)return
 const list=step>0?which:[...which].reverse()
 const i=list.find(n=>step*(n-frame)>0)??list[0]
 move(i,pendingFrame(i));bringToView()
}
function graph(){
 const canvas=$('graph'),w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 canvas.width=2*w;canvas.height=2*h
 const c=canvas.getContext('2d');c.scale(2,2)
 const cap=Math.max(55,limits[rule]+5),low=h-6
 const x=i=>(w-1)*i/359,y=v=>low-(low-4)*(v||0)/cap
 for(let i=0;i<360;i+=15){
  c.fillStyle=i%90===0?'#355062':'#20303f'
  c.fillRect(x(i),i%90===0?0:h-8,1,h)
 }
 const line=limits[rule]
 c.beginPath()
 for(let i=0;i<360;i++)c.lineTo(x(i),y(peak(i)))
 c.strokeStyle='#7db2c6';c.lineWidth=1.45;c.stroke()
 c.lineTo(w,low);c.lineTo(0,low);c.fillStyle='#7db2c61a';c.fill()
 c.setLineDash([4,4]);c.beginPath();c.moveTo(0,y(line));c.lineTo(w,y(line));c.strokeStyle='#fabb6bb3';c.lineWidth=1;c.stroke();c.setLineDash([])
 c.font='11px monospace';c.fillStyle='#efa95d';c.fillText('≥'+line+' mm',6,y(line)-4)
 for(const i of candidates){
  c.fillStyle='#ffc478';c.beginPath();c.arc(x(i),y(peak(i)),2.4,0,Math.PI*2);c.fill()
 }
 Object.entries(memory).forEach(([k,v])=>{
  if(!v.decision)return
  c.fillStyle='#7df2cf';c.fillRect(x(+k)-1,low+2,2,4)
 })
 c.fillStyle='#e6fffa';c.fillRect(x(frame)-.75,0,1.5,h)
 c.beginPath();c.arc(x(frame),y(peak(frame)),4,0,Math.PI*2);c.fillStyle='#101a24';c.fill()
 c.lineWidth=2;c.strokeStyle='#e6fffa';c.stroke()
}
function list(){
 pending=candidates.filter(i=>!memory[i]?.decision)
 $('progress').textContent=(candidates.length-pending.length)+' / '+candidates.length+' 已判读'
 $('pending').disabled=pending.length===0||pending.length===1&&pending[0]===frame
 $('pending').textContent=!pending.length?(candidates.length?'候选已看完':'没有候选帧'):pending.length===1&&pending[0]===frame?'最后一帧':'下一个待看 →'
 const todo=filter==='all'?candidates:filter==='todo'?pending:Object.keys(memory).map(Number)
 const q=$('items'),offset=q.scrollLeft
 const fragment=document.createDocumentFragment()
 for(const i of todo){
  const el=document.createElement('button'),r=memory[i],d=filter==='mine'?pendingFrame(i):pivot(i)
  const decision=r?.decision?decisions[r.decision]:r?'草稿':''
  el.innerHTML='<b>'+stamp(i)+' <i>'+decision+'</i></b><small>'+digits[d].name+'</small><span>'+number(metrics[i].metrics?.[d][rule])+' mm</span>'
  el.setAttribute('aria-current',i===frame)
  el.onclick=()=>{move(i,pendingFrame(i));bringToView()}
  fragment.append(el)
 }
 q.replaceChildren(fragment)
 if(!todo.length)q.textContent=filter==='mine'?'尚未填写判读、备注或测点。':filter==='todo'&&candidates.length?'当前候选已判读完成。':'没有达到该阈值的帧。'
 else{
  q.scrollLeft=offset
  const active=q.querySelector('[aria-current=true]')
  if(active){
   const {left,right}=active.getBoundingClientRect(),box=q.getBoundingClientRect()
   if(left<box.left+1||right>box.right-1)q.scrollLeft+=(left+right-box.left-box.right)/2
  }
 }
 $('summary').innerHTML='十个指尖逐帧取最大值，其中 <strong class="yellow">'+candidates.length+' 帧</strong> 达到阈值。<span class="mint">绿刻度</span> 表示已判读。'
}
function evidence(){
 const points=memory[frame]?.manual?.[finger]||{},tip=metrics[frame].points[finger]
 const solution=triangulate(points,geometry,tip)
 drawer.update({frame,view,finger,show,zoom,manual,points,solution})
 $('camera').textContent=cameraNames[view]
 $('time').textContent=(frame/30).toFixed(3)+' s'
 $('undo').disabled=!points[view]
 const ids=Object.keys(points)
 let result=ids.length?'已点选 '+ids.map(id=>cameraNames[id]).join('、'):'尚未测点'
 if(solution){
  result+='\n交会点距预测 '+number(solution.delta_mm)+' mm\n最大重投影残差 '+number(solution.max_px)+' px'
  result+=solution.max_px>4?'。请核对各机是否点中同一位置。':'。交会估计仅供复核。'
 }else if(ids.length>=2)result+='\n视线几何不稳定，请更换或增加机位。'
 else if(ids.length===1)result+='，请切换机位继续。'
 $('pointInfo').textContent=result
}
function details(){
 const m=metrics[frame].metrics?.[finger]
 const flagged=candidates.includes(frame)
 $('event').textContent=stamp(frame)+(flagged?'　复核候选':'　自由查看')
 $('distance').textContent=number(m?.[rule])
 $('readingLabel').textContent=labels[rule]
 $('breakdown').innerHTML=['raw','palm','rel'].map(key=>{
  const value=m?m[key]:null
  return '<div class="line"><span>'+labels[key]+'</span><i><span style="background:'+colors[key]+';width:'+Math.min(100,100*(value||0)/55)+'%"></span></i><b>'+number(value)+'</b></div>'
 }).join('')
 let question='扣除掌部平移后，剩下的变化可能来自手腕旋转、手指弯曲或估计偏差。'
 if(manual)question='切换到能看清'+digits[finger].name+'的机位，点击右侧当前帧。下方会显示不同机位的测点能否相互印证。'
 else if(!m)question='首帧没有前帧可供比较，左右身份也尚未确认。可以从这里开始逐帧查看。'
 else if(frame===285&&finger===1)question='这是全段最大的指尖位移。切换俯拍和侧拍，先看手是否移动，再看指尖和黄圈是否一起动。'
 else if(frame>=272&&frame<=274&&finger===0)question='看俯拍里的左拇指和瓶身轮廓。即使拇指位移不大，投影也可能有偏差。'
 else if(flagged&&m[rule]<limits[rule])question='本帧由'+digits[pivot(frame)].name+'等达到阈值的指尖触发。当前选择的'+digits[finger].name+'未达阈值。'
 else if(m.raw>=20&&m.rel<10)question='指尖位移较大，但扣除掌部平移后明显变小。看一看整只手是否在跟着移动。'
 $('hint').textContent=question
 $('3d').href='../mirror/?frame='+frame
}
function displayVerdict(){
 const r=memory[frame]
 toggle('decision',r?.decision)
 $('note').value=r?.note||''
 $('clear').disabled=!r?.decision
 $('saved').textContent=storeFailed?'仅存内存，请导出':r?'已存本机':'仅保存在本机'
}
function update(){
 $('number').value=frame;$('cursor').value=frame;$('finger').value=finger
 $('cursor').setAttribute('aria-valuetext',stamp(frame))
 $('prev').disabled=frame===0;$('next').disabled=frame===359
 details();evidence();graph();displayVerdict();list()
 clearTimeout(delayed)
 const sync=()=>{
  const u=new URL(location.href)
  u.searchParams.set('frame',frame);u.searchParams.set('finger',finger);u.searchParams.set('view',view)
  u.searchParams.set('rule',rule);u.searchParams.set('limit',limits[rule])
  try{history.replaceState(null,'',u)}catch{}
 }
 delayed=window.setTimeout(sync,100)
}
function markMode(v){
 manual=v
 $('manual').hidden=!manual;pressed('mark',manual)
 $('mark').textContent=manual?'测点中 · 退出':'＋ 手动测点'
 for(const b of all('show'))b.disabled=manual
 toggle('show',manual?'clean':show)
 details();evidence()
}
function onView(cam){view=cam;update()}
function onMark(p){
 change(r=>{
  if(p){r.manual[finger]??={};r.manual[finger][view]=p}
  else if(r.manual[finger]){
   delete r.manual[finger][view]
   if(!Object.keys(r.manual[finger]).length)delete r.manual[finger]
  }
 })
 evidence();list()
 const n=Object.keys(memory[frame]?.manual?.[finger]||{}).length
 clearTimeout(banner);$('message').hidden=true
 if(p&&n===1)flash('已记录。切换机位，再点同一指尖。')
 else if(p&&n>1&&innerWidth<=820)flash($('pointInfo').textContent)
}
function choose(item){
 change(r=>{r.decision=item;r.atVerdict=item?settings():null})
 displayVerdict();graph();list()
}
function download(){
 const computed=metrics.map(({metrics:m,points},i)=>{
  const entries=Object.entries(memory[i]?.manual||{}).map(([k,marks])=>[k,triangulate(marks,geometry,points[k])])
  return {frame:i,previous:i?i-1:null,candidate:candidates.includes(i),peakFinger:i?pivot(i):null,metrics_mm:m||null,manualIntersection:Object.fromEntries(entries)}
 })
 const bundle={format,source:identity,exported:new Date().toISOString(),settings:settings(),digits,
  method:{decision:decisions,raw:'L2(p_i-p_prev), mm',palm:'L2(c_i-c_prev), c=mean(0,5,9,13,17)',rel:'L2((p_i-c_i)-(p_prev-c_prev)), mm',
   flag:'any digit >= limits[rule]; first frame excluded',manual:'640x480 pixel [x,y]. Left/top origin. Manual points keyed by digit index and camera. Intersection in Right optical coordinates by least squares on rays.'},
  candidates,records:memory,computed}
 const uri=URL.createObjectURL(new Blob([JSON.stringify(bundle)],{type:'application/json'}))
 const a=document.createElement('a');a.href=uri;a.download='HO-Cap-180111-'+rule+'-'+limits[rule]+'mm-review.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(uri),30000)
 flash('已生成质检单，含 '+Object.keys(memory).length+' 帧人工记录。')
}
async function readFile(){
 const f=$('file').files?.[0];$('file').value=''
 if(!f)return
 let result
 try{assert(f.size<8000000);result=validate(JSON.parse(await f.text()))}
 catch{flash('文件无效或素材版本不同。现有记录未变。');return}
 if(Object.keys(memory).length&&!confirm('载入会替换本机当前判读记录。确认已导出需要保留的记录？'))return
 const s=result.settings
 memory=result.records;frame=s.frame;finger=s.finger;view=s.view;rule=s.rule;limits=s.limits
 filter='all';toggle('filter',filter);markMode(false)
 resetFilter();update();saveDraft()
 flash('已复算 360 帧，恢复 '+Object.keys(memory).length+' 帧人工记录。')
}
function setup(){
 for(const [i,d] of digits.entries())$('finger').add(new Option(d.name,String(i)))
 for(const h of thresholds)$('limit').add(new Option(h,h))
 for(const b of all('show'))b.onclick=()=>{show=b.dataset.show;toggle('show',show);evidence()}
 for(const b of all('rule'))b.onclick=()=>{rule=b.dataset.rule;resetFilter();update()}
 $('limit').onchange=()=>{limits[rule]=+$('limit').value;resetFilter();update()}
 $('finger').onchange=()=>move(frame,+$('finger').value)
 $('zoom').onclick=()=>{zoom=!zoom;pressed('zoom',zoom);$('zoom').textContent=zoom?'看全幅':'放大手部';evidence()}
 $('next').onclick=()=>move(frame+1)
 $('prev').onclick=()=>move(frame-1)
 $('number').onchange=e=>{move(e.target.value===''?frame:+e.target.value);e.target.blur()}
 $('number').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
 $('cursor').oninput=e=>move(+e.target.value)
 for(const b of all('jump'))b.onclick=()=>{
  const [n,i]=b.dataset.jump.split(':').map(Number)
  view='right';move(n,i);bringToView()
 }
 $('mark').onclick=()=>{markMode(!manual);if(manual)bringToView()}
 $('undo').onclick=()=>onMark(null)
 $('done').onclick=()=>markMode(false)
 $('clear').onclick=()=>choose(null)
 $('pending').onclick=()=>next(pending)
 $('note').oninput=e=>{change(r=>r.note=e.target.value);list()}
 for(const b of all('decision'))b.onclick=()=>choose(b.dataset.decision)
 for(const b of all('filter'))b.onclick=()=>{filter=b.dataset.filter;toggle('filter',filter);list()}
 document.addEventListener('keydown',e=>{
  if(e.target.closest('input,textarea,select')||e.altKey||e.metaKey||e.ctrlKey)return
  const action={ArrowLeft:()=>move(frame-1),ArrowRight:()=>move(frame+1),ArrowUp:()=>next(candidates,-1),ArrowDown:()=>next(candidates,1),Escape:()=>{if(manual)markMode(false)}}[e.key]
  if(typeof action==='function'){e.preventDefault();action()}
 })
 $('import').disabled=$('export').disabled=false
 $('export').onclick=download
 $('import').onclick=()=>$('file').click()
 $('file').onchange=readFile
 new ResizeObserver(()=>{cancelAnimationFrame(drawTimer);drawTimer=requestAnimationFrame(()=>{graph();drawer.redraw();list()})}).observe(document.querySelector('.visual'))
}
async function start(){
 const [motion,ref]=await Promise.all([get('hand-motion.json'),get('data/hand/sample.json')])
 metrics=measure(motion)
 geometry=Object.fromEntries(cameras.map(id=>[id,camera(ref.geometry.views[id])]))
 try{
  const s=localStorage.getItem(storeKey)
  if(s)memory=validate(JSON.parse(s)).records
 }catch{storeFailed=true}
 if(/^\d+$/.test(params.get('frame')||''))frame=clamp(Number(params.get('frame')))
 if(params.get('rule')==='rel')rule='rel'
 if(thresholds.includes(+params.get('limit')))limits[rule]=+params.get('limit')
 if(cameras.includes(params.get('view')))view=params.get('view')
 finger=/^\d$/.test(params.get('finger')||'')?+params.get('finger'):pivot(frame)
 drawer=panes(motion.rows,geometry,onView,onMark)
 setup();resetFilter()
 $('initial').hidden=true;$('app').hidden=false
 update()
}
start().catch(err=>{
 console.error(err)
 $('initial').hidden=false
 $('initial').textContent='数据未能载入或版本不匹配，请刷新重试。'
 $('app').hidden=true
})
