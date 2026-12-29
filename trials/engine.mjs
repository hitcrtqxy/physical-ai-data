/* No dependencies. Rendering and CSV export share the exact same functions.
   A separate implementation in reproduce.py verifies every row. */
export const cases = {
 open:'开柜门', close:'关柜门', battery:'装电池', cabinet:'提汤锅',
 fork:'摆餐叉', tape:'取胶带', towel:'撕厨房纸'
}
export const budgets=[8,16,32]
export const methods=['uniform','change','insert_peak']
export const file=id=>(id==='open'||id==='close')?'data/hoi/sample.json':'atlasx/'+id+'/sample.json'
export const minIndex=a=>a.reduce((i,v,j)=>v<a[i]?j:i,0)
export const maxIndex=a=>a.reduce((i,v,j)=>v>a[i]?j:i,0)
export const closest=(xs,x)=>minIndex(xs.map(v=>Math.abs(v-x)))
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
const seq=(n,f)=>Array.from({length:n},(_,i)=>f((i+.5)/n))
export function interp(x,xs,ys){
 if(x<=xs[0])return ys[0]
 if(x>=xs.at(-1))return ys.at(-1)
 let lo=0,hi=xs.length-1
 while(hi-lo>1){const m=(lo+hi)>>1;if(xs[m]<x)lo=m;else hi=m}
 return ys[lo]+(ys[hi]-ys[lo])*(x-xs[lo])/(xs[hi]-xs[lo])
}
export function evaluate(base,xs){
 const {t,y,peak}=base
 const ys=xs.map(x=>interp(x,t,y))
 const fit=t.map(x=>interp(x,xs,ys))
 const errors=fit.map((v,i)=>Math.abs(v-y[i]))
 const worst=maxIndex(errors), top=Math.max(...ys)
 return {xs,ys,fit,errors,mae:mean(errors),top,loss:Math.max(0,peak-top),worst,max:errors[worst]}
}
export function insert(row,idx){
 const xs=[...row.uniform.xs], replaced=closest(xs,row.t[idx])
 xs[replaced]=row.t[idx]
 return {...evaluate(row,xs),replaced,idx}
}
export function calc(id,d,n){
 const src=file(id), force=src.startsWith('data/'), unit=force?'N':'native', key=force?'fn':'abs(rs-rc)'
 const start=({open:1.2,close:10.2})[id]??(d.duration-6)/2, end=start+6
 const rows=d.rows.filter(r=>r.t>=start&&r.t<end),t=rows.map(r=>r.t),y=rows.map(r=>force?r.fn:Math.abs(r.rs-r.rc))
 if(rows.length!==(force?600:300)||rows.some((r,i)=>!r.valid||!Number.isFinite(y[i])||(i&&r.t<=t[i-1])))throw Error('样本行数、顺序或有效性已变化')
 const p=maxIndex(y), peak=y[p]
 const base={id,src,force,unit,key,start,end,n,rows,t,y,p,peak,d}
 const diff=t.map(x=>Math.abs(interp(x+.06,t,y)-interp(x-.06,t,y)))
 const sq=diff.map((_,i)=>(diff.slice(Math.max(0,i-5),i+6).reduce((a,b)=>a+b,0)/11)**2)
 const floor=mean(sq)*.08
 let sum=0,weights=sq.map(k=>{sum+=k+floor;return sum-(k+floor)/2})
 weights=weights.map(w=>w/sum)
 base.uniform=evaluate(base,seq(n,q=>start+6*q))
 base.change=evaluate(base,seq(n,q=>interp(q,weights,t)))
 base.insert_peak=insert(base,p)
 return base
}
export function summaryRows(all){
 const rows=[['case','source_file','signal','unit','start_s','end_exclusive_s','rows','budget','method','reference_peak','reference_peak_s','retained_peak','retained_peak_s','peak_shift_s','peak_loss','mae','worst_abs_error','worst_error_s','point_times_s','point_values']]
 for(const r of all)for(const m of methods){
  const a=r[m], join=v=>v.map(x=>x.toFixed(9)).join('|')
  rows.push([r.id,r.src,r.key,r.unit,r.start,r.end,r.t.length,r.n,m,r.peak,r.t[r.p],a.top,a.xs[maxIndex(a.ys)],a.xs[maxIndex(a.ys)]-r.t[r.p],a.loss,a.mae,a.max,r.t[a.worst],join(a.xs),join(a.ys)])
 }
 return rows
}
export function detailRows(r,manual){
 const rows=[['case','source_file','unit','budget','signal','t_s','source_time','source_unit','value','uniform','change','peak_or_manual','replaced_at_s']]
 r.t.forEach((t,i)=>rows.push([r.id,r.src,r.unit,r.n,r.key,t,r.rows[i].src,r.force?'ns':'s',r.y[i],r.uniform.fit[i],r.change.fit[i],manual.fit[i],r.t[manual.idx]]))
 return rows
}
