import {districts} from './archipelago.js'
export const cycle=900000
// Each workshop turns a different local resource into trail supplies. A
// character keeps the four glass moths even after moving the workshop.
export const meadowWorks={
 Apiary:{timber:4,hp:55,seconds:90,cost:'1 timber',yield:'2 meals',moth:'Honeywing',hue:'#ffcd64'},
 Glasshouse:{timber:6,hp:60,seconds:100,cost:'1 meal',yield:'2 Starbloom',moth:'Roseglass',hue:'#f1a5cb'},
 Kiln:{timber:5,hp:95,seconds:120,cost:'2 timber',yield:'3 scrap',moth:'Cinderlace',hue:'#ff907e'},
 Orrery:{timber:8,hp:80,seconds:180,cost:'3 scrap',yield:'1 Prism',moth:'Northstar',hue:'#87ebfc'}
}
export const parts={...Object.fromEntries(Object.entries(meadowWorks).map(([k,q])=>[k,[q.timber,q.hp]])),Foundation:[1,80],Wall:[2,130],Gate:[2,100],Roof:[1,70],Vault:[3,125],Planter:[1,45],Ramp:[1,70],Tower:[4,190]}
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
 // IDs 1..46 are part of old saves. The new trails fit below 101, where
 // player-owned structures begin. Never renumber an existing animal or tree.
 for(const side of [-1,1]){
   for(const [kind,x,y] of [['Inn',43,-22],['Hall',33,-43],['Spire',10,-53]]){
     add(kind,side*x,y,220,{city:true})
     add(kind==='Hall'?'Sentinel':'Warden',side*(x-2.6),y+1,84,{city:true,npc:true})
   }
   for(const [kind,x,y,hp] of [
     ['Snow fox',12,16,29],['Reindeer',39,10,65],['Wolf',48,-8,52],
     ['Musk ox',38,-32,91],['Polar bear',49,-49,132],['Reindeer',24,-46,65],
     ['Snow fox',36,-57,29],['Wolf',17,-61,52],['Polar bear',5,-43,132]
   ])add(kind,side*swap*x,y,hp,{wild:true})
   for(const [x,y] of [[26,16],[47,12],[52,2],[39,-8],[53,-24],[49,-34],
     [55,-47],[44,-61],[28,-56],[22,-42],[7,-61]])
     add('Pine',side*x,y,1,{tree:true})
 }
 for(const q of out)if(q.wild||q.npc){q.hx=q.x;q.hy=q.y}
 return out
}
// The client walks exactly the same paths using snapshot time, including
// on compact snapshots where the server omits the district layout. Neither
// endpoint integrates velocity, so packet delays never accumulate drift.
export function patrol(items,now){
 const structures=items.filter(q=>q.owner&&solid(q))
 for(const q of items){
   if(!(q.npc||q.wild)||!q.hp||q.hx==null)continue
   let rx=q.npc?.38:q.id<=46?2.34:3.33,ry=q.npc?2.95:rx*.7
   for(const b of structures){
     const dx=Math.abs(q.hx-b.x),dy=Math.abs(q.hy-b.y)
     if(dx>rx+1.2||dy>ry+1.2)continue
     if(dx>dy)rx=Math.max(0,dx-1.2)
     else ry=Math.max(0,dy-1.2)
   }
   const slow=q.kind==='Polar bear'||q.kind==='Musk ox'
   const speed=q.npc?.39:slow?.255:q.kind==='Hare'||q.kind==='Snow fox'?.64:.43
   const phase=(now*.001*speed+q.id*2.4)%(Math.PI*2)
   const a=phase+.71*Math.sin(phase+q.id)
   const x=Math.cos(a),y=Math.sin(a)
   q.x=Math.round(1000*(q.hx+rx*x))/1000
   q.y=Math.round(1000*(q.hy+ry*y))/1000
   q.yaw=Math.round(1000*Math.atan2(-rx*y,ry*x))/1000
 }
}
export function targets(p,scene,players){
 if(!scene)return []
 const raid=risky(p)
 return [...scene.items.filter(q=>q.hp>0&&(q.wild||raid&&(q.city||q.owner&&q.owner!==p.id))),
 ...players.filter(q=>raid&&q.id!==p.id&&risky(q)).map(q=>({...q,id:'p'+q.id,kind:q.name,player:true}))]
 .sort((a,b)=>dist(p,a)-dist(p,b))
}
