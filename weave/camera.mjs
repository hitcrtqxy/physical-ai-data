import {mapPalm} from './silk.mjs'
const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
async function build(){
 const {FilesetResolver,HandLandmarker}=await import(base+'/vision_bundle.mjs')
 const files=await FilesetResolver.forVisionTasks(base+'/wasm')
 return HandLandmarker.createFromOptions(files,{
  baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'CPU'},
  runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.45,minHandPresenceConfidence:.45,minTrackingConfidence:.42
 })
}
export class Camera{
 constructor(video,notify,fallback){
  this.v=video;this.notify=notify;this.fail=fallback;this.id=0
 }
 close(){
  this.id++;clearTimeout(this.timeout)
  this.v.pause()
  this.v.srcObject?.getTracks().forEach(t=>t.stop())
  this.v.srcObject=null
  this.model?.close()
  this.model=null;this.pts=[];this.n=0;this.last=0;this.seen=0;this.frame=-1
 }
 async start(){
  if(!navigator.mediaDevices?.getUserMedia)return this.fail('浏览器不支持视频输入')
  const id=this.id
  this.notify('请允许使用摄像头，画面只在本机处理')
  try{
   const source=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480}},audio:false})
   if(id!==this.id){source.getTracks().forEach(t=>t.stop());return}
   this.v.srcObject=source
   source.getVideoTracks()[0].onended=()=>{if(id===this.id)this.fail('摄像头已断开')}
   this.timeout=setTimeout(()=>{if(id===this.id)this.fail('模型载入超时')},23000)
   await this.v.play()
   if(id!==this.id)return
   this.notify('正在载入 MediaPipe 双手识别组件…')
   const m=await build()
   if(id!==this.id){m.close();return}
   clearTimeout(this.timeout)
   this.model=m
   this.notify('两手同时入镜，试试捏合拇指与食指',3100)
  }catch(e){if(id===this.id)this.fail(e.name==='NotAllowedError'?'未授权摄像头':e.name==='NotFoundError'?'没有可用摄像头':'摄像头或模型不可用')}
 }
 read(hands,t){
  if(!this.model||this.v.readyState<2||t-this.last<41||this.frame===this.v.currentTime)return
  this.last=t;this.frame=this.v.currentTime
  let pts
  try{pts=this.model.detectForVideo(this.v,t).landmarks.map(hand=>hand.map(p=>[1-p.x,p.y,p.z]))}
  catch{this.fail('识别中断');return}
  this.n=pts.length;this.pts=[]
  if(!this.n)return
  const mapped=pts.map(p=>mapPalm(p,0,true))
  const err=(i,j)=>(mapped[i].x-hands[j].x)**2+(mapped[i].y-hands[j].y)**2
  const reverse=this.n===2?(t-this.seen>800?mapped[0].x>mapped[1].x:err(0,0)+err(1,1)>err(0,1)+err(1,0)):err(0,0)>err(0,1)
  this.seen=t
  for(let i=0;i<this.n;i++){
   const j=reverse?1-i:i
   this.pts[j]=pts[i]
   hands[j]=mapped[i]
  }
 }
}
