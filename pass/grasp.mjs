// Upright planar bottle; compliant support and capped vertical friction.
// Abstract grasp centres correspond to lower and upper bands respectively.
export const rest=.093,target=.241,offset=[-.038,.052]
export const clip=(v,a,b)=>Math.max(a,Math.min(b,v))
export function create(){
 return {t:0,x:target,y:rest,vx:0,vy:0,mass:.36,mu:.56,wasHeld:false,overlap:false,arrive:false,lift:false,success:false,load:0,failed:false,
 hands:[{x:-.222,y:.211,want:false,grip:false,open:1},{x:target,y:rest,want:false,grip:false,open:1}]}
}
const ease=t=>t*t*(3-2*t)
const lerp=(a,b,t)=>a+(b-a)*ease(clip(t,0,1))
function guide(s){
 const {t,hands:[a,b]}=s
 b.x=lerp(target,0,(t-1.5)/1.7)+lerp(0,.23,(t-4.6)/1.2)
 b.y=lerp(rest,.228,(t-.48)/1.3)
 b.want=t>.25&&t<4.35
 a.x=lerp(-.222,0,(t-2.45)/1.3)-lerp(0,target,(t-4.65)/1.55)-lerp(0,.069,(t-7.9)/.5)
 a.y=lerp(.211,.228,(t-2)/1.5)-lerp(0,.228-rest,(t-6.1)/1.4)
 a.want=t>3.87&&t<7.77
}
export function step(s,dt,auto=false){
 s.t+=dt
 if(auto)guide(s)
 let fx=0,fy=0,n=0
 for(let h of s.hands){
  let dx=h.x-s.x,dy=h.y-s.y
  if(!h.want){h.grip=false;h.blocked=false}
  if(h.grip&&(Math.abs(dx)>.079||Math.abs(dy)>.068)){h.grip=false;h.blocked=true}
  if(h.want&&!h.grip&&!h.blocked&&Math.hypot(dx,dy)<.043)h.grip=true
  h.open=lerp(h.open,h.grip?0:1,Math.min(1,Math.sqrt(dt*13)))
  if(h.grip)n++
 }
 s.load=n*s.mu*10
 for(const h of s.hands)if(h.grip){
  const dx=h.x-s.x,dy=h.y-s.y,limit=10*s.mu
  fx+=clip(465*dx-22*s.vx,-10,10)
  fy+=clip(456*dy-21*s.vy+s.mass*9.81/n,-limit,limit)
 }
 if(s.hands[1].grip&&s.y>rest+.055)s.wasHeld=true
 if(n===2&&s.wasHeld&&s.y>rest+.04)s.overlap=true
 if(s.overlap&&!s.hands[1].grip&&s.hands[0].grip&&s.x<-.08)s.arrive=true
 s.vx+=fx/s.mass*dt;s.vy+=(fy/s.mass-9.81)*dt
 s.x+=s.vx*dt;s.y+=s.vy*dt
 if(s.x<-.302||s.x>.302){s.x=clip(s.x,-.302,.302);s.vx=0}
 if(s.y<rest){
  if(s.vy<-.92&&s.wasHeld)s.failed=true
  s.y=rest;s.vy=0;s.vx*=Math.exp(-dt*24)
  if(!n&&s.arrive&&Math.abs(s.x+target)<.047&&Math.abs(s.vx)<.045&&!s.failed)s.success=true
 }
}

