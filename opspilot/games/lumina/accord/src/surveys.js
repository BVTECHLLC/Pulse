// The captains each charted part of the same voyage. Each traveler can read
// every inscription, even if another player has already taken a rubbing.
export const surveys={
 petal:{zone:'orchid',x:-16,z:-7,name:'Petal Sigil',
   story:'A moth came aboard with pollen on its wings. We followed its sisters to the island that blooms at dusk.'},
 brass:{zone:'gale',x:17,z:2,name:'Brass Sigil',
   story:'The Admiral stole our flowers. Now each turn of his great clock returns this city to the hour of the theft.'},
 star:{zone:'lagoon',x:15,z:-16,name:'Star Sigil',
   story:'We dropped the last seed into the sea. The Oracle taught it to sing. Even here, we can hear the bells of home.'}
}
const stations=Object.entries(surveys).map(([id,d])=>Object.assign(d,{id,action:'survey',range:2.6}))
export const surveyCount=p=>stations.filter(q=>p.sigils?.[q.id]===true).length
export function surveyPoints({self:p}){
 const q=stations.find(q=>q.zone===p.zone)
 return q?[{...q,name:(p.sigils?.[q.id]?'Read ':'Trace ')+q.name}]:[]
}
export function surveyAct(w,p,msg,ctx){
 const q=stations.find(q=>q.zone===p.zone&&q.id===msg.id)
 if(!q||msg.action!=='survey'||p.hp<=0||p.travel||!(Math.hypot(p.x-q.x,p.z-q.z)<=q.range+.2))return 'Move closer to the sigil.'
 if(p.sigils?.[q.id])return q.story
 p.sigils={...p.sigils,[q.id]:true}
 if(p.catalog)p.catalog['relic:'+q.id]=true
 const count=surveyCount(p),bonus=count===stations.length
 p.inv.shard=(p.inv.shard||0)+(bonus?6:1)
 p.xp+=15
 ctx.emit({type:'quest',x:q.x,z:q.z,zone:q.zone,who:p.id})
 return q.name+' · '+count+'/3 · +15 XP · '+(bonus?'Set complete! +6 Crown shards':'+1 Crown shard')
}
