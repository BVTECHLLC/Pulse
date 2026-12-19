import {randomInt} from 'node:crypto';
import {shores,catchList,recipes,goods,emotes,sites,distance,sailing} from '../vale/tides.js'
export function tideRealm(online,store,tell,save,halt){
 const cooldown=new Map()
 let serial=0
 function spent(zone,now){return sites(zone).filter(q=>cooldown.get(q.id)>now).map(q=>q.id)}
 function incoming(p,now){
   return [...online.values()].filter(q=>q.expires>now&&q.offer?.to===p.id&&q.offer.until>now&&q.zone===p.zone&&distance(p,q)<6).map(q=>({...q.offer,name:q.name}))
 }
 function act(p,m,now){
   if(now<(p.tideAt||0))return
   p.tideAt=now+180
   const a=p.tasks.tides??={bag:{'Star seed':2,'Sun seed':1},book:[]}
   const b=a.bag, add=(key,n=1)=>b[key]=(b[key]||0)+n
   const {key,op}=m, atSea=sailing(p), idx=shores.indexOf(p.zone)
   if(op==='say'&&emotes.includes(key)&&!(p.voiceUntil>now)){
     p.voice=key;p.voiceUntil=now+2800;p.waveAt=now;return
   }
   if(idx<0&&!['offer','accept','cancel'].includes(op))return tell(p,'Return to the islands to use field gear.')
   if(op==='ride'&&!atSea){
     p.ride=p.ride?null:a['Moon elk']?'Moon elk':'Forest stag';return
   }
   if(op==='boat'){
     if(!atSea&&Math.hypot(p.x,p.y-25)>3)return tell(p,'Meet the skiff at the ferry.')
     halt(p);p.ride=null;p.x=atSea?0:5;p.y=atSea?25:31;p.cast=null;save(p);return
   }
   if(op==='fish'&&atSea){
     if(!p.cast||now>p.cast+3200){
       p.cast=now+1400+randomInt(1600);p.line=[p.x,p.y];return tell(p,'Watch the line…')
     }
     const bite=p.cast;p.cast=null
     if(now<bite||Math.hypot(p.x-p.line[0],p.y-p.line[1])>2)return tell(p,'Line slipped. Hold still until the bite.')
     const fish=catchList[idx],rich=sites(p.zone).some(q=>q.type==='Shoal'&&distance(p,q)<3)
     add(fish,rich?2:1)
     if(!a.book.includes(fish))a.book.push(fish)
     const rare=randomInt(rich?6:30)===0
     if(rare)add('Prism')
     save(p);return tell(p,fish+(rich?' ×2':'')+(rare?' + rare Prism!':''),'fish')
   }
   if(op==='take'&&!atSea){
     const q=sites(p.zone).find(s=>s.id===key&&distance(p,s)<3)
     if(!q||cooldown.get(key)>now)return
     if(q.type==='Bell'){
       const found=a.bells??=[]
       if(found.includes(p.zone))return tell(p,'This bell already sings for you.')
       found.push(p.zone);add('Prism');add('Star seed',2)
       if(found.length===shores.length){a['Moon elk']=true;add('Prism',3)}
       save(p)
       return tell(p,found.length===shores.length?'Winterwake complete • Moon elk saddle and bonus Prisms!':'Bell '+found.length+'/6 • Prism and two Star seeds','quest')
     }
     if(q.type==='Hart'&&p.ride)return tell(p,'Dismount to stalk the hart.')
     cooldown.set(key,now+45000)
     const item=q.type==='Hart'?'Antler':q.type
     if(q.type==='Hart'){add('Meat');add('Hide')}
     add(item);const seed=randomInt(2)?'Star seed':'Sun seed';add(seed)
     if(!randomInt(18)){add('Prism');tell(p,'Rare find • Prism!','loot')}
     else tell(p,item+' + '+seed,'loot')
   }else if(op==='grow'&&!atSea){
     if(a.plot){
       if(now<a.plot.at||p.zone!==a.plot.zone||distance(p,a.plot)>3)return tell(p,'Return to the ripe plant.')
       add(a.plot.crop,2);delete a.plot
     }else if(['Star seed','Sun seed'].includes(key)&&b[key]>0&&p.y<19){
       add(key,-1);a.plot={x:p.x,y:p.y,zone:p.zone,at:now+45000,crop:key==='Star seed'?'Starbloom':'Sunfruit'}
     }else return tell(p,'Plant inland with a seed in your pack.')
   }else if(op==='forge'&&typeof key==='string'&&Object.hasOwn(recipes,key)){
     const cost=Object.entries(recipes[key][0])
     if(!a[key]){
       if(cost.some(([k,n])=>!(b[k]>=n)))return tell(p,'Gather the missing ingredients first.')
       for(const [k,n] of cost)add(k,-n)
       a[key]=true
     }
     if(key!=='Moon elk')a[key.endsWith('opal')||key.endsWith('ruby')||key==='Prism heart'?'gem':'weapon']=key
     tell(p,key+' ready','loot')
   }else if(op==='offer'){
     const q=online.get(m.to)
     if(!q||q.expires<=now||q===p||q.zone!==p.zone||distance(q,p)>=6||!goods.includes(key)||!goods.includes(m.want)||key===m.want||!b[key])return tell(p,'Choose a nearby player and two different goods.')
     p.offer={id:++serial,to:q.id,give:key,want:m.want,until:now+30000}
     tell(q,p.name+' offers a swap • Open Trail → Crew');return
   }else if(op==='cancel'){p.offer=null;return}
   else if(op==='accept'){
     const q=[...online.values()].find(v=>v.offer?.id===key)
     if(!q||!incoming(p,now).some(v=>v.id===key))return
     const {give,want}=q.offer,c=q.tasks.tides.bag
     q.offer=null
     if(!(b[want]>0&&c[give]>0))return tell(p,'Trade expired • stock changed.')
     add(want,-1);add(give);c[give]--;c[want]=(c[want]||0)+1
     try{store.atomic(()=>{save(p);save(q)})}catch(err){add(want);add(give,-1);c[give]++;c[want]--;throw err}
     tell(q,'Received '+want,'loot');tell(p,'Received '+give,'loot');return
   }else return
   save(p)
 }
 return {spent,incoming,act}
}
