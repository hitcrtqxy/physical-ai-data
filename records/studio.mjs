import {records,geometry,folder,oldHand,canLegacy,loadRecord,openClip,packClip,legacyClip,isPair,validView,validRange} from './io.mjs'
import {nearest,clamp} from '../core.mjs'
import {scene} from '../spatial.mjs'
import {compare,frameFor,graph,num,signed,mint,amber} from './analysis.mjs'

const $=id=>document.getElementById(id),txt=(id,v)=>$(id).textContent=v,option=(text,key)=>new Option(text,key)
const add=(tag,p,t='')=>{const el=document.createElement(tag);el.textContent=t;p.append(el);return el}
const seconds=t=>t.toFixed(3)+' s'
const closest=(t,x)=>t.reduce((a,b,i)=>Math.abs(b-x)<Math.abs(t[a]-x)?i:a,0)
const rowRange=(d,span)=>d.rows.slice(span[0],span[1]+1)
const extents=values=>{
  const valid=values.filter(Number.isFinite)
  if(!valid.length)return [0,1]
  const lo=Math.min(...valid),hi=Math.max(...valid)
  return hi===lo?[lo-.5,hi+.5]:[lo,hi]
}
const flags={
  hoi:['开门时，力与触觉同时变化吗？','在「最近一帧」与「只看过去」之间切换，对比这一行力信号能配到哪张图。'],
  hand:['双手如何交接白瓶？','并排查看原片与关节投影。两条曲线表示食指尖到瓶体参考原点的距离。'],
  bare:['徒手关门时，哪一刻腕速最快？','观察拇指和食指张开程度，再看腕部移动。曲线中断处保留了缺失值。'],
  emg:['整理衣物时，两腕如何分工？','肌电 RMS 反映一段时间内的信号强弱。切换角速度，对照手腕运动。'],
  umi:['折衣服时，左右夹具如何配合？','改看三维轨迹，观察开度很小时，两端是否还在移动。'],
  robot:['放置烛台时，左夹指跟上指令了吗？','四路真机画面对照左夹指的实际位置和目标。切换信号可查看右侧。'],
  sim:['交接方块时，哪只夹爪先动作？','这是公开脚本示范的一段。对照左右夹爪，再看策略如何从示范学习。'],
  battery:['电池靠近插槽时，夹爪张开了吗？'],
  cabinet:['双臂何时一起提起汤锅？'],
  tape:['取胶带时，哪只夹爪先松开？'],
  towel:['撕纸时，哪边固定，哪边移动？'],
  fork:['夹起餐叉时，指令和状态差多少？']
}
const ids=Object.keys(records)
for(const [name,list] of [['人体与工具',ids.slice(0,5)],['真实机器人',ids.slice(5,11)],['仿真',ids.slice(11)]]){
  const group=add('optgroup',$('record'));group.label=name
  list.forEach(id=>group.append(option(records[id][0],id)))
}
let s,epoch=0,toastTimer,anim,plays=false,fit=null,anchor=null,mesh
function toast(msg,err=false){
  clearTimeout(toastTimer);$('toast').hidden=false;$('toast').className=err?'error':'';txt('toast',msg)
  toastTimer=setTimeout(()=>$('toast').hidden=true,err?5200:2300)
}
function inform(msg,warn=false){txt('state',msg);$('state').className=warn?'warn':''}
function fail(e){toast(e.message||'文件无效。',true)}
function preset(d){
  const j=['cabinet','tape','towel','sim'].includes(d.id)?2:1
  return {d,t:records[d.id][1],span:[0,d.rows.length-1],plot:[0,j],view:'all',note:'',speed:1,clock:'nearest',focus:false}
}
function fromQuery(d,q){
  const a=preset(d),pair=k=>q.get(k)?.split(',').map(Number)
  if(q.has('t')&&Number.isFinite(+q.get('t')))a.t=clamp(+q.get('t'),0,d.duration)
  const clip=pair('span')
  if(isPair(clip,d.rows.length,true)){
    a.span=clip
    if(!q.has('t'))a.t=d.rows[clip[0]].t
    if(d.id==='hoi'&&clip[0]===335&&clip[1]===431)a.interval=[3.35,4.32]
  }
  // A URL rounded to six decimals should still select the intended video frame.
  if(!['hoi','bare'].includes(d.id)){
    const exact=d.rows.find(r=>Math.abs(r.t-a.t)<.0000006)
    if(exact)a.t=exact.t
  }
  if(d.id==='hoi'&&q.get('clip')==='force')Object.assign(a,{t:3.66314157,span:[335,431],interval:[3.35,4.32]})
  if(validRange(d,a.span,pair('interval')))a.interval=pair('interval')
  if(isPair(pair('plot'),d.channels.length))a.plot=pair('plot')
  if(validView(d,q.get('view')))a.view=q.get('view')
  if([.25,.5,1,1.5,2].includes(+q.get('speed')))a.speed=+q.get('speed')
  if(q.get('clock')==='past'&&['hoi','bare'].includes(d.id))a.clock='past'
  return a
}
function here(){
  const url=new URL('./',location.href)
  const {d,span,t,plot,view,speed,clock,interval}=s
  url.search=new URLSearchParams({record:d.id,t,span:span.join(','),plot:plot.join(','),view,speed,clock})
  if(oldHand(d))url.searchParams.set('legacy','1')
  if(interval)url.searchParams.set('interval',interval.join(','))
  if($('budget').value!=='16')url.searchParams.set('n',$('budget').value)
  if($('channel').value!==String(s.plot[0]))url.searchParams.set('channel',$('channel').value)
  if(anchor!=null)url.searchParams.set('point',anchor)
  if(location.hash==='#sample')url.hash='sample'
  return url.href
}
function syncLink(){if(s)history.replaceState(null,'',here())}
async function change(id,{q,file}={}){
  pause()
  const request=++epoch
  try{
    let next
    if(file){
      if(file.size>12e6)throw Error('文件过大，请选择已导出的片段 JSON。')
      next=await openClip(JSON.parse(await file.text()))
    }else{
      const d=await loadRecord(id,id==='hand'&&q?.get('legacy')==='1')
      next=q?fromQuery(d,q):preset(d)
    }
    if(request!==epoch)return
    clearTiles()
    s={...next,tiles:[],focus:false}
    $('loading').hidden=true;$('studio').hidden=false
    setup(q)
    if(file){
      const status='已核对 '+(s.span[1]-s.span[0]+1)+' 行 · '+s.format+(oldHand(s.d)?' · 旧版白瓶，保留原预测与缺失行。':'')
      inform(status,oldHand(s.d));toast('数据与来源一致，已载入片段。')
    }
    if(q&&location.hash==='#sample')requestAnimationFrame(()=>$('sample').scrollIntoView())
  }catch(e){
    if(request!==epoch)return
    if(!s){$('loading').replaceChildren('读取失败。');const retry=add('button',$('loading'),'重试');retry.onclick=()=>change(id,{q})}
    else $('record').value=s.d.id
    if(e instanceof SyntaxError)fail(Error('文件无法解析，请检查 JSON 格式。'));else fail(e)
  }
}
function setup(q){
  const {d}=s,id=d.id
  s.sync=['hoi','bare'].includes(id)
  s.i=d.rows.indexOf(nearest(d,s.t))
  $('record').value=id;txt('count',String(ids.indexOf(id)+1).padStart(2,'0')+' / 12')
  txt('source',d.source+'　/　'+d.body+(oldHand(d)?'　/　旧版预测':d.current?'　/　训练样本 · 离线重建':''))
  txt('question',flags[id][0]);txt('hint',flags[id][1]||d.summary)
  $('view').replaceChildren(option(d.views.length===1?'全部画面':'多画面','all'))
  d.views.forEach((v,i)=>$('view').add(option(v.label,i)))
  if(geometry(id))$('view').add(option('三维轨迹',d.views.length))
  $('view').value=s.view;$('view').hidden=d.views.length===1
  $('mediaName').textContent=s.sync?'画面 · 时差':'画面'
  $('clock').hidden=!s.sync;$('timing').hidden=!s.sync;$('clock').value=s.clock
  $('speed').value=s.speed===.25?'.25':s.speed===.5?'.5':String(s.speed)
  $('legacy').hidden=!canLegacy(d)
  $('old').href='../workbench.html'+(canLegacy(d)?'?sample='+id:'')+'#studio'
  $('note').value=s.note
  for(const k of ['begin','end','scrub'])$(k).max=d.rows.length-1
  for(const k of ['c0','c1','channel'])$(k).replaceChildren(...d.channels.map((c,i)=>option(c.label,i)))
  $('channel').value=s.plot[0];$('budget').value='16';anchor=null
  if(q&&q.has('n')&&[4,8,16,32,64].includes(+q.get('n')))$('budget').value=q.get('n')
  if(q?.has('channel')&&d.channels[+q.get('channel')])$('channel').value=+q.get('channel')
  if(q?.has('point')&&Number.isInteger(+q.get('point'))&&+q.get('point')>=0&&+q.get('point')<=s.span[1]-s.span[0])anchor=+q.get('point')
  $('focus').setAttribute('aria-pressed','false')
  txt('sourceText',d.credit+'　'+d.record)
  txt('description',d.processing||d.units||d.summary)
  txt('scope',d.limit);txt('alignment',d.clock)
  $('dataset').href=d.url
  $('licence').href=d.id==='sim'||d.license==='Apache-2.0'?'../credits/apache.txt':d.id==='umi'?'../credits/umi.txt':d.licenseUrl
  txt('licence',d.license+' ↗')
  txt('columns',d.channels.map(c=>c.label+' ('+c.unit+') · '+c.key+' = '+(c.field||c.kind)).join('　/　'))
  inform(oldHand(d)?'当前为旧版预测。原片 360 帧中有 357 帧同时输出双手。':'',oldHand(d))
  markers();videos();selection();refresh()
  syncLink()
}
function markers(){
  const {d}=s,box=$('moments')
  box.replaceChildren()
  const btn=(name,fn)=>{add('button',box,name).onclick=fn}
  if(d.id==='hoi'){
    btn('选取力峰 97 行',()=>{span(335,431,[3.35,4.32]);locate(366)})
    btn('开门 6 秒',()=>{span(120,719,[1.2,7.2]);locate(366)})
    btn('关门 6 秒',()=>{span(1020,1619,[10.2,16.2]);peak()})
  }else if(d.id==='hand'){
    btn('交接 F160',()=>locate(160));btn('复查 F285',()=>locate(285))
    if(!oldHand(d))add('a',box,'同帧复核 ↗').id='handLink'
    else btn('切换当前预测',()=>change('hand',{q:new URLSearchParams({t:s.t,span:s.span.join(',')})}))
  }else if(d.id==='sim'){
    btn('比较左右夹爪',()=>{s.plot=[0,2];traces();refresh();syncLink()})
    add('a',box,'同任务策略实验 ↗').href='../learn/?task=transfer_cube'
  }else{
    btn('定位第二路峰值',()=>peak(1))
    if(d.events.length>1)for(const ev of d.events.slice(0,2)){
      btn(ev.label,()=>jump(ev.start))
    }else btn('当前时刻 ± 1 秒',()=>{
      const left=d.rows.findIndex(r=>r.t>=s.t-1),right=d.rows.findLastIndex(r=>r.t<=s.t+1)
      span(left,right)
    })
  }
}
function overlay(canvas,d,r){
  const g=canvas.getContext('2d'),K=d.geometry.views.right.K
  g.clearRect(0,0,640,480)
  for(const [side,color] of [['left','#86baff'],['right',mint]]){
    if(!r[side])continue
    const xy=r[side].map(([x,y,z])=>[K[0][0]*x/z+K[0][2],K[1][1]*y/z+K[1][2]])
    g.lineCap='round';g.lineJoin='round';g.beginPath()
    for(const root of [1,5,9,13,17]){
      g.moveTo(...xy[0]);for(let j=root;j<root+4;j++)g.lineTo(...xy[j])
    }
    g.moveTo(...xy[5]);for(const j of [9,13,17])g.lineTo(...xy[j])
    g.strokeStyle='#011723b0';g.lineWidth=6;g.stroke();g.strokeStyle=color;g.lineWidth=3;g.stroke()
    g.fillStyle='#fff';for(const [x,y] of xy){g.beginPath();g.arc(x,y,2.8,0,7);g.fill()}
  }
}
function clearTiles(){
  for(const {v} of s?.tiles||[])if(v){
    v.onerror=v.onloadedmetadata=v.onseeked=null
    v.pause();v.removeAttribute('src');v.load()
  }
  if(s)s.tiles=[]
  $('media').replaceChildren()
}
async function spatial(box,session){
  const d=session.d
  const canvas=add('canvas',box)
  canvas.setAttribute('aria-label','拖动旋转三维轨迹')
  if(d.id==='hand'){
    try{mesh??=await fetch('../data/hand/bottle.json').then(r=>r.json())}
    catch{if(box.isConnected)add('em',box,'几何文件暂不可用。');return}
  }
  if(!box.isConnected||session!==s)return
  const tile={draw:scene(canvas,d,mesh,()=>tile.draw(d.rows[s.i]))}
  s.tiles.push(tile);tile.draw(d.rows[s.i])
}
function videos(){
  pause();clearTiles()
  const {d,view}=s,media=$('media')
  const keys=+view===d.views.length?[0,+view]:view==='all'?({hoi:[0,1,3,2],hand:[0,2,4,5]})[d.id]||d.views.map((_,i)=>i):[+view]
  media.className=d.id+' n'+keys.length
  for(const i of keys){
    const item=d.views[i],box=add('div',media);box.className='tile'
    if(!item){spatial(box,s);add('span',box,'拖动旋转');continue}
    // In the four-panel layout the projection and its source share one decoder.
    if(d.current&&i===2&&keys.includes(0)){
      const canvas=add('canvas',box);canvas.width=640;canvas.height=480
      const src=s.tiles.find(tile=>tile.i===0).v
      const g=canvas.getContext('2d')
      const draw=r=>{
        if(src.readyState<2)return
        overlay(canvas,d,r);g.globalCompositeOperation='destination-over'
        g.drawImage(src,0,0,640,480);g.globalCompositeOperation='source-over'
      }
      canvas.style.touchAction='manipulation';canvas.style.cursor='pointer';canvas.onclick=toggle
      src.onseeked=src.onloadeddata=()=>{if(box.isConnected)draw(d.rows[s.i])}
      s.tiles.push({draw});add('span',box,item.label)
      continue
    }
    const v=add('video',box);v.muted=true;v.playsInline=true;v.preload='auto';v.setAttribute('aria-label',item.label)
    const tile={v,box,i}
    if(d.current&&i===2){
      const canvas=add('canvas',box);canvas.width=640;canvas.height=480;canvas.className='overlay'
      tile.draw=r=>overlay(canvas,d,r)
    }
    s.tiles.push(tile)
    add('span',box,item.label)
    tile.tag=add('em',box);tile.tag.hidden=true
    v.onloadedmetadata=()=>{v.playbackRate=s.speed;seekTile(tile)}
    v.onerror=()=>{tile.broken=true;tile.tag.hidden=false;tile.tag.textContent='未能解码';pause();inform('媒体未能载入。可切换视角，数值仍可查看。',true)}
    v.onclick=toggle
    v.src=new URL(item.file,folder(d.id))
  }
}
function seekTile(tile){
  const {d,i,clock}=s,r=d.rows[i]
  if(tile.draw)tile.draw(r)
  if(!tile.v||tile.broken)return
  const v=tile.v
  let time=r.t+.00015
  if(s.sync){
    const ix=frameFor(d,r,tile.i)[clock]
    tile.box.classList.toggle('missing',ix<0)
    tile.tag.hidden=plays
    tile.tag.classList.remove('early')
    if(ix<0){tile.tag.hidden=false;tile.tag.textContent='尚无源帧';return}
    const offset=(Number(d.views[tile.i].srcNs[ix])-Number(r.src))/1e6
    tile.tag.classList.toggle('early',offset<=0)
    tile.tag.textContent=signed(offset)+' ms'
    time=(ix+.1)/d.views[tile.i].fps
  }
  if(v.readyState>=1&&Math.abs(v.currentTime-time)>.00004)v.currentTime=Math.min(time,Math.max(0,v.duration-.0001))
}
function pause(){
  if(!plays)return
  plays=false;cancelAnimationFrame(anim)
  for(const tile of s.tiles)tile.v?.pause()
  txt('play','▶');$('play').setAttribute('aria-label','播放')
  refresh();syncLink()
}
function toggle(){plays?pause():play()}
function play(range=false){
  pause()
  if(s.tiles.some(tile=>tile.v&&!tile.v.readyState&&!tile.broken)){toast('正在载入画面，请稍后播放。');return}
  const [a,b]=range||s.focus?s.span:[0,s.d.rows.length-1]
  if(a===b){locate(a);return}
  if(range||s.i>=b||s.i<a)locate(a)
  const run=s,first=s.t,base=performance.now()
  const precision=s.sync&&s.clock==='past'
  for(const t of s.tiles)if(t.tag&&!t.broken)t.tag.hidden=true
  plays=true;txt('play','Ⅱ');$('play').setAttribute('aria-label','暂停')
  for(const {v,broken} of s.tiles)if(v&&!broken&&!precision){
    v.playbackRate=s.speed
    v.play().catch(e=>{if(s===run&&plays&&e.name!=='AbortError'){pause();toast('无法同时播放，可选单个视角。',true)}})
  }
  const tick=now=>{
    if(!plays||s!==run)return
    const t=first+Math.max(0,now-base)*s.speed/1000
    if(t>=s.d.rows[b].t){locate(b);return}
    const i=s.d.rows.indexOf(nearest(s.d,t))
    if(i!==s.i){
      s.t=t;s.i=i
      refresh(!precision)
      if(!precision)for(const {v,broken} of s.tiles)if(v&&!broken&&v.readyState>1&&!v.seeking&&Math.abs(v.currentTime-t)>.09)v.currentTime=t
    }
    anim=requestAnimationFrame(tick)
  }
  anim=requestAnimationFrame(tick)
}
function locate(i){
  pause()
  if(s.focus&&(i<s.span[0]||i>s.span[1])){s.focus=false;selection()}
  s.i=clamp(i,0,s.d.rows.length-1)
  s.t=s.d.rows[s.i].t
  refresh();syncLink()
}
function jump(t){locate(s.d.rows.indexOf(nearest(s.d,t)))}
function peak(j=0){
  const key=s.d.channels[s.plot[j]].key,[a,b]=s.span
  let best=-1
  for(let i=a;i<=b;i++){
    const v=s.d.rows[i][key]
    if(Number.isFinite(v)&&(best<0||v>s.d.rows[best][key]))best=i
  }
  if(best<0)return toast('选区内没有有效读数。',true)
  locate(best)
}
function differences(){
  const {d,i,clock,span}=s,h=d.id==='hoi'
  if(!s.offsets){
    s.offsets=[0,1].map((k)=>{
      const frames=d.views[k].srcNs
      return d.rows.map(row=>{
        const pair=frameFor(d,row,k),out={}
        for(const key of ['nearest','past'])out[key]=pair[key]<0?null:(+frames[pair[key]]-Number(row.src))/1e6
        return out
      })
    })
    txt('toffset','以当前'+(h?'力传感器':'手部跟踪')+'读数为基准。正值表示图像时间较晚，负值表示较早。切换为「只看过去」会回到不晚于读数的最后一帧。这里只比较源时间戳，未计传输延迟。')
  }
  if(!s.offsetUI){
    const holder=$('offsets');holder.replaceChildren()
    s.offsetUI=['相对时间',h?'外部 RGB':'外部视角',h?'指垫触觉':'第一视角'].map((label,j)=>{
      const line=add('div',holder);add('span',line,label)
      return ['nearest','past'].map((key,k)=>{
        const cell=add('span',line,j===0?['最近一帧','只看过去'][k]:'')
        cell.classList.toggle('chosen',key===clock)
        return cell
      })
    })
  }
  s.offsets.forEach((a,j)=>['nearest','past'].forEach((key,k)=>{
    const v=a[i][key];s.offsetUI[j+1][k].textContent=v==null?'暂无':signed(v)+' ms'
  }))
  if(!s.counted){
    const [a,b]=span,late=s.offsets.map(arr=>arr.slice(a,b+1).filter(o=>o.nearest>0).length)
    txt('offsetLegend','这 '+(b-a+1)+' 行中，最近的'+(h?' RGB 与触觉':'外部与第一视角')+'画面分别有 '+late[0]+' 和 '+late[1]+' 行晚于读数。')
    s.counted=true
  }
}
function traces(){
  const {d,plot,focus}=s
  const [a,b]=focus?s.span:[0,d.rows.length-1]
  const rows=d.rows.slice(a,b+1)
  s.time=rows.map(r=>r.t)
  s.trace=plot.map((ix,k)=>{
    const c=d.channels[ix],y=rows.map(r=>r[c.key])
    $('c'+k).value=ix
    return {c,y,bounds:extents(y)}
  })
  const [u,v]=s.trace
  if(u.c.unit===v.c.unit)u.bounds=v.bounds=extents([...u.y,...v.y])
}
function plot(){
  const {d,trace,i,span:[a,b],time,focus}=s
  const r=d.rows[i]
  trace.forEach(({c,y,bounds},k)=>{
    txt('v'+k,num(r[c.key])+(Number.isFinite(r[c.key])?' '+c.unit:''))
    graph($('p'+k),time,y,[time[0],time.at(-1),...bounds],[[y,k?amber:mint]],
      focus||b-a===d.rows.length-1?null:[d.rows[a].t,d.rows[b].t],i-(focus?a:0))
  })
}
function refresh(preview=false){
  const {d,i}=s,r=d.rows[i],n=d.rows.length
  for(const tile of s.tiles)if(!preview)seekTile(tile);else if(tile.draw)tile.draw(r)
  const now=seconds(r.t)
  $('scrub').value=i
  $('scrub').style.setProperty('--p',100*i/(n-1)+'%')
  txt('time',now+' / '+Number(d.duration.toFixed(2))+' s')
  txt('counter','行 '+(i+1)+' / '+n+(d.id==='hand'?' · F'+r.src:''))
  $('minus').disabled=i===0;$('plus').disabled=i===n-1
  txt('sync',plays?'播放预览 · 暂停对时':!r.valid?'本行有缺失':+s.view===d.views.length?'三维画面可旋转':s.sync?'已按源时间定位':'视频与数据按帧定位')
  if($('handLink'))$('handLink').href='../inspect/?frame='+r.src
  if(s.sync)differences()
  if($('raw').open)txt('json',JSON.stringify(r,null,2))
  plot()
}
function selection(){
  const {d,span:[a,b]}=s,n=d.rows.length
  s.counted=false
  $('begin').value=a;$('end').value=b
  $('scale').style.setProperty('--a',100*a/(n-1)+'%')
  $('scale').style.setProperty('--b',100*b/(n-1)+'%')
  $('focus').disabled=(a===0&&b===n-1)||b===a
  $('repeat').disabled=b===a
  if($('focus').disabled)s.focus=false
  $('focus').setAttribute('aria-pressed',s.focus)
  txt('focus',s.focus?'查看全图':'放大选区')
  txt('span',d.rows[a].t.toFixed(3)+' – '+seconds(d.rows[b].t)+' · '+(b-a+1)+' 行')
  traces();experiment()
}
function span(a,b,interval){
  pause()
  if(s.span[0]!==a||s.span[1]!==b){
    if(s.note)inform('选区已改变，请复核批注是否仍适用。',true)
    else if(!oldHand(s.d))inform('')
  }
  s.span=[a,b];s.interval=interval;anchor=null
  selection();refresh();syncLink()
}
function paintExperiment(){
  if(!fit)return
  const {t,y,u,a}=fit
  graph($('comparison'),t,y,[t[0],t.at(-1),...extents(y)],[[y,'#91a9ae'],[u.fit,amber,u.ids],[a.fit,mint,a.ids]],null,-1,true,anchor)
}
function experiment(){
  const rows=rowRange(s.d,s.span),n=+$('budget').value,channel=s.d.channels[+$('channel').value]
  const count=rows.filter(r=>!Number.isFinite(r[channel.key])).length
  const title=channel.label+' · '+channel.unit+'　/　'+rows.length+' 行　'
  fit=compare(rows,channel,n,anchor)
  $('result').hidden=$('exportFit').hidden=!fit
  $('valid').hidden=true
  if(!fit){
    if(count){
      let length=0,best=0,end=0
      for(let i=0;i<rows.length;i++){
        length=Number.isFinite(rows[i][channel.key])?length+1:0
        if(length>best){best=length;end=i}
      }
      if(best>n){
        $('valid').hidden=false
        txt('valid','选取连续有效的 '+best+' 行')
        $('valid').onclick=()=>{
          const first=s.span[0]+end-best+1
          span(first,first+best-1)
          if(s.i<first||s.i>=first+best)locate(first)
        }
      }
    }
    txt('summary',title+(count?count+' 行缺少读数，请更换信号或缩短选区。':'选区行数应多于保留点数，请减少点数或扩大选区。'));return
  }
  const {u,a,t,p,y}=fit
  txt('summary',title+'原始峰值 '+num(y[p])+' '+channel.unit+'，位于 '+seconds(t[p])+'。')
  $('undo').hidden=anchor==null
  $('manual').firstElementChild.textContent=anchor==null?'点击曲线选择一个时刻，让均匀方案优先保留这一行。':'优先保留 '+seconds(t[anchor])+' 的源读数，保留总数不变。'
  $('results').replaceChildren()
  for(const [name,stats] of [[anchor==null?'均匀保留':'均匀＋手选',u],['按误差补点',a]]){
    const tr=add('tr',$('results'))
    for(const val of [name,num(stats.loss),signed(stats.dt)+' ms',num(stats.mae)])add('td',tr,val)
  }
  $('sample').querySelector('.legend span:nth-child(2)').textContent=anchor==null?'均匀保留':'均匀＋手选'
  const diff=(x,y)=>Math.abs(x-y)<1e-10?'不变':x<y?'减小':'增大'
  txt('insight','改用按误差补点后，峰值损失'+diff(a.loss,u.loss)+'，峰时偏移的绝对值'+diff(Math.abs(a.dt),Math.abs(u.dt))+'，平均误差'+diff(a.mae,u.mae)+'。仅比较所选信号的离线重建。')
  paintExperiment()
}
function download(name,file,type='application/json'){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([file],{type}))
  a.download=name;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
function csv(name,rows){
  const cell=v=>'"'+String(v??'').replaceAll('"','""')+'"'
  download(name+'.csv','\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n','text/csv;charset=utf-8')
}
function save(kind){
  pause()
  try{
    const x=packClip(s.d,s),name=x.record+'-'+x.range.join('-')+(oldHand(s.d)?'-legacy-hand':'')
    if(kind==='csv'){
      const keys=['t','src','valid',...s.d.channels.map(c=>c.key)]
      if(x.rows[0].frame!=null)keys.push('frame')
      const vectors=['state','action'].filter(k=>Array.isArray(x.rows[0][k]))
      const header=['row_0','time_s','source_stamp','valid',...keys.slice(3),...vectors.flatMap(k=>x.rows[0][k].map((_,i)=>k+'_'+i))]
      csv(name,[header,...x.rows.map((r,i)=>[i+x.range[0],...keys.map(k=>r[k]),...vectors.flatMap(k=>r[k])])])
    }else{
      const legacy=kind==='legacy'
      download(name+(legacy?'-v1':'')+'.json',JSON.stringify(legacy?legacyClip(s.d,s):x))
    }
    inform('已生成 '+x.count+' 行'+(kind==='csv'?' CSV 分析表。':' JSON，可在本页载入复核。'))
  }catch(e){fail(e)}
}
$('exportFit').onclick=()=>{
  if(!fit)return
  const {rows,t,y,u,a,channel,n}=fit
  const keys=['row_0','time_s',channel.key,'uniform_or_manual','adaptive','kept_uniform_or_manual','kept_adaptive','manual_anchor']
  csv(s.d.id+'-'+s.span.join('-')+'-'+channel.key+'-'+n,[keys,...rows.map((r,i)=>[s.span[0]+i,t[i],y[i],u.fit[i],a.fit[i],+u.ids.includes(i),+a.ids.includes(i),+(i===anchor)])])
}
$('record').onchange=()=>change($('record').value)
$('view').onchange=()=>{s.view=$('view').value;videos();refresh();syncLink()}
$('clock').onchange=()=>{pause();s.clock=$('clock').value;s.offsetUI=null;refresh();syncLink()}
$('speed').onchange=()=>{pause();s.speed=+$('speed').value;syncLink()}
$('play').onclick=toggle
$('minus').onclick=()=>locate(s.i-1)
$('plus').onclick=()=>locate(s.i+1)
$('scrub').oninput=()=>locate(+$('scrub').value)
$('repeat').onclick=()=>play(true)
$('a').onclick=()=>span(s.i,Math.max(s.span[1],s.i))
$('b').onclick=()=>span(Math.min(s.span[0],s.i),s.i)
$('all').onclick=()=>span(0,s.d.rows.length-1)
$('begin').oninput=()=>{const a=Math.min(+$('begin').value,s.span[1]);span(a,s.span[1]);locate(a)}
$('end').oninput=()=>{const b=Math.max(+$('end').value,s.span[0]);span(s.span[0],b);locate(b)}
$('max').onclick=()=>peak()
$('focus').onclick=()=>{
  s.focus=!s.focus;selection()
  if(s.focus&&(s.i<s.span[0]||s.i>s.span[1]))locate(s.span[0])
  else refresh()
}
$('note').oninput=()=>{s.note=$('note').value}
for(const k of ['save','csv','legacy'])$(k).onclick=()=>save(k)
$('read').onclick=()=>{pause();$('file').click()}
$('file').onchange=async()=>{
  const file=$('file').files[0];$('file').value=''
  if(file)await change(null,{file})
}
$('share').onclick=async()=>{
  if(!s)return
  pause();const link=here()
  try{await navigator.clipboard.writeText(link);toast('已复制链接，不含批注。')}
  catch{prompt('复制此链接，不含批注',link)}
}
$('raw').ontoggle=()=>{if(s&&$('raw').open)txt('json',JSON.stringify(s.d.rows[s.i],null,2))}
for(let k=0;k<2;k++){
  $('c'+k).onchange=()=>{
    const j=+$('c'+k).value
    if(j===s.plot[1-k])s.plot[1-k]=s.plot[k]
    s.plot[k]=j
    $('channel').value=s.plot[0];anchor=null;traces();refresh();experiment();syncLink()
  }
}
for(const k of ['budget','channel'])$(k).onchange=()=>{experiment();syncLink()}
$('undo').onclick=()=>{anchor=null;experiment();syncLink()}
for(const name of ['p0','p1','comparison']){
  const canvas=$(name)
  const seek=e=>{
    if(!canvas.at)return
    const t=canvas.at(e.clientX-canvas.getBoundingClientRect().left)
    if(name==='comparison'&&fit){
      anchor=closest(fit.t,t);locate(s.span[0]+anchor);experiment();syncLink()
    }else jump(t)
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);seek(e)}
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))seek(e)}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
document.addEventListener('keydown',e=>{
  if(!s||e.metaKey||e.altKey||e.ctrlKey||e.target.closest('input,button,select,summary,a,textarea'))return
  if(e.key===' '){e.preventDefault();toggle()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();locate(s.i+(e.key==='ArrowLeft'?-1:1))}
})
let resize
window.addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(()=>{if(s){plot();paintExperiment()}},50)})
const q=new URLSearchParams(location.search),id=q.get('record')||q.get('sample')
change(Object.hasOwn(records,id)?id:'hoi',{q})
