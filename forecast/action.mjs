import {records,loadRecord,folder} from '../records/io.mjs'
const $=s=>document.getElementById(s),set=(k,x)=>$(k).textContent=x
const params=new URLSearchParams(location.search)
const ids=['battery','fork','cabinet','tape','towel']
const names=['保持原位','历史 · 线性','单帧 · 网络','历史 · 网络']
const colors=['#587886','#9ed1ff','#ffbd7d','#78efd1']
const keys=Array.from({length:14},(_,i)=>['左','右'][+(i>=7)]+['腰关节','肩关节','肘关节','前臂旋转','腕部俯仰','腕部旋转','夹爪'][i%7])
const label=(i)=>keys[i]
const f=(v,n=4)=>v.toFixed(n)
const m=a=>a.reduce((s,x)=>s+x,0)/a.length
const opt=(key,name)=>'<option value="'+key+'">'+name+'</option>'
const score=(v,a,b,col)=>m(v[a].map((q,i)=>Math.abs(q[col]-v[b][i][col])))
$('task').innerHTML=ids.map(n=>opt(n,records[n][0])).join('')
$('scope').innerHTML=opt('all','五项任务等权')+$('task').innerHTML
$('method').innerHTML=names.map((n,j)=>opt(j+1,n)).reverse().join('')
$('task').value=ids.includes(params.get('task'))?params.get('task'):'fork'
const bar=$('scrub'),video=$('movie')
let d,data,which=13,condition=4,report,tag='',req=0,end=null
const load=async file=>{const r=await fetch(file+'.json');if(!r.ok)throw Error(file);return r.json()}
$('channels').innerHTML=keys.map((name,k)=>'<button data-key="'+k+'">'+name+'<svg aria-hidden="true" viewBox="0 0 128 52"></svg></button>').join('')
function summary(){
 const key=$('scope').value,all=key==='all',stats=report.tasks
 const q=all?report.macro:stats[key].scores
 const av=q.map(a=>[0,1].map(i=>m(a.map(s=>s[i]))))
 const tasks=all?Object.values(stats):[stats[key]],sum=fn=>tasks.reduce((n,s)=>n+fn(s),0)
 const p=i=>{const r=(1-av[3][i]/av[2][i])*100;return (r<0?'上升':'下降')+f(Math.abs(r),1)+'%'}
 set('stats','所选范围内有 '+sum(s=>s.train)+' 个训练回合和 '+sum(s=>s.count)+' 个测试回合。给网络加入过去半秒的运动信息后，双臂转角指令的平均误差'+p(0)+'，夹爪指令的平均误差'+p(1)+'。')
 document.querySelector('.bars').innerHTML=['双臂转角误差　/　rad','夹爪指令误差　/　原始标度'].map((n,i)=>{
  const max=Math.max(...av.map(a=>a[i]))
  return '<div class="metric panel"><h3>'+n+'</h3>'+names.map((name,j)=>'<label>'+name+'<i class="barbg"><i class="barfill" style="width:'+100*av[j][i]/max+'%;background:'+colors[j]+'"></i></i><b>'+f(av[j][i],5)+'</b></label>').join('')+'</div>'
 }).join('')
 set('takeaway','相对单帧网络，历史网络的转角误差在 '+sum(s=>s.wins[0])+' 个测试回合中降低，夹爪误差在 '+sum(s=>s.wins[1])+' 个测试回合中降低。以上对每个动作片段的六个时间点取均值。')
 $('timeline').innerHTML=q[2].map((r,i)=>'<tr><td>'+100*i+' ms</td>'+[r[0],q[3][i][0],r[1],q[3][i][1]].map(v=>'<td>'+f(v,5)+'</td>').join('')+'</tr>').join('')
}
function draw(k,main){
 const W=main?412:128,H=main?154:47,x0=main?201:58,x1=W-6
 const i=+bar.value,j=data.frames[i],v=data.values[i]
 const past=d.rows.slice(Math.max(j-25,0),j+1).map(a=>a.state[k]),a=v[0].map(q=>q[k]),b=v[condition].map(q=>q[k])
 const ys=[...past,...a,...b],lo=Math.min(...ys),hi=Math.max(...ys)
 const mid=(hi+lo)/2,scale=Math.max(hi-lo,.008),y=r=>f((H+3)/2-(r-mid)*(H-22)/scale,1)
 const path=(pts,col,old=false)=>'<path d="'+pts.map((q,j)=>(j?'L':'M')+f(old?x0-(pts.length-1-j)*(x0-(main?50:9))/25:x0+j*(x1-x0)/5,1)+' '+y(q)).join('')+'" fill="none" stroke="'+col+'" stroke-linecap="round" stroke-width="'+(main?2.3:1.6)+'" />'
 let g='<rect x="'+x0+'" width="'+(W-x0)+'" height="'+H+'" fill="#112730"/><path d="M'+x0+' 0V'+H+'" stroke="#486165" stroke-dasharray="3 4"/>'
 g+=path(past,'#ebf8ff',true)+path(a,colors[2])+path(b,colors[3])
 if(main){
  for(const [arr,col] of [[a,colors[2]],[b,colors[3]]])g+=arr.map((q,j)=>'<circle cx="'+(x0+j*(x1-x0)/5)+'" cy="'+y(q)+'" r="3.1" stroke="#0a1417" fill="'+col+'"/>').join('')
  g+='<g fill="#acbec7" font-size="12"><text x="2" y="13">'+f(mid+scale*.5,3)+'</text><text x="2" y="150">'+f(mid-scale*.5,3)+'</text><text x="4" y="174">过去 '+(past.length-1)*20+' ms</text><text x="190" y="174">现在</text><text x="348" y="174">+500 ms</text></g>'
 }
 return g
}
function render(){
 if(!data)return
 const i=+bar.value,j=data.frames[i],v=data.values[i]
 set('focus',label(which));set('unit',which%7===6?'原始标度':'rad')
 set('now',f(j/50,2)+' s')
 if(end===null)set('stamp',d.source+'　/　第 0 局　F'+(data.start+j))
 $('plot').innerHTML=draw(which,true)
 set('detail','半秒后，示范指令为 '+f(v[0][5][which])+ '，模型输出为 '+f(v[condition][5][which])+'。六个时刻的平均绝对误差为 '+f(score(v,0,condition,which))+ '。')
 set('where',tag||'选段内每 100 ms 可选一个起点')
 $('record').href='../records/?record='+d.id+'&t='+j/50
 document.querySelectorAll('#channels button').forEach((el,k)=>{
  el.setAttribute('aria-pressed',k===which);el.querySelector('svg').innerHTML=draw(k,false)
 })
}
function seek(caption=''){
 if(!data)return
 tag=caption;end=null;video.pause()
 const n=data.frames[+bar.value]
 video.currentTime=n/50+.002;set('show','看示范接下来的半秒 →')
 render()
}
function pick(best){
 if(!data)return
 if(best){$('method').value='4';condition=4}
 const values=data.values.map(v=>best?score(v,0,3,which)-score(v,0,4,which):score(v,0,condition,which))
 bar.value=values.indexOf(Math.max(...values));seek(best?'当前关节 · 片段内相对单帧网络改善最大':'当前关节 · 片段内六点平均偏差最大')
}
async function change(t=null){
 const k=$('task').value,id=++req
 const [q,a]=await Promise.all([loadRecord(k),load(k)])
 if(req!==id)return
 d=q;data=a;bar.max=data.frames.length-1
 video.poster=new URL('cover.jpg',folder(k)).href;video.src=new URL(d.views[0].file,folder(k)).href
 if(t==null&&condition===4)pick(true)
 else{
  const n=Math.round((t??records[k][1])*50)
  bar.value=data.frames.reduce((r,j,i)=>Math.abs(n-j)<Math.abs(n-data.frames[r])?i:r,0)
  seek(n!==data.frames[+bar.value]?'取最接近的可用决策帧':'')
 }
}
$('channels').onclick=e=>{const b=e.target.closest('button');if(!b)return;which=+b.dataset.key;tag='';render()}
$('scope').onchange=summary
$('method').onchange=()=>{condition=+$('method').value;tag='';render()}
$('better').onclick=()=>pick(true);$('worse').onclick=()=>pick(false)
$('task').onchange=()=>change().catch(error)
$('next').onclick=()=>{bar.stepUp();seek()};$('prev').onclick=()=>{bar.stepDown();seek()};bar.oninput=()=>seek()
$('show').onclick=async()=>{
 if(!data)return
 if(end!==null){seek();return}
 const t=data.frames[+bar.value]/50
 end=t+.5;video.currentTime=t+.002
 try{await video.play()}catch{seek();return}
 set('show','返回决策帧 ↺')
 function check(){
  if(end==null)return
  if(video.currentTime<end&&!video.paused){requestAnimationFrame(check);return}
  video.pause();video.currentTime=end+.002
  set('stamp',d.source+'　/　示范后续　F'+(data.start+Math.round(end*50)))
 }
 check()
}
function error(e){console.error(e);set('stamp','未能读取实机记录，请刷新重试')}
load('imitation').then(r=>{report=r;summary();if(location.hash==='#review')$('review').scrollIntoView()}).catch(error)
change(params.has('t')&&Number.isFinite(+params.get('t'))?+params.get('t'):null).catch(error)
