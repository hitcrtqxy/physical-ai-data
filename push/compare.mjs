import {board} from './replay.mjs'
export const tags={'wide-17':'全域 · 17','mixed-17':'混合 · 17','wide-43':'全域 · 43','mixed-43':'混合 · 43','wide-89':'全域 · 89','mixed-89':'混合 · 89','direct-17':'直接模仿 · 17','local-0':'局部模型','teacher-0':'解析控制'}
const cache={}
function get(name,binary=false){
 const url=new URL(name,import.meta.url)
 return cache[name]??=fetch(url).then(r=>{if(!r.ok)throw Error('missing '+name);return binary?r.arrayBuffer():r.text()}).catch(e=>{delete cache[name];throw e})
}
let groups
export async function scores(){
 if(groups)return groups
 const csv=await get('scores.csv')
 const d={}
 for(let row of csv.trim().split(/\r?\n/).slice(1)){
  const [m,r,k,ok,n,b,end]=row.split(','),id=m+'-'+r
  ;(d[id]??=[])[+k-5000]={id,k:+k,steps:+n,best:+b,end:+end,ok:+ok}
 }
 for(const id in tags)if(d[id]?.filter(Boolean).length!==300)throw Error('incomplete '+id)
 return groups=d
}
async function single(a){
 const f=new DataView(await get(a.id+'.bin',true))
 const n=a.k-5000,start=f.getUint32(n*4,true)+1204,end=f.getUint32(n*4+4,true)+1204
 if(end-start!==12*(a.steps+1))throw Error('inconsistent')
 const frames=[]
 for(let p=start;p<end;p+=12)frames.push([0,2,4,6].map(t=>f.getInt16(p+t,true)/32).concat(f.getUint16(p+8,true)/1e4,f.getUint16(p+10,true)/6e4))
 return frames
}
export async function traces(pair){
 const frames=await Promise.all(pair.arms.map(single))
 if(frames[0][0].join()!==frames[1][0].join())throw Error('unpaired')
 return frames
}
export function compare(el,{curve=false,change=()=>{}}={}){
 let chart,rows,names,active,ticket=0
 const race=board(el,{reader:traces,change:(p,pair,data)=>{
  if(!active||active!==pair)return
  if(curve){rows=data;plot(data,p)}
  change(p,pair)
 }})
 if(curve){
  chart=document.createElement('canvas');chart.className='curve';chart.width=1450;chart.height=175
  chart.title='点击覆盖率曲线跳转到对应步数';el.querySelector('.ctl').before(chart)
  chart.onclick=e=>{
   if(!rows)return
   const w=chart.getBoundingClientRect(),f=((e.clientX-w.left)/w.width*1450-83)/1355
   race.seek(f*(Math.max(...rows.map(r=>r.length))-1))
  }
 }
 function plot(data,p){
  const c=chart.getContext('2d'),max=Math.max(...data.map(r=>r.length))-1
  const t=i=>83+i*1355/max,h=v=>156-v*129
  c.clearRect(0,0,1450,175)
  const small=chart.clientWidth<480;c.font=(small?'40':'27')+'px monospace';c.fillStyle='#a7c3d1'
  for(let v of [0,.5,.95]){
   c.fillText(Math.round(v*100)+'%',0,h(v)+7,78)
   c.beginPath();c.moveTo(t(0),h(v));c.lineTo(t(max),h(v));c.setLineDash([6,6]);c.strokeStyle=v===.95?'#7c918f':'#40525a';c.lineWidth=2;c.stroke()
  }
  c.setLineDash([]);c.beginPath();c.moveTo(t(p),10);c.lineTo(t(p),167);c.strokeStyle='#fff';c.stroke()
  data.forEach((r,j)=>{
   c.strokeStyle=c.fillStyle=['#ffc17a','#67ebcf'][j];c.lineWidth=3;c.beginPath()
   r.forEach((x,i)=>c.lineTo(t(i),h(x[5])));c.stroke()
   const i=Math.min(p,r.length-1)
   c.beginPath();c.arc(t(i),h(r[i][5]),7,0,7);c.fill()
  })
 }
 async function load(left,right,k,p=0){
  const stamp=++ticket,table=await scores()
  if(stamp!==ticket)return
  active={arms:[table[left][k-5000],table[right][k-5000]],k}
  names=[tags[left],tags[right]]
  el.querySelectorAll('.race figcaption').forEach((a,j)=>{
   a.firstChild.nodeValue=names[j]+' ';a.querySelector('b').textContent='…';a.nextElementSibling.setAttribute('aria-label',names[j]+'轨迹')
  })
  await race.load(active,p)
 }
 return {load,seek:race.seek,toggle:race.toggle,pause:race.pause,get pos(){return race.pos}}
}
