import {xy,outline,goal,norm,rel,forecast,limit} from './core.mjs'
const mint='#72f5d6',ice='#f6f9ff',gold='#ffbd71',tau=Math.PI*2
const T=new Path2D()
for(let p of outline)T.lineTo(...p)
T.closePath()
function disk(c,x,y,r,fill,line,width=1){
 c.beginPath();c.arc(x,y,r,0,tau)
 if(fill){c.fillStyle=fill;c.fill()}
 if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke()}
}
function stroke(c,pts,col,width=1,dash=[]){
 c.beginPath()
 for(let p of pts)c.lineTo(p[0],p[1])
 c.lineWidth=width;c.strokeStyle=col;c.setLineDash(dash);c.stroke();c.setLineDash([])
}
function arrow(c,head,tail,col,width=2){
 const a=Math.atan2(head[1]-tail[1],head[0]-tail[0])
 stroke(c,[tail,head],col,width)
 c.save();c.translate(...head);c.rotate(a);c.beginPath();c.moveTo(1,0);c.lineTo(-9,5);c.lineTo(-7,0);c.lineTo(-9,-5);c.closePath();c.fillStyle=col;c.fill();c.restore()
}
function transform(c,p){c.translate(p[0],p[1]);c.rotate(p[2])}
function body(c,p){
 c.save();c.translate(0,5);transform(c,p)
 c.shadowColor='#000b';c.shadowBlur=26;c.shadowOffsetY=7;c.fillStyle='#043d40';c.fill(T);c.restore()
 c.save();transform(c,p)
 let grad=c.createLinearGradient(-45,1,33,126)
 grad.addColorStop(0,'#8dfbe1');grad.addColorStop(.28,'#55dcbe');grad.addColorStop(.6,'#24b59f');grad.addColorStop(1,'#168883')
 c.fillStyle=grad;c.fill(T);c.lineWidth=1.25;c.strokeStyle='#b2ffef';c.stroke(T)
 c.save();c.clip(T);c.strokeStyle='#0a59483d';c.lineWidth=6;c.stroke(T)
 for(let i=-40;i<=135;i+=2)stroke(c,[[-60,i],[60,i-12]],'#ffffff22',.45)
 c.restore()
 for(let [x,y] of [[-49,15],[49,15],[0,108]]){
  disk(c,x,y,3.7,'#094e52','#85eed3',.65)
  disk(c,x,y,2.6,'#238781');stroke(c,[[x-1.25,y+1.25],[x+1.25,y-1.25]],'#0c5450',1.1)
 }
 disk(c,0,45,6,null,'#125855');disk(c,0,45,1.7,'#0f5556')
 c.restore()
}
function ring(c,p,col){
 c.save();transform(c,p);c.setLineDash([5,4]);c.lineWidth=1.6;c.strokeStyle=col;c.stroke(T);c.restore()
}
function bench(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024
 const c=canvas.getContext('2d');c.scale(2,2)
 let light=c.createRadialGradient(275,230,8,240,240,350)
 light.addColorStop(0,'#203748');light.addColorStop(.72,'#12232f');light.addColorStop(1,'#0c1822')
 c.fillStyle=light;c.fillRect(0,0,512,512)
 for(let i=16;i<512;i+=20){
  for(let j=16;j<512;j+=20)disk(c,i,j,i%100===56&&j%100===56?1.25:.7,'#93b9c74a')
  let h=i%100===56?9:5
  for(let j of [0,512]){let e=j===0?1:-1;stroke(c,[[j,i],[j+h*e,i]],'#accfdd72');stroke(c,[[i,j],[i,j+h*e]],'#accfdd72')}
 }
 c.save();transform(c,goal)
 c.fillStyle='#ffbf6b20';c.fill(T);c.clip(T)
 for(let i=-210;i<100;i+=7)stroke(c,[[i,0],[i+145,145]],'#ffcc7788',.9)
 c.restore();ring(c,goal,gold)
 return canvas
}
const grid=bench()
function tool(c,x,y){
 c.save()
 const grad=c.createRadialGradient(x-5,y-5,1,x,y,15)
 grad.addColorStop(0,'#ffffff');grad.addColorStop(.7,'#d9e7ed');grad.addColorStop(1,'#7995a6')
 c.shadowColor='#000a';c.shadowBlur=16;c.shadowOffsetY=6;disk(c,x,y,15,grad);c.restore()
 disk(c,x,y,14.6,null,ice,1);disk(c,x,y,7,'#688291','#fff',1.4)
 disk(c,x,y,3,'#233341')
}
function choice(c,opt,len,scale=1){
 const {n,edge,touch}=opt
 let tail=[touch[0]-n[0]*(len*.87+26),touch[1]-n[1]*(len*.87+26)]
 arrow(c,touch,tail,gold,2.7*scale)
 disk(c,...touch,5*scale,gold,'#402513',1.2*scale)
 disk(c,...touch,9*scale,null,'#ffdaad',1.4*scale)
}
function points(c,opts,selected,len,pad=false){
 for(let el of opts){
  if(el.id===selected)continue
  disk(c,...el.touch,pad?3:2.4,'#eefbff','#0c3139',.9)
 }
 if(opts[selected])choice(c,opts[selected],len,pad?.85:1)
}
export function paint(board,rows,i,options){
 const {opts,id,len,preview,compare}=options,row=rows[i],pos=row.x.slice(2)
 const c=board.getContext('2d')
 c.save();c.scale(board.width/512,board.width/512)
 c.drawImage(grid,0,0,512,512)
 c.lineCap='round';c.lineJoin='round'
 if(compare){
  const m=compare[Math.min(compare.length-1,i)].x
  stroke(c,compare.slice(0,i+1).map(x=>x.x),'#b199f1aa',1.5,[3,4])
  ring(c,m.slice(2),'#d2c4ff');disk(c,m[0],m[1],15,'#b5a7ff24','#d6caff')
 }
 stroke(c,rows.slice(0,i+1).map(x=>x.x),'#abe5f478',1.75)
 for(let k=0;k<=i;k++)if(rows[k].contact?.point)disk(c,...rows[k].contact.point,2.25,'#ffb672b3')
 if(preview)stroke(c,preview.slice(i).map(x=>x.x),'#e8f4f5aa',1.9,[2,5])
 body(c,pos)
 if(preview)ring(c,forecast(options.startChoice||opts[id],len),'#fffeffb5')
 tool(c,row.x[0],row.x[1])
 if(preview){c.save();transform(c,pos);points(c,opts,id,len);c.restore()}
 if(row.contact?.count){
  const {point:[x,y],impulse:[u,v]}=row.contact,m=Math.hypot(u,v)
  disk(c,x,y,8,'#ffac4b75',gold,1.4)
  if(m>0.001)arrow(c,[x+u/m*30,y+v/m*30],[x,y],gold,2)
 }
 c.restore()
}
export function drawPad(canvas,opts,id,len){
 const c=canvas.getContext('2d'),theta=opts[0].p[2]
 c.save();c.clearRect(0,0,canvas.width,canvas.height)
 c.translate(canvas.width/2,canvas.height/2)
 c.scale(canvas.width/210,canvas.width/210)
 c.rotate(theta);c.translate(0,-54)
 c.fillStyle='#214c4d';c.fill(T);c.lineWidth=1;c.strokeStyle='#6cbea9';c.stroke(T)
 disk(c,0,45,3,'#7ae2d3');points(c,opts,id,len,true);c.restore()
}
export function nearest(e,el,opts,pad){
 const r=el.getBoundingClientRect(),u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height,p=opts[0].p
 const q=pad?rel([105+54*Math.sin(p[2]),105-54*Math.cos(p[2]),p[2]],[u*210,v*210]):rel(p,[u*512,v*512])
 const best=opts.reduce((a,b)=>norm(q,b.touch)<norm(q,a.touch)?b:a)
 return norm(q,best.touch)<(pad?65:43)?best.id:null
}
const inset=8
const span=(a,b)=>Math.max(1,a.length-1,(b?.length??0)-1)
export function graphIndex(el,clientX,a,b){
 const rect=el.getBoundingClientRect()
 const px=(clientX-rect.left)*el.width/rect.width
 return limit(Math.round((px-inset)*span(a,b)/(el.width-2*inset)),0,a.length-1)
}
export function graph(el,a,b,i){
 const c=el.getContext('2d'),x=k=>inset+(el.width-2*inset)*k/span(a,b),y=f=>el.height-9-(el.height-19)*f
 c.clearRect(0,0,el.width,el.height)
 stroke(c,[[0,y(.95)],[el.width,y(.95)]],'#faba7888',2,[6,5])
 for(const [rows,col] of [[b,'#c4abff'],[a,mint]])if(rows){
  stroke(c,rows.map(r=>[x(r.i),y(r.score)]),col,3.4)
  disk(c,x(Math.min(i,rows.length-1)),y(rows[Math.min(i,rows.length-1)].score),5,col)
 }
 stroke(c,[[x(i),0],[x(i),el.height]],'#ffffffaa',2)
}
