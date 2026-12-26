// HO-Cap subject_8 / 20231024_180111. Original 640 × 480 views in center, left, right, extra order.
// Exact copy of data/hand/sample.json geometry.views. All lengths in metres.
const cal=[{"K":[[384.9375,0.0,308.6155395507812],[0.0,384.33966064453125,243.12005615234375],[0.0,0.0,1.0]],"fromRight":[[-0.8988929124060231,0.39283672492135563,-0.19408958664447623,0.2756392956854788],[-0.09942069090385888,0.24854498400773173,0.9635046122896949,-0.8512465064057704],[0.4267399734039754,0.8853838866274097,-0.1843591361937612,1.283354216591151],[0.0,0.0,0.0,1.0]]},{"K":[[380.1505126953125,0.0,319.62072753906244],[0.0,379.7682189941406,248.99859619140625],[0.0,0.0,1.0]],"fromRight":[[-0.29139389750664413,-0.5747658702812168,0.764678765875828,-0.546419543933711],[-0.4279483972192347,0.7932425521999621,0.4331587182388992,-0.09675962787609788],[-0.8555405337354948,-0.20102332170268697,-0.4771162373279274,0.9124769849085954],[0.0,0.0,0.0,1.0]]},{"K":[[380.4667663574219,0.0,320.47305297851557],[0.0,380.0273132324219,238.1913604736328],[0.0,0.0,1.0]],"fromRight":[[1.0,1.0489656018797255e-17,-5.827586677109586e-18,8.326672684688674e-17],[-2.17653586126465e-17,1.0,-5.551115123125783e-17,4.163336342344337e-17],[-3.0682921481339775e-17,0.0,0.9999999999999998,-1.1102230246251565e-16],[0.0,0.0,0.0,1.0]]},{"K":[[378.4029541015625,0.0,322.84643554687494],[0.0,377.9852600097656,243.7872772216797],[0.0,0.0,1.0]],"fromRight":[[-0.9913517380968606,-0.11595303849289874,-0.06145342608791672,-0.41082205349339795],[-0.12231048706886295,0.9860989119194875,0.11246833701651066,0.23333137664344744],[0.047558119523902334,0.11901199076883218,-0.9917532407888663,1.513714404968506],[0.0,0.0,0.0,1.0]]}]
const labels=['A　中央','B　左机','C　右机','D　附加']
const ids='ABCD'
// Approximate manual image readings of the visible left index fingertip. No 3D predictions are used.
const shots=[
 {frame:127,uv:[[425,202],[425,372],[212,165],[204,361]],order:[2,3,0,1],
  crop:[[419,180],[410,352],[215,164],[207,351]]},
 {frame:165,uv:[[416,198],[404,377],null,[193,373]],order:[0,3,1],
  crop:[[418,181],[398,353],[220,180],[200,355]]}
]
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i])
const scale=(a,s)=>a.map(x=>x*s),norm=a=>Math.hypot(...a)
const unit=a=>scale(a,1/norm(a))
const vec=[0,1,2],all=[0,1,2,3]
const colors={mint:'#63ffce',gold:'#ffbf69',blue:'#88c6ff',dull:'#9daeb5'}
const cameras=cal.map(({K,fromRight:E})=>{
 const transpose=x=>vec.map(i=>vec.reduce((s,j)=>s+E[j][i]*x[j],0))
 const origin=scale(transpose(E.slice(0,3).map(row=>row[3])),-1)
 function ray([u,v]){return unit(transpose([(u-K[0][2])/K[0][0],(v-K[1][2])/K[1][1],1]))}
 function project(x){
  const [a,b,z]=E.slice(0,3).map(row=>dot(row,[...x,1]))
  return z>0?[K[0][0]*a/z+K[0][2],K[1][1]*b/z+K[1][2]]:null
 }
 return {origin,ray,project}
})
function solve(A,b){
 const rows=A.map((r,i)=>[...r,b[i]])
 for(const i of vec){
  let pivot=i
  for(let j=i+1;j<3;j++)if(Math.abs(rows[j][i])>Math.abs(rows[pivot][i]))pivot=j
  if(Math.abs(rows[pivot][i])<1e-10)return null
  ;[rows[i],rows[pivot]]=[rows[pivot],rows[i]]
  rows[i]=scale(rows[i],1/rows[i][i])
  for(const j of vec)if(j!==i)rows[j]=sub(rows[j],scale(rows[i],rows[j][i]))
 }
 return rows.map(r=>r[3])
}
function geometry(marks,active,singleDepth){
 const rays=marks.map((uv,i)=>uv&&cameras[i].ray(uv))
 const along=(i,t)=>add(cameras[i].origin,scale(rays[i],t))
 let xyz
 if(active.length===1)xyz=along(active[0],singleDepth)
 else{
  // World-space least squares, minimize sum_i |(I-d_i d_i^T)(P-O_i)|².
  const N=vec.map(()=>[0,0,0]),b=[0,0,0]
  for(const i of active){
   const d=rays[i],o=cameras[i].origin
   for(const r of vec)for(const c of vec){
    const f=Number(r===c)-d[r]*d[c]
    N[r][c]+=f;b[r]+=f*o[c]
   }
  }
  xyz=solve(N,b)
 }
 const images=cameras.map(cam=>xyz&&cam.project(xyz))
 const err=images.map((p,i)=>p&&marks[i]?norm(sub(p,marks[i])):null)
 return {xyz,images,err,along}
}
const layout='<div class="os-top"><div><h3>多一台相机，能看准指尖吗？</h3><p>同一根左手食指，四个拍摄角度。切换参与定位的相机，看落点如何变化。</p></div>'+
 '<div class="os-pill os-scenes" aria-label="选择场景"><button data-scene="0">伸手接瓶</button><button data-scene="1">指尖遮挡</button></div></div>'+
 '<div class="os-box"><div class="os-left"><div class="os-tools"><span>参与定位</span><div class="os-pill os-counts" aria-label="参与定位的相机数量">'+
 all.map(i=>'<button data-n="'+(i+1)+'">'+(i+1)+' 路</button>').join('')+'</div><button class="os-back">↺ 复原</button></div>'+
 '<div class="os-grid">'+all.map(i=>'<div class="os-tile"><button class="os-cam" data-id="'+i+'"><span><i></i>'+labels[i]+'</span><span></span></button><canvas tabindex="0" aria-label="'+labels[i]+'，点按调整标记，也可用方向键微调"></canvas></div>').join('')+'</div>'+
 '<div class="os-help"><span>点按画面调整标记，点相机名切换参与状态。</span><output class="os-frame"></output></div></div>'+
 '<div class="os-right"><div class="os-tabs os-pill"><button data-pane="0">放大核对</button><button data-pane="1">空间光线</button></div>'+
 '<div class="os-zoom"><canvas aria-label="放大核对回投点与指尖标记的距离"></canvas><span class="os-tag"></span></div>'+
 '<div class="os-legend"><span>手工标记</span><span>几何投影</span></div>'+
 '<div class="os-depth" hidden><label>假设距离 <input type="range" aria-label="假设的相机到指尖距离，单位厘米" min="50" max="115" step="1" value="80"><output></output></label></div>'+
 '<div class="os-numbers" aria-live="polite"></div><p class="os-note"></p></div></div>'+
 '<div class="os-foot"><span>HO-Cap 白瓶片段 · 仅取两帧手工标点，演示几何原理。</span><details><summary>如何计算</summary>'+
 '<div>在四路同步原图上估读左手食指尖的位置，可自行修正。画面做了局部放大，帧号从 0 开始。每个标记与光心确定一条射线。单路只能沿射线假设距离，用两路或更多相机时，求一个三维点，使它到各条视线的距离平方和最小。'+
 '将该点投回各相机，与标记的直线距离按 640 × 480 原图像素计算。参与相机显示平均值，留出相机单独核对。遮挡处不标点、不计分。手工标记、标定和同步都可能有偏差，读数只反映这些点的几何一致性，不能替代三维精度或模型评测。</div></details></div>'
function setup(canvas){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return []
 const d=Math.min(3,Math.max(1,window.devicePixelRatio||1))
 const iw=Math.round(w*d),ih=Math.round(h*d)
 if(canvas.width!==iw||canvas.height!==ih){canvas.width=iw;canvas.height=ih}
 const c=canvas.getContext('2d')
 c.setTransform(iw/w,0,0,ih/h,0,0);c.clearRect(0,0,w,h)
 return [c,w,h]
}
function line(ctx,p,q,color,width=1,dash=[]){
 ctx.save();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash)
 ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.stroke();ctx.restore()
}
function mark(ctx,p,color,r,fill){
 ctx.save();ctx.lineWidth=2.1;ctx.beginPath();ctx.arc(...p,r,0,2*Math.PI)
 ctx.strokeStyle='#001316d9';ctx.lineWidth=4;ctx.stroke()
 if(fill){ctx.fillStyle=color;ctx.fill()}else{ctx.strokeStyle=color;ctx.lineWidth=2.2;ctx.stroke()}
 ctx.restore()
}
function print(ctx,msg,x,y,align='center'){
 ctx.save();ctx.font='600 12px Arial, sans-serif';ctx.textAlign=align;ctx.textBaseline='middle'
 const w=ctx.measureText(msg).width
 ctx.fillStyle='#08181deb';ctx.fillRect(x-(align==='center'?w/2:0)-6,y-10,w+12,21)
 ctx.fillStyle='#fff';ctx.fillText(msg,x,y);ctx.restore()
}
function crop(canvas,i,img,shot,marks,active,geo,big=false){
 const [c,w,h]=setup(canvas);if(!c)return
 const p=marks[i],q=geo.images[i],d=geo.err[i]
 const mid=big&&p&&q?scale(add(p,q),.5):shot.crop[i]
 const zoom=big?Math.min(w/108,h/69,w/(Math.abs((p?.[0]||0)-(q?.[0]||0))+34),h/(Math.abs((p?.[1]||0)-(q?.[1]||0))+38)):w/218
 const offset=[w/2-mid[0]*zoom,h/2-mid[1]*zoom]
 for(let k=0;k<2;k++){
  const size=k===0?w:h,full=(k===0?640:480)*zoom
  offset[k]=full>size?Math.max(size-full,Math.min(0,offset[k])):(size-full)/2
 }
 const point=v=>add(offset,scale(v,zoom))
 c.fillStyle='#14232c';c.fillRect(0,0,w,h)
 if(img.complete&&img.naturalWidth){
  c.drawImage(img,(i%2)*640,Math.floor(i/2)*480,640,480,offset[0],offset[1],640*zoom,480*zoom)
 }else {print(c,'载入同步帧…',w/2,h/2);return}
 if(active.length===1&&active[0]!==i){
  let prev=null
  for(let k=0;k<=50;k++){
   const uv=cameras[i].project(geo.along(active[0],.5+.65*k/50))
   if(uv&&prev)line(c,point(prev),point(uv),'#ffbd67e6',1.8)
   prev=uv
  }
 }
 if(p&&q&&d>2){
  line(c,point(p),point(q),'#092326cc',3.5)
  line(c,point(p),point(q),'#ffe3ab',1.5,[4,3])
 }
 if(q){
  const t=point(q),outside=t[0]<3||t[0]>w-3||t[1]<3||t[1]>h-3
  if(!outside)mark(c,t,colors.gold,big?10:7,false)
  else print(c,'投影在框外',w/2,big?h-16:15)
 }
 if(p)mark(c,point(p),colors.mint,big?5.5:3.4,true)
 if(big&&p&&q&&active.length>=2&&d>8&&q[0]>=0&&q[0]<640&&q[1]>=0&&q[1]<480){
  const a=point(p),b=point(q)
  print(c,d.toFixed(1)+' px',(a[0]+b[0])/2,(a[1]+b[1])/2-20)
 }
 return {offset,zoom}
}
function diagram(canvas,active,geo,yaw,tilt){
 const [c,w,h]=setup(canvas);if(!c)return
 const center=[-.218,-.12,.80]
 const x=[Math.cos(yaw),0,Math.sin(yaw)],y=[Math.sin(yaw)*Math.sin(tilt),Math.cos(tilt),-Math.cos(yaw)*Math.sin(tilt)]
 const screen=p=>[dot(sub(p,center),x),dot(sub(p,center),y)]
 const points=cameras.map(cam=>screen(cam.origin))
 const range=d=>[Math.min(...points.map(p=>p[d]),-.12),Math.max(...points.map(p=>p[d]),.12)]
 const [[x0,x1],[y0,y1]]=[range(0),range(1)]
 const s=Math.min((w-80)/(x1-x0),(h-51)/(y1-y0)),project=p=>add([w/2,h/2],scale(sub(screen(p),[(x0+x1)/2,(y0+y1)/2]),s))
 const u=c.createRadialGradient(w*.45,h*.54,0,w*.46,h*.53,w*.66)
 u.addColorStop(0,'#18333b');u.addColorStop(1,'#071016')
 c.fillStyle=u;c.fillRect(0,0,w,h)
 for(let k=-8;k<=8;k++)for(let m=0;m<2;m++){
  const f=q=>project(add(center,m?[k*.2,.32,q]:[q,.32,k*.2]))
  line(c,f(-1.6),f(1.6),'#34656f65',.75)
 }
 const target=geo.xyz&&project(geo.xyz)
 for(const i of all){
  const origin=project(cameras[i].origin),on=active.includes(i)
  if(on&&geo.xyz){
   const dist=norm(sub(geo.xyz,cameras[i].origin))
   const p=project(geo.along(i,active.length===1?1.15:dist+.20))
   line(c,origin,p,'#67f7cc35',5);line(c,origin,p,colors.mint,1.55)
  }else if(target)line(c,origin,target,'#ffbf69ae',1.2,[5,5])
 }
 for(const i of all){
  const origin=project(cameras[i].origin),on=active.includes(i)
  const color=on?colors.mint:colors.dull
  c.save();c.translate(...origin)
  c.textAlign='center';c.textBaseline='middle';c.font='bold 12px Arial'
  if(target)c.rotate(Math.atan2(target[1]-origin[1],target[0]-origin[0]))
  c.beginPath();c.moveTo(5,-3);c.lineTo(17,-8);c.lineTo(17,8);c.lineTo(5,3);c.closePath()
  c.fillStyle=color;c.fill();c.restore()
  c.save();c.fillStyle=on?'#163f3b':'#1d2831';c.strokeStyle=color;c.lineWidth=1.5
  c.beginPath();c.arc(...origin,10,0,2*Math.PI);c.fill();c.stroke()
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.font='bold 12px Arial'
  c.fillText(ids[i],origin[0],origin[1]+.6);c.restore()
 }
 if(target){
  mark(c,target,colors.gold,4,true);mark(c,target,colors.gold,9,false)
 }
}
export function mount(el){
 if(!el||el.dataset.observationMounted)return
 el.dataset.observationMounted='1';el.classList.add('os-study');el.innerHTML=layout
 const $=s=>el.querySelector(s),$$=s=>Array.from(el.querySelectorAll(s))
 const inset=$('.os-zoom canvas'),depth=$('.os-depth input'),tiles=$$('.os-tile')
 const images=shots.map(()=>new Image())
 let scene=0,shot=shots[0],marks=[],active=[],pane=0,yaw=1.11,tilt=.4,drag=null,edited=false
 const maps=[]
 function start(s){
  scene=s;shot=shots[s];marks=shot.uv.map(p=>p?.slice()||null)
  pane=0;yaw=1.11;tilt=.4;edited=false;depth.value=80
  useCount(2)
 }
 function useCount(n){
  active=shot.order.slice(0,n);render()
 }
 function toggle(i){
  if(!marks[i])return
  if(active.includes(i)){
   if(active.length<=1)return
   active=active.filter(k=>k!==i)
  }else active=[...active,i]
  render()
 }
 const pixels=x=>x==null?'—':x.toFixed(1)
 const metric=(label,x)=>'<div><span>'+label+'</span><b>'+pixels(x)+'</b><small> px</small></div>'
 function render(){
  const data=geometry(marks,active,+depth.value/100),one=active.length===1
  const mean=data.err.filter((d,i)=>active.includes(i)&&d!=null)
  const fit=mean.length===active.length?mean.reduce((a,b)=>a+b,0)/mean.length:null
  const unused=[1,0,3,2].find(i=>marks[i]&&!active.includes(i))
  const check=unused??1,tag=ids[check]
  const complete=unused===undefined
  const img=images[scene]
  $$('.os-scenes button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===scene)))
  $$('.os-counts button').forEach((b,i)=>{
   b.setAttribute('aria-pressed',String(i+1===active.length))
   b.disabled=i>=shot.order.length
   b.title=b.disabled?'右机被遮挡，没有第四个标记':'按预设组合使用 '+shot.order.slice(0,i+1).map(k=>ids[k]).join('、')
  })
  $$('.os-tabs button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===pane)))
  tiles.forEach((tile,i)=>{
   const b=tile.querySelector('button'),c=tile.querySelector('canvas'),on=active.includes(i)
   b.setAttribute('aria-pressed',String(on));b.disabled=!marks[i]||(one&&on)
   tile.classList.toggle('os-on',on);tile.classList.toggle('os-hidden',!marks[i])
   tile.classList.toggle('os-held',i===check&&!complete)
   const node=b.lastElementChild
   node.textContent=marks[i]?((on?'参与':'核对')+(!one?' · '+pixels(data.err[i])+' px':'')):'遮挡 · 无标记'
   c.tabIndex=marks[i]?0:-1
   c.setAttribute('aria-label',marks[i]?labels[i]+'，点按调整标记，也可用方向键微调':labels[i]+'，指尖被遮挡，未标点')
   maps[i]=crop(c,i,img,shot,marks,active,data)
  })
  $('.os-frame').textContent='F'+shot.frame
  inset.classList.toggle('os-3d',!!pane);inset.tabIndex=pane?0:-1
  if(pane)diagram(inset,active,data,yaw,tilt)
  else crop(inset,check,img,shot,marks,active,data,true)
  $('.os-tag').textContent=pane?'拖动旋转':tag+' 机 · '+(complete?'参与定位':'留出核对')
  inset.setAttribute('aria-label',pane?'相机中心与射线的空间示意，可拖动旋转':'在 '+tag+' 机上放大核对标记与回投')
  const keys=$$('.os-legend span')
  keys[0].textContent=pane?'所选视线':'手工标记'
  keys[1].textContent=pane?(one?'假设位置':'估计位置'):(one?'假设投影':'几何投影')
  $('.os-depth').hidden=!one
  $('.os-depth output').textContent=depth.value+' cm'
  $('.os-numbers').hidden=one
  $('.os-numbers').innerHTML=one?'':metric('参与视角平均偏差',fit)+metric(complete?'已用全部可见视角':tag+' 机留出偏差',complete||fit==null?null:data.err[check])
  if(complete&&!one)$('.os-numbers div:last-child').innerHTML='<span>留出偏差</span><strong>无剩余标记</strong>'
  const is=(...k)=>k.length===active.length&&k.every(i=>active.includes(i))
  let note
  if(!data.xyz||!one&&mean.length!==active.length)note='这些视线无法在相机前方稳定定位。试着修正标记，或点「复原」。'
  else if(one)note='单台相机只能确定一条射线。拖动距离滑杆，看看其他画面中的落点。'
  else if(complete)note=scene?'C 机的食指被白瓶挡住。橙圈是推算的位置，那里没有可供核对的标记。':'四台都参与了定位，没有额外视角做核对。试着关掉 B 机。'
  else if(scene)note='C 机看不见指尖。其他角度仍可推算位置，可以用没参与定位的 '+tag+' 机来核对。'
  else if(!edited&&is(2,3))note='C、D 两台相机几乎正对，投回这两路很准，在 B 机却偏了 32.1 像素。点「3 路」加入 A 机。'
  else if(!edited&&is(0,2,3))note='A 机补充了另一个角度。在这一帧，同一台 B 机的偏差从 32.1 降至 7.8 像素。'
  else note='将三维估计投回未参与定位的 '+tag+' 机。绿点和橙圈相隔越远，跨视角偏差越大。'
  $('.os-note').textContent=img.complete&&!img.naturalWidth&&img.src?'同步帧未载入，请刷新后重试。':note
 }
 $$('.os-scenes button').forEach((b,i)=>b.onclick=()=>start(i))
 $$('.os-counts button').forEach((b,i)=>b.onclick=()=>useCount(i+1))
 $$('.os-tabs button').forEach((b,i)=>b.onclick=()=>{pane=i;render()})
 $('.os-back').onclick=()=>start(scene)
 depth.oninput=render
 tiles.forEach((tile,i)=>{
  tile.querySelector('button').onclick=()=>toggle(i)
  const c=tile.querySelector('canvas')
  function update(p){
   if(!marks[i]||!maps[i])return
   const {zoom,offset}=maps[i]
   marks[i]=p.map((v,j)=>Math.round(10*Math.max((7-offset[j])/zoom,Math.min(((j?c.clientHeight:c.clientWidth)-7-offset[j])/zoom,v)))/10)
   edited=true;render()
  }
  function move(e){
   if(!maps[i])return
   const {zoom,offset}=maps[i],r=c.getBoundingClientRect()
   update(scale(sub([e.clientX-r.left,e.clientY-r.top],offset),1/zoom))
  }
  let tap=null
  c.onpointerdown=e=>{
   if(!marks[i]||e.button!==0)return
   c.setPointerCapture(e.pointerId)
   if(e.pointerType==='touch')tap=[e.clientX,e.clientY]
   else move(e)
  }
  c.onpointermove=e=>{if(e.pointerType!=='touch'&&c.hasPointerCapture(e.pointerId))move(e)}
  c.onpointerup=e=>{if(tap&&norm(sub(tap,[e.clientX,e.clientY]))<10)move(e);tap=null}
  c.onpointercancel=()=>tap=null
  c.onkeydown=e=>{
   const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
   if(step&&marks[i]){e.preventDefault();update(add(marks[i],step))}
  }
 })
 inset.onkeydown=e=>{
  const step={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]}[e.key]
  if(pane&&step){e.preventDefault();yaw+=step[0];tilt+=step[1];render()}
 }
 inset.onpointerdown=e=>{if(pane){drag=[e.clientX,e.clientY,yaw,tilt];inset.setPointerCapture(e.pointerId)}}
 inset.onpointermove=e=>{if(!drag||!pane)return;yaw=drag[2]+(e.clientX-drag[0])*.008;tilt=drag[3]+(e.clientY-drag[1])*.009;render()}
 inset.onpointerup=inset.onlostpointercapture=inset.onpointercancel=()=>drag=null
 images.forEach((img,i)=>{
  img.onload=()=>{if(scene===i)render()}
  img.onerror=()=>{if(scene===i) $('.os-note').textContent='同步帧未载入，请刷新后重试。'}
  img.src=new URL('./frame'+(i+1)+'.jpg',import.meta.url).href
 })
 start(0)
 if('ResizeObserver'in window){
  const observer=new ResizeObserver(render)
  observer.observe(inset);observer.observe(tiles[0].querySelector('canvas'))
 }else window.addEventListener('resize',render)
}
