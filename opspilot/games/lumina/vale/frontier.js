import {districts} from './archipelago.js'
export const cycle=900000
export const parts={Foundation:[1,80],Wall:[2,130],Gate:[2,100],Roof:[1,70],Vault:[3,125],Planter:[1,45],Ramp:[1,70],Tower:[4,190]}
export const crops={Fireplum:[50,3],Moonpea:[80,5],Sunmelon:[120,8]}
// Reach, impact, splash, recovery in ms, ammunition.
export const arms={
 Knife:[2.7,33,0,420,0],'Dawn saber':[3.8,41,0,650,0],'Night sword':[4,56,0,740,0],
 'Harvest scythe':[4,38,3.6,910,0],Bomb:[10,54,3.7,1300,1],Dynamite:[7,87,4.4,1750,2],Rocket:[22,110,5,2200,3]
}
export const risky=p=>!!districts[p.zone]?.raid&&p.y<12
export const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)
export function tile(p,turn=0){
 const a=Math.round(Math.atan2(p.faceX||0,p.faceY??-1)*2/Math.PI)+turn
 return {x:Math.round(p.x/2)*2+2*Math.round(Math.sin(a*Math.PI/2)),y:Math.round(p.y/2)*2+2*Math.round(Math.cos(a*Math.PI/2))}
}
export function solid(q){
 return q.hp>0&&['Wall','Tower','Vault','Hall','Inn','Spire'].includes(q.kind)
}
export function obstructed(list,x,y){
 return list?.some(q=>solid(q)&&Math.abs(q.x-x)<(q.city?1.85:.98)&&Math.abs(q.y-y)<(q.city?1.85:.98))
}
export function town(zone){
 const out=[]
 const add=(kind,x,y,hp,extra)=>out.push({id:out.length+1,kind,x,y,hp,max:hp,...extra})
 const swap=zone==='dusk'?-1:1
 for(const side of [-1,1])for(let i=0;i<4;i++){
   const x=side*(i%2?12:6),y=-4-7*i
   add(i===0?'Inn':i===3?'Spire':'Hall',x,y,220,{city:true})
   add(i%2?'Sentinel':'Warden',x-side*2.6,y+1,84,{city:true,npc:true})
 }
 for(let i=0;i<18;i++){
   const x=(i%2?1:-1)*swap*(18+(i%3)*6),y=6-5*Math.floor(i/2)
   add(['Boar','Hart','Hare'][i%3],x,y,[65,50,23][i%3],{wild:true})
 }
 for(let i=0;i<12;i++)add('Pine',(i%2?1:-1)*(14+i%3*5),9-Math.floor(i/2)*8,1,{tree:true})
 return out
}
export function targets(p,scene,players){
 if(!scene)return []
 const raid=risky(p)
 return [...scene.items.filter(q=>q.hp>0&&(q.wild||raid&&(q.city||q.owner&&q.owner!==p.id))),
 ...players.filter(q=>raid&&q.id!==p.id&&risky(q)).map(q=>({...q,id:'p'+q.id,kind:q.name,player:true}))]
 .sort((a,b)=>dist(p,a)-dist(p,b))
}
