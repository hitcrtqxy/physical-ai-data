import {create,step,rest} from './grasp.mjs'
const $=id=>document.getElementById(id),Hz=120
const record=body=>body.hands.flatMap(h=>[h.x,h.y,+h.want])
const scripted=create(),example=[]
for(let i=0;i<1092;i++){step(scripted,1/Hz,true);example.push(record(scripted))}
export function replay(commands,mass,mu){
 const s=create(),rows=[]
 let max=0,slip=false
 s.mass=mass/1000;s.mu=mu
 for(const u of commands){
  s.hands.forEach((h,k)=>{h.x=u[3*k];h.y=u[3*k+1];h.want=!!u[3*k+2]})
  step(s,1/Hz)
  if(s.hands.some(h=>h.blocked))slip=true
  const h=1000*(s.y-rest);max=Math.max(max,h)
  rows.push([s.t,...u,s.x,s.y,h,+s.hands[0].grip,+s.hands[1].grip,s.load,+s.success,+s.failed])
 }
 const why=s.success?'已送达':s.failed?'撞击台面':max<5?'未提起':slip?'握持滑脱':!s.overlap?'未交接':s.arrive?'未放稳':'未送达'
 return {mass,mu,why,ok:s.success,rows,max}
}
export function instrument(){
 let buf=[],saturated=false,cases=[],label='示范',key=4
 const output=$('repeatInfo'),canvas=$('comparison')
 function pick(i){
  key=i
  for(const el of $('trials').querySelectorAll('button'))el.setAttribute('aria-pressed',+el.dataset.row===i)
  const a=cases[4],b=cases[i],n=b.rows.length,ctx=canvas.getContext('2d')
  ctx.clearRect(0,0,940,212)
  ctx.strokeStyle='#273f4f';ctx.fillStyle='#a8bdca';ctx.font='20px Arial'
  for(let j=0;j<3;j++){
   ctx.beginPath();ctx.moveTo(62,173-72*j);ctx.lineTo(910,173-72*j);ctx.stroke()
   ctx.fillText(100*j,10,180-72*j)
  }
  ctx.fillText('0 s',62,204)
  ctx.fillText((n/Hz).toFixed(1)+' s',842,204)
  for(let k of [a,b]){
   ctx.strokeStyle=k===b?'#ffc480':'#76e9ce';ctx.lineWidth=3
   ctx.beginPath();k.rows.forEach((v,j)=>ctx.lineTo(62+j*848/(n-1),173-.72*v[9]));ctx.stroke()
  }
  output.textContent=label+' · '+b.mass+' 克 · 摩擦系数 '+b.mu.toFixed(2)+' · '+b.why+'，最高提起 '+Math.round(b.max)+' 毫米'
 }
 function run(commands,name){
  if(commands.length<2){output.textContent='还没有记录，先试着提起瓶子。';return}
  label=name
  const grid=$('trials')
  grid.replaceChildren();cases=[]
  for(const m of [240,360,650])for(const mu of [.29,.56,.78]){
   const r=replay(commands,m,mu),b=document.createElement('button'),idx=cases.length
   b.innerHTML='<small>'+m+' g · '+mu.toFixed(2)+'</small><br>'+r.why
   b.dataset.row=idx;b.dataset.ok=r.ok
   b.onclick=()=>pick(idx);grid.appendChild(b);cases.push(r)
  }
  pick(7)
 }
 $('retry').onclick=()=>{run(buf,saturated?'本轮前 60 秒':'本轮动作');$('repanel').open=true}
 $('reexample').onclick=()=>run(example,'示范')
 $('saveTrial').onclick=()=>{
  const k=cases[key]
  const header='time_s,left_x_m,left_y_m,left_close,right_x_m,right_y_m,right_close,bottle_x_m,bottle_y_m,lift_mm,left_gripped,right_gripped,support_cap_n,sent,impact,mass_g,mu'
  const csv=[header,...k.rows.map(r=>[...r,k.mass,k.mu].map(v=>+v.toFixed(6)).join(','))].join('\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='handoff-'+k.mass+'-'+k.mu+'.csv';a.target='_self';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 $('repanel').ontoggle=()=>{if(!cases.length)run(example,'示范')}
 return {
  clear(){buf=[];saturated=false},
  record(s){if(buf.length>=60*Hz){saturated=true;return}buf.push(record(s))}
 }
}
