import {stations,readMark} from '../glass-lane.js'
const dark='#273451',brass='#d79e55',linen='#ffe2ae',oak='#844f44'
const lights=[[.28,1.46,1.23],[1.65,.89,.28],[.69,.77,1.65]]
// Tide stations are built into the same static scene as the coastline.
// One moving signal per headland. A dimmed, stilled lens means a copied record.
export function headlands(w){
 for(const q of stations){
  if(q.zone!==w.id)continue
  const {side,x,z,shape}=q,light=lights[shape]
  const stone=['#507181','#824853','#534770'][shape],dye=['#239787','#bc3f53','#7675bf'][shape]
  const g=w.f.at(x,z-1.55)
  const tower=shape===0
  g.spire(0,-.1,0,1.47,.42,dark,1.36,10)
  g.spire(0,.32,0,1.34,.12,brass,1.21,10)
  g.spire(0,.44,0,1.19,1.14,stone,.89,10)
  for(let i=0;i<10;i++){
   const a=g.rotate(Math.PI*i/5)
   a.box(0,.6,.99,.12,.79,.16,linen)
   a.jewel(0,1.45,.92,.1,.24,light)
  }
  g.spire(0,1.55,0,1,.13,brass,1.15,10)
  g.spire(0,1.68,0,1.15,.12,dark,0,10)
  for(const s of [-1,1]){
   g.spire(.97*s,1.66,0,.114,2.15,brass,.08)
   g.jewel(.97*s,3.9,0,.18,.54,light)
  }
  if(tower){
   g.spire(0,3.62,0,1.53,1.4,dye,.24,8)
   g.spire(0,5,0,.21,1.42,brass,0)
  }else if(shape===1){
   g.ring(0,2.77,0,1.36,.12,brass,20)
   for(let i=0;i<12;i++)g.rotate(0).jewel(Math.sin(i*Math.PI/6)*1.36,2.77+Math.cos(i*Math.PI/6)*1.36,.09,.1,.24,light)
  }else{
   for(const s of [-1,1])g.tri([s*1.15,3.91,0],[s*.35,4.97,0],[s*1.12,2.83,.32],dye)
   g.box(0,3.63,0,2.32,.19,.24,brass)
  }
  g.halo(0,2.65,0,1.26)
  const signal=w.part(q.name,x,z-1.55,f=>{
   f.jewel(0,0,0,.42,1.29,light,7)
   f.ring(0,0,0,.72,.045,linen,16)
   f.rotate(1.57).ring(0,0,0,.64,.05,brass,14)
  },1,1,1,2.68)
  w.anim.push((t,dt,p)=>{
   const filed=p&&readMark(p,q)
   signal.rotation.y=filed?0:side*t*.59
   signal.position.y=filed?2.19:2.68+.14*Math.sin(t*1.6)
   signal.scale.setScalar(filed?.51:1)
  })
  // Old street lamps mark the drowned road, running parallel to the shore.
  for(let i=0;i<19;i++){
   const v=18-i*2
   for(const s of [-1,1])w.f.box(x+s*1.82,.003,v,.14,.022,1.71,brass)
   if(i%4===0){
    const post=w.f.at(x+side*3.6,v)
    post.spire(0,-.05,0,.18,2.56,oak,.08)
    post.jewel(0,2.75,0,.28,.71,light)
    post.spire(0,3.04,0,.41,.46,dye,.02)
    post.tri([0,2.44,0],[-side*.96,2.19,0],[0,1.71,0],dye)
   }
  }
  for(let i=0;i<15;i++){
   const h=2.8+Math.sin(i*1.7+shape)*1.52,X=side*(39.8+.71*Math.cos(i*3)),Z=19-i*3
   w.f.spire(X,-2,Z,2.3,h+2,stone,1.5,7)
   w.f.spire(X,h,Z,1.5,.53,dye,1.25,7)
   if(i%3===0)w.f.jewel(X,h+1.54,Z,.61,3.54,light)
  }
 }
}
