import {islands,lanterns} from './sea.js'
import {drift} from './drift.js'
import {patrols} from './corsairs.js'

// Draw in world coordinates. The helm and the chart share the same transform,
// including when a traveler crosses into one of the outer harbor wards.
export const chart={width:480,height:400,ratio:2}
export function chartPoint(pointer,rect,{unit,xMid=0,zMid}){
 return {
  x:((pointer.clientX-rect.left)/rect.width-.5)*chart.width/unit+xMid,
  z:((pointer.clientY-rect.top)/rect.height-.5)*chart.height/unit+zMid
 }
}

// Wider water puts some point markers below a fingertip on phones.
// Convert the hit radius from CSS pixels. A tap on the island itself
// always uses its own pier. At sea, the closest visible symbol wins.
export function seaSelection(hit,targets,p,width,unit){
 const dist=q=>Math.hypot(hit.x-q.x,hit.z-q.z)
 const island=islands.find(q=>dist(q)<=q.r)
 if(island){
  const pier=targets.find(q=>q.id===island.id&&(q.action==='land'||q.action==='cross'))
  if(pier)return pier
 }
 let nearest=Math.min(17,Math.max(5,9*chart.width/(width*unit))),best
 function inspect(q){
  const d=dist(q)
  if(d<nearest){best=q;nearest=d}
 }
 for(const q of targets)inspect(q)
 for(const q of lanterns)inspect(q)
 for(const q of drift)if(!p.catalog?.['drift:'+q.id])inspect({...q,range:1})
 for(const q of patrols)if(!p.catalog?.['corsair:'+q.id])inspect({x:q.x,z:q.z,range:1,intercept:q.name})
 return best
}

function polygon(c,color,...vertices){
 c.fillStyle=color
 c.beginPath()
 for(let i=0;i<vertices.length;i+=2)c.lineTo(vertices[i],vertices[i+1])
 c.closePath()
 c.fill()
}
function band(c,x,z,r,color,width){
 c.beginPath()
 c.arc(x,z,r,0,Math.PI*2)
 c.lineWidth=width
 c.strokeStyle=color
 c.stroke()
}
export function channel(c,w,h){
 const ocean=c.createLinearGradient(0,0,w,h)
 ocean.addColorStop(0,'#17516a')
 ocean.addColorStop(.53,'#0d4154')
 ocean.addColorStop(1,'#082838')
 c.fillStyle=ocean
 c.fillRect(0,0,w,h)
 c.beginPath()
 for(let y=12;y<h;y+=22){
  for(let x=(y*7)%86;x<w;x+=86){
   c.moveTo(x,y)
   c.quadraticCurveTo(x+4,y+3,x+8,y)
   c.quadraticCurveTo(x+12,y+3,x+16,y)
  }
 }
 c.lineWidth=1.3
 c.strokeStyle='#78ccce32'
 c.stroke()
}
export function atoll(c,i,land){
 c.save()
 c.translate(i.x,i.z)
 c.scale(i.r,i.r)
 // The outer gold beach is the exact collision radius of the island.
 band(c,0,0,1.21,'#1b919366',.42)
 band(c,0,0,1.11,'#90edd0a6',.07)
 band(c,0,0,1.43,'#62bfca75',.04)
 c.fillStyle=land
 c.beginPath()
 c.arc(0,0,.96,0,Math.PI*2)
 c.fill()
 band(c,0,0,.94,'#ffdb94',.12)
 polygon(c,'#112e38a3',-.79,.27,-.33,-.37,-.03,-.07,.26,-.58,.78,.27)
 polygon(c,'#d0e8caac',-.79,.27,-.33,-.37,-.4,.18,-.11,.18,.26,-.58,.18,.12)
 polygon(c,'#fffbdf',.02,-.23,.26,-.58,.48,-.21,.25,-.31,.17,-.2)
 c.restore()
}
export function shore(c,x,z,w,d,color){
 c.save()
 c.translate(x-w/2,z-d/2)
 c.lineJoin='round'
 c.lineWidth=2.7;c.strokeStyle='#42c9ba63';c.strokeRect(0,0,w,d)
 c.lineWidth=.18;c.strokeStyle='#98f3e5a3';c.strokeRect(-1.65,-1.65,w+3.3,d+3.3)
 c.fillStyle=color;c.fillRect(0,0,w,d)
 const sun=c.createLinearGradient(0,0,w,d)
 sun.addColorStop(0,'#efff9729');sun.addColorStop(.55,'#d3da8021');sun.addColorStop(1,'#0c2a3a42')
 c.fillStyle=sun;c.fillRect(0,0,w,d)
 c.lineWidth=.48;c.strokeStyle='#edce8b';c.strokeRect(0,0,w,d)
 c.restore()
}
export function roof(c,{x,z,w,d},color){
 c.save()
 c.translate(x,z)
 c.scale(w,d)
 c.fillStyle='#0b2434b0'
 c.fillRect(-.49,-.36,1.04,.95)
 c.fillStyle='#192c35'
 c.fillRect(-.5,-.5,1,1)
 c.fillStyle=color
 c.fillRect(-.45,-.44,.9,.88)
 polygon(c,'#fff2af70',-.45,-.44,.45,-.44,.27,-.01,-.27,-.01)
 polygon(c,'#14263260',.45,.44,-.45,.44,-.27,0,.27,0)
 polygon(c,'#09263540',.45,-.44,.45,.44,.27,0)
 c.fillStyle='#ffeaa6';c.fillRect(-.29,-.054,.58,.065)
 c.fillStyle='#372636';c.fillRect(.18,-.36,.16,.16)
 c.restore()
}
export function orchard(c,x,z){
 c.fillStyle='#153e39';c.fillRect(x-.18,z-.42,.36,1.5)
 polygon(c,'#13433c',x-1.15,z+.68,x,z-1.5,x+1.15,z+.68)
 polygon(c,'#a2ca72',x-.88,z+.37,x,z-1.5,x,z+.37)
 polygon(c,'#d8e890',x-.4,z-.66,x,z-1.5,x+.4,z-.66)
}
export function rose(c){
 c.save()
 c.setTransform(chart.ratio,0,0,chart.ratio,32*chart.ratio,40*chart.ratio)
 band(c,0,0,12,'#e8bb7edb',1.35)
 band(c,0,0,14.5,'#ebcd926b',.78)
 c.font='bold 11px Cinzel,serif';c.textAlign='center';c.fillStyle='#ffe6a9';c.fillText('N',0,-20)
 for(let i=0;i<8;i++){
  const tip=i%2?-10:-18
  polygon(c,'#fff0c4',-3,0,0,tip,0,0)
  polygon(c,'#c48251',3,0,0,tip,0,0)
  c.rotate(Math.PI/4)
 }
 c.restore()
}
export function bearing(c,p,unit,large,target){
 if(target){
  const r=(large?10:14)/unit
  band(c,target.x,target.z,r,'#2a2430',5/unit)
  band(c,target.x,target.z,r,'#ffdc75',3/unit)
  if(Math.hypot(target.x-p.x,target.z-p.z)>4*r){
   c.save()
   c.beginPath()
   c.moveTo(p.x,p.z)
   c.lineTo(target.x,target.z)
   c.lineWidth=2.8/unit
   c.strokeStyle='#ffefb5d4'
   c.setLineDash([5/unit,6/unit])
   c.stroke()
   c.restore()
  }
 }
 c.translate(p.x,p.z)
 c.rotate(-p.yaw)
 const scale=(large?9:18)/unit
 c.scale(scale,scale)
 band(c,0,0,1,'#10233183',.54)
 band(c,0,0,1,'#97fcec',.1)
 polygon(c,'#082637',0,1.6,-1,-1.06,0,-.65,1,-1.06)
 polygon(c,'#fff9d5',0,1.21,-.7,-.8,0,-.46,.7,-.8)
 polygon(c,'#58ffc8',0,1.21,0,-.46,.7,-.8)
}

// Labels are drawn in chart pixels after terrain, so the renderer never has
// to rasterize a font at a fraction of its intended size. Prefer an empty
// margin over an unreadable overlapping or half-clipped place name.
export function lettering(c,unit,sea,p){
 const {a,d,e,f}=c.getTransform(),{ratio,width,height}=chart
 const occupied=[{x:32,y:34,w:21,h:26},{x:(a*p.x+e)/ratio,y:(d*p.z+f)/ratio,w:10,h:10}],labels=[]
 if(sea){
  for(const q of patrols)if(!p.catalog?.['corsair:'+q.id])occupied.push({x:(a*q.x+e)/ratio,y:(d*q.z+f)/ratio,w:7,h:7})
  for(const q of drift)if(!p.catalog?.['drift:'+q.id])occupied.push({x:(a*q.x+e)/ratio,y:(d*q.z+f)/ratio,w:4,h:4})
 }
 function caption(name,x,z,color='#fff0c5',size=1.3){
  const cx=(a*x+e)/ratio,cy=(d*z+f)/ratio
  if(cx<0||cx>width||cy<0||cy>height)return
  const px=Math.max(size*unit,sea?11:13)
  const font='800 '+px+'px Nunito,sans-serif'
  c.font=font
  const w=c.measureText(name).width/2+3,h=px*.56
  for(const dy of [0,px+3,-px-3]){
   const y=cy+dy
   if(y-h<3||y+h>height-3||cx-w<3||cx+w>width-3)continue
   if(occupied.some(r=>Math.abs(r.x-cx)<w+r.w&&Math.abs(r.y-y)<h+r.h))continue
   occupied.push({x:cx,y,w,h})
   labels.push({name,x:cx,y,color,font})
   break
  }
 }
 function paint(){
  c.save()
  c.setTransform(ratio,0,0,ratio,0,0)
  c.lineJoin='round';c.textAlign='center';c.textBaseline='middle'
  c.lineWidth=3.4;c.strokeStyle='#081a29'
  for(const {font,name,x,y,color} of labels){
   c.font=font;c.fillStyle=color
   c.strokeText(name,x,y);c.fillText(name,x,y)
  }
  c.restore()
 }
 return {caption,paint}
}
