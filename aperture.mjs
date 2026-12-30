// HO-Cap subject_8/20231024_180111. The bottle is a reference mesh and
// pose, the 10 fingertips are predictions on a seen training sequence.
import {loadRecord,folder} from './records/io.mjs'
import {camera,cameras,digits,sub} from './inspect/evidence.mjs'

const margin=.010 // metres along the ray, not a distance to the bottle
const valid=(v,n=3)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite)

// Invert the bottle pose (xyzw) once per frame. Both endpoints of every
// sightline are transformed out of Right optical space into bottle space.
function toBottle({object,objectQuat:q}){
 if(!valid(object)||!valid(q,4))return null
 const norm=Math.hypot(...q)
 if(norm<1e-9)return null
 const [x,y,z,w]=q.map(a=>a/norm)
 return point=>{
  const [a,b,c]=sub(point,object)
  const i=2*(y*c-z*b),j=2*(z*a-x*c),k=2*(x*b-y*a)
  return [a-w*i+y*k-z*j,b-w*j+z*i-x*k,c-w*k+x*j-y*i]
 }
}

function bottleTest({vertices,faces}){
 if(!vertices?.length||!faces?.length||!vertices.every(p=>valid(p)))throw Error('Invalid bottle mesh')
 // Precompute triangle origins and edges. No per-triangle allocations
 // during playback, and an early exit on the first qualifying hit.
 const tris=new Float64Array(9*faces.length)
 faces.forEach(([a,b,c],i)=>{
  const p=vertices[a]
  tris.set([...p,...sub(vertices[b],p),...sub(vertices[c],p)],9*i)
 })
 return ([x,y,z],tip)=>{
  const [dx,dy,dz]=sub(tip,[x,y,z])
  const length=Math.hypot(dx,dy,dz)
  if(!(length>0))return -1
  const end=1-margin/length
  // Two-sided Möller–Trumbore with a non-unit direction: t=0 is the
  // optical centre, t=1 the tip. Ignore the last 10 mm near the tip.
  for(let i=0;i<tris.length;i+=9){
   const ax=tris[i+3],ay=tris[i+4],az=tris[i+5]
   const bx=tris[i+6],by=tris[i+7],bz=tris[i+8]
   const px=dy*bz-dz*by,py=dz*bx-dx*bz,pz=dx*by-dy*bx
   const det=ax*px+ay*py+az*pz
   if(Math.abs(det)<1e-14)continue
   const sx=x-tris[i],sy=y-tris[i+1],sz=z-tris[i+2]
   const u=(sx*px+sy*py+sz*pz)/det
   if(u<0||u>1)continue
   const qx=sy*az-sz*ay,qy=sz*ax-sx*az,qz=sx*ay-sy*ax
   const v=(dx*qx+dy*qy+dz*qz)/det
   if(v<0||u+v>1)continue
   const t=(bx*qx+by*qy+bz*qz)/det
   if(t>0&&t<=end)return 1
  }
  return 0
 }
}

// test(n), zero-based: right, center, left, extra. Each array runs from
// thumb to little finger on the left hand, then likewise on the right.
// -1 = outside frame / invalid; 1 = bottle intervenes; 0 = no such hit.
// No hand self-occlusion, other objects, contact, or visibility labels.
export async function prepare(){
 const [record,mesh]=await Promise.all([
  loadRecord('hand'),
  fetch(new URL('bottle.json',folder('hand'))).then(r=>{
   if(!r.ok)throw Error('Could not load bottle mesh')
   return r.json()
  })
 ])
 const blocked=bottleTest(mesh)
 const views=cameras.map(id=>[id,camera(record.geometry.views[id])])
 const cache=new Map()
 return function test(n){
  if(cache.has(n))return cache.get(n)
  const row=Number.isInteger(n)?record.rows[n]:null
  const local=row&&toBottle(row)
  const tips=digits.map(({side,joint})=>row?.[side]?.[joint])
  const points=tips.map(p=>local&&valid(p)?local(p):null)
  const out={}
  for(const [id,cam] of views){
   const eye=local&&local(cam.origin)
   out[id]=Object.freeze(points.map((tip,i)=>{
    if(!tip)return -1
    const p=cam.project(tips[i])
    return p&&p[0]>=0&&p[0]<640&&p[1]>=0&&p[1]<480?blocked(eye,tip):-1
   }))
  }
  if(local)cache.set(n,out)
  return Object.freeze(out)
 }
}
