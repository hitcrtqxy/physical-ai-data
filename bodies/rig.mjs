// SI throughout the contact solver. Two symmetric grippers on a vertical guide.
// One index per 1/240 s. Replays include the same command filters as live play.
export const first=36, last=168, dt=1/240, ticks=(last-first)*8
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
export const load=[.18,.30,.46], friction=[.31,.55,.78]
export function pose(p){
 const palm=[0,1,2].map(k=>[0,5,9,13,17].reduce((s,i)=>s+p[i][k],0)/5)
 const D=[8,12,16,20].map(i=>Math.hypot(...p[4].map((a,j)=>a-p[i][j])))
 return {palm,d:D.reduce((a,b)=>a+b,0)/4}
}
export function sequence(rows){
 const out=rows.map(r=>pose(r.right)), commands=[]
 let a=out[first].d,b=out[first].palm[0]
 for(let i=0;i<=ticks;i++){
   const q=first+Math.floor(i/8),{d,palm}=out[q]
   // Causal low-pass, 45 ms. No bottle trajectory is read.
   a+=(d-a)*(1-Math.exp(-dt/.045)); b+=(palm[0]-b)*(1-Math.exp(-dt/.045))
   commands.push({grip:clamp((.108-a)/.021),height:clamp((.093-b)/.212),frame:q})
 }
 return commands
}
export const initial=()=>({y:0,v:0,f:0,max:0,boost:0,load:0,contact:0,slip:0,capacity:0,history:new Array(8).fill(0),d:0,above:0,held:false,drop:false,effort:0})
export function reset(){return {i:0,h:0,v:0,g:0,hands:[initial(),initial()]}}
export function step(s,c,o) {
 const {m,mu,assist,balance}=o
 const error=clamp(c.height)*.154-s.h
 const target=clamp(24*error,-.32,.32)
 s.v+=clamp(target-s.v,-2.6*dt,2.6*dt)
 s.h+=s.v*dt
 s.g+=clamp(c.grip-s.g,-4*dt,4*dt)
 for(let k=0;k<2;k++){
  const x=s.hands[k],n=k+2
  // Pad half-height 13 mm, cylindrical payload half-height 38 mm.
  const overlap=clamp((.051-Math.abs(s.h-x.y))/.026)
  const err=x.history[s.i%8] // about 33ms old slip speed
  if(assist&&s.g>.34&&overlap>0)x.boost=clamp(x.boost+dt*clamp(280*err,0,43),0,3.2)
  else x.boost=0
  // Spring drive. Optional equal force mode distributes the two-jaw budget.
  const desired=(o.fixed&&s.g>1/3)?6.6:clamp((s.g*21-7)*.47+x.boost,0,6.6)
  x.f=overlap*desired*(balance?2:n)
  x.capacity=mu*x.f
  // Gravity, then solve bounded tangential impulse toward zero relative speed.
  const vf=x.v-9.81*dt
  x.load=clamp((s.v-vf)*m/dt,-x.capacity,x.capacity)
  x.v=vf+x.load*dt/m
  x.y+=x.v*dt
  x.slip=(x.f>0&&(x.y>0||s.v>.005)?Math.max(s.v-x.v,0):0)
  x.history[s.i%8]=x.slip
  if(x.y<0){
    if(x.max>.01)x.drop=true
    x.y=x.v=0
  }
  x.max=Math.max(x.y,x.max); x.contact=overlap
  x.effort+=x.f*dt
  x.d=Math.max(x.d,Math.max(s.h-x.y,0)*(overlap>0&&x.f>0?1:0))
  x.above=x.y>=.130&&Math.abs(x.v)<.025&&x.f>0?x.above+dt:0
  if(x.above>=.4)x.held=true
 }
 s.i++
 return s
}
export function run(commands,o,collect=false){
 const s=reset(),samples=[]
 for(const c of commands){
  step(s,c,o)
  if(collect) samples.push({h:s.h,g:s.g,i:s.i,hands:s.hands.map(({history,...x})=>x)})
 }
 return collect?samples:s
}
export const pass=x=>x.above>=.4
