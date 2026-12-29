// node arena/eval.mjs > holdout.csv. Keep all 300 new starts, 300 step limit.
// Test selection uses neither future states nor coverage except planFour,
// which uses four complete simulator rollouts at test time.
import {readFileSync} from 'node:fs'
import {createEngine} from './physics/engine.mjs'
import {simulation,setup} from './core.mjs'
import {fit,improved,planFour} from './learn.mjs'
const read=rel=>readFileSync(new URL(rel,import.meta.url),'utf8')
const starts=JSON.parse(read('physics/starts.json')),held=JSON.parse(read('holdout.json'))
const p=setup(JSON.parse(read('../push/responses.json'))),e=await createEngine()
const data=read('first.csv').trim().split('\n').slice(1).map(x=>x.split(',').map(Number))
const dec=fit(data,p,e,starts),fast=improved(p,dec)
console.log('seed,local_ok,local_steps,rank_ok,rank_steps,lookahead_ok,lookahead_steps,lookahead_simulated_steps')
for(let [i,x] of held.entries()){
 const s=simulation(e,p,x),a=simulation(e,fast,x),z=s.init()
 const local=s.run(z).at(-1),rank=a.run(z).at(-1)
 const four=planFour(s,z,p,dec)
 console.log([10000+i,+(local.score>.95),local.i,+(rank.score>.95),rank.i,+four[0].ok,four[0].steps,four.reduce((a,b)=>a+b.steps,0)].join(','))
}
