// node sweep.mjs > sweep.csv
// node sweep.mjs --check > check.csv
// Design grid inspected during rule construction. Check grid uses new heights
// and spans, within the same simulator and chosen parameter ranges.
// Neither grid represents independent robot trials.
import {run,reactiveTrial} from './cloth.mjs'
const check=process.argv.includes("--check")
const heights=check?[.55,.68,.79]:[.52,.64,.72,.82]
const halfSpans=check?[.50,.56,.59]:[.46,.54,.58,.60]
const offsets=check?[-.20,0,.20]:[0,.20]
console.log('mass_kg,height_m,span_m,right_offset_m,control,trigger_ms,target_lowering_cm,caught,ground_hit,peak_ratio,clearance_m')
for(const mass of [.09,.18,.24]) for(const h of heights){
 for(const a of halfSpans) for(const off of offsets){
  const p={initial:[-a,h,a,h],mass,off}
  const tests={fixed:run(p,0,0),timed:run(p,260,18),observed:reactiveTrial(p)}
  for(const [name,t] of Object.entries(tests)){
   console.log([mass,h,a*2,off,name,t.delay.toFixed(3),t.distance.toFixed(4),+t.ok,+t.ground,t.peak.toFixed(6),t.clearance.toFixed(6)].join(','))
  }
 }
}
