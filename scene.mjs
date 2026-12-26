import {add,sub,mul,dot,cross,unit,basis,rotate,START} from './relay.mjs'
const PI=Math.PI, TAU=PI*2, lim=(x,a,b)=>Math.max(a,Math.min(x,b)), mix=(a,b,f)=>add(mul(a,1-f),mul(b,f))
const links=[...[0,4,8,12,16].flatMap(k=>[[0,k+1],[k+1,k+2],[k+2,k+3],[k+3,k+4]]),[5,9],[9,13],[13,17]]
const left='#ffb178',right='#78c2ff',green='#d2fc73'
function rgb(a,t){return 'rgba('+a+','+t+')'}
export function setup(rows,mesh){
 // Rigid change of coordinate frame for display only, fixed at the seed.
 const ref=rows[START], src=basis(ref.objectQuat),dst=basis(ref.objectWorld.slice(0,4))
 const world=p=>add(ref.objectWorld.slice(4),rotate(dst,src.map(v=>dot(v,sub(p,ref.object)))))
 const V=mesh.vertices,F=mesh.faces
 const hands=rows.map(r=>[r.left?.map(world),r.right?.map(world)]), O=rows.map(r=>world(r.object))
 const n=F.map(([i,j,k])=>unit(cross(sub(V[j],V[i]),sub(V[k],V[i]))))
 const light=unit([-.45,-.7,.8]),white=['#eefffa','#dae8ee']
 return function draw(ctx,w,h,frame,exp,mode,yaw=-.21,pitch=.29,detail=null){
  const r=rows[frame], idx=frame-START, m=exp.motion[idx], est=m?.[mode], extra=!!detail, f=lim(idx/60,0,1)
  const real=O[frame], virt=est?world(est.pos):real
  const center=extra?mix(real,[0,0,.17],.08):mix(mix(real,virt,.42),hands[frame][0][9],.14)
  center[2]=Math.max(.115,center[2]+.019)
  const rad=extra?.345:.38+Math.min(.16,Math.hypot(...sub(virt,real))*.62)
  const scale=Math.min(w/.53,h/rad)
  const [c,s,a,b]=[Math.cos(yaw),Math.sin(yaw),Math.cos(pitch),Math.sin(pitch)]
  function proj(q){
   const [x,y,z]=sub(q,center),d=x*s+y*c
   return [w/2+scale*(c*x-s*y),h*.516-scale*(a*z+b*d),scale*(a*d-b*z)]
  }
  const g=ctx.createRadialGradient(w*.49,h*.5,1,w*.5,h*.55,Math.max(w,h)*.65)
  g.addColorStop(0,'#223b43');g.addColorStop(.62,'#13252d');g.addColorStop(1,'#0e1c24')
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
  const u=h/400
  function line(p,q,color,width=1,dash=null){
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]); if(dash)ctx.setLineDash(dash);ctx.stroke();if(dash)ctx.setLineDash([])
  }
  function circle(p,k,color,stroke=false){
   ctx.beginPath();ctx.arc(p[0],p[1],k,0,TAU)
   if(stroke){ctx.lineWidth=1.4*u;ctx.strokeStyle=color;ctx.stroke()}else{ctx.fillStyle=color;ctx.fill()}
  }
  ctx.lineCap='round';ctx.lineJoin='round'
  for(let i=-18;i<=18;i++){
   const z=i*.05,color=i%5?'#8fdae112':'#a6e4ec26'
   line(proj([z,-.9,0]),proj([z,.9,0]),color,u)
   line(proj([-.9,z,0]),proj([.9,z,0]),color,u)
  }
  for(const [pos,col] of [[real,'#f6f7fa21'],[virt,'#b6e55523']]){
   const floor=proj([pos[0],pos[1],0])
   ctx.beginPath();ctx.ellipse(floor[0],floor[1],.055*scale,.055*scale*Math.abs(b),0,0,TAU);ctx.fillStyle=col;ctx.fill()
   line(proj(pos),floor,col,u,[3*u,5*u])
  }
  const primitives=[]
  function meshDraw(pos,B,ghost){
   const project=p=>proj(world(add(pos,rotate(B,p))))
   const pp=V.map(project)
   const tri=[]
   for(let i=0;i<F.length;i++){
    const [ii,jj,kk]=F[i],p=pp[ii],q=pp[jj],v=pp[kk]
    const norm=cross(sub(q,p),sub(v,p))
    if(norm[2]<0)continue
    const normal=unit(norm),z=(p[2]+q[2]+v[2])/3
    const strength=lim(.5+.42*dot(normal,light)+.09*normal[2],.08,1)
    const rim=1-Math.abs(normal[2]), cap=V[ii][1]>.094
    const fill=ghost?'rgba(204,231,246,.085)':extra?'hsl(193,20%,'+(30+strength*62)+'%)':'hsl('+(cap?74:81)+','+(cap?55:66)+'%,'+(18+strength*53+rim*11)+'%)'
    const stroke=ghost?rgb('225,240,250',.18+rim*rim*.55):fill
    tri.push([z,p,q,v,fill,stroke])
   }
   tri.sort((t,b)=>b[0]-t[0])
   ctx.lineWidth=u*(ghost?.8:.86)
   for(const [,p,q,v,fill,stroke]of tri){
    ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.lineTo(v[0],v[1]);ctx.closePath()
    ctx.fillStyle=fill;ctx.strokeStyle=stroke;ctx.fill();ctx.stroke()
   }
  }
  if(!extra){
   for(let k=Math.max(START,frame-70);k<frame;k++){
    line(proj(O[k]),proj(O[k+1]),'#dbf3ff68',1.5*u)
    line(proj(world(exp.motion[k-START][mode].pos)),proj(world(exp.motion[k+1-START][mode].pos)),'#c9f76680',2.2*u)
   }
  }
  hands[frame].forEach((hand,side)=>{
   if(!hand)return
   const color=side?right:left, points=hand.map(proj)
   for(const [i,j]of links){
    const p=points[i],q=points[j]
    primitives.push([(p[2]+q[2])/2,()=>{
     line(p,q,'#07141a90',8*u);line(p,q,color,4.8*u)
     line(add(p,[-u,-u,0]),add(q,[-u,-u,0]),'#ffffff65',1.2*u)
    }])
   }
   points.forEach((p,i)=>primitives.push([p[2]-3*u,()=>{
    const t=(i?i%4===0?6:4.6:7.8)*u;circle(p,t+1.2*u,'#0e1f28');circle(p,t,color);circle([p[0]-.22*t,p[1]-.27*t],t*.43,'#ffffffa0')
   }]))
  })
  primitives.push([proj(virt)[2],()=>meshDraw(est&&!extra?est.pos:r.object,est&&!extra?est.B:basis(r.objectQuat),false)])
  if(!extra&&frame!==START)primitives.push([proj(real)[2]-.5,()=>meshDraw(r.object,basis(r.objectQuat),true)])
  primitives.sort((u,v)=>v[0]-u[0]).forEach(t=>t[1]())
  // X-ray links make occluded fingers visible without treating them as image features.
  ctx.globalAlpha=.19
  hands[frame].forEach((hand,i)=>{if(hand)for(const [j,k] of links)line(proj(hand[j]),proj(hand[k]),i?right:left,2.3*u)})
  ctx.globalAlpha=1
  if(extra){
   for(const [k,side]of [['l',0],['r',1]]){
    const hit=detail.row[k];if(!hit)continue
    const match=detail.mode==='d',p=proj(hands[frame][side][match?hit.i:hit.j]),q=proj(match?world(hit.p):real)
    const col=detail.flags[k]?green:'#fff'
    line(p,q,'#11212b',4*u);line(p,q,col,2*u,[4*u,4*u]);circle(q,4*u,col);circle(p,11*u,col,true)
   }
  }else if(m.err[mode]>12){
   const A=proj(real),B=proj(virt)
   line(A,B,'#0a1620a0',4*u);line(A,B,'#f8fcff',1.6*u,[4*u,5*u])
   circle(A,4*u,'white');circle(B,4*u,green);circle(A,8*u,'#ffffffa8',true)
  }
 }
}
