// Browser and Node. Each instance owns its WASM memory and one independent world.
// The only shared state is the compiled module. See NOTICE.txt and README.md.
const wasmURL = new URL('./engine.wasm',import.meta.url)
const TAU = 2*Math.PI
let compiled
async function module() {
  if (wasmURL.protocol==='file:' && typeof process==='object' && process.versions?.node) {
    const {readFile}=await import('node:fs/promises')
    return WebAssembly.compile(await readFile(wasmURL))
  }
  const file=await fetch(wasmURL)
  if (!file.ok) throw Error('无法载入物理引擎 ('+file.status+')')
  return WebAssembly.compile(await file.arrayBuffer())
}
function vector(a,n) {
  if (!(a?.length>=n)) throw TypeError('Incomplete vector')
  for (let i=0;i<n;i++) if (!Number.isFinite(a[i]) || Math.abs(a[i])>1e6) throw RangeError('Invalid simulation value')
}
export async function createEngine() {
  compiled??=module().catch(err=>{ compiled=null; throw err })
  const api=(await WebAssembly.instantiate(await compiled,{})).exports
  api._initialize?.()
  let o
  const state=()=>{
    if (!o) throw Error('Reset the engine first')
    const a=o[4]%TAU
    return [o[0],o[1],o[2],o[3],a<0?a+TAU:a]
  }
  function start(x,raw,config) {
    vector(x,5)
    const inertia=typeof config==='number'?config:(config?.inertia??3000)
    if (!Number.isFinite(inertia) || inertia<=0 || inertia>1e9) throw RangeError('Invalid inertia')
    const p=api.restart(x[0],x[1],x[2],x[3],x[4],raw,inertia)
    o=new Float64Array(api.memory.buffer,p,16)
    return state()
  }
  return {
    reset:(x,config)=>start(x,0,config),
    resetRaw:(x,config)=>start(x,1,config),
    state,
    step(a) {
      if (!o) throw Error('Reset the engine first')
      vector(a,2)
      const p=api.advance(a[0],a[1])
      if (!o.length) o=new Float64Array(api.memory.buffer,p,16)
      return state()
    },
    contact:()=>({count:o[5],wall:o[6],point:o[5]?[o[7],o[8]]:null,impulse:[o[9],o[10]]}),
    velocities:()=>Array.from(o.slice(11))
  }
}
