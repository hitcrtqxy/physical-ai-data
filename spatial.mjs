// Canvas projection of original 3-D points. The display camera rotates, data stays in its native frame.
import {clamp} from './core.mjs'
const sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,k)=>a.map(x=>x*k)
const cross=([a,b,c],[u,v,w])=>[b*w-c*v,c*u-a*w,a*v-b*u]
function quat(p,q){const t=mul(cross(q,p),2);return add(add(p,mul(t,q[3])),cross(q,t))}
function orientation(v){const a=Math.hypot(...v);return [...mul(v,Math.sin(a/2)/(a||1)),Math.cos(a/2)]}
const teal='#5ce8cd',lilac='#a4b4ff'
const bones=[...[0,4,8,12,16].flatMap(i=>[[0,i+1],[i+1,i+2],[i+2,i+3],[i+3,i+4]]),[5,9],[9,13],[13,17]]
function bounds(pts){
 const limits=[0,1,2].map(i=>{const v=pts.map(p=>p[i]);return [Math.min(...v),Math.max(...v)]})
 return [limits.map(([l,h])=>(l+h)/2),Math.hypot(...limits.map(([l,h])=>h-l))]
}
export function scene(canvas,d,mesh,paint){
 const ctx=canvas.getContext('2d'),w=canvas.width=836,h=canvas.height=680
 let yaw=d.id==='hand'?-.85:.22,pitch=-.35,zoom=1,drag=null
 const umi=d.id==='umi',paths=umi?['pos','pos1'].map(k=>d.rows.map(x=>x[k])):[]
 const fixed=umi?bounds(paths.flat()):null
 canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,yaw,pitch];canvas.setPointerCapture(e.pointerId)}
 canvas.onpointerup=canvas.onpointercancel=()=>drag=null
 canvas.onpointermove=e=>{if(!drag)return;yaw=drag[2]+(e.clientX-drag[0])*.012;pitch=clamp(drag[3]-(e.clientY-drag[1])*.012,-1.55,1.55);paint()}
 canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);paint()}
 return r=>{
  ctx.fillStyle='#0a151e';ctx.fillRect(0,0,w,h)
  const pts=d.id==='hand'?[...(r.left||[]),...(r.right||[]),r.object]:r.points
  if(!umi&&!pts?.length){ctx.fillStyle='#ffeead';ctx.font='34px sans-serif';ctx.fillText('跟踪缺失',300,330);return}
  const [ctr,diag]=fixed||bounds(pts),scale=zoom*h/Math.max(diag,.08)
  const [a,b,c,s]=[Math.cos(yaw),Math.sin(yaw),Math.cos(pitch),Math.sin(pitch)]
  function project(p){
   const [x,y,z]=mul(sub(p,ctr),scale),u=-b*x+a*z
   return [w/2+a*x+b*z,h/2+c*y-s*u,s*y+c*u]
  }
  const q=[]
  function line(A,B,color,width){
   q.push([(A[2]+B[2])/2,()=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1]);ctx.stroke()}])
  }
  function ball([x,y,z],color,size){
   q.push([z-2,()=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffffffac';ctx.beginPath();ctx.arc(x-size*.18,y-size*.28,size*.38,0,Math.PI*2);ctx.fill()}])
  }
  if(umi){
   paths.forEach((path,j)=>{
    const col=j?teal:lilac
    const here=project(j?r.pos1:r.pos),rot=orientation(j?r.rot1:r.rot)
    for(let i=2;i<path.length;i+=2)line(project(path[i-2]),project(path[i]),d.rows[i].t<=r.t?col:col+'45',3)
    for(let i=0;i<3;i++){const dp=[0,0,0];dp[i]=.065;line(here,project(add(j?r.pos1:r.pos,quat(dp,rot))),['#ff9f80','#e5f2ae','#8ebeff'][i],6)}
    ball(here,col,12)
   })
  }else{
   if(r.object&&mesh){
    const xyz=mesh.vertices.map(p=>project(add(quat(p,r.objectQuat),r.object)))
    for(const face of mesh.faces){
     const [A,B,C]=face.map(i=>xyz[i])
     const n=cross(sub(B,A),sub(C,A)),l=.48+.52*Math.abs((n[0]*.27+n[1]*.64+n[2]*.72)/(Math.hypot(...n)||1))
     const fill='rgb('+[245,189,108].map(x=>Math.round(x*l)).join(',')+')'
     q.push([(A[2]+B[2]+C[2])/3,()=>{ctx.beginPath();ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1]);ctx.lineTo(C[0],C[1]);ctx.closePath();ctx.lineWidth=1;ctx.fillStyle=ctx.strokeStyle=fill;ctx.fill();ctx.stroke()}])
    }
   }
   for(const [joints,col] of [[r.left,teal],[r.right,lilac],[r.points,lilac]])if(joints){
    const j=joints.map(project)
    for(const [a,b] of d.edges||bones)line(j[a],j[b],col,9)
    j.forEach(pt=>ball(pt,col,12))
   }
  }
  q.sort((a,b)=>b[0]-a[0]);for(const item of q)item[1]()
 }
}
