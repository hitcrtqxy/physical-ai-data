const $=s=>document.querySelector(s),put=(k,v)=>$(k).textContent=v
const titles={battery:'安装电池',fork:'餐叉摆盘',towel:'撕厨房纸',tape:'胶带封盒',cabinet:'双臂提锅'}
const names=['保持现状','直接采用指令','延续近期位移','仅用状态','指令晚到 100 ms','状态＋同步指令']
const fmt=(v,n=5)=>v.toFixed(n)
const bars=vals=>[0,1,2,3,4,5].map(i=>'<div class="barchart"><span>'+names[i]+'</span><i class="barbg"><i class="barfill" style="background:'+(['#496271','#496271','#496271','var(--sky)','#bca0ff','var(--a)'][i])+';width:'+100*vals[i]/Math.max(...vals)+'%"></i></i><b>'+fmt(vals[i])+'</b></div>').join('')
async function study(){
 const [res,raw,failed]=await Promise.all([fetch('results.json').then(r=>r.json()),fetch('episodes.csv').then(r=>r.text()),fetch('errors.json').then(r=>r.json())])
 const rows=raw.trim().split(/\r?\n/).slice(1).map(line=>{
 const [key,episode,n,...scores]=line.split(',');return {key,episode:+episode,n:+n,mae:scores.map(Number)}})
 put('#delta',fmt(100*(1-res.macro[5]/res.macro[3]),1)+'%')
 $('#bars').innerHTML=bars(res.macro)
 const tasks=Object.keys(titles)
 const report=(key)=>{
  const a=res.byTask[key],src=key==='cabinet'?'mobile_cabinet':'static_'+(key==='fork'?'fork_pick_up':key)
  return '<tr><td><a class="link" href="https://huggingface.co/datasets/lerobot/aloha_'+src+'">'+titles[key]+' ↗</a></td><td>'+a.episodes+'</td><td>'+a.n+'</td>'+a.mae.slice(3).map(v=>'<td>'+fmt(v)+'</td>').join('')+'</tr>'
 }
 $('#results').innerHTML=tasks.map(report).join('')
 put('#ci','每个任务内按完整回合配对重采样 10,000 次。引入同步指令后，误差平均减少 '+fmt(res.macro[3]-res.macro[5],6)+'，95% 区间为 '+res.gainCI.map(v=>fmt(v,6)).join(' 至 ')+'。区间限于这五个固定任务。')
 $('#per').innerHTML=tasks.map(k=>'<button data-id="'+k+'"><img alt="" src="../atlasx/'+k+'/cover.jpg">'+titles[k]+'<span>'+res.byTask[k].episodes+' 个回合</span></button>').join('')
 function select(key){
  const s=res.byTask[key],list=rows.filter(r=>r.key===key)
  put('#taskname',titles[key]+'　'+s.wins+' / '+s.episodes+' 局改善')
  put('#takeaway','由其他四项任务的 '+s.train.toLocaleString('en-US')+' 个窗口训练，加入当前和历史指令后，平均绝对误差降低了 '+fmt(100*(1-s.mae[5]/s.mae[3]),1)+'%。')
  $('#taskbars').innerHTML=bars(s.mae)
  document.querySelectorAll('#per button').forEach(b=>b.setAttribute('aria-pressed',key===b.dataset.id))
  $('.dots').innerHTML=list.map(r=>'<button class="'+(r.mae[5]<r.mae[3]?'':'ignore')+'" data-i="'+r.episode+'" title="第 '+r.episode+' 局" aria-label="查看第 '+r.episode+' 局"></button>').join('')
  $('#originrec').href='../records/?record='+key
  function open(n){
   const r=list.find(j=>j.episode===n)
   put('#episode','第 '+n+' 局　仅状态 '+fmt(r.mae[3])+' → 同步 '+fmt(r.mae[5]))
   document.querySelectorAll('.dots button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.i===n))
   const j=failed.findIndex(a=>a.task===key&&a.episode===n)
   $('#compare').hidden=j<0
   if(j>=0)failCase(j)
  }
  $('.dots').onclick=e=>{if(e.target.hasAttribute('data-i'))open(+e.target.dataset.i)}
  open((list.find(x=>x.mae[3]<=x.mae[5])||list[0]).episode)
 }
 $('#per').onclick=e=>{const b=e.target.closest('button');if(b)select(b.dataset.id)}
 let active,range=$('#range')
 $('#bad').innerHTML=failed.map((r,i)=>'<button data-bad="'+i+'">'+(r.task==='cabinet'?'提锅':'厨房纸')+' '+r.episode+'</button>').join('')
 $('#bad').onclick=e=>{if(e.target.hasAttribute('data-bad'))failCase(+e.target.dataset.bad)}
 function failCase(i){
  active=failed[i]
  put('#which',titles[active.task]+' · 回合 '+active.episode)
  range.min=0;range.max=active.values.length-1;range.value=active.frame-active.begin
  document.querySelectorAll('[data-bad]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.bad===i));plot()
 }
 function plot(){
  const v=active.values,k=+range.value,n=active.begin+k
  const vals=v.flatMap(x=>x.slice(2)),lo=Math.min(...vals),hi=Math.max(...vals)
  const X=i=>i/(v.length-1)*754+3,Y=y=>165-(y-lo)/(hi-lo||1)*150
  $('.graph').innerHTML='<path d="M'+X(k)+' 0 V180" stroke="#ffbd7d" stroke-dasharray="3 3"/>'+[2,3,4].map((j,i)=>{
   const col=['white','#9ed1ff','#78efd1'][i]
   return '<path d="'+v.map((a,b)=>(b===0?'M':'L')+fmt(X(b),1)+' '+fmt(Y(a[j]),2)).join('')+'" stroke-width="2" vector-effect="non-scaling-stroke" fill="none" stroke="'+col+'"/><circle cx="'+X(k)+'" cy="'+Y(v[k][j])+'" r="5" fill="'+col+'"/>'
  }).join('')
  const [x,u,y,a,b]=v[k]
  put('#t',fmt(n/50,2)+' s')
  put('#values','第 '+n+' 帧　开度 '+fmt(x,3)+'，指令 '+fmt(u,3)+'。第 '+(n+5)+' 帧实测 '+fmt(y,3)+'，仅状态预测 '+fmt(a,3)+'，加入指令后预测 '+fmt(b,3)+'。')
  put('#errors','绝对误差　'+fmt(Math.abs(y-a))+' → '+fmt(Math.abs(y-b)))
 }
 range.oninput=plot;$('#back').onclick=()=>{range.stepDown();plot()};$('#next').onclick=()=>{range.stepUp();plot()}
 $('#worst').onclick=()=>{range.value=active.frame-active.begin;plot()}
 select('cabinet')
 if(location.hash==='#counter')$('#counter').scrollIntoView()
}
study().catch(e=>{console.error(e);put('#delta','加载未完成，请刷新')})
