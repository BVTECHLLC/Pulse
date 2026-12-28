import {islands} from './archipelago.js'
export const shores=Object.keys(islands)
export const catchList=['Bellfin','Rose carp','Pearl skate','Lantern eel','Solar marlin','Glacier cod']
export const lore=[
 'Mira rang the harbor bell underwater. Six fish answered, each carrying a different note.',
 'Rosie planted a scale beneath the mill. The first rose opened with the sound of running water.',
 'Pearl kept the lowest note in a shell. It still hums when a skate crosses the reef.',
 'Ivo lit the first lighthouse with an eel. For one winter the beam pointed down.',
 'The astronomers followed that beam and found a second sun in the belly of a marlin.',
 'When the ice broke, the last note rose through the fjord. The lost fleet answered from home.'
]
export const recipes={
 'Dawn saber':[{Hide:2,Cedar:2},'All attacks +6'],
 'Harvest scythe':[{Obsidian:1,Starbloom:2},'Skills +11'],
 'Night sword':[{Prism:1,Hide:3},'All attacks +12'],
 'Reef knife':[{Cedar:2,Bellfin:1},'Basic attacks +4'],
 'Gale bow':[{Cedar:4,Antler:2,'Rose carp':1},'Skills +9'],
 'Eclipse glaive':[{Obsidian:2,'Solar marlin':1,'Glacier cod':1},'All attacks +10'],
 'Dawn opal':[{Starbloom:2,'Pearl skate':1},'Socket • +3 damage'],
 'Storm ruby':[{Obsidian:1,'Lantern eel':1},'Socket • +6 damage'],
 'Prism heart':[{Prism:1,Sunfruit:2,Obsidian:2},'Socket • +9 damage'],
 'Moon elk':[{Antler:2,Starbloom:1},'Swift saddle • 14 m/s']
}
export const emotes=['Ahoy!','Follow me','Nice catch!','Thank you','Dance','Need help']
export const goods=['Meat','Hide','Cedar','Antler','Obsidian','Starbloom','Star seed','Sun seed','Sunfruit','Prism',...catchList]
export function sailing(p){return !!islands[p.zone]&&channel(p.x,p.y)}
export function channel(x,y){return y>=28&&y<=68&&Math.abs(x)<=36&&(Math.abs(x)>2||y>30)}
export function pace(p,fast){
 return p.skiff?(fast?25:15):p.ride==='Moon elk'?14:p.ride?11:fast?8.5:5
}
const cache=new Map()
export function sites(zone){
 if(cache.has(zone))return cache.get(zone)
 const map=islands[zone]
 if(!map)return []
 const [l,t,r]=map.bounds
 const list=[[5,5,'Cedar'],[-6,10,'Hart'],[l+5,t+6,'Hart'],[r-5,t+5,'Cedar'],[l+6,11,'Cedar'],[r-5,9,'Hart'],[0,t+4,'Obsidian'],[-26,45,'Shoal'],[24,57,'Shoal'],[l+10,t+16,'Obsidian'],[r-10,t+14,'Hart'],[l*.4,t+8,'Cedar'],[r*.4,t+10,'Cedar'],[l+5,t*.43,'Hart'],[r-6,t*.4,'Obsidian'],[l+12,t+10,'Cedar'],[r-9,t+7,'Obsidian']].map(([x,y,type],i)=>({x,y,type,id:zone+i}))
 list.push({x:shores.indexOf(zone)%2?l+16:r-16,y:t+5,type:'Bell',id:zone+'_chime'})
 cache.set(zone,list)
 return list
}
export function distance(p,q){return Math.hypot(p.x-q.x,p.y-q.y)}
export function closest(p,spent){return sites(p.zone).find(q=>!spent?.includes(q.id)&&distance(p,q)<3)}
export function bonus(a,basic){
 if(!a)return 0
 return (a.weapon==='Night sword'?12:a.weapon==='Dawn saber'?6:a.weapon==='Harvest scythe'&&!basic?11:a.weapon==='Eclipse glaive'?10:a.weapon==='Gale bow'&&!basic?9:a.weapon==='Reef knife'&&basic?4:0)+(a.gem==='Prism heart'?9:a.gem==='Storm ruby'?6:a.gem?3:0)
}
