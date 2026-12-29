// Univariate output slice of the same multi-output ridge regression as reproduce.py.
const $=s=>document.querySelector(s)
const data=await (await fetch('demo.json')).json()
let order
function reset(){order=Array.from({length:40},(_,i)=>i)}
reset()
function solve(A,B){
 const n=A.length,f=A.map((r,i)=>[...r,...B[i]])
 for(let i=0;i<n;i++){
  let k=i
  for(let j=i+1;j<n;j++)if(Math.abs(f[j][i])>Math.abs(f[k][i]))k=j
  ;[f[i],f[k]]=[f[k],f[i]]
  const norm=f[i][i]
  f[i]=f[i].map(v=>v/norm)
  for(let j=0;j<n;j++)if(j!==i){
   const a=f[j][i];f[j]=f[j].map((v,k)=>v-a*f[i][k])
  }
 }
 return f.map(r=>r.slice(n))
}
const transpose=M=>M[0].map((_,i)=>M.map(r=>r[i]))
function mul(A,B){
 const T=transpose(B)
 return A.map(r=>T.map(c=>c.reduce((s,x,k)=>s+x*r[k],0)))
}
const mint='#7cead1',amber='#f8be78',toDeg=x=>x*180/Math.PI
function fit(){
 const d=data[$('#fitTask').value],N=+$('#count').value,p=+$('#degree').value,id=+$('#holdout').value
 const train=order.slice(0,N)
 $('#shuffle').disabled=N===40
 const f=d.points.map(([u,v])=>{
  let a=[]
  for(let i=0;i<=p;i++)for(let j=0;j<=i;j++)a.push(((u-320)/50)**j*((v-240)/50)**(i-j))
  return a
 })
 const X=train.map(j=>f[j]),Y=train.map(j=>d.angles[j]),T=transpose(X),A=mul(T,X)
 for(let i=0;i<A.length;i++)A[i][i]+=.00001
 const W=solve(A,mul(T,Y)),pred=mul(f.slice(40),W),errors=pred.map((row,j)=>row.reduce((s,x,k)=>s+Math.abs(toDeg(x-d.angles[40+j][k]))/80,0))
 $('#mae').textContent=(errors.reduce((s,x)=>s+x,0)/10).toFixed(3)+'°'
 $('#worst').textContent='所选示范　'+errors[id-40].toFixed(3)+'°'
 const txt=(x,y,t)=>'<text x="'+x+'" y="'+y+'">'+t+'</text>'
 const line=(x,y,u,v)=>'<path d="M'+x+' '+y+' L'+u+' '+v+'" stroke="#365156"/>'
 const point=(x,y,r,color,extra='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'" '+extra+'/>'
 let pix=line(28,11,28,150)+line(28,150,239,150)+txt(22,169,'310')+txt(214,169,'410')+txt(0,18,'230')+txt(0,152,'330')
 d.points.forEach(([u,v],j)=>{
  const x=28+(u-310)*2.1,y=11+(v-230)*1.39
  pix+=point(x,y,j>=40?4:3,j>=40?amber:train.includes(j)?mint:'#335456')
  if(j===id)pix+=point(x,y,8,'none','stroke="white" stroke-width="1.5"')
 })
 $('#points').innerHTML=pix
 const a=d.angles[id].map(toDeg),b=pred[id-40].map(toDeg),lo=Math.floor(Math.min(...a,...b)-.5),hi=Math.ceil(Math.max(...a,...b)+.5)
 const y=x=>11+140*(hi-x)/(hi-lo)
 function path(r,c,dash=''){
  return '<path d="'+r.map((v,i)=>(i?'L':'M')+(42+415*i/79)+' '+y(v)).join('')+'" fill="none" stroke="'+c+'" stroke-width="2.7" '+dash+'/>'
 }
 $('#curves').innerHTML=txt(4,16,hi+'°')+txt(4,152,lo+'°')+txt(38,169,'0 s')+txt(425,169,'7.9 s')+line(42,11,457,11)+line(42,y(0),457,y(0))+line(42,151,457,151)+path(b,mint)+path(a,amber,'stroke-dasharray="6 4"')
}
$('#holdout').innerHTML=Array.from({length:10},(_,i)=>'<option>'+(i+40)+'</option>').join('')
for(let n of ['#holdout','#degree','#count','#fitTask'])$(n).onchange=()=>{if(n==='#fitTask'||n==='#count')reset();fit()}
$('#shuffle').onclick=()=>{
 for(let i=39;i>0;i--){let k=Math.floor(Math.random()*(i+1));[order[i],order[k]]=[order[k],order[i]]}
 fit()
}
fit()
