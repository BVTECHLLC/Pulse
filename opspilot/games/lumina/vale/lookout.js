// Local camera preference shared by Nine Shores and Grand Voyage. No position,
// traveler or targeting data is sent to the server or kept with a character.
const modes=['follow','free','level','first','above']
const key='lumina.lookout.v1'
const {sin,cos,atan2,PI,min,max}=Math
const clamp=(v,lo,hi)=>min(hi,max(lo,v))
// Stay just off the pole so the WebGL and Three look-at bases both retain yaw.
const pole=PI/2-.0001
const wrap=a=>atan2(sin(a),cos(a))

export function createLookout(){
 let mode='follow',yaw=0,pitch=.31,zoom=1,currentZoom=1
 let timer,dirty=false
 const first=()=>mode==='first'
 const lower=()=>first() ? .56 : .25
 const upper=()=>first() ? 1.31 : 2.15
 function remember(){
  if(!dirty)return
  clearTimeout(timer);timer=undefined;dirty=false
  /* @network */
  try{localStorage.setItem(key,JSON.stringify({mode,yaw,pitch,zoom}))}catch{}
  /* @end */
 }
 function changed(){
  dirty=true
  // Avoid storage writes on every pointer event while panning.
  timer??=setTimeout(remember,220)
 }
 /* @network */
 try{
  const pref=JSON.parse(localStorage.getItem(key))
  if(pref&&modes.includes(pref.mode)&&pref.mode!=='follow'&&
    [pref.yaw,pref.pitch,pref.zoom].every(Number.isFinite)){
   mode=pref.mode;yaw=wrap(pref.yaw)
   pitch=clamp(pref.pitch,-pole,pole)
   currentZoom=zoom=clamp(pref.zoom,lower(),upper())
  }
 }catch{}
 /* @end */
 function set(next){
  if(!modes.includes(next))return mode
  mode=next
  if(mode==='follow')yaw=0
  pitch=mode==='above'?pole:mode==='first'||mode==='level'?0:.31
  currentZoom=zoom=mode==='above'?1.42:mode==='level' ? .54 : 1
  changed()
  return mode
 }
 return {
  get mode(){return mode},get first(){return first()},get manual(){return mode!=='follow'},
  get yaw(){return yaw},get pitch(){return pitch},get zoom(){return zoom},
  get zoomMin(){return lower()},get zoomMax(){return upper()},
  remember,set,cycle:()=>set(modes[(modes.indexOf(mode)+1)%modes.length]),
  // A gesture takes over at the current bearing, even during a boss intro.
  follow(angle,elevation,radius){
   if(mode!=='follow')return
   yaw=wrap(angle);pitch=clamp(elevation,-pole,pole)
   currentZoom=zoom=clamp(radius/12.55,lower(),upper())
  },
  rotate(dx,dy){
   if(!Number.isFinite(dx+dy)||(!dx&&!dy))return
   if(mode==='follow'||dy&&!first())mode='free'
   yaw=wrap(yaw-.006*dx)
   pitch=clamp(pitch+.005*dy,-pole,pole)
   changed()
  },
  magnify(value){
   if(!Number.isFinite(value))return
   if(mode==='follow')mode='free'
   zoom=clamp(value,lower(),upper())
   changed()
  },
  // Keep the optical axis fixed. Looking up folds the boom toward the eye
  // instead of putting it underground or tilting the view back down.
  frame(x,y,z,height,aspect,dt,terrain){
   const diff=zoom-currentZoom
   currentZoom=Math.abs(diff)<.0003||!dt?zoom:zoom-diff*Math.exp(-dt*18)
   const eyeY=y+height,down=sin(pitch),out=cos(pitch)
   const reach=first()?0:12.55*currentZoom*(1+.19*max(0,1-aspect))
   const arm=down<0?min(reach,(height-.5)/-down):reach
   const forwardX=-sin(yaw)*out,forwardZ=-cos(yaw)*out
   const side=first()?0:min(.87,reach*aspect*.147)*max(0,1-Math.abs(pitch)*2.1)
   const px=x-forwardX*arm+cos(yaw)*side,pz=z-forwardZ*arm-sin(yaw)*side
   const h=max(terrain?terrain(px,pz)+.45:y+.45,eyeY+arm*down)
   return {eye:[px,h,pz],aim:[px+forwardX,h-down,pz+forwardZ],
    fov:first()?70*currentZoom:57,hide:first()||pitch<-.86}
  }
 }
}
