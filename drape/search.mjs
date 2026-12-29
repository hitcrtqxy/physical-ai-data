import {run,distances,times} from './cloth.mjs'
self.onmessage=({data})=>{
 self.postMessage({baseline:run(data,0,0)})
 for(let y of distances)for(let t of times)self.postMessage({trial:run(data,t,y)})
 self.postMessage({done:true})
}
