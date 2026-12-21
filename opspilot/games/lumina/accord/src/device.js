export const graphicsModes={auto:'Automatic',detail:'Fine detail',eco:'Battery saver'}
export const profiles=['Auto','PC','Tablet','iPhone','Android','Tesla']
export const read=(k,f='')=>{try{return localStorage.getItem('lumina.accord.'+k)??f}catch{return f}}
export const save=(k,v)=>{try{localStorage.setItem('lumina.accord.'+k,String(v));return true}catch{return false}}
export function detect(h){
 if(/Tesla|QtCarBrowser/i.test(h.ua)||h.vehicle)return 'Tesla'
 if(/iPad/.test(h.ua)||(/Macintosh|MacIntel/.test(h.ua)&&h.touches>1))return 'Tablet'
 if(/iPhone|iPod/.test(h.ua))return 'iPhone'
 if(/Android/i.test(h.ua))return !/Mobile/i.test(h.ua)&&h.short>=600?'Tablet':'Android'
 return h.coarse||h.touches>1&&h.anyCoarse?(h.short>=600?'Tablet':'Android'):'PC'
}
export function capabilities(canvas){
 const hints=navigator.userAgentData
 const ua=[navigator.userAgent,navigator.platform,hints?.platform,...(hints?.brands||[]).map(b=>b.brand)].join(' ')
 const coarse=matchMedia('(pointer: coarse)').matches
 const vehicle=/Tesla|QtCarBrowser|vehicle|car browser|automotive/i.test(ua)
 const limited=vehicle||navigator.deviceMemory<=3||navigator.hardwareConcurrency<=3
 let gl
 for(const options of [{alpha:true,antialias:!limited,powerPreference:limited?'default':'high-performance'},{alpha:true,antialias:false}]){
  try{gl=canvas.getContext('webgl2',options)}catch{}
  if(gl)break
 }
 let gpu=''
 if(gl)try{const ext=gl.getExtension('WEBGL_debug_renderer_info');gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)}catch{}
 const h={ua,coarse,anyCoarse:matchMedia('(any-pointer: coarse)').matches,short:Math.min(innerWidth,innerHeight),aspect:innerWidth/innerHeight,
  dpr:devicePixelRatio||1,touches:navigator.maxTouchPoints||0,cores:navigator.hardwareConcurrency||4,
  memory:navigator.deviceMemory||0,gpu,vehicle}
 return {gl,h}
}
export class Profile{
 constructor(canvas){
  const {gl,h}=capabilities(canvas);this.gl=gl;this.hints=h;this.detected=detect(h)
  this.reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches
  const preset=read('graphics')
  this.graphics=Object.hasOwn(graphicsModes,preset)?preset:'auto'
  this.select(read('profile','Auto'));this.fps=60
 }
 setGraphics(value){
  this.graphics=Object.hasOwn(graphicsModes,value)?value:'auto'
  save('graphics',this.graphics)
  this.select(this.id)
 }
 select(id){
  this.id=profiles.includes(id)?id:'Auto'
  this.name=this.id==='Auto'?this.detected:this.id
  this.touch=this.name!=='PC'
  const h=this.hints, low=h.cores<=3||h.memory&&h.memory<=3||/SwiftShader|llvmpipe|Mali-G5[012]|Adreno \(TM\) [345]/i.test(h.gpu)
  this.software=/SwiftShader|llvmpipe|Software Rasterizer/i.test(h.gpu)
  this.max={PC:2,Tablet:1.65,iPhone:1.42,Android:1.5,Tesla:1}[this.name]
  this.cap=this.name==='PC'?1:this.name==='Tesla'?.55:.85
  if(low&&this.touch)this.cap=Math.min(this.cap,.54)
  if(this.graphics==='eco')this.cap=Math.min(this.cap,.47)
  this.q=this.software?.16:low?.4:this.name==='Tesla'?.48:this.cap
  this.slow=0;this.fast=0;this.n=0;this.sum=0;this.since=0;this.changed=true
  document.body.dataset.device=this.name;document.body.classList.toggle('touch',this.touch)
  save('profile',this.id)
 }
 resize(){
  const h=this.hints
  h.short=Math.min(innerWidth,innerHeight);h.aspect=innerWidth/Math.max(1,innerHeight)
  h.dpr=devicePixelRatio||1
  const detected=detect(h)
  if(detected!==this.detected){
   this.detected=detected
   if(this.id==='Auto')this.select('Auto')
  }
  this.changed=true
 }
 get ratio(){
  const {name}=this
  const limit=this.software?165000:{PC:4100000,Tesla:1160000,iPhone:1350000,Tablet:2200000,Android:1500000}[name]
  // Fine detail can supersample a 1x desktop. The frame watchdog still
  // backs off on a slow GPU. Never exceed the parked-car texture budget.
  const detail=this.graphics==='detail'&&name!=='Tesla'&&!this.software
  const budget=detail&&name==='PC'?Math.max(limit,5500000):limit
  const ceiling=Math.sqrt(budget/Math.max(1,innerWidth*innerHeight))
  const native=Math.min(devicePixelRatio||1,this.max)
  const target=detail?Math.min(this.max,Math.max(native,1.25)):native
  const scale=detail?.48+.66*this.q:.48+.52*this.q
  return Math.min(ceiling,this.max,Math.max(.5,Math.min(target,ceiling)*scale))
 }
 frame(dt){
  if(dt<=0||dt>.75||document.hidden)return
  this.n++;this.sum+=dt;this.since+=dt
  if(this.sum<1.65)return
  this.fps=Math.round(this.n/this.sum);this.n=0;this.sum=0
  const target=this.name==='Tesla'?30:this.graphics==='detail'?36:this.name==='PC'?55:42
  this.slow=this.fps<target*.76?this.slow+1:0
  this.fast=this.fps>target*.97?this.fast+1:0
  if(this.since>3&&(this.slow>=2||this.fast>=5)){
   const q=Math.max(.12,Math.min(this.cap,this.q+(this.slow?-.18:.09)))
   if(this.q!==q){this.q=q;this.changed=true}
   this.since=this.slow=this.fast=0
  }
 }
 buzz(ms){
  if(this.touch&&this.name!=='Tesla'&&!this.reduceMotion&&navigator.userActivation?.hasBeenActive){
   try{navigator.vibrate?.(ms)}catch{}
  }
 }
}
