// In arena/: node ablation.mjs > ablation.csv
// Use the exact same controller and starts. Replace only the ridge predictions
// with a constant so ranking() retains its thresholds, filters and tie-breaks.
import {readFileSync} from 'node:fs'
import {createEngine} from './physics/engine.mjs'
import {simulation,setup} from './core.mjs'
import {fit,improved} from './learn.mjs'

const read=rel=>readFileSync(new URL(rel,import.meta.url),'utf8')
const json=rel=>JSON.parse(read(rel))
const train=json('physics/starts.json')
const rows=read('first.csv').trim().split('\n').slice(1).map(x=>x.split(',').map(Number))
const p=setup(json('../push/responses.json')), e=await createEngine()
const constant=new Float64Array(p.coeff.length)
const policies=[p,improved(p,()=>constant),improved(p,fit(rows,p,e,train))]
const seen=new Set(train.map(x=>JSON.stringify(x)))

function firstChange(a,b){
 // First control step of a different push, or 0 for identical actions.
 const k=a.findIndex((row,i)=>row.id!==b[i]?.id||row.length!==b[i]?.length)
 if(k===-1 && a.length!==b.length)throw Error('unexpected early stop')
 return k<0?0:k
}

console.log('seed,local_ok,local_steps,rule_ok,rule_steps,rank_ok,rank_steps,rule_vs_local_change,rank_vs_rule_change')
for(const [first,file] of [[10000,'holdout.json'],[20000,'replication.json']]){
 const starts=json(file)
 if(starts.length!==300)throw Error('invalid set size')
 for(const [j,s] of starts.entries()){
  const key=JSON.stringify(s)
  if(seen.has(key))throw Error('duplicate start')
  seen.add(key)
  const paths=policies.map(policy=>{
   const sim=simulation(e,policy,s)
   return sim.run(sim.init())
  })
  const results=paths.flatMap(path=>[+(path.at(-1).score>.95),path.at(-1).i])
  console.log([first+j,...results,firstChange(paths[0],paths[1]),firstChange(paths[1],paths[2])].join(','))
 }
}
