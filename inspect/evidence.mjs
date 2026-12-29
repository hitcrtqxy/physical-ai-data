// All computation is local. Coordinate units are metres, image units are
// original 640 × 480 pixels. Raw Euclidean displacements are reported in mm.
export const identity={
 id:'HO-Cap/subject_8/20231024_180111', start:0,end:359,fps:30,
 cameras:{right:'main',center:'center',left:'left',extra:'extra'},
 hashes:{
  'hand-motion.json':'105571259a360130527a2b6d2a306d09de7e03b5121232f99c3b0d48571cfadc',
  'data/hand/sample.json':'ce489669d54d68ed59df04acd66842b187152407b749ae7b37cc39da0e268c58',
  'data/hand/main.mp4':'14add433cb60deccd63c8f6864109ad6dc8a8fa8bd3fa8194d491552a253e10e',
  'data/hand/center.mp4':'535daade1b1197e11bf85918214412e844fe518206785f770e74b13e4714c720',
  'data/hand/left.mp4':'0d79394fdef91452129366c0cdce2f2e1029c8b625c3833c08cc06e4b8b571f9',
  'data/hand/extra.mp4':'c0257403dfc3689b697a563bd14fc11bda1eea7199a1918897acba70bc92bfbc'
 },
 note:'HAND offline predictions on a seen train clip. No ground truth or contact labels.',
 license:'HO-Cap by Jikai Wang et al. CC BY 4.0 https://irvlutd.github.io/HOCap/ . Hand estimates by HAND. Derived displacements and additional manual point readings.',
}
export const cameras=Object.keys(identity.cameras)
export const cameraNames={right:'俯拍',center:'侧拍',left:'左机',extra:'附加'}
export const sides=['left','right']
export const digits=sides.flatMap((side,i)=>['拇指','食指','中指','无名指','小指'].map((name,j)=>({
 name:(i?'右':'左')+name,side,joint:(j+1)*4
})))
export const thresholds=[5,10,15,20,25,30,35,40,45,50]
export const decisions={keep:'可保留',check:'需返查',unsure:'无法判断'}
export const stamp=n=>'F'+String(n).padStart(3,'0')
export const sub=(a,b)=>a.map((x,i)=>x-b[i])
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const norm=a=>Math.hypot(...a)
const dist=(a,b)=>norm(sub(a,b))*1000
const axes=[0,1,2]
const palm=hand=>axes.map(i=>[0,5,9,13,17].reduce((s,j)=>s+hand[j][i],0)/5)
export function assert(x){if(!x)throw Error('Invalid HO-Cap review data')}
const validPoint=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite)
export async function get(name){
 const r=await fetch('../'+name)
 if(!r.ok)throw Error(name)
 const data=await r.arrayBuffer()
 if(globalThis.crypto?.subtle){
  const hash=await crypto.subtle.digest('SHA-256',data)
  const value=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
  assert(value===identity.hashes[name])
 }
 return JSON.parse(new TextDecoder().decode(data))
}
export function measure({rows,split,fps}){
 assert(split==='train'&&fps===30&&rows.length===360)
 return rows.map((frame,i)=>{
  assert(frame.src===i&&sides.every(s=>frame[s].length===21&&frame[s].every(p=>validPoint(p,3))))
  const points=digits.map(({side,joint})=>frame[side][joint])
  if(!i)return {points}
  const metrics=digits.map(({side,joint})=>{
   const a=rows[i-1][side],b=frame[side],pa=palm(a),pb=palm(b)
   return {raw:dist(a[joint],b[joint]),palm:dist(pa,pb),rel:dist(sub(a[joint],pa),sub(b[joint],pb))}
  })
  const peak=field=>metrics.reduce((best,r,j)=>r[field]>metrics[best][field]?j:best,0)
  return {points,metrics,raw:peak('raw'),rel:peak('rel')}
 })
}
export function camera({K,fromRight:E}){
 const transpose=a=>axes.map(i=>axes.reduce((s,j)=>s+E[j][i]*a[j],0))
 const origin=transpose(axes.map(i=>-E[i][3]))
 function ray([u,v]){
  const d=transpose([(u-K[0][2])/K[0][0],(v-K[1][2])/K[1][1],1])
  return d.map(x=>x/norm(d))
 }
 function project(p){
  const [x,y,z]=axes.map(i=>dot(E[i],[...p,1]))
  return z>0?[K[0][0]*x/z+K[0][2],K[1][1]*y/z+K[1][2]]:null
 }
 return {origin,ray,project}
}
function solve(A,b){
 const M=A.map((row,i)=>[...row,b[i]])
 for(const i of axes){
  let pivot=i
  for(let j=i+1;j<3;j++)if(Math.abs(M[j][i])>Math.abs(M[pivot][i]))pivot=j
  if(Math.abs(M[pivot][i])<1e-7)return null
  ;[M[i],M[pivot]]=[M[pivot],M[i]]
  const factor=M[i][i]
  M[i]=M[i].map(v=>v/factor)
  for(const k of axes)if(k!==i)M[k]=M[k].map((v,j)=>v-M[k][i]*M[i][j])
 }
 return M.map(row=>row[3])
}
// Least-squares closest point to all marked rays. Reprojection residual
// and discrepancy from the prediction are separate descriptive quantities.
export function triangulate(marks,geometry,tip){
 const names=Object.keys(marks)
 if(names.length<2)return null
 const rays=names.map(id=>geometry[id].ray(marks[id]))
 if(!rays.some(u=>rays.some(v=>Math.abs(dot(u,v))<.9962)))return null
 const A=axes.map(()=>[0,0,0]),b=[0,0,0]
 names.forEach((id,k)=>{
  const origin=geometry[id].origin,v=rays[k]
  for(const i of axes)for(const j of axes){
   const val=Number(i===j)-v[i]*v[j]
   A[i][j]+=val;b[i]+=val*origin[j]
  }
 })
 const point=solve(A,b)
 if(!point||!cameras.every(id=>geometry[id].project(point)))return null
 const errors=Object.fromEntries(names.map(id=>[id,norm(sub(geometry[id].project(point),marks[id]))]))
 return {right_m:point,delta_mm:dist(tip,point),residual_px:errors,max_px:Math.max(...Object.values(errors))}
}
export const format='physical-ai-inspect/1'
const inRange=(j,n)=>Number.isInteger(j)&&j>=0&&j<n
export function validateSettings(v){
 assert(inRange(v.frame,360)&&inRange(v.finger,10)&&cameras.includes(v.view)&&
  ['raw','rel'].includes(v.rule)&&thresholds.includes(v.limits.raw)&&thresholds.includes(v.limits.rel))
 return {frame:v.frame,finger:v.finger,view:v.view,rule:v.rule,limits:{raw:v.limits.raw,rel:v.limits.rel}}
}
export function validate(json){
 assert(json.format===format&&json.source.id===identity.id&&
  Object.keys(identity.hashes).every(k=>json.source.hashes[k]===identity.hashes[k]))
 const settings=validateSettings(json.settings)
 const records={}
 for(const [k,row] of Object.entries(json.records)){
  assert(inRange(+k,360)&&String(+k)===k&&(!row.decision?row.decision===null:Object.hasOwn(decisions,row.decision)))
  assert(typeof row.note==='string'&&row.note.length<=400&&typeof row.changed==='string'&&Number.isFinite(Date.parse(row.changed)))
  const manual={}
  for(const [j,points] of Object.entries(row.manual)){
   assert(inRange(+j,10)&&String(+j)===j)
   manual[j]={}
   for(const [id,p] of Object.entries(points)){
    assert(cameras.includes(id)&&validPoint(p,2)&&p[0]>=0&&p[0]<640&&p[1]>=0&&p[1]<480)
    manual[j][id]=p
   }
  }
  const atVerdict=row.atVerdict?validateSettings(row.atVerdict):null
  assert(!!row.decision===!!atVerdict&&(!atVerdict||atVerdict.frame===+k))
  records[k]={decision:row.decision,atVerdict,note:row.note,changed:row.changed,manual}
 }
 return {records,settings}
}
