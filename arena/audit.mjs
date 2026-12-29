// Node 22+ at site root: node arena/audit.mjs > first.csv
// Same 300 starts as the base study. First push forced, then the same learned planner.
import {readFileSync} from 'node:fs'
import {createEngine} from './physics/engine.mjs'
import {simulation,setup} from './core.mjs'
const read=rel=>readFileSync(new URL(rel,import.meta.url))
const starts=JSON.parse(read('physics/starts.json'))
const policy=setup(JSON.parse(read('../push/responses.json'))),engine=await createEngine()
const ref=read('../push/local-0.bin')
let count=0,matching=0,steps=0,max=0,done=0
console.log('seed,point,after_first,first_steps,end,success,steps')
for(const [i,s] of starts.entries()){
 const sim=simulation(engine,policy,s),zero=sim.init(),base=sim.run(zero)
 const t=1204+ref.readUInt32LE(i*4),n=(ref.readUInt32LE((i+1)*4)+1204-t)/12
 if(n===base.length)matching++
 for(let j=0;j<Math.min(n,base.length);j++){
  const vals=[...base[j].x,base[j].score]
  for(let k=0;k<vals.length;k++){
   const v=k<4?ref.readInt16LE(t+j*12+2*k)/32:ref.readUInt16LE(t+j*12+2*k)/(k===4?10000:60000)
   max=Math.max(max,Math.abs(v-vals[k])*[32,32,32,32,10000,60000][k])
  }
 }
 count+=base.at(-1).score>.95
 steps+=base.at(-1).i
 for(let id=0;id<36;id++){
  const tr=sim.run(zero,{id,length:20})
  const first=tr.findLast(x=>x.move===1),last=tr.at(-1)
  if(!first)throw Error('initial goal')
  console.log([i+5000,id+1,first.score.toFixed(10),first.i,last.score.toFixed(10),+(last.score>.95),last.i].join(','))
  done++
 }
}
console.error({count,matching,steps,maxErrorInQuantizationUnits:max,done})
