import {createEngine} from './physics/engine.mjs'
import {simulation,setup} from './core.mjs'
import {fit,improved,planFour} from './learn.mjs'
const get=async s=>{let r=await fetch(s);if(!r.ok)throw Error(s);return s.endsWith('.csv')?(await r.text()).trim().split('\n').slice(1).map(v=>v.split(',').map(Number)):r.json()}
try{
 const [e,model,starts,held,data]=await Promise.all([createEngine(),...['../push/responses.json','physics/starts.json','holdout.json','first.csv'].map(get)])
 if(starts.length!==300||held.length!==300||data.length!==10800)throw Error('incomplete')
 const p=setup(model),dec=fit(data,p,e,starts),fast=improved(p,dec)
 let results=[],sums=[0,0,0],ok=[0,0,0]
 for(let [i,x] of held.entries()){
  const s=simulation(e,p,x),a=simulation(e,fast,x),z=s.init()
  const local=s.run(z).at(-1),rank=a.run(z).at(-1)
  const four=planFour(s,z,p,dec)
  const row=[10000+i,+(local.score>.95),local.i,+(rank.score>.95),rank.i,+four[0].ok,four[0].steps,four.reduce((a,b)=>a+b.steps,0)]
  results.push(row)
  for(let j=0;j<3;j++){ok[j]+=row[2*j+1];sums[j]+=row[2*j+2]}
  if(i%5===0)postMessage({n:i+1,sums,ok})
 }
 const ref=await get('holdout.csv')
 const match=results.filter((r,i)=>r.join()===ref[i]?.join()).length
 postMessage({n:results.length,sums,ok,match})
}catch(e){postMessage({fail:true})}
