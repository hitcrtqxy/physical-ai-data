// A stylized 3-D illustration, reconstructed from 21 joint centres per hand and a posed object mesh.
const {sin,cos,hypot,PI}=Math, sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(p,t)=>p.map(x=>x*t)
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a],unit=p=>mul(p,1/(hypot(...p)||1)),mix=(p,q,t)=>add(mul(p,1-t),mul(q,t))
function rot(p,q){const t=mul(cross(q,p),2);return add(add(p,mul(t,q[3])),cross(q,t))}
export function portrait(r,m){
 const points=[],wires=[],cloud=[],nodes=[],bones=[]
 let seed=74511
 function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
 function tube(a,b,ra,rb,k,d=1,hand=false){
  const along=unit(sub(b,a)),u=hand||unit(cross(along,[0,0,1])),v=unit(cross(along,u)),n=Math.ceil(hypot(...sub(b,a))/.0015)
  for(let i=0;i<=n;i++){
   const f=i/n,r=(ra+(rb-ra)*f)*(1-.055*sin(f*PI)),p=mix(a,b,f)
   const N=Math.round(2*PI*r/.0018)
   for(let j=0;j<N;j++){
    let t=2*PI*(j+.3*(i%2))/N
    const normal=add(mul(u,cos(t)),mul(v,sin(t)*d)),q=add(p,mul(normal,r))
    points.push([q,k,unit(normal),.45+.55*rand()])
   }
  }
 }
 for(let k of [0,1]){
  let h=(k?r.right:r.left).map(p=>sub(p,r.object))
  for(let i=0;i<5;i++){
   let a=1+i*4,rad=i===0?[.014,.012,.010,.008]:[.0095,.0086,.0074,.0058]
   for(let j=0;j<3;j++)tube(h[a+j],h[a+j+1],rad[j],rad[j+1],k)
   for(let j=0;j<4;j++)bones.push([h[j?a+j-1:0],h[a+j],k])
   nodes.push(...h.slice(a,a+4).map((x,j)=>[x,k,j===3]))
  }
  const end=mix(h[5],h[17],.5),axis=unit(sub(end,h[0])),side=unit(sub(h[5],h[17])),vertical=unit(cross(axis,side))
  const root=add(h[0],mul(axis,-.085))
  tube(root,h[0],.037,.028,k,.72,side)
  const base=[5,9,13,17].map(i=>h[i])
  for(let i=0;i<=60;i++){
   let f=i/60
   for(let j=0;j<112;j++){
    let t=2*PI*j/112,z=(1-cos(t))*1.5,ix=Math.min(2,Math.floor(z)),tip=mix(base[ix],base[ix+1],z-ix)
    let p=mix(add(h[0],mul(side,.028*cos(t))),add(tip,mul(side,.0075*cos(t))),f)
    let n=add(mul(vertical,sin(t)),mul(side,cos(t)*.5))
    points.push([add(p,mul(vertical,(.02-.008*f+.002*sin(f*PI))*sin(t))),k,unit(n),.48+.52*rand()])
   }
  }
  nodes.push([h[0],k,false])
 }
 let vs=m.vertices.map(p=>rot(p,r.objectQuat))
 for(let f of m.faces){
  const [a,b,c]=f.map(i=>vs[i]),v=cross(sub(a,b),sub(c,b)),n=unit(v)
  wires.push([a,b,c])
  for(let i=0;i<hypot(...v)*105000;i++){
   const x=Math.sqrt(rand()),y=rand()
   points.push([mix(a,mix(b,c,y),x),2,n,.62+.38*rand()])
  }
 }
 for(let i=0;i<900;i++){
  let [p,k]=points[Math.floor(rand()*points.length)],radius=.075*rand()**1.8
  cloud.push([p.map(x=>x+radius*(rand()*2-1)),k,rand()])
 }
 return function(ctx,w,h,yaw=-.65,tilt=.4,roll=0,zoom=1){
  ctx.clearRect(0,0,w,h)
  let S=Math.min(w/510,h/358)*zoom,[a,b,c,d,e,f]=[cos(yaw),sin(yaw),cos(tilt),sin(tilt),cos(roll),sin(roll)]
  function project([x,y,z]){
   const u=x*a+z*b,v=y*c-(z*a-x*b)*d,r=(z*a-x*b)*c+y*d,k=S*1040/(1+r*.85)
   return [(u*e-v*f)*k+w*.52,(u*f+v*e)*k+h*.5,r]
  }
  let colors=['#7dceff','#48f7d6','#ffc58a'],rgb=['121,194,255','67,236,211','255,174,90']
  for(let[p,k,alpha]of cloud){
   let [x,y]=project(p)
   ctx.globalAlpha=alpha*.65;ctx.fillStyle=colors[k];ctx.fillRect(x,y,S*.94,S*.94)
  }
  for(let k of [2,0,1]){
   let p=project(k===2?[0,0,0]:nodes[k*21][0]),size=147*S
   const g=ctx.createRadialGradient(...p.slice(0,2),0,...p.slice(0,2),size)
   g.addColorStop(0,'rgba('+rgb[k]+',.17)');g.addColorStop(1,'rgba('+rgb[k]+',0)')
   ctx.globalAlpha=1;ctx.fillStyle=g;ctx.fillRect(p[0]-size,p[1]-size,size*2,size*2)
  }
  ctx.globalAlpha=.37;ctx.lineWidth=.46*S;ctx.strokeStyle=colors[2];ctx.beginPath()
  for(let triangle of wires){const [p,q,r]=triangle.map(project);ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.lineTo(r[0],r[1])}
  ctx.stroke()
  for(let [p,k,n,v] of points){
   const [x,y,z]=project(p),depth=(n[2]*a-n[0]*b)*c+n[1]*d,edge=(1-Math.abs(depth))**3
   const radius=(.72+.63*edge+.19*v)*S
   ctx.fillStyle=edge>.6||v>.96?'#f6ffff':colors[k]
   ctx.globalAlpha=Math.min(1,v*(.41+edge*.85+Math.max(0,-n[1])*.45)*(1-z*1.65))
   ctx.fillRect(x,y,radius,radius)
  }
  for(let [p,q,k] of bones){
   const [x,y]=project(p),[u,v]=project(q)
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v)
   ctx.lineWidth=S*1.6;ctx.globalAlpha=.82;ctx.strokeStyle='#e4fff7';ctx.stroke()
  }
  for(let [p,k,tip] of nodes){
   let [x,y]=project(p)
   for(let [r,col,alpha] of [[tip?6:4,colors[k],.3],[tip?2.65:2,'#ffffff',1]]){
    ctx.beginPath();ctx.arc(x,y,r*S,0,PI*2);ctx.globalAlpha=alpha;ctx.fillStyle=col;ctx.fill()
   }
  }
  ctx.globalAlpha=1
 }
}
