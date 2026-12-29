const pool=new Map()
const scales=[6000,6000,6000,6000,6000,250000,250000]
scales.push(...scales,10000,10000,10000,30000,30000,30000,30000,50,50,50,50,50)
export async function path(mode,seed){
 const key=mode==='timing'?'timing.bin':mode+'-'+(seed>=13000?'wide':'test')+'.bin'
 if(!pool.has(key))pool.set(key,fetch(key).then(async r=>{
  if(!r.ok)throw new Error(key);const raw=await r.arrayBuffer()
  if(raw.byteLength!==(mode==='timing'?876928:707200))throw new Error('Invalid trajectory')
  return new DataView(raw)
 }).catch(e=>{pool.delete(key);throw e}))
 const blob=await pool.get(key)
 return Array.from({length:136},(_,i)=>scales.map((s,j)=>blob.getInt16((((mode==='timing'?seed:seed%100)*136+i)*26+j)*2,true)/s))
}
export async function createStage(canvas){
 try{
  if(!canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true}))throw Error('no 3D')
  return (await import('./stage.mjs')).stage(canvas)
 }catch(err){
  console.warn(err)
  const cv=document.createElement('canvas');cv.className=canvas.className;canvas.replaceWith(cv)
  const c=cv.getContext('2d')
  cv.width=960;cv.height=576
  function draw(r){
   c.clearRect(0,0,960,576)
   c.fillStyle='#a5bacc';c.font='21px sans-serif'
   c.fillText('侧视投影 · 此设备未启用 3D',25,40)
   c.fillStyle='#395563';c.fillRect(30,476,900,28)
   for(let side=0;side<2;side++){
    let j=side*7,x=.545*(2*side-1),z=.135
    const xp=()=>x*670+480,yp=()=>476-z*670
    c.strokeStyle=side?'#61baff':'#58ffce';c.lineWidth=26;c.lineCap='round'
    c.beginPath();c.moveTo(xp(),476);c.lineTo(xp(),yp())
    for(let a of [r[j+1],r[j+1]+r[j+2]]){
      x+=Math.cos(a)*Math.cos(r[j])*.326;z+=Math.sin(a)*.326;c.lineTo(xp(),yp())
    }
    c.stroke();c.beginPath();c.lineWidth=19;c.moveTo(xp(),yp());c.lineTo(xp(),yp()+87);c.stroke()
   }
   c.fillStyle='#ffb558';c.fillRect(480+670*r[14]-80,476-r[16]*670-20,160,40)
  }
  return {draw,view(){},fallback:true}
 }
}
