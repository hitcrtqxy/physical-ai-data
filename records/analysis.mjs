// All proposed points are retained source rows. Linear interpolation is applied to the signal only.
const maxIndex=(a)=>a.reduce((j,v,i)=>v>a[j]?i:j,0)
export function compare(rows,channel,n,anchor=null){
  const m=rows.length,t=rows.map(r=>r.t),y=rows.map(r=>r[channel.key])
  if(n>=m||n<3||y.some(v=>!Number.isFinite(v)))return null
  const p=maxIndex(y)
  const evaluate=ids=>{
    const fit=[],errors=[]
    for(let i=0,k=0;i<m;i++){
      if(i>ids[k+1])k++
      const a=ids[k],b=ids[k+1]
      const v=i===a||i===b?y[i]:y[a]+(y[b]-y[a])*(t[i]-t[a])/(t[b]-t[a])
      fit.push(v)
      errors.push(Math.abs(v-y[i]))
    }
    const j=maxIndex(fit)
    return {fit,ids,errors,loss:y[p]-fit[j],dt:(t[j]-t[p])*1000,mae:errors.reduce((a,b)=>a+b)/m}
  }
  const uniform=Array.from({length:n},(_,i)=>Math.round(i*(m-1)/(n-1)))
  if(Number.isInteger(anchor)&&anchor>=0&&anchor<m&&!uniform.includes(anchor)){
    let closest=1
    for(let i=2;i<uniform.length-1;i++)if(Math.abs(t[uniform[i]]-t[anchor])<Math.abs(t[uniform[closest]]-t[anchor]))closest=i
    uniform[closest]=anchor
  }
  const adaptive=[0,m-1]
  while(adaptive.length<n){
    const {errors}=evaluate(adaptive)
    for(const k of adaptive)errors[k]=-1
    adaptive.push(maxIndex(errors))
    adaptive.sort((a,b)=>a-b)
  }
  return {rows,t,y,p,u:evaluate(uniform),a:evaluate(adaptive),n,anchor,channel}
}
export function frameFor(d,row,i){
  const v=d.views[i],track=d.id==='hoi'&&[1,2].includes(i)?'digitNs':d.id==='bare'&&i===1?'egoNs':'rgbNs'
  const n=v.srcNs.indexOf(row[track])
  let lo=-1,hi=v.srcNs.length
  while(hi-lo>1){
    const mid=(lo+hi)>>1
    if(+v.srcNs[mid]<=+row.src)lo=mid
    else hi=mid
  }
  return {past:lo,nearest:n}
}
export const mint='#7cead1',amber='#ffbf7c'
const muted='#91a9ae'
export const num=x=>Number.isFinite(x)?Number(x.toPrecision(4)).toString():'缺失'
export const signed=x=>(x>0?'+':'')+x.toFixed(2)
export function graph(canvas,t,y,domain,lines,selected,loc,fit=false,anchor=null){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(w<5||h<5)return
  const ratio=Math.min(window.devicePixelRatio||1,2)
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
  }
  const c=canvas.getContext('2d')
  c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h)
  const [t0,t1,lo,hi]=domain
  const left=50,right=w-11,top=10,bottom=h-23
  c.font='10px SFMono-Regular,Consolas,monospace'
  const X=t=>left+(right-left)*(t-t0)/(t1-t0||1),Y=v=>bottom-(bottom-top)*(v-lo)/(hi-lo||1)
  canvas.at=x=>t0+(t1-t0)*Math.min(1,Math.max(0,(x-left)/(right-left)))
  const line=(x1,y1,x2,y2,col,width=1)=>{
    c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=col;c.lineWidth=width;c.stroke()
  }
  const dot=(x,y,col,r)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill()
    c.strokeStyle='#071418';c.lineWidth=1;c.stroke()
  }
  c.fillStyle=muted;c.textAlign='right';c.textBaseline='middle'
  const ny=h<100?2:4
  for(let i=0;i<=ny;i++){
    const v=lo+(hi-lo)*i/ny
    c.fillText(num(v),left-6,Y(v),left-8);line(left,Y(v),right,Y(v),'#223a41')
  }
  const nx=w<390?3:w<730?5:8
  for(let i=0;i<=nx;i++){
    const ti=t0+(t1-t0)*i/nx
    c.textAlign=i===nx?'right':i===0?'left':'center'
    c.fillText(+ti.toFixed(3)+'s',X(ti),h-8)
    line(X(ti),top,X(ti),bottom,'#23393e')
  }
  if(selected){
    const x1=X(selected[0]),x2=X(selected[1])
    c.fillStyle='#7cead111';c.fillRect(x1,top,x2-x1,bottom-top)
    for(const x of [x1,x2])line(x,top,x,bottom,'#75ebc84d')
  }
  for(const [values,col,ids] of lines){
    let pen=false
    c.beginPath()
    for(let i=0;i<t.length;i++){
      const v=values[i]
      if(!Number.isFinite(v)){pen=false;continue}
      const x=X(t[i]),yy=Y(v)
      if(pen)c.lineTo(x,yy);else c.moveTo(x,yy)
      pen=true
    }
    c.lineWidth=fit&&!ids?2:1.7;c.strokeStyle=col;c.stroke()
    if(ids)for(const i of ids)dot(X(t[i]),Y(y[i]),col,w<475&&ids.length>24?2:3.4)
  }
  if(loc>=0&&loc<t.length){
    const x=X(t[loc]);line(x,top,x,bottom,'#effffece')
    if(Number.isFinite(y[loc]))dot(x,Y(y[loc]),'#fff',4.5)
  }
  if(anchor!==null){
    const x=X(t[anchor]);line(x,top,x,bottom,amber,1.5);dot(x,Y(y[anchor]),amber,5.5)
  }
}
