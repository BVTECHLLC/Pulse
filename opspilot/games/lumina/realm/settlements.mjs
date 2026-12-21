import {districts,worldMaps} from '../vale/archipelago.js'
import {meadowWorks,cycle,parts,crops,arms,risky,dist,tile,obstructed,town,targets,patrol} from '../vale/frontier.js'
const within=(p,q,r)=>dist(p,q)<=r
const occupied=(q,pos,r)=>Math.hypot((q.hx??q.x)-pos.x,(q.hy??q.y)-pos.y)<r
// Budget a full cabin for sixteen builders. Keep the shared layout within
// the transport frame limit even when every planter is bearing fruit.
const capacity=town('willow').length+16*9
const loot={
 'Snow fox':[1,2,0,3],Wolf:[2,2,0,3],Reindeer:[3,1,2,3],
 'Musk ox':[4,3,0,4],'Polar bear':[5,4,0,7],Hart:[1,1,1,2],Boar:[3,1,0,2],Hare:[1,1,0,2]
}
export function settlements(world,online,store,save,travel,halt,maxHp,tell){
 const maps=world.encounters.districts??={}
 const events=new Map()
 let revision=1
 function map(z){
   const m=maps[z]??={items:town(z),serial:100,until:0,trails:1}
   if(!m.trails){
     // Extend old saves in place. Preserve player builds, raids, fallen
     // animals, the original 46 objects and every owner's vault contents.
     const old=new Map(m.items.map(q=>[q.id,q]))
     for(const q of town(z)){
       const o=old.get(q.id)
       if(!o)m.items.push(q)
       else if(q.npc||q.wild){o.hx=q.hx;o.hy=q.hy}
     }
     m.trails=1
   }
   return m
 }
 function state(p){
   return p.tasks.camp??={wood:18,ammo:8,scrap:0,meals:0,gun:'Knife',kills:0,harvest:0}
 }
 function players(z){return [...online.values()].filter(p=>p.zone===z)}
 function commit(...people){
   revision++
   store.atomic(()=>{for(const p of new Set(people))save(p);store.saveWorld(world)})
 }
 function refresh(z,now){
   const m=map(z)
   let changed=false
   if(m.until&&now>=m.until){
     m.until=0
     m.items=m.items.filter(q=>!q.city).concat(town(z).filter(q=>q.city))
     changed=true
     for(const p of players(z)){
       if(obstructed(m.items,p.x,p.y)){p.x=0;p.y=15;halt(p);p.dirty=true}
       tell(p,'The clock struck fifteen. The city has rebuilt its streets.')
     }
   }
   for(const q of m.items)if(q.back&&now>=q.back){
     delete q.back;delete q.carcass;q.hp=q.max;changed=true
   }
   patrol(m.items,now)
   if(changed){revision++;store.saveWorld(world)}
   return m
 }
 function scene(z,now){
   if(!Object.hasOwn(districts,z))return
   const m=refresh(z,now)
   return {revision,items:m.items,until:m.until,fx:(events.get(z)||[]).filter(e=>now-e.at<950)}
 }
 function blocked(p,x,y){return !!districts[p.zone]&&obstructed(map(p.zone).items,x,y)}
 function hurt(p,amount,now,attacker){
   if(!risky(p))return
   p.hp-=amount;p.hurtAt=now
   if(p.hp>0)return
   const bag=state(p),loss=Math.ceil(bag.scrap/2)
   bag.scrap-=loss
   if(attacker){state(attacker).scrap+=loss;state(attacker).kills++;tell(attacker,'Rival defeated • +'+loss+' scrap','loot')}
   halt(p);p.hp=maxHp(p);p.x=0;p.y=16
   tell(p,'Rescued at the pier • lost '+loss+' carried scrap. Stored materials are safe outside raids.')
 }
 function tick(now){
   for(const z of Object.keys(districts)){
     const people=players(z)
     if(!people.length)continue
     const m=refresh(z,now)
     if(!m.until)continue
     for(const p of people)if(risky(p)&&now>=(p.guardHit||0)){
       const guard=m.items.find(q=>q.npc&&q.hp&&within(p,q,5))
       if(guard){p.guardHit=now+1700;hurt(p,13,now);commit(p);tell(p,guard.kind+' hit you • −13 HP')}
     }
   }
 }
 function act(p,msg,now){
   if(now<(p.campAt||0))return
   p.campAt=now+155
   const {op,key}=msg,z=p.zone
   if(op==='cat'&&p.farm&&z==='harbor'){
     p.tasks.vivian=!p.tasks.vivian;save(p);return
   }
   if(op==='travel'){
     if(!p.farm||!Object.hasOwn(worldMaps,z)||typeof key!=='string'||!(Object.hasOwn(worldMaps,key)||key==='field'))return
     if(key===z||now<p.doorAt)return
     if(p.y>27)return tell(p,'Dock your skiff before taking a winter route.')
     if(districts[key]?.raid&&msg.consent!==true)return
     if(risky(p))return tell(p,'Reach the protected pier to travel.')
     const [tx,ty]=key==='harbor'?[-5,1]:key==='field'?[0,14]:districts[key]?[0,16]:[0,24]
     return travel(p,{to:key,tx,ty,required:0},now)
   }
   if(!Object.hasOwn(districts,z)||!p.farm)return
   const m=refresh(z,now),a=state(p),raid=risky(p),people=players(z)
   const pack=p.tasks.tides??={bag:{'Star seed':2,'Sun seed':1},book:[]}
   const b=pack.bag,add=(k,n=1)=>b[k]=(b[k]||0)+n
   const near=m.items.filter(q=>within(p,q,3.4)).sort((l,r)=>dist(p,l)-dist(p,r))
   const own=near.find(q=>q.owner===p.id&&q.id===key)
   if(op==='cabin'){
     const x=Math.round(p.x/2)*2,y=Math.round(p.y/2)*2
     if(y>6||y< -62||Math.abs(x)<18||Math.abs(x)>52)return tell(p,'Move to the outer grass, at least 18 m east or west of the central road.')
     const layout=[[-2,-2,'Wall'],[0,-2,'Wall'],[2,-2,'Wall'],[-2,0,'Wall'],[2,0,'Wall'],[-2,2,'Wall'],[0,2,'Gate'],[2,2,'Wall'],[0,0,'Roof']]
     if(a.wood<17||m.items.length+9>capacity||m.items.filter(q=>q.owner===p.id).length>19)return tell(p,'A cabin needs 17 timber and 9 free building slots.')
     if(layout.some(([dx,dy])=>m.items.some(q=>occupied(q,{x:x+dx,y:y+dy},q.city&&!q.npc?3:1.6))||people.some(q=>q!==p&&dist(q,{x:x+dx,y:y+dy})<1.6)))return tell(p,'Find a clear patch of grass for the cabin.')
     a.wood-=17
     for(const [dx,dy,kind] of layout){
       const hp=parts[kind][1]
       m.items.push({id:++m.serial,x:x+dx,y:y+dy,kind,hp,max:hp,owner:p.id,ownerName:p.name,turn:dy===0,stock:0})
     }
     tell(p,'Cabin raised • leave through the south gate.')
   }else if(op==='build'&&typeof key==='string'&&Object.hasOwn(parts,key)){
     if(meadowWorks[key]&&z!=='willow')return tell(p,'These workshops belong in Willowstead.')
     const pos=tile(p),{x,y}=pos,[cost,hp]=parts[key]
     if(y>8||y< -64||Math.abs(x)>54||Math.abs(x)<3||Math.abs(x)<15&&y<1&&y> -30)return tell(p,'Build on the outer meadows or the green strip south of town.')
     if(a.wood<cost)return tell(p,'Chop a pine for more timber.')
     if(m.items.length>=capacity||m.items.filter(q=>q.owner===p.id).length>=28)return tell(p,'Building limit reached. Reclaim a piece.')
     const base=m.items.find(q=>dist(q,pos)<.1&&q.kind==='Foundation'&&q.owner===p.id)
     if(m.items.some(q=>occupied(q,pos,q.city&&!q.npc?3:1.55)&&!(q===base&&key!=='Foundation'))||
       people.some(q=>Math.abs(x-q.x)<1&&Math.abs(y-q.y)<1))return tell(p,'That space is occupied. Take a step and turn.')
     a.wood-=cost
     m.items.push({...pos,id:++m.serial,kind:key,hp,max:hp,owner:p.id,ownerName:p.name,turn:Math.abs(p.faceX)>Math.abs(p.faceY),stock:0})
     tell(p,key+' placed • '+a.wood+' timber left')
   }else if(op==='work'&&z==='willow'&&own&&Object.hasOwn(meadowWorks,own.kind)){
     const k=own.kind,plan=meadowWorks[k],ready=a.craftAt??={}
     if(now<(ready[k]||0))return tell(p,'This workshop is cooling down.')
     const price={Apiary:['wood',1],Glasshouse:['meals',1],Kiln:['wood',2],Orrery:['scrap',3]}[k]
     if(a[price[0]]<price[1])return tell(p,'Bring '+plan.cost+' to the '+k+'.')
     a[price[0]]-=price[1]
     ready[k]=now+plan.seconds*1000
     if(k==='Apiary')a.meals+=2
     if(k==='Glasshouse')add('Starbloom',2)
     if(k==='Kiln')a.scrap+=3
     if(k==='Orrery')add('Prism')
     const book=a.moths??={}
     const fresh=!book[k]
     book[k]=true
     const complete=fresh&&Object.keys(meadowWorks).every(name=>book[name])
     if(complete){add('Prism',2);a.wood+=10}
     tell(p,plan.yield+(fresh?' • '+plan.moth+' found':'')+(complete?' • Lantern keeper! +10 timber and 2 Prisms':''),'loot')
   }else if(op==='remove'&&own&&!own.stock&&!own.crop){
     m.items.splice(m.items.indexOf(own),1);a.wood+=parts[own.kind][0]
   }else if(op==='repair'&&own&&own.hp<own.max&&a.wood){a.wood--;own.hp=own.max}
   else if(op==='bank'&&own?.kind==='Vault'){
     if(msg.withdraw===true){a.scrap+=own.stock;own.stock=0}
     else{own.stock+=a.scrap;a.scrap=0}
   }else if(op==='plant'&&own?.kind==='Planter'&&!own.crop&&typeof msg.seed==='string'&&Object.hasOwn(crops,msg.seed)){
     own.crop=msg.seed;own.at=now+crops[msg.seed][0]*1000;own.water=false
   }else if(op==='water'&&own?.crop&&!own.water){own.water=true;own.at-=15000}
   else if(op==='pick'&&own?.crop&&now>=own.at){
     const gain=crops[own.crop][1]+(own.water?2:0)
     a.scrap+=gain;a.harvest++;a.ammo+=own.crop==='Fireplum'?3:1
     add(own.crop==='Moonpea'?'Starbloom':'Sunfruit',2)
     if(a.harvest%5===0){add('Prism',1);tell(p,'Fifth harvest • Prism!','loot')}
     else tell(p,own.crop+' • +'+gain+' scrap','loot')
     delete own.crop;delete own.at;delete own.water
   }else if(op==='chop'){
     const tree=near.find(q=>q.tree&&q.hp)
     if(!tree)return tell(p,'Move beside a pine.')
     tree.hp=0;tree.back=now+55000;a.wood+=5;add('Cedar',1)
   }else if(op==='skin'){
     const q=near.find(q=>q.carcass)
     if(!q)return tell(p,'Move closer to a fallen animal.')
     const [meat,hide,antler,scrap]=loot[q.kind]
     q.carcass=false;add('Meat',meat);add('Hide',hide)
     if(antler)add('Antler',antler)
     const prism=q.kind==='Polar bear'&&Math.random()<.16
     if(prism)add('Prism',1)
     a.scrap+=scrap
     tell(p,q.kind+' • '+meat+' meat, '+hide+' hide, '+scrap+' scrap'+(antler?', '+antler+' antler':'')+(prism?' • Rare Prism!':''),'loot')
   }else if(op==='cook'&&b.Meat&&a.wood){add('Meat',-1);a.wood--;a.meals+=2}
   else if(op==='eat'&&a.meals&&p.hp<maxHp(p)){a.meals--;p.hp=Math.min(maxHp(p),p.hp+42)}
   else if(op==='reload'&&a.scrap>=3){a.scrap-=3;a.ammo+=6}
   else if(op==='equip'&&typeof key==='string'&&Object.hasOwn(arms,key)){
     if(!['Knife','Bomb','Rocket','Dynamite'].includes(key)&&!pack[key])return tell(p,'Craft it at the island forge first.')
     a.gun=key
   }else if(op==='hit'){
     const [reach,power,radius,delay,cost]=arms[a.gun]
     if(now<(p.swingAt||0))return
     if(cost&&!raid)return tell(p,'Explosives only work beyond a raid pier.')
     if(cost>a.ammo)return tell(p,'Grow Fireplums or exchange scrap for ammo.')
     const valid=targets(p,m,people),aim=valid.find(q=>q.id===key)
     if(!aim||!within(p,aim,reach))return tell(p,'Move closer or switch weapons.')
     p.swingAt=now+delay;a.ammo-=cost
     const fx=events.get(z)||[]
     fx.push({x:p.x,y:p.y,u:aim.x,v:aim.y,at:now,kind:a.gun,r:radius});events.set(z,fx.slice(-18))
     const dirty=[p]
     for(const q of valid){
       if(q!==aim&&(!radius||dist(aim,q)>radius))continue
       const damage=q===aim?power:Math.ceil(power*.58)
       if(q.player){
         const victim=people.find(v=>'p'+v.id===q.id)
         hurt(victim,Math.ceil(damage*.58),now,p);dirty.push(victim);continue
       }
       if(q.city&&!m.until){m.until=now+cycle;for(const u of people)tell(u,'Raid sirens • city restoration in 15 minutes')}
       q.hp=Math.max(0,q.hp-damage)
       if(q.hp)continue
       if(q.wild){q.carcass=true;q.back=now+65000;tell(p,'Move beside the animal to skin it.')}
       if(q.city){a.scrap+=q.npc?3:6;tell(p,q.kind+' down • scrap salvaged','loot')}
       if(q.owner){a.scrap+=1+q.stock;m.items.splice(m.items.indexOf(q),1);tell(p,'Salvaged '+(1+q.stock)+' scrap','loot')}
     }
     return commit(...dirty)
   }else return tell(p,'Move closer or check your supplies.')
   commit(p)
 }
 return {act,scene,blocked,tick}
}
