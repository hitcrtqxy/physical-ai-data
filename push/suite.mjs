import {tags,scores,compare} from './compare.mjs'
const $=id=>document.getElementById(id),q=new URLSearchParams(location.search),leg=['都超时','仅右成功','仅左成功','都成功']
const plans=[
 ['wide-17','mixed-17',5000,0,'同样的样本总数和模型。右侧多练了目标附近的小幅推动。'],
 ['wide-43','mixed-43',5014,264,'训练种子 43，右侧最后几次对位仍有偏差。两侧最终都用完 300 步。'],
 ['direct-17','local-0',5000,0,'都从同一批公开示范学习。左侧直接预测动作，右侧估计推动后果并规划。控制器也有差异。'],
 ['teacher-0','mixed-89',5008,0,'左侧按力矩与位姿选点，右侧由神经网络预测接触点和行程。两侧共用绕行和执行代码。']
]
const presets=[...document.querySelectorAll('[data-pair]')]
const valid=x=>Number.isInteger(x)&&x>=5000&&x<5300
const url=(l,r,k,s)=>'?'+new URLSearchParams({l,r,seed:k,step:s})
let k=5000,L,R
async function init(){
 const table=await scores(),left=$('left'),right=$('right')
 for(const [id,text] of Object.entries(tags))for(const sel of [left,right])sel.add(new Option(text,id))
 const race=compare($('compare'),{curve:true})
 const btns=Array.from({length:300},(_,i)=>{
  const b=document.createElement('button');b.onclick=()=>select(L,R,5000+i);$('grid').append(b);return b
 })
 let turn=0
 async function select(l,r,seed,pos=0,auto=false){
  const stamp=++turn
  L=left.value=l;R=right.value=r;k=seed;$('seed').value=seed
  const a=plans.findIndex(p=>p[0]===l&&p[1]===r&&p[2]===seed)
  presets.forEach((b,i)=>b.setAttribute('aria-pressed',a===i))
  $('why').textContent=a>=0?plans[a][4]:l===r?'两侧选择了相同策略，轨迹重合。':'同起点回放。下方显示各策略在全部 300 个起点的成功次数。'
  const pair=l.startsWith('wide-') && r==='mixed-'+l.slice(5)
  $('alternate').hidden=!pair
  if(pair){
   $('sameSeed').textContent=k
   for(const b of document.querySelectorAll('[data-train]')){
     const id=b.dataset.train
     b.setAttribute('aria-pressed',id===l.slice(5))
     b.onclick=()=>{
      // A second selection can arrive before the first pair has loaded.
      const pending=$('compare').matches('[aria-busy="true"], .error')
      select('wide-'+id,'mixed-'+id,k,pending?pos:race.pos)
     }
   }
   if(k===5050)$('why').textContent=({
    '17':'同一起点。全域组在第 136 步、混合组在第 179 步到位。',
    '43':'唯一仅全域成功的一对。混合组在第 164 步达到最高覆盖率 94.69%，仍差约 0.31 个百分点。',
    '89':'同一起点。混合组第 42 步成功，全域组用完 300 步仍未到位。'
   })[l.slice(5)]
  }
  const counts=leg.map(()=>[])
  btns.forEach((b,i)=>{
   const t=2*table[l][i].ok+table[r][i].ok
   b.className='t'+t.toString(2).padStart(2,'0')
   b.setAttribute('aria-pressed',5000+i===k);b.title=(5000+i)+' · '+leg[t]
   b.setAttribute('aria-label',b.title);counts[t].push(5000+i)
  })
  $('legend').replaceChildren()
  for(let i of [1,2,3,0]){
    const b=document.createElement('button'),ids=counts[i]
    b.disabled=!ids.length
    b.innerHTML='<i class="t'+i.toString(2).padStart(2,'0')+'"></i>'+leg[i]+'<b>'+ids.length+'</b>'
    b.onclick=()=>select(L,R,ids.find(j=>j>k)??ids[0])
    $('legend').append(b)
  }
  $('stats').innerHTML=[L,R].map(id=>'<span>'+tags[id]+' <b>'+table[id].filter(x=>x.ok).length+'</b> / 300</span>').join('')
  $('compare').classList.remove('error')
  try{
   await race.load(l,r,k,pos)
   if(stamp!==turn)return
   history.replaceState(null,'',url(l,r,k,race.pos)+location.hash)
   if(auto)race.toggle()
  }catch{if(stamp===turn){$('compare').classList.add('error');$('why').textContent='轨迹没有加载。请重新选择一个起点或稍后重试。'}}
 }
 function preset(i,go=false){
  const [l,r,n,s]=plans[i];select(l,r,n,s,go)
  if(go)$('panel').scrollIntoView({block:'center'})
 }
 presets.forEach((b,i)=>b.onclick=()=>preset(i,true))
 for(const link of document.querySelectorAll('[data-jump]'))link.onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button!==0)return
  e.preventDefault()
  const args=new URL(link.href).searchParams
  history.replaceState(null,'',location.pathname+location.search)
  select(args.get('l'),args.get('r'),+args.get('seed'),+args.get('step'))
  $('panel').scrollIntoView({block:'center'})
  $('left').focus({preventScroll:true})
 }
 $('sourceTrial').onclick=()=>preset(2,true)
 left.onchange=right.onchange=()=>select(left.value,right.value,k)
 $('seed').onchange=()=>{const v=+$('seed').value;if(valid(v))select(L,R,v);else $('seed').value=k}
 $('prev').onclick=()=>select(L,R,k===5000?5299:k-1);$('next').onclick=()=>select(L,R,k===5299?5000:k+1)
 $('copy').onclick=async()=>{
  race.pause();const link=new URL(url(L,R,k,race.pos),location.href)
  history.replaceState(null,'',link)
  try{await navigator.clipboard.writeText(link.href);$('copy').textContent='已复制';setTimeout(()=>$('copy').textContent='复制此刻',1500)}catch{prompt('复制链接',link.href)}
 }
 if(Object.hasOwn(tags,q.get('l'))&&Object.hasOwn(tags,q.get('r'))&&valid(+q.get('seed')))await select(q.get('l'),q.get('r'),+q.get('seed'),Number(q.get('step'))||0)
 else preset(0)
}
async function cloud(){
 const r=await fetch('poses.bin')
 if(!r.ok)throw Error('poses')
 const dat=new Int16Array(await r.arrayBuffer())
 if(dat.length!==16384)throw Error('poses')
 for(let j=0;j<2;j++){
  const c=$(j?'fine':'broad').getContext('2d')
  c.translate(256,210);c.strokeStyle='#2c424e';c.lineWidth=1;c.beginPath()
  for(let i=-3;i<=3;i++){c.moveTo(-256,55*i);c.lineTo(256,55*i);c.moveTo(55*i,-210);c.lineTo(55*i,210)}c.stroke()
  for(let i=0;i<4096;i++){
   const n=j*8192+i*2
   c.fillStyle=i%2&&j?'#6ff0d066':'#ffc17a80';c.beginPath();c.arc(dat[n]*.075,dat[n+1]*.075,1.6,0,7);c.fill()
  }
  c.strokeStyle='#ffffff';c.lineWidth=2;c.beginPath();c.moveTo(-9,0);c.lineTo(9,0);c.moveTo(0,-9);c.lineTo(0,9);c.stroke()
 }
}
async function model(){
 const r=await fetch('responses.json')
 if(!r.ok)throw Error('params')
 const pts=await r.json()
 if(pts.length!==36||pts.some(x=>x.length!==7||!x.every(Number.isFinite)))throw Error('params')
 const canvas=$('response'),c=canvas.getContext('2d')
 let i=1
 function paint(){
  const [x,y,n,m,u,v,w]=pts[i],s=+$('stroke').value,ang=w*s/52
  $('length').textContent=s+' 单位';$('contactNo').textContent='接触点 '+(i+1)+' / 36'
  $('effect').textContent='预计质心移动 '+(s*Math.hypot(u,v)).toFixed(1)+' 单位，'+(ang>=0?'顺':'逆')+'时针转动 '+Math.abs(ang*180/Math.PI).toFixed(1)+'°。'
  c.save();c.clearRect(0,0,610,650);c.translate(305,120);c.scale(3.25,3.25)
  function shape(original){
   c.save()
   c.translate(0,45)
   if(!original){c.translate(s*u,s*v);c.rotate(ang)}
   c.translate(0,-45)
   c.beginPath();for(const [a,b] of [[-60,0],[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]])c.lineTo(a,b)
   c.closePath()
   if(original)c.setLineDash([3,3])
   else{c.fillStyle='#49ccad66';c.fill()}
   c.lineWidth=1;c.strokeStyle=original?'#adc5d0':'#6ff0d0';c.stroke()
   c.beginPath();c.arc(0,45,2,0,7);c.fillStyle=original?'#bacbd5':'#6ff0d0';c.fill();c.restore()
  }
  shape(true);shape(false)
  for(const [j,[a,b]] of pts.entries()){c.beginPath();c.arc(a,b,i===j?3.8:2.8,0,7);c.fillStyle=i===j?'#ffc17a':'#718b9d';c.fill()}
  c.beginPath();c.arc(x+n*(8+s),y+m*(8+s),15,0,7);c.fillStyle='#eff8ff91';c.fill();c.strokeStyle='#fff';c.stroke()
  c.beginPath();c.moveTo(x,y);c.lineTo(x+n*(8+s),y+m*(8+s));c.strokeStyle='#ffc17a';c.lineWidth=1.4;c.stroke()
  c.restore()
 }
 $('backpt').onclick=()=>{i=(i+35)%36;paint()};$('nextpt').onclick=()=>{i=(i+1)%36;paint()};$('stroke').oninput=paint
 canvas.onclick=e=>{
  let r=canvas.getBoundingClientRect(),x=((e.clientX-r.left)*610/r.width-305)/3.25,y=((e.clientY-r.top)*650/r.height-120)/3.25
  const d=pts.map(([a,b])=>Math.hypot(a-x,b-y))
  i=d.indexOf(Math.min(...d));paint()
 }
 paint()
}
async function noise(){
 const file=await fetch('stress.csv');if(!file.ok)throw Error('stress')
 const data=(await file.text()).trim().split(/\r?\n/).slice(1).map(r=>r.split(',').map(Number))
 const show=()=>{
  const sigma=[0,1,3,5,8,12,16][+$('level').value]
  $('strength').textContent=sigma+' 单位 / '+sigma+'°'
  const values=[0,1].map(i=>{
   const d=data.filter(a=>a[0]===sigma&&a[1]===i)
   if(d.length!==100)throw Error('bad stress')
   return [d.reduce((n,a)=>n+a[3],0),d.reduce((n,a)=>n+a[4],0)/d.length]
  })
  $('noise').innerHTML=values.map(([ok,n],i)=>'<div class="metric"><span>'+(i?'四次平均':'一次观测')+'</span><i><s style="width:'+ok+'%"></s></i><b>'+ok+'/100</b><strong>'+n.toFixed(1)+' 步</strong></div>').join('')
  const diff=values[1][0]-values[0][0],steps=values[1][1]-values[0][1]
  $('trade').textContent=(diff?'四次平均多完成 '+diff+' 回合，':'两组成功次数相同，四次平均')+'每回合平均'+(steps>0?'多用':'少用')+' '+Math.abs(steps).toFixed(1)+' 步，含超时。'
 }
 $('level').oninput=show;$('clean').onclick=()=>{$('level').value=0;show()};show()
}
for(const file of ['requirements.txt',...['experiment','suite','refine','dynamics','distill','ablation','tracks','stress','distribution'].map(n=>n+'.py')]){
 const a=document.createElement('a');a.textContent=file+' ↓';a.href=file;a.download=file;$('sources').append(a)
}
init().catch(()=>$('why').textContent='无法载入对照结果，请刷新重试。')
cloud().catch(()=>$('density').textContent='样本图暂时未能加载。')
model().catch(()=>$('contactNo').textContent='参数暂时未能加载。')
noise().catch(()=>$('trade').textContent='未能读取噪声试验。')
