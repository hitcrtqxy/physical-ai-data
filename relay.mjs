// One HO-Cap sequence | right-camera coordinates, metres. No fitted model.
export const add=(a,b)=>a.map((v,k)=>v+b[k]), sub=(a,b)=>a.map((v,k)=>v-b[k]), mul=(a,s)=>a.map(v=>v*s)
export const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0), unit=a=>mul(a,1/Math.hypot(...a))
export function cross([x,y,z],[a,b,c]){return [y*c-z*b,z*a-x*c,x*b-y*a]}
const axes=[[1,0,0],[0,1,0],[0,0,1]]
export function basis(q){
 const u=unit(q), a=u.slice(0,3)
 return axes.map(p=>add(p,mul(add(mul(cross(a,p),u[3]),cross(a,cross(a,p))),2)))
}
export const rotate=(B,p)=>[0,1,2].map(i=>B[0][i]*p[0]+B[1][i]*p[1]+B[2][i]*p[2])
function palm(h){
 const x=unit(sub(h[5],h[17])),z=unit(cross(x,sub(h[9],h[0])))
 return {c:mul([0,5,9,13,17].reduce((p,i)=>add(p,h[i]),[0,0,0]),.2),B:[x,cross(z,x),z]}
}
export const START=160
export function gap(h){return h?Math.hypot(...sub(h[4],h[8]))*1000:null}
// The driver ONLY sees the initial object pose and the recorded left-hand sequence.
export function drive(hands,initial,threshold=100){
 const a=palm(hands[0]), refB=basis(initial.objectQuat), b=sub(initial.object,a.c)
 let count=0, released=null, lock=null
 return hands.map((h,k)=>{
  const span=gap(h)
  if(!h){count=0;return null}
  const g=palm(h), change=p=>rotate(g.B,a.B.map(v=>dot(p,v)))
  const translate={pos:add(g.c,b),B:refB}, rigid={pos:add(g.c,change(b)),B:refB.map(change)}
  count=span>=threshold?count+1:0
  if(count===3&&!lock){lock=rigid;released=k+START}
  return {translate,rigid,open:lock||rigid,span,released}
 })
}
export function analyse(rows,threshold=100){
 const motion=drive(rows.slice(START).map(r=>r.left),rows[START],threshold)
 const res=motion.map((d,i)=>{
   const truth=rows[i+START].object
   const error=m=>Math.hypot(...sub(d[m].pos,truth))*1000
   return {...d,err:{translate:error('translate'),rigid:error('rigid'),open:error('open')}}
 })
 const means=Object.fromEntries(['translate','rigid','open'].map(m=>[m,res.slice(1).reduce((a,d)=>a+d.err[m],0)/(res.length-1)]))
 return {motion:res,means,released:res.at(-1).released}
}
export function flags(dist,mode='d',threshold=15){
 let l=0,r=0
 return dist.map(x=>{
   l=x.l&&x.l[mode]<=threshold?l+1:0;r=x.r&&x.r[mode]<=threshold?r+1:0
   return {l:l>=3,r:r>=3,both:l>=3&&r>=3}
 })
}
