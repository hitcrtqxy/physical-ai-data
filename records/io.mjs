// One row domain for all records. [first,last] are zero-based and inclusive.
// operation-clip/1 uses seconds [start,end), preserve its exact bounds where supplied.
import {create, restore, pack, setRange, action} from '../core.mjs'

export const records = {
  hoi:['开合衣柜',3.643121058], hand:['交接白瓶',160/30], emg:['整理衣物',7.2],
  umi:['双夹具折衣',8.1], bare:['徒手关门',1.74], robot:['摆放烛台',6.5],
  battery:['安装电池',4.26], tape:['胶带封盒',6.68], towel:['撕厨房纸',4.96],
  fork:['餐叉摆盘',5.66], cabinet:['双臂提锅',4.48], sim:['交接方块',4.7]
}
const extra = ['battery','tape','towel','fork','cabinet']
export const geometry = id => ['hand','bare','umi'].includes(id)
export const oldHand = d => d.id==='hand' && !d.current
export const canLegacy = d => !extra.includes(d.id) && (d.id!=='hand'||!d.current)
export const folder = id => new URL('../'+(extra.includes(id)?'atlasx':'data')+'/'+id+'/',import.meta.url)
const cache = new Map()
const check = (ok,msg) => {if(!ok)throw Error(msg)}
const read = async path => {
  let url=path.href
  if(!cache.has(url)) cache.set(url,fetch(url).then(r=>{
    check(r.ok,'未能读取公开记录，请重试。')
    return r.json()
  }).catch(e=>{cache.delete(url);throw e}))
  return cache.get(url)
}
export async function loadRecord(id,legacy=false){
  check(Object.hasOwn(records,id),'未知的记录。')
  const data=read(new URL('sample.json',folder(id)))
  if(id!=='hand'||legacy) return data
  const [d,m]=await Promise.all([data,read(new URL('../hand-motion.json',import.meta.url))])
  check(m.split==='train'&&m.fps===30&&m.rows.length===360&&d.rows.length===360&&
    m.rows.every((r,i)=>r.src===i&&r.left?.length===21&&r.right?.length===21&&Math.abs(d.rows[i].t-r.t)<1e-6),
    '手部预测与公开记录不匹配。')
  return {...d,current:true,
    record:'HO-Cap subject_8 / 20231024_180111 · 0–359 帧 · hand-motion.json · train',
    credit:'Jikai Wang 等 · HO-Cap (NeurIPS 2025)。手部预测来自 HAND 研究，瓶体参考来自 HO-Cap。页面按源帧合并两者，叠加关节投影。',
    processing:'训练样本离线预测，360 帧均有两手关节输出。食指与瓶体参考原点的距离以毫米表示。有效行数只描述输出完整性。',
    views:d.views.map((v,i)=>i===2?{label:'俯拍 · 关节投影',file:'main.mp4'}:v),
    rows:d.rows.map(({quality,...r},i)=>({...r,...m.rows[i]}))}
}
export const isPair=(s,n,ordered=false)=>Array.isArray(s)&&s.length===2&&s.every(i=>Number.isInteger(i)&&i>=0&&i<n)&&(!ordered||s[0]<=s[1])
export const validView=(d,v)=>v==='all'||(typeof v==='string'&&(/^(0|[1-9][0-9]*)$/).test(v)&&+v<d.views.length+(geometry(d.id)?1:0))
export function validRange(d,span,interval){
  if(!isPair(span,d.rows.length,true)||!Array.isArray(interval)||interval.length!==2||!interval.every(Number.isFinite)) return false
  const [a,b]=span,[start,end]=interval,r=d.rows
  return start>=0 && end<=d.duration && r[a].t>=start && r[b].t<end && (a===0||r[a-1].t<start) && (b===r.length-1||r[b+1].t>=end)
}
const revision = d=>d.id==='hand'?(oldHand(d)?'data/hand/sample.json':'hand-motion.json'):(extra.includes(d.id)?'atlasx':'data')+'/'+d.id+'/sample.json'
export function packClip(d,opts={}){
  let {t,span=[0,d.rows.length-1],plot=[0,1],view='all',note='',speed=1,clock='nearest',interval}=opts
  check(isPair(span,d.rows.length,true),'行号范围无效。')
  const [a,b]=span,rows=d.rows.slice(a,b+1)
  t??=rows[0].t
  interval??=[a?rows[0].t:0,d.rows[b+1]?.t??d.duration]
  check(validRange(d,span,interval),'区间与行号不一致。')
  check(isPair(plot,d.channels.length)&&validView(d,String(view))&&Number.isFinite(t)&&t>=0&&t<=d.duration&&
    [.25,.5,1,1.5,2].includes(+speed)&&['nearest','past'].includes(clock)&&
    (clock==='nearest'||['hoi','bare'].includes(d.id)),'视角、时钟或信号配置无效。')
  check(typeof note==='string'&&note.length<=500,'批注最多 500 个字符。')
  return {format:'physical-ai.review/2', record:d.id, revision:revision(d), origin:d.record, source:d.source,
    sourceURL:d.url,credit:d.credit,license:d.license,clock:d.clock,limit:d.limit,
    range:span,rangeType:'zero-based inclusive rows', interval,intervalType:'seconds [start,end)',
    timeSeconds:[rows[0].t,rows.at(-1).t], count:rows.length,note,channels:d.channels,
    display:{t,plot,view:String(view),speed:+speed,clock},rows}
}
export function legacyClip(d,opts){
  const x=packClip(d,opts)
  check(canLegacy(d),'旧工作区不支持该记录版本。')
  check(x.note.length<=56,'旧格式的批注最多 56 个字符。')
  const s=create(d,x.display.t)
  setRange(s,...x.interval)
  if(x.note.trim())action(s,'tag',x.note.trim())
  s.channels=x.display.plot
  s.view=x.display.view==='all'?0:+x.display.view
  return pack(s)
}
// Compare structure independent of JSON object key order.
const same=(a,b)=>a===b||!!a&&!!b&&typeof a==='object'&&typeof b==='object'&&
  Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&
  Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]))
export async function openClip(x){
  check(x&&typeof x==='object','无法读取 JSON。')
  if(x.format==='operation-clip/1'){
    const d=await loadRecord(x.id,true)
    check(canLegacy(d),'旧工作区未收录该记录。')
    const s=restore(d,x)
    const a=d.rows.findIndex(r=>r.t>=s.start)
    return {d,t:s.t,span:[a,a+x.rows.length-1],interval:[s.start,s.end],plot:s.channels,
      view:String(s.view),note:s.mark?.label||'',speed:1,clock:'nearest',format:x.format}
  }
  check(['physical-ai.review/1','physical-ai.review/2'].includes(x.format),'请选择本工作区、旧首页或旧工作区导出的公开片段。')
  const d=await loadRecord(x.record,x.format==='physical-ai.review/2'&&x.revision==='data/hand/sample.json')
  const opts={span:x.range,note:x.note}
  if(x.format==='physical-ai.review/2')Object.assign(opts,{t:x.display?.t,plot:x.display?.plot,view:x.display?.view,speed:x.display?.speed,clock:x.display?.clock,interval:x.interval})
  const y=packClip(d,opts)
  if(x.format==='physical-ai.review/2'){
    check(same(y,x),'文件与来源或视图设置不一致，已取消载入。')
  }else{
    for(const k of ['record','source','sourceURL','license','range','timeSeconds','count','channels','rows']){
      check(same(y[k],x[k]),'内容与原记录不一致，无法核对 '+k)
    }
    check(x.origin===(d.id==='hand'?'HO-Cap train · offline HAND prediction and object reference':'published excerpt'),'来源描述与原记录不一致。')
    // Parse display options only. Imported URLs are never opened.
    try{
      const params=new URL(x.permalink).searchParams
      const p=(params.get('plot')||'').split(',').map(Number)
      if(isPair(p,d.channels.length))y.display.plot=p
      const t=Number(params.get('t'))
      if(params.has('t')&&t>=0&&t<=d.duration)y.display.t=t
      if(validView(d,params.get('view')))y.display.view=params.get('view')
      if([.25,.5,1,1.5,2].includes(+params.get('speed')))y.display.speed=+params.get('speed')
    }catch{}
  }
  return {d,...y.display,span:y.range,interval:y.interval,note:y.note,format:x.format}
}
