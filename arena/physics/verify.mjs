import {createEngine} from './engine.mjs'
import {createInterface} from 'node:readline'
const eng=await createEngine()
const groups={}
for await(const line of createInterface({input:process.stdin})) {
  const {initial,start,seed,inertia,steps}=JSON.parse(line)
  const group=groups[inertia]??={runs:0,steps:0,initMax:0,err:[],maxAngle:0,ctDiff:0,peakImpulseError:0,peakPointError:0,pusherSteps:0,wallSteps:0,worst:null,worstError:-1}
  group.runs++
  const first=eng.resetRaw(initial,inertia)
  group.initMax=Math.max(group.initMax,...first.map((v,i)=>Math.abs(v-start[i])))
  let t=0
  for(const [u,next,n,m] of steps) {
    const x=eng.step(u),contact=eng.contact()
    t++;group.steps++
    const err=Math.max(Math.hypot(next[0]-x[0],next[1]-x[1]),Math.hypot(next[2]-x[2],next[3]-x[3]))
    const a=Math.abs(x[4]-next[4]),da=Math.min(a,2*Math.PI-a)
    if(!Number.isFinite(err+da))throw Error('non-finite')
    group.err.push(err)
    if(err>group.worstError){
      group.worstError=err;group.worst=[seed,t]
    }
    group.maxAngle=Math.max(group.maxAngle,da)
    if(n!==contact.count+contact.wall || contact.count!==m[0])group.ctDiff++
    if (contact.count)group.pusherSteps++
    if (contact.wall)group.wallSteps++
    const p=contact.point??[0,0]
    group.peakImpulseError=Math.max(group.peakImpulseError,Math.hypot(contact.impulse[0]-m[1],contact.impulse[1]-m[2]))
    group.peakPointError=Math.max(group.peakPointError,Math.hypot(p[0]-m[3],p[1]-m[4]))
  }
}
for(const g of Object.values(groups)) {
  g.err.sort((a,b)=>a-b)
  g.p99=g.err[Math.floor(.99*g.steps)]
  if(g.ctDiff || !(Math.max(g.worstError,g.maxAngle,g.initMax,g.peakImpulseError,g.peakPointError)<1e-6))process.exitCode=1
  delete g.err
}
console.log(JSON.stringify(groups,null,2))
