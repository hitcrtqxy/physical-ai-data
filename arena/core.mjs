// Gym-PushT coordinates. Fitted response coefficients in ../push/responses.json.
export const limit=(x,a,b)=>Math.max(a,Math.min(b,x))
const {sin,cos,hypot,PI}=Math,tau=2*PI
export const wrap=a=>((a+PI)%tau+tau)%tau-PI
export const goal=[256,256,PI/4],outline=[[-60,0],[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]]
const rects=[[-60,0,60,30],[-15,30,15,120]]
export function xy([x,y,a],[u,v]){return [x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a)]}
export function rel([x,y,a],[u,v]){return [(u-x)*cos(a)+(v-y)*sin(a),(v-y)*cos(a)-(u-x)*sin(a)]}
const add=(p,d,k=1)=>[p[0]+d[0]*k,p[1]+d[1]*k],sub=(p,v)=>add(p,v,-1)
export const norm=(p,v)=>hypot(p[0]-v[0],p[1]-v[1])
const center=xy(goal,[0,45])
export function error(p){return [norm(xy(p,[0,45]),center),wrap(p[2]-goal[2])*180/PI]}
function clip(poly,i,k,side){
 if(poly.length<3)return []
 const out=[]
 let p=poly.at(-1),a=(p[i]-k)*side
 for(const q of poly){
  const b=(q[i]-k)*side
  if((a<0)!==(b<0)){
   const f=a/(a-b)
   out.push([p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1])])
  }
  if(b>=0)out.push(q)
  p=q;a=b
 }
 return out
}
// Intersect disjoint rectangle pairs in the target frame.
export function coverage(p){
 const w=[...rel(goal,p),p[2]-goal[2]]
 let a=0
 for(const [l,t,r,b] of rects){
  const ps=[[l,t],[r,t],[r,b],[l,b]].map(v=>xy(w,v))
  for(const [x,y,u,v] of rects){
   const poly=clip(clip(clip(clip(ps,0,x,1),1,y,1),0,u,-1),1,v,-1)
   let prev=poly.at(-1)
   for(const pt of poly){a+=prev[0]*pt[1]-prev[1]*pt[0];prev=pt}
  }
 }
 return limit(a/12600,0,1)
}
const P=[[-83,-23],[83,-23],[83,53],[38,53],[38,143],[-38,143],[-38,53],[-83,53]],S=[0,166,242,287,377,453,543,588,664]
function project(a){
 let best=Infinity,w,s
 for(let k=0;k<8;k++){
  const p=P[k],d=sub(P[(k+1)%8],p),l=S[k+1]-S[k]
  const u=limit(((a[0]-p[0])*d[0]+(a[1]-p[1])*d[1])/(l*l),0,1)
  const q=add(p,d,u),dd=norm(a,q)
  if(dd<best){w=q;s=S[k]+l*u;best=dd}
 }
 return {w,s}
}
function source(state){
 const p=state.slice(2),{w,s}=project(rel(p,state)),d=rel(p,center)
 return {p,w,s,d:[d[0],d[1]-45,52*wrap(goal[2]-p[2])]}
}
export function setup(model){
 const coeff=model.map(([x,y,u,v,du,dv,da],id)=>{
  const edge=[x,y],n=[u,v],r=[du,dv,da]
  return {id,edge,n,r,touch:add(edge,n,23),offset:project(edge).s,mag:hypot(...r)}
 })
 const options=state=>{
  const {w,s,d,p}=source(state)
  return coeff.map(c=>{
   const arc=(c.offset-s+996)%664-332, dot=c.r.reduce((a,v,i)=>a+v*d[i],0)
   return {...c,w,s,p,arc,length:limit(.97*dot/c.mag**2,.5,35),value:dot/c.mag/(1+Math.abs(arc)/1500)}
  })
 }
 const best=state=>options(state).reduce((a,b)=>b.value>a.value?b:a)
 return {coeff,options,best}
}
export function forecast(c,length){
 const [dx,dy,da]=c.r
 const theta=length*da/52,com=xy(c.p,[dx*length,45+dy*length])
 return [...xy([...com,c.p[2]+theta],[0,-45]),c.p[2]+theta]
}
// Inverse PD gains from ../push/refine.py. Approach via shorter arc of expanded T.
export function actions(state,c,length){
 const way=[c.w],queue=[]
 for(let j=0;j<16;j++){
  let k=c.arc>=0?j:7-j,m=(k+8)%8,h=S[m]+664*Math.floor(k/8)
  if(c.arc>=0?c.s+1e-6<h&&h<c.s+c.arc-1e-6:c.s+c.arc+1e-6<h&&h<c.s-1e-6)way.push(P[m])
 }
 way.push(c.edge,add(c.edge,c.n,8+length))
 let p=state.slice(0,2)
 for(const v of way){
  const target=xy(c.p,v),dist=norm(target,p)
  if(dist<.01)continue
  const m=Math.ceil(dist/60),d=sub(target,p).map(x=>x/m)
  for(let j=0;j<m;j++){
   for(const f of [2.4414163809968263,.7378549121924988])queue.push(add(p,d,f))
   p=add(p,d)
  }
 }
 queue.push(xy(c.p,way.at(-1)))
 return queue.map(x=>x.map(n=>limit(n,16,496)))
}
export const stopped=row=>row.i>=300||row.score>.95&&row.i>0
export function simulation(engine,policy,raw,moment=3000){
 function row(i,cmd,move,src,id,length){
  const x=i?engine.step(cmd):engine.state(),contact=i?engine.contact():null
  return {x,i,score:coverage(x.slice(2)),cmd,move,src,id,length,contact}
 }
 function init(){engine.resetRaw(raw,moment);return [row(0,null,0,'reset',-1,0)]}
 // Re-execute the full prefix so interventions preserve contact history and velocity.
 function rewind(prefix){
  engine.resetRaw(raw,moment)
  for(let j=1;j<prefix.length;j++)engine.step(prefix[j].cmd)
 }
 function run(prefix,override=null,single=false,hold=false){
  rewind(prefix)
  let path=prefix.slice(),last=path.at(-1),move=last.move
  if(!last.i||hold){
   let holdPos=last.x.slice(0,2).map(x=>limit(x,16,496))
   for(let n=0;n<3&&!stopped(last);n++){
    last=row(last.i+1,holdPos,move,'hold',-1,0);path.push(last)
   }
  }
  while(!stopped(last)){
   move++
   const c=override?policy.options(last.x)[override.id]:policy.best(last.x)
   const l=override?override.length:c.length
   const sequence=actions(last.x,c,l)
   for(let cmd of sequence){
    last=row(last.i+1,cmd,move,override?'human':'policy',c.id,l)
    path.push(last)
    if(stopped(last))break
   }
   if(single)break
   override=null
  }
  return path
 }
 return {init,run}
}
