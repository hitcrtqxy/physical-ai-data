// A simple supervised time-to-success predictor. Only geometry and a
// first-order forward model are available when ranking a proposed push.
import {forecast,actions,rel,goal,error,xy} from './core.mjs'
function phi(state,c){
 const q=forecast(c,20)
 const [distance,degrees]=error(q),[old,theta]=error(c.p)
 const d=distance/100,a=Math.abs(degrees)/90,near=Math.hypot(d,a)
 const [x,y]=rel(q,xy(goal,[0,45])),u=Math.abs(x)/100,v=Math.abs(y-45)/100
 const cost=actions(state,c,20).length/20
 const r=degrees/90
 const z=(c.edge[0]-c.n[0]*8)/80,w=(c.edge[1]-45-c.n[1]*8)/80
 const progress=(old-distance)/20,rotation=(Math.abs(theta)-Math.abs(degrees))/20
 return [1,d,a,near,d*d,a*a,d*a,Math.sqrt(near),cost,Math.abs(c.arc)/300,progress,rotation,u,v,u*u,v*v,
         c.value/150,c.length/35,z*x/100,w*(y-45)/100,r*z,r*w,c.r[2]*r,
         Math.cos(r*Math.PI),Math.sin(r*Math.PI)*x/100,Math.min(1,near*3),Math.sqrt(d),Math.sqrt(a),Math.abs(c.r[2])]
}
// Normal equations with positive diagonal regularization, Cholesky solve.
function solve(A,b,lambda){
 const n=b.length
 for(let i=0;i<n;i++){
  for(let j=0;j<=i;j++){
   let x=A[i][j]+(i===j?lambda:0)
   for(let k=0;k<j;k++)x-=A[i][k]*A[j][k]
   A[i][j]=i===j?Math.sqrt(x):x/A[j][j]
  }
  for(let j=0;j<i;j++)b[i]-=A[i][j]*b[j]
  b[i]/=A[i][i]
 }
 for(let i=n-1;i>=0;i--){
  for(let j=i+1;j<n;j++)b[i]-=A[j][i]*b[j]
  b[i]/=A[i][i]
 }
 if(!b.every(Number.isFinite))throw Error('invalid fit')
 return b
}
export function fit(examples,policy,engine,starts,n=300){
 let A,b
 for(let i=0;i<n;i++){
  const state=engine.resetRaw(starts[i])
  const opts=policy.options(state)
  for(let j=0;j<36;j++){
   const features=phi(state,opts[j]),y=examples[i*36+j][6]
   if(!A){b=new Float64Array(features.length);A=features.map(()=>new Float64Array(features.length))}
   for(let k=0;k<features.length;k++){
    b[k]+=y*features[k]
    for(let m=0;m<=k;m++)A[k][m]+=features[k]*features[m]
   }
  }
 }
 const w=solve(A,b,1)
 return state=>policy.options(state).map(c=>phi(state,c).reduce((s,x,j)=>s+x*w[j],0))
}
export function argmin(x){return x.indexOf(Math.min(...x))}
// Use fitted time as a ranking feature for large corrections. Deployment
// lengths vary, so the fixed length training labels are an approximation.
export function ranking(policy,predict,x){
 const ref=policy.best(x),[d,t]=error(ref.p),dd=Math.hypot(d,t*52*Math.PI/180)
 const cost=predict(x),opts=policy.options(x)
 const ranks=opts.filter(c=>c.length>=14).sort((a,b)=>cost[a.id]-cost[b.id]+.25*(b.value-a.value))
 return dd<35||!ranks.length?[ref,...ranks.filter(c=>c.id!==ref.id)]:ranks
}
export function improved(policy,predict){
 return {...policy,best:x=>ranking(policy,predict,x)[0]}
}
// Four full simulations of possible first actions followed by the ordinary
// planner, then select on total length. Deliberately an ideal simulator.
export function planFour(sim,zero,policy,predict){
 // First roll out the unmodified policy as one of the four candidates.
 // Initial contacts can move the block during the three settling steps.
 // Rank alternatives using only the pose just before the first move.
 const base=sim.run(zero),k=base.findIndex(r=>r.move===1)
 if(k<1)throw Error('no first push on this start')
 const x=base[k-1].x,ref=policy.best(x)
 if(ref.id!==base[k].id||ref.length!==base[k].length)throw Error('first move mismatch')
 const picks=[ref,...ranking(policy,predict,x),...policy.options(x).sort((a,b)=>b.value-a.value)]
 const seen=new Set(),candidates=[]
 for(const c of picks){
  if(seen.has(c.id))continue
  seen.add(c.id)
  const path=c.id===ref.id?base:sim.run(zero,{id:c.id,length:c.length})
  candidates.push({id:c.id,length:c.length,steps:path.at(-1).i,ok:path.at(-1).score>.95,path})
  if(seen.size===4)break
 }
 return candidates.sort((a,b)=>Number(b.ok)-Number(a.ok)||a.steps-b.steps)
}
