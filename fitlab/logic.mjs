import {clip,pose,polar,goal,local} from './render.mjs'
export const levels=[
 {angle:0,tol:13,tilt:9,dwell:.4,start:[[ -109, -25, 0],[103, 24,0]]},
 {angle:-15,tol:10,tilt:6,dwell:.55,start:[[-105,-18,10],[99,22,9]]},
 {angle:22,tol:7,tilt:4,dwell:.8,start:[[-107,24,-9],[107,-23,-13]]}
]
export function init(level,mode){
 const L=levels[level],raw=L.start.map(p=>pose(...p))
 return {...L,raw,level,display:raw.map(p=>({...p})),phase:0,depth:0,mode,active:1,hold:0,holdStart:null,wonAt:null,miss:0,blocked:false}
}
export function simulated(st,time){
 const ease=x=>{x=clip(x,0,1);return x*x*(3-2*x)}
 const start=st.start.map(p=>pose(...p))
 st.raw=start.map((p,i)=>{
  const aim=goal(st,i),f=ease((time-(i?.38:2.42))/(i?1.98:2.14)),a=ease((time-(i?.9:2.68))/1.1)
  return pose(p.x+(aim.x-p.x)*f,p.y+(aim.y-p.y)*f,p.a+(aim.a-p.a)*a)
 })
 if(time>=4.7)st.raw[0]=goal(st,0,24*ease((time-4.7)/1.7))
}
export function apply(st,t,canHold=true){
 const {raw,angle,tol,tilt}=st
 if(st.phase===3)return
 const [l,r]=raw.map(p=>local(p,angle))
 const jam=st.blocked
 st.blocked=false
 st.display=raw.map(p=>({...p}))
 const sr=Math.hypot(r[0]-40,r[1]),thetaR=raw[1].a-angle
 const [ex,ey]=polar(63,0,raw[0].a-angle),ax=l[0]+ex,off=l[1]+ey
 const thetaL=raw[0].a-angle
 if(!st.phase&&sr<=tol&&Math.abs(thetaR)<=tilt)st.phase=1
 if(!st.phase){
  st.reading={dist:sr,angle:thetaR,dx:raw[1].x-goal(st,1).x,dy:raw[1].y-goal(st,1).y,tol}
  // Keep the male part visually behind a moving receiver, with a free approach zone.
  if(ax>0)st.display[0]=pose(...polar(l[0]-ax,l[1],angle),raw[0].a)
  return
 }
 st.display[1]=goal(st,1)
 const aligned=Math.abs(off)<=tol&&Math.abs(thetaL)<=tilt
 if(st.phase===2&&(!aligned||ax< -tol*1.65)){st.phase=1;st.holdStart=null;st.hold=0;st.depth=0}
 if(st.phase===1&&aligned&&ax>=-tol&&ax<=5){st.phase=2}
 if(st.phase===1){
  const [dx,dy]=polar(ax,off,angle)
  st.reading={dx,dy,dist:Math.hypot(ax,off),angle:thetaL,tol}
  st.blocked=ax>0
  if(st.blocked){
   if(!jam)st.miss++
   st.display[0]=pose(...polar(l[0]-ax,l[1],angle),raw[0].a)
  }
 }else{
  const [dx,dy]=polar(0,off,angle)
  st.reading={dx,dy,dist:Math.abs(off),angle:thetaL,tol}
  st.depth=clip(ax,0,24)
  st.display[0]=goal(st,0,st.depth)
  if(st.depth>=23.95&&canHold){
   if(st.holdStart===null)st.holdStart=t
   st.hold=clip((t-st.holdStart)/st.dwell,0,1)
   if(st.hold>=1){st.phase=3;st.wonAt=t}
  }else{st.holdStart=null;st.hold=0}
 }
}
