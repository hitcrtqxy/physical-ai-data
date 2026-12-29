import {results,board,names} from './replay.mjs'
const $=s=>document.getElementById(s)
const outcomes={'11':'都成功','10':'仅均匀成功','01':'仅加密成功','00':'都未成功'}
const toId=a=>a.i+'-'+a.k
const link=(x,t)=>'?' + new URLSearchParams({run:toId(x),step:t})
const q=new URLSearchParams(location.search)
async function init(){
 const [list,raw]=await Promise.all([results(),fetch('demo_max.csv').then(r=>r.ok?r.text():'').catch(()=>'')])
 const demo=raw.trim().split('\n').slice(1).map(v=>+v.split(',')[1])
 const have=demo.length===206&&demo.every(a=>Number.isFinite(a)&&a>=0&&a<=1)
 const current=list.find(x=>toId(x)===q.get('run'))||list.find(x=>x.type==='01')
 let active
 const replay=board($('compare'))
 const buttons=Array.from({length:100},(_,i)=>{
  const b=document.createElement('button')
  b.onclick=()=>choose(list.find(x=>x.i===+$('rep').value&&x.k===i+3000))
  $('grid').append(b);return b
 })
 function choose(x,step=0){
  active=x;$('rep').value=x.i
  $('seed').textContent='初态 '+x.k
  $('which').textContent=x.i+' / '+x.k+'　'+outcomes[x.type]
  list.filter(y=>y.i===x.i).forEach((r,i)=>{
   const el=buttons[i];el.className='t'+r.type;el.setAttribute('aria-pressed',x===r)
   el.title=r.k+' · '+outcomes[r.type];el.setAttribute('aria-label',el.title)
   el.textContent=r.type==='00'?'':r.type==='11'?'✓':r.type==='10'?'Ⅰ':'Ⅱ'
  })
  history.replaceState(null,'',link(x,step)+location.hash)
  replay.load(x,step).catch(()=>$('which').textContent='轨迹加载失败，请点选格子重试。')
 }
 $('copy').onclick=async()=>{
  const u=new URL(link(active,replay.pos),location.href).href
  try{await navigator.clipboard.writeText(u);$('copy').textContent='已复制';setTimeout(()=>$('copy').textContent='复制本回合链接',1500)}
  catch{prompt('复制本回合链接',u)}
 }
 $('rep').onchange=()=>choose(list.find(a=>a.i===+$('rep').value&&a.k===active.k))
 $('prev').onclick=()=>choose(list[(list.indexOf(active)+299)%300])
 $('next').onclick=()=>choose(list[(list.indexOf(active)+1)%300])
 for(const type of ['10','01','11','00']){
  const z=list.filter(x=>x.type===type),b=document.createElement('button')
  b.innerHTML='<i class="t'+type+'"></i>'+outcomes[type]+'<b>'+z.length+'</b>'
  b.onclick=()=>choose(z.find(y=>list.indexOf(y)>list.indexOf(active))||z[0]);$('legend').append(b)
 }
 function bars(id,counts){
  $(id).innerHTML=counts.map(([n,total],i)=>'<div class="metric"><span>'+(names[i]||'示范已存状态')+'</span><b>'+n+' / '+total+'</b><strong>'+(n/total*100).toFixed(1)+'%</strong><i><s style="width:'+n/total*100+'%"></s></i></div>').join('')
 }
 bars('rates',[0,1].map(j=>[list.filter(a=>a.arms[j].ok).length,300]))
 function update(){
  const th=+$('th').value/100
  $('showTh').textContent=$('th').value+'%'
  const scores=[0,1].map(j=>[list.filter(a=>a.arms[j].best>th).length,300])
  bars('sensitivity',have?[...scores,[demo.filter(n=>n>th).length,demo.length]]:scores)
  if(!have){$('note').textContent='未载入示范数据，仅展示两组策略的统计。';return}
  $('note').textContent=th<.95?'统计执行中曾超过此门槛的回合。示范按保存时刻单独统计。':'前两行对应环境成功判据。第三行只复核已保存的示范。'
 }
 $('th').oninput=update;$('restore').onclick=()=>{$('th').value=95;update()}
 update();choose(current,Math.max(0,Math.min(+q.get('step')||0,300)))
}
init().catch(()=>{$('which').textContent='评测记录未加载，请刷新重试。'})
