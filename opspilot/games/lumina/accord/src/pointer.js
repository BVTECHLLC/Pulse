// The movement thumb, guard and camera have independent pointer IDs.
// The second finger on the world is a pinch, never an attack or tap to walk.
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v))
export function stickVector(r,x,y){
 const size=Math.min(r.width,r.height)*.37
 if(!(size>0))return [0,0]
 const dx=(x-r.left-r.width*.5)/size,dy=(y-r.top-r.height*.5)/size
 const n=Math.hypot(dx,dy)
 if(n<.12)return [0,0]
 const mag=Math.min(1,(n-.12)/.88)/n
 return [dx*mag,dy*mag]
}
export function capture(node,id){
 try{node.setPointerCapture(id)}catch{} // Window release listeners still run on unsupported panels.
}
export class CameraGesture{
 constructor(){this.fingers=new Map()}
 clear(){this.fingers.clear();this.start=null}
 get active(){return this.fingers.size>0}
 distance(){
  const [a,b]=this.fingers.values()
  return Math.max(10,Math.hypot(a.x-b.x,a.y-b.y))
 }
 down(e,zoom){
  const {pointerId:id,clientX:x,clientY:y,pointerType}=e
  if(this.fingers.size>=2||this.active&&pointerType!=='touch')return false
  const point={id,x,y,moved:false,threshold:pointerType==='touch'?8:4}
  this.fingers.set(id,point)
  if(this.fingers.size===2){
   for(const f of this.fingers.values())f.moved=true
   this.start={zoom,distance:this.distance()}
  }
  return true
 }
 move(e,view){
  const f=this.fingers.get(e.pointerId)
  if(!f)return
  const dx=e.clientX-f.x,dy=e.clientY-f.y
  if(!f.moved&&Math.hypot(dx,dy)<f.threshold)return
  f.moved=true;f.x=e.clientX;f.y=e.clientY
  if(this.start)view.zoom=clamp(this.start.zoom*this.start.distance/this.distance(),view.zoomMin??.65,view.zoomMax??1.5)
  else view.rotate(dx,dy)
 }
 end(e){
  const f=this.fingers.get(e.pointerId)
  if(!f)return false
  this.fingers.delete(f.id)
  this.start=null
  return e.type==='pointerup'&&!f.moved&&Math.hypot(e.clientX-f.x,e.clientY-f.y)<f.threshold
 }
}
