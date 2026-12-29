const colors=['#ffc17a','#67ebcf']
export const names=['均匀选样','接触切换加密']
const pct=x=>Math.abs(x-.95)<.00051?(x>.95?'>95%':x<.95?'<95%':'95%'):(100*x).toFixed(1)+'%'
let table
export async function results(){
 if(table)return table
 const res=await fetch(new URL('results.csv',import.meta.url))
 if(!res.ok)throw Error('CSV')
 const lines=(await res.text()).trim().split(/\r?\n/).slice(1)
 if(lines.length!==600) throw Error('results')
 const out=new Map()
 for(const l of lines){
  const [name,i,k,s,n,b,e]=l.split(','),key=i+'-'+k,a=out.get(key)||{i:+i,k:+k,arms:[]}
  a.arms[+(name==='edge')]={ok:+s,steps:+n,best:+b,end:+e}
  out.set(key,a)
 }
 if(out.size!==300||[...out.values()].some(x=>!x.arms[0]||!x.arms[1]))throw Error('pairs')
 return table=[...out.values()].map(x=>({...x,type:x.arms[0].ok+''+x.arms[1].ok}))
}
const packs={}
async function readTraces(pair){
 const {i,k,arms}=pair
 if(!packs[i]){
  const res=await fetch(new URL(i+'.bin',import.meta.url))
  if(!res.ok) throw Error('trace')
  packs[i]=new DataView(await res.arrayBuffer())
 }
 const f=packs[i]
 const arr=arms.map((arm,j)=>{
  const n=2*(k-3000)+j,start=f.getUint32(n*4,true)+804,end=f.getUint32(n*4+4,true)+804
  if(end-start!==12*(arm.steps+1))throw Error('length')
  const frames=[]
  for(let p=start;p<end;p+=12)frames.push([0,2,4,6].map(t=>f.getInt16(p+t,true)/32).concat(f.getUint16(p+8,true)/1e4,f.getUint16(p+10,true)/6e4))
  return frames
 })
 return arr
}
function block(c,x,y,t,col,goal=false){
 c.save();c.translate(x,y);c.rotate(t)
 c.beginPath();c.moveTo(-60,0);for(const [a,b] of [[60,0],[60,30],[15,30],[15,120],[-15,120],[-15,30],[-60,30]])c.lineTo(a,b)
 c.closePath();c.fillStyle=col+(goal?'20':'c3');c.fill();c.strokeStyle=goal?'#ecf7ffe5':col;c.lineWidth=2.25
 if(goal)c.setLineDash([6,5])
 c.stroke()
 if(!goal){c.beginPath();c.arc(0,15,4,0,7);c.fillStyle='#152831';c.fill()}
 c.restore()
}
export function surface(el,rows,pos,j){
 const w=el.width,h=el.height,c=el.getContext('2d'),a=rows[pos],color=colors[j]
 c.save();c.clearRect(0,0,w,h);c.scale(w/512,h/512)
 const g=c.createRadialGradient(256,230,8,256,230,338)
 g.addColorStop(0,'#1b2c39');g.addColorStop(1,'#0b151d')
 c.fillStyle=g;c.fillRect(0,0,512,512)
 c.fillStyle='#385260'
 for(let x=16;x<512;x+=24)for(let y=16;y<512;y+=24)c.fillRect(x,y,1.8,1.8)
 c.strokeStyle='#475b65';c.lineWidth=2;c.strokeRect(5,5,501,501)
 block(c,256,256,Math.PI/4,'#a3c1db',true)
 c.lineCap='round';c.lineJoin='round'
 c.strokeStyle=color+'80';c.lineWidth=3;c.beginPath()
 for(let i=Math.max(0,pos-45);i<=pos;i++)c.lineTo(rows[i][0],rows[i][1])
 c.stroke()
 c.shadowColor=color+'55';c.shadowBlur=18;block(c,a[2],a[3],a[4],color);c.shadowBlur=0
 c.beginPath();c.arc(a[0],a[1],15,0,7);c.fillStyle='#eef8fc';c.fill();c.lineWidth=3;c.strokeStyle='#40525d';c.stroke()
 c.restore()
}
export function board(holder,{mini=false,reader=readTraces,change=()=>{}}={}){
 const html=names.map((name,j)=>'<figure><figcaption style="color:'+colors[j]+'">'+name+' <b>—</b></figcaption><canvas width="720" height="720" aria-label="'+name+'推块轨迹"></canvas><div></div></figure>').join('')
 holder.innerHTML='<div class="race">'+html+'</div><div class="ctl"><button aria-label="播放或暂停">播放</button><input type="range" min="0" max="300" value="0" aria-label="仿真步"><output>0 / 300</output><select aria-label="回放速度"><option value="0.5">0.5×</option><option value="1">1×</option><option value="2" selected>2×</option><option value="4">4×</option></select></div>'
 const $=s=>holder.querySelector(s),fig=holder.querySelectorAll('figure'),play=$('button'),slider=$('input'),speed=$('select')
 let pos=0,timer=0,start=0,pair,data,token=0
 function draw(p){
   if(!data)return
   pos=Math.min(+slider.max,Math.max(0,Math.round(p)));slider.value=pos
   $('output').textContent=pos+' / '+slider.max
   for(let j=0;j<2;j++){
    const q=Math.min(pos,data[j].length-1),a=pair.arms[j],f=fig[j]
    surface(f.querySelector('canvas'),data[j],q,j)
    f.querySelector('b').textContent=pct(data[j][q][5])
    f.querySelector('div').textContent=(q===a.steps?(a.ok?'成功':'超时'):'第 '+q+' 步')+'　·　最高 '+pct(a.best)
   }
   change(pos,pair,data)
 }
 function pause(){clearInterval(timer);timer=0;play.textContent='播放'}
 function toggle(){
   if(!data)return
   if(timer){pause();return}
   if(pos>=+slider.max)draw(0)
   play.textContent='暂停';start=performance.now()-100*pos/+speed.value
   timer=setInterval(()=>{let p=Math.floor((performance.now()-start)*+speed.value/100);if(p!==pos)draw(p);if(p>=+slider.max)pause()},25)
 }
 function seek(p){pause();draw(p)}
 async function load(a,p=0){
   pause();data=null
   const stamp=++token
   holder.setAttribute('aria-busy','true')
   holder.classList.remove('unavailable')
   const actions=[play,slider,speed,document.querySelector('#copy')].filter(Boolean)
   actions.forEach(x=>x.disabled=true)
   let d
   try{d=await reader(a)}catch(err){
    if(stamp!==token)return
    holder.removeAttribute('aria-busy')
    holder.classList.add('unavailable')
    throw err
   }
   if(token!==stamp)return
   actions.forEach(x=>x.disabled=false)
   pair=a;data=d;slider.max=Math.max(...a.arms.map(q=>q.steps));draw(p)
   holder.removeAttribute('aria-busy')
 }
 play.onclick=toggle;slider.oninput=()=>seek(+slider.value)
 speed.onchange=()=>{if(timer){pause();toggle()}}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 if('IntersectionObserver'in window)new IntersectionObserver(es=>{if(!es[0].isIntersecting)pause()}).observe(holder)
 return {load,seek,pause,toggle,get pos(){return pos}}
}
