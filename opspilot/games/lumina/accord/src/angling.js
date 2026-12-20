// The original six entries are also used by the Nine Shores save bridge.
// Trophy lengths, pier records and rare fish live in their own bounded journal.
import {ports,hotspots} from './sea.js'
export const fish=[
 ['Bellfin',19,44,''],['Rose carp',31,88,'kelp'],['Pearl skate',54,148,'pearl'],
 ['Lantern eel',65,169,'lantern'],['Solar marlin',128,296,'reef'],['Glacier cod',40,109,'ice'],
 ['Orchid oarfish',184,455,'orchid'],['Thunder sailfish',132,326,'gale'],['Sunburst manta',217,489,'lagoon'],
 ['Honeybell trout',22,56,'pond']
].map(([name,min,max,id])=>({name,min,max,id}))
export const rareFish=[6,7,8]
export const ground=i=>i===0?{x:0,z:15,range:1.8,name:'Open water'}:
  (rareFish.includes(i)?ports:hotspots).find(q=>q.id===fish[i].id)
export function tideAt(p){
 return rareFish.find(i=>{
  const q=ground(i)
  return q&&Math.hypot(q.x-p.x,q.z-p.z)<=6
 })
}
// One pass per 1.35 s, with three generous opportunities before the line
// snaps. A normal catch still works anywhere in the four-second bite window.
export function gauge(line,time){
 const age=time-line.bite
 const position=age<0?0:1-Math.abs((age/1.35)%2-1)
 return {position,perfect:age>=0&&time<=line.end&&Math.abs(position-.5)<=.21}
}
// Called only by an already successful server-side reel. Client packets
// cannot nominate the species, timing verdict, roll, size or payout.
export function landFish(p,line,ctx,base,random=Math.random){
 const {perfect}=gauge(line,ctx.time)
 const target=p.zone==='sea'&&tideAt(p)===line.tide?line.tide:undefined
 const log=p.angling??={best:{},attempts:{}}
 let kind=base,reward=perfect?2:0
 if(perfect&&rareFish.includes(target)){
  const n=(log.attempts[target]||0)+1
  if(n>=4||random()<(p.sonar>0?.5:.25)){kind=target;reward+=12;log.attempts[target]=0}
  else log.attempts[target]=n
 }
 const {name,min,max}=fish[kind]
 if(p.catalog)p.catalog['fish:'+kind]=true
 const cm=min+Math.round((max-min)*(perfect?.45+.55*random():.82*random()))
 const best=cm>(log.best[kind]||0)
 if(best)log.best[kind]=cm
 if(reward)p.inv.crystal=(p.inv.crystal||0)+reward
 ctx.emit?.({type:'landed',who:p.id,zone:p.zone,x:line.x??-6,z:line.z??25.36,kind,cm,perfect,best})
 const notice=(kind===base?'':'Rare · ')+name+' · '+cm+' cm'+(best?' ★':'')+(reward?' · Perfect +'+reward+' crystals':'')
 return {kind,notice}
}
