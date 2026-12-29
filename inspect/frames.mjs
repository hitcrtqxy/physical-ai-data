import {identity,cameras,cameraNames,digits,stamp,sub} from './evidence.mjs'
const $=id=>document.getElementById(id)
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b))
const gold='#ffc478',blue='#97ccff',mint='#7df2cf',ink='#06101d'
const fps=identity.fps
function newCanvas(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h
 return c
}
// One paused decoder per camera. Read only after the requested seek settles.
// Retain the two source frames individually, never reuse a stale seek result.
function decoder(id,notify){
 const video=document.createElement('video'),cache=new Map()
 let request=[],failed=false
 video.muted=true;video.preload='auto';video.playsInline=true
 const stop=()=>{failed=true;notify()}
 const settle=()=>{
  if(failed||video.seeking||video.readyState<1)return
  if(video.videoWidth!==640||video.videoHeight!==480||Math.abs(video.duration-12)>.01){stop();return}
  const i=request.find(f=>!cache.has(f))
  if(i==null)return
  const target=(i+.33)/fps
  if(Math.abs(video.currentTime-target)>.001){video.currentTime=target;return}
  if(video.readyState<2)return
  const c=newCanvas(640,480)
  c.getContext('2d',{alpha:false}).drawImage(video,0,0,640,480)
  cache.set(i,c)
  for(const k of cache.keys())if(!request.includes(k)&&cache.size>4)cache.delete(k)
  notify();settle()
 }
 for(const event of ['loadedmetadata','loadeddata','seeked','canplay'])video.addEventListener(event,settle)
 video.addEventListener('error',stop)
 async function reload(){
  const name='data/hand/'+identity.cameras[id]+'.mp4'
  try{
   const r=await fetch('../'+name)
   if(!r.ok)throw Error(name)
   const data=await r.arrayBuffer()
   if(globalThis.crypto?.subtle){
    const hash=await crypto.subtle.digest('SHA-256',data)
    if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==identity.hashes[name])throw Error('Video version mismatch')
   }
   if(video.src.startsWith('blob:'))URL.revokeObjectURL(video.src)
   video.src=URL.createObjectURL(new Blob([data],{type:'video/mp4'}))
   video.load()
  }catch{stop()}
 }
 reload()
 return {
  get failed(){return failed},
  target(frame,pair){
   request=pair&&frame?[frame,frame-1]:[frame]
   settle()
  },
  retry(){if(failed){failed=false;reload();notify()}},
  image:i=>cache.get(i)
 }
}
function context(canvas){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return null
 const s=clamp(devicePixelRatio||1,1.6,2.5)
 const x=Math.round(w*s),y=Math.round(h*s)
 if(canvas.width!==x||canvas.height!==y){canvas.width=x;canvas.height=y}
 const ctx=canvas.getContext('2d',{alpha:false})
 ctx.setTransform(x/w,0,0,y/h,0,0)
 ctx.fillStyle='#060c12';ctx.fillRect(0,0,w,h)
 return {w,h,ctx}
}
function crop(w,h,p,q,close,thumb){
 const scale=close?Math.min(w/(thumb?195:120),h/(thumb?125:96)):Math.min(w/640,h/480)
 const x=(p[0]+q[0])*.5,y=(p[1]+q[1])*.5
 const offset=(a,b,t)=>b*scale<a?(a-b*scale)/2:clamp(a/2-t*scale,a-b*scale,0)
 const ox=offset(w,640,x),oy=offset(h,480,y)
 const xy=([x,y])=>[x*scale+ox,y*scale+oy]
 const uv=([x,y])=>[(x-ox)/scale,(y-oy)/scale]
 return {scale,ox,oy,xy,uv}
}
const inside=([x,y])=>x>=0&&x<640&&y>=0&&y<480
function stroke(ctx,col,width){
 ctx.strokeStyle=ink;ctx.lineWidth=width+1.9;ctx.stroke()
 ctx.strokeStyle=col;ctx.lineWidth=width;ctx.stroke()
}
function marker(ctx,[x,y],color,r,cross=false){
 ctx.beginPath()
 if(cross){ctx.moveTo(x-r,y);ctx.lineTo(x+r,y);ctx.moveTo(x,y-r);ctx.lineTo(x,y+r)}
 else ctx.arc(x,y,r,0,Math.PI*2)
 stroke(ctx,color,1.8)
 if(!cross){ctx.fillStyle='white';ctx.beginPath();ctx.arc(x,y,1.6,0,Math.PI*2);ctx.fill()}
}
function chain(ctx,points,col,width=1.6){
 ctx.beginPath()
 points.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...p))
 stroke(ctx,col,width)
}
function failure(canvas,text){
 const c=context(canvas)
 if(c){
  c.ctx.fillStyle='#adbfce';c.ctx.font='12px sans-serif';c.ctx.textAlign='center'
  c.ctx.fillText(text,c.w/2,c.h/2)
 }
}
export function panes(records,geometry,onview,onmark){
 let latest,animation=null,readyForPoint=null
 const redraw=()=>{if(!animation)animation=requestAnimationFrame(draw)}
 const players={},thumbs={},btns={}
 for(const id of cameras){
  const b=document.createElement('button')
  const name=document.createElement('em');name.textContent=cameraNames[id]
  const c=newCanvas(400,200)
  c.setAttribute('aria-hidden','true')
  b.append(c,name);$('cams').append(b)
  b.onclick=()=>{players[id].retry();onview(id)}
  thumbs[id]=c;btns[id]=b
  players[id]=decoder(id,redraw)
 }
 const a=$('before'),b=$('after'),hold=$('hold')
 let holding=false
 function draw(){
  animation=null
  if(!latest)return
  const {frame:i,finger,view,show,zoom,manual,points,solution}=latest
  const {joint,side,name}=digits[finger]
  const prev=Math.max(0,i-1),current=records[i][side][joint],last=records[prev][side][joint]
  function render(target,id,n,thumb){
   const decoder=players[id],raw=decoder.image(n)
   const failed=decoder.failed
   if(!thumb){
    const status=target.parentElement.querySelector('.loading')
    status.hidden=!!raw&&n>=0
    if(!status.hidden)status.textContent=n<0?'首帧没有前一帧':failed?'画面不可用，点机位重试':'正在读取画面…'
   }
   target.dataset.frame=''
   if(!raw||n<0){
    failure(target,thumb?(failed?'点击重试':'…'):'')
    return
   }
   const surface=context(target);if(!surface)return
   const {ctx,w,h}=surface
   const {project}=geometry[id],p=project(current),q=project(last)
   const {scale,ox,oy,xy,uv}=crop(w,h,p,q,thumb||zoom,thumb)
   ctx.drawImage(raw,ox,oy,640*scale,480*scale)
   ctx.lineCap='round';ctx.lineJoin='round'
   target.dataset.frame=n;target.dataset.camera=id
   if(target===b&&manual)readyForPoint={i,finger,view,uv,w,h}
   const tip=n===i?p:q
   if(!manual&&show!=='clean'){
    if(show==='bones'&&!thumb){
     for(const hand of ['left','right']){
      const coords=records[n][hand].map(project).map(xy)
      ctx.globalAlpha=hand===side?.86:.5
      for(const j of [1,5,9,13,17])chain(ctx,[0,j,j+1,j+2,j+3].map(k=>coords[k]),hand===side?mint:'#d4e4fa',1.2)
      ctx.globalAlpha=1
     }
    }
    if(!thumb&&n===i&&i&&inside(q)&&inside(p)){
     ctx.globalAlpha=.9;ctx.setLineDash([2,5])
     chain(ctx,[xy(q),xy(p)],blue,1.15);ctx.setLineDash([])
     marker(ctx,xy(q),blue,4.5);ctx.globalAlpha=1
    }
    if(inside(tip))marker(ctx,xy(tip),n===i?gold:blue,thumb?4:w>270?8:6)
    else if(!thumb){
     ctx.fillStyle=ink;ctx.fillRect(0,h-24,w,24)
     ctx.fillStyle='white';ctx.font='12px sans-serif';ctx.fillText('投影超出画面',8,h-7)
    }
   }
   if(n===i&&(manual||show!=='clean')){
    if(points[id])marker(ctx,xy(points[id]),mint,thumb?5:8,true)
    if(solution&&!points[id])marker(ctx,xy(project(solution.right_m)),mint,thumb?4:7)
   }
  }
  readyForPoint=null
  render(a,view,i-1,false)
  hold.hidden=manual||i===0||!players[view].image(i)||!players[view].image(i-1)
  if(hold.hidden)holding=false
  render(b,view,holding?i-1:i,false)
  $('fB').textContent=holding?stamp(i-1)+' · 前帧':stamp(i)+' · 当前'
  for(const id of cameras){
   render(thumbs[id],id,i,true)
   btns[id].setAttribute('aria-pressed',id===view)
   btns[id].querySelector('em').textContent=cameraNames[id]+(points[id]?' ✓':'')
  }
  const p=geometry[view].project(current),q=geometry[view].project(last)
  const px=Math.hypot(...sub(p,q))
  $('px').textContent=manual?name+' · '+Object.keys(points).length+' / 4':i&&inside(p)&&inside(q)?'投影位移 '+px.toFixed(1)+' px':i?'投影出界':'首帧'
  let legend=manual?'<span class="mint">＋ 读图</span> 点当前帧标记':show==='clean'?'原始画面 · 未显示标记':(i?'<span class="white">○ 前帧</span>':'')+'<span class="yellow">○ 当前</span>'+name+(i?' 总位移 '+(Math.hypot(...sub(current,last))*1000).toFixed(2)+' mm':'')
  if(!manual&&show!=='clean'&&Object.keys(points).length)legend+='<span class="mint">＋ 读图</span>'
  if((manual||show!=='clean')&&solution&&Object.keys(points).length<4)legend+='<span class="mint">○ 交会投影</span>'
  $('legend').innerHTML=legend
 }
 hold.oncontextmenu=e=>e.preventDefault()
 hold.onpointerdown=e=>{
  if(e.button!==0||hold.hidden)return
  hold.setPointerCapture(e.pointerId)
  holding=true;redraw()
 }
 const release=()=>{if(holding){holding=false;redraw()}}
 hold.onpointerup=hold.onpointercancel=hold.onlostpointercapture=hold.onblur=release
 window.addEventListener('blur',release)
 hold.onkeydown=e=>{
  if([' ','Enter'].includes(e.key)){e.preventDefault();holding=true;redraw()}
 }
 hold.onkeyup=release
 b.onclick=e=>{
  if(!latest.manual)return
  const mapping=readyForPoint
  if(!mapping||mapping.i!==latest.frame||mapping.view!==latest.view||mapping.finger!==latest.finger)return
  const r=b.getBoundingClientRect()
  const p=mapping.uv([(e.clientX-r.left)*mapping.w/r.width,(e.clientY-r.top)*mapping.h/r.height])
  if(inside(p))onmark(p)
 }
 function update(state){
  const {frame,view,manual}=state
  latest=state;holding=false
  a.setAttribute('aria-label',frame?cameraNames[view]+'前帧 '+stamp(frame-1):'无前帧')
  b.setAttribute('aria-label',cameraNames[view]+'当前帧 '+stamp(frame))
  b.classList.toggle('marking',manual)
  $('fA').textContent=frame?stamp(frame-1)+' · 前帧':'—'
  $('fB').textContent=stamp(frame)+' · 当前'
  for(const id of cameras)players[id].target(frame,id===view)
  if(animation)cancelAnimationFrame(animation)
  draw()
 }
 return {update,redraw}
}
