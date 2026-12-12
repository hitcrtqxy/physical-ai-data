// Pure sample operations, shared with the non-interactive film render.
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
export function nearest(d,t){
 let i=0,j=d.rows.length-1
 while(i<j){let m=(i+j)>>1;if(d.rows[m].t<t)i=m+1;else j=m}
 // The video-aligned rows span [pts_i, pts_i+1). Only independent sensors use nearest time.
 if(!['hoi','bare'].includes(d.id))return d.rows[i>0&&d.rows[i].t>t+1e-7?i-1:i]
 return d.rows[i>0&&t-d.rows[i-1].t<=d.rows[i].t-t?i-1:i]
}
export function create(d,t=0){
 return {d,t,start:0,end:d.duration,channels:[0,1],view:0,mark:null,status:'',playing:false,mode:'信号'}
}
export function setRange(s,a,b){
 if(![a,b].every(Number.isFinite)||a<0||a>=b||b>s.d.duration||!s.d.rows.some(r=>r.t>=a&&r.t<b))throw Error('请选取至少一行，终点须晚于起点。')
 if(a!==s.start||b!==s.end){s.mark=null;s.status='选区已改 · 待确认'}
 s.start=a;s.end=b
}
export function action(s,op,label=''){
 const d=s.d
 if(op==='pick'){
  const zone=d.candidates?.[0]||phase(s)||d.events[0]
  if(zone){
   setRange(s,zone.start,zone.end)
   s.t=d.candidates?.length?d.rows.filter(x=>x.t>=s.start&&x.t<s.end).reduce((a,b)=>a.fn>b.fn?a:b).t:s.start
   s.status=d.candidates?.length?'候选区间 · 待复核':'已选中阶段'
  }else{setRange(s,Math.max(0,s.t-.5),Math.min(d.duration,s.t+.5))}
 }else if(op==='start')setRange(s,s.t,s.end)
 else if(op==='end')setRange(s,s.start,s.t)
 else if(op==='clear'){setRange(s,0,d.duration);s.status='已重置';s.mark=null}
 else if(op==='tag'){
  const title=label.trim()||'已复核区间'
  if(title.length>56)throw Error('标记最多 56 字')
  s.mark={start:s.start,end:s.end,label:title,kind:'人工复核'};s.status='已确认标记'
 }else if(op==='layer')s.mode=s.mode==='信号'?'字段':'信号'
 else if(op==='view')s.view=(s.view+1)%d.views.length
}
export function phase(s){return s.d.events.find(e=>e.start<=s.t&&e.end>s.t)}
export function pack(s){
 const {rows,...metadata}=s.d
 const records=rows.filter(r=>r.t>=s.start&&r.t<s.end)
 return {format:'operation-clip/1',id:s.d.id,record:s.d.record,interval:[s.start,s.end],timebase:'片内秒 [start,end)，src 定义见 clock',cursor:s.t,activeView:s.view,selectedChannels:s.channels.slice(),mark:s.mark,metadata,mediaRoot:'data/'+s.d.id+'/',rows:records}
}
export function restore(d,x){
 if(!x||x.format!=='operation-clip/1'||x.id!==d.id||!Number.isFinite(x.cursor)||x.cursor<0||x.cursor>d.duration||!Number.isInteger(x.activeView)||(!d.views[x.activeView]&&!(x.activeView===d.views.length&&['umi','hand','bare'].includes(d.id)))||!Array.isArray(x.selectedChannels)||x.selectedChannels.length!==2||x.selectedChannels.some(i=>!Number.isInteger(i)||!d.channels[i]))throw Error('文件或时钟无效')
 const s=create(d,x.cursor);setRange(s,...x.interval)
 s.channels=x.selectedChannels;s.view=x.activeView
 if(x.mark){if(typeof x.mark.label!=='string')throw Error('无效标记');action(s,'tag',x.mark.label)}
 const check=pack(s)
 for(const k of Object.keys(check))if(JSON.stringify(check[k])!==JSON.stringify(x[k]))throw Error('与原记录不一致，请检查 '+k)
 s.status='已重载 · '+x.rows.length+' 行一致';return s
}
export function stats(s){
 const r=s.d.rows.filter(r=>r.t>=s.start&&r.t<s.end),a=s.d.channels[s.channels[0]],v=r.map(x=>x[a.key]).filter(Number.isFinite)
 return {n:r.length,valid:r.filter(x=>x.valid).length,peak:v.length?Math.max(...v):null,desc:a.label,unit:a.unit}
}
export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]))
const mint='#65ebce',violet='#a5b3ff',white='#eff5f5',muted='#a1b3be',grid='#293a45',surface='#111c24',gold='#f5c473'
function text(x,y,str,sz=17,c=white,b=400,anc='start',mono=false){
 return '<text x="'+x+'" y="'+y+'" fill="'+c+'" font-weight="'+b+'" text-anchor="'+anc+'" font-size="'+sz+'"'+(mono?' font-family="DejaVu Sans Mono,monospace"':'')+'>'+esc(str)+'</text>'
}
function rect(x,y,w,h,c,r=0){return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>'}
function line(x,y,X,Y,c=grid,w=1){return '<path d="M'+x+' '+y+'L'+X+' '+Y+'" fill="none" stroke="'+c+'" stroke-width="'+w+'"/>'}
function tap(op,body,label=op){return '<g data-act="'+op+'" role="button" tabindex="0" aria-label="'+esc(label)+'" style="cursor:pointer">'+body+'</g>'}
function btn(x,y,w,title,op,style=0){
 return tap(op,rect(x,y,w,40,['#233440',mint,'#1b3b39'][style],7)+text(x+w/2,y+26,title,16,[white,'#0a2220',mint][style],600,'middle'),title)
}
function svg(w,h,content){return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" font-family="Noto Sans CJK SC, PingFang SC, Microsoft YaHei, sans-serif">'+content+'</svg>'}
const fmt=t=>t.toFixed(3)
const pathCache=new WeakMap()
function wave(d,key,x,y,w,h,t,accent){
 const cache=pathCache.get(d)||new Map();pathCache.set(d,cache)
 const id=[key,x,y,w,h].join(',')
 const mapX=f=>x+w*f/d.duration
 if(!cache.has(id)){
  const vals=d.rows.map(r=>r[key]).filter(Number.isFinite),lo=Math.min(...vals),hi=Math.max(...vals)
  const mapY=v=>y+h-6-(h-12)*(v-lo)/(hi-lo||1)
  let path='',prev=false
  for(const r of d.rows){
   if(Number.isFinite(r[key])){
    path+=(prev?'L':'M')+mapX(r.t).toFixed(1)+' '+mapY(r[key]).toFixed(1)
    prev=true
   }else prev=false
  }
  cache.set(id,{path,mapY})
 }
 const {path,mapY}=cache.get(id);let b=''
 for(let i=0;i<4;i++)b+=line(x,y+h*i/3,x+w,y+h*i/3)
 for(let i=1;i<9;i++)b+=line(x+w*i/9,y,x+w*i/9,y+h)
 if(d.candidates)for(const z of d.candidates)b+=rect(mapX(z.start),y,w*(z.end-z.start)/d.duration,h,'#21443f')
 const r=nearest(d,t),cx=mapX(t)
 b+='<path d="'+path+'" stroke="'+accent+'" fill="none" stroke-width="1.85" stroke-linejoin="round"/>'+line(cx,y-2,cx,y+h+2,white,1.5)
 if(Number.isFinite(r[key]))b+='<circle cx="'+cx+'" cy="'+mapY(r[key])+'" r="4" fill="'+white+'"/>'
 return tap('seek',b+rect(x,y,w,h,'transparent'),'定位曲线')
}
export function panel(s,narrow=false){
 const d=s.d,r=nearest(d,s.t),W=narrow?560:1120,H=narrow?1030:620,dx=narrow?22:585,dy=narrow?413:75
 const X=t=>22+t/d.duration*(W-44)
 const v=d.views[s.view],metric=stats(s),p=phase(s)
 let b=rect(0,0,W,H,surface,13)
 b+=text(22,42,d.title,24,white,700)+text(W-22,40,d.source+'   /   '+d.body,18,mint,600,'end')+line(20,62,W-20,62)
 b+=rect(22,78,516,310,'#060e14',6)
 b+=text(dx,dy+24,s.mode==='信号'?'时间序列':'采样行',19,white,700)+text(dx+143,dy+23,r.valid?'有效':'部分缺失',15,r.valid?mint:gold)
 b+=btn(W-139,dy-3,117,s.mode==='信号'?'原始字段':'信号曲线','layer',2)
 if(s.mode==='信号'){
  for(let i=0;i<2;i++){
   const a=d.channels[s.channels[i]],c=i?violet:mint,h=dy+76+i*132
   b+=text(dx,h,a.label+'  ·  '+a.kind,17,muted)
   b+=text(W-22,h,(Number.isFinite(r[a.key])?Number(r[a.key].toPrecision(5)):'—')+' '+a.unit,19,c,600,'end')
   b+=wave(d,a.key,dx,h+15,W-dx-22,85,s.t,c)
  }
 }else{
  const fields=d.id==='hoi'?['src','rgbNs','digitNs','fx','fy','fz','fn'].map(k=>[k,r[k]]):[['src',r.src],['t',fmt(r.t)+' s'],...Object.entries(r).filter(([k])=>k!=='src'&&k!=='t'&&k!=='valid')].slice(0,7)
  fields.forEach(([k,z],i)=>{
   b+=text(dx,dy+74+i*36,k,16,muted,400,'start',true)+text(W-22,dy+74+i*36,Array.isArray(z)?'['+z.length+'] '+JSON.stringify(z).slice(0,22)+'…':String(z).slice(0,26),16,i<2?mint:white,500,'end',true)
  })
 }
 const y=dy+333
 b+=btn(22,y,75,s.playing?'暂停':'播放','play',1)+text(112,y+26,fmt(s.t)+' / '+d.duration.toFixed(2)+' s',16,white,500,'start',true)
 b+=text(narrow?W-22:445,y+26,p?p.label:(d.events.length?'无阶段':'未标阶段'),16,p?gold:muted,500,narrow?'end':'start')
 if(!narrow)b+=text(W-22,y+26,v?.label||'三维视图',16,muted,500,'end')
 b+=rect(22,y+56,W-44,22,'#263947',4)
 for(const e of d.events)b+=rect(X(e.start),y+56,Math.max(1,X(e.end)-X(e.start)-2),22,e===p?'#307267':'#405362',4)
 b+=rect(22,y+82,W-44,4,grid)+rect(X(s.start),y+82,X(s.end)-X(s.start),4,mint)
 b+=line(X(s.t),y+49,X(s.t),y+90,white,2)+rect(X(s.t)-5,y+46,10,7,white,2)
 b+=tap('timeline',rect(17,y+41,W-34,54,'transparent'),'定位片段')
 const selection=fmt(s.start)+' – '+fmt(s.end)+' s'
 b+=text(22,y+119,'选区  '+selection,17,white,500)+text(narrow?W-22:307,y+119,metric.valid+' / '+metric.n+' 行有效',16,muted,400,narrow?'end':'start')
 const label=s.mark?'人工复核 · '+s.mark.label.slice(0,narrow?8:11):d.candidates?'阴影 · 受力变化候选':'原始数据保留'
 b+=text(narrow?22:580,y+(narrow?154:119),label,16,s.mark?gold:muted,500)
 b+=text(W-22,y+(narrow?154:119),s.status,16,mint,500,'end')
 const choices=[[d.candidates?'定位候选':'选择区间','pick',2],['设为起点','start'],['设为终点','end'],['重置','clear'],['确认标记','tag',2],['导出 JSON','save',1],['重新载入','load']]
 choices.forEach(([name,key,style],i)=>{
  const row=narrow&&i>=4,ww=narrow?(row?166:123):146
  b+=btn(22+(i-(row?4:0))*(ww+(narrow?8:9)),y+(narrow?180:145)+(row?49:0),ww,name,key,style)
 })
 return {svg:svg(W,H,b),W,H,media:[22,78,516,310],graph:[dx,W-22],track:[22,W-22]}
}
export const mods=['视频','深度','手部','物体','肌电','惯性','力矩','触觉','末端','状态','动作','阶段']
export function matrix(cat,selected){
 const w=1120,h=100+cat.length*57
 let b=rect(0,0,w,h,surface,12)+text(22,43,'操作记录',20,white,700)+text(280,43,'本体',17,muted)
 mods.forEach((x,j)=>{b+=text(382+j*61,43,x==='力矩'?'F/T':x,17,muted,500,'middle')})
 cat.forEach((s,i)=>{
  const y=67+i*57,o=s.id===selected
  let r=rect(10,y,1100,55,o?'#183637':surface,6)+line(18,y+55,1101,y+55)+text(24,y+35,s.title,18,o?mint:white,600)+text(280,y+34,s.body,16,muted)
  mods.forEach((k,j)=>{const x=382+j*61;r+=s.modalities.includes(k)?rect(x-7,y+21,14,14,mint,3):line(x-5,y+28,x+5,y+28,'#536574',2)})
  b+=tap('open-'+s.id,r,s.title)
 })
 return svg(w,h,b)
}
// Stopped media uses the recorded nearest source frame. The sensor cursor stays unrounded.
export function mediaTime(d,view,t){
 const a=d.views[view]
 if(!a?.srcNs||!['hoi','bare'].includes(d.id))return t
 const r=nearest(d,t),k=d.id==='hoi'&&[1,2].includes(view)?'digitNs':d.id==='bare'&&view===1?'egoNs':'rgbNs'
 const i=a.srcNs.indexOf(r[k]);if(i<0)throw Error('媒体缺少对应时钟')
 return (i+.1)/a.fps
}
