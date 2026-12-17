// Honeybell Harbor. The online realm and offline simulator use the same menu
// of legal actions. The caller supplies a trusted save and checks proximity.
// Only the opaque action/item pair comes from the player. No client quantities,
// prices, timestamps or quest flags are accepted.
import {beds,villagers,harvestSites} from './archipelago.js'

export const farmItems={}
export const farmCrops={}
function item(id,name,kind,sell,detail,extra={}){
  farmItems[id]={name,kind,sell,detail,...extra}
}
for(const [crop,name,days,color,buy,sell,season] of [
  ['turnip','Pearl turnip',1,'#eee3ff',3,8,0],['carrot','Sun carrot',2,'#ff934c',5,15,0],
  ['pea','Sugar pea',2,'#95dd59',6,17,0],['tomato','Lantern tomato',2,'#fd534f',8,20,1],
  ['melon','Sailor melon',3,'#5dbd81',11,32,1],['pumpkin','Pie pumpkin',3,'#ffb13d',13,37,2],
  ['rose','Rose of the wind',2,'#ee6594',10,25,2],['berry','Frostberry',3,'#757bff',13,39,3],
  ['lily','Moon lily',4,'#9ee9f9',18,54,3]
]){
  const seed=crop+'Seed', timing=days+' watered night'+(days===1?'':'s')
  const peak=['Spring','Summer','Autumn','Winter'][season]
  farmCrops[crop]={name,days,color,seed,season}
  item(crop,name,'Harvest',sell,'Pick an extra one in '+peak+'.')
  item(seed,name+' seed','Seed',0,timing+' · '+peak+' bonus',{buy})
}
for(const [id,name,sell,where] of [
  ['bramble','Bramble berries',4,'Wild berries by the farm'],
  ['apple','Blush apple',7,'Petal Isle apple grove'],['honey','Wild honey',10,'Petal Isle hives'],
  ['glass','Tumbled sea glass',10,'Pearl Strand tide pools'],['stone','Moonstone',14,'Moonpine Isle outcrop'],
  ['cap','Umbrella mushroom',7,'Moonpine Isle mushroom ring'],['egg','Speckled egg',8,'A nesting hen at home']
])item(id,name,'Gathered',sell,where)
for(const [id,name,price,where] of [
  ['dace','Ribbon dace',6,'Harbor'],['carp','Kite carp',12,'Harbor'],['cod','Star cod',13,'Pearl Strand'],
  ['skate','Cloud skate',21,'Pearl Strand'],['koi','Opal koi',38,'Any']
])item(id,name,'Catch',price,where+' fishing spot')
for(const [id,name,price,cost] of [
  ['jam','Blush preserve',25,{bramble:1,apple:1}],['tart','Orchard tart',44,{apple:1,honey:1,egg:1}],
  ['soup','Lighthouse chowder',50,{dace:1,turnip:1,carrot:1}],['pie','Moonrise pie',75,{pumpkin:1,cap:1,egg:1}],
  ['tea','Winter tea',78,{berry:1,honey:1}],['skewer','Dockside skewer',51,{cod:1,tomato:1}],
  ['salad','Snow pea salad',54,{pea:1,carrot:1,apple:1}],['pickle','Melon pickles',61,{melon:1,bramble:2}]
])item(id,name,'Kitchen',price,'Made at Clove’s café',{cost})
for(const [id,name,price,cost] of [
  ['lure','Sea glass lure',24,{glass:1,dace:1}],['chimes','Porch chimes',50,{stone:1,glass:2}],
  ['lantern','Moth lantern',106,{lily:1,honey:1,stone:1}]
])item(id,name,'Artisan',price,'Made at Flint’s forge',{cost})
for(const [id,name,buy,detail] of [
  ['hen','Dottie the hen',55,'A fresh egg every morning.'],
  ['hive','Bluebell hive',82,'A jar of honey every other morning.'],
  ['sprinkler','Dew sprinkler',120,'Waters new seeds and growing plants every day.'],
  ['rod','Kelp line',68,'Two extra casts per fishing spot each day.'],
  ['basketry','Willow creel',74,'One extra item at every foraging site.']
])item(id,name,'Upgrade',0,detail,{buy})
for(const [id,name,buy,damage,cost,effect] of [
  ['oar','Shipwright’s oar',32,1,null,'An extra harbor cast.'],
  ['hook','Reef hook',75,2,null,'Double the sea glass at tide pools.'],
  ['sickle','Moon sickle',0,3,{stone:2,cap:1},'Pick one extra winter crop.'],
  ['beam','Beacon blade',0,4,null,'Find a jar of honey each morning.']
])item(id,name,'Weapon',0,'+'+damage+' monster damage · '+effect,{buy,damage,cost})

const greetings={
  mira:'The kettle’s on. Need a good night’s sleep or a little company?',
  pipkin:'Turnips on the left, tomatoes on the right. Mind the sleeping cat.',
  clove:'Grab an apron. What’s in that basket?',
  flint:'Set your tools on the bench. I’ll get the fire going.',
  lark:'Come on up the steps. I’ve got the market list right here.',
  finch:'A spool of line, a new oar, or just a fishing story?',
  rosie:'Welcome to the orchard. Help yourself to apples by the mill.',
  pearl:'Step out of the wind. You can see the tide pools from here.',
  ivo:'Walk softly. The seedlings are still asleep.'
}
const neighbors={
  mira:['Homesteader','rose','The little gate sticks. Lift it gently. My boy painted the latch the year he turned six.',
    'Your pillow is full of lavender. Tell me if you dream in purple.',
    'There’s a line on my kitchen wall for each of the big tides. That top one? I was in a rowboat, indoors.',
    'This place is yours now. You’ll find your name on the good mug.'],
  pipkin:['Seed counter','pea','I saved you the crooked row. Straight rows make the snails too confident.',
    'Seeds keep a promise even if you forget a day. Water and sleep whenever you like.',
    'I’ve planted a sundial in radishes. Ask me the time next spring.',
    'I put aside the seed packet with the nicest drawing. It’s a tiny portrait of us.'],
  clove:['Café','egg','A gull once stole my best pastry. Every morning he comes in, looks at the menu and leaves.',
    'I judge a good stew by how long the room stays quiet after the first spoonful.',
    'I keep the cracked cups. Each one whistles a different note when you pour.',
    'I named the table by the window after you. Pull up a chair.'],
  flint:['Forge','stone','Hear that little ping? Moonstone sings as it cools. My apprentice thinks I’m humming.',
    'I mend kettles on Thursdays. Most of them just miss their lids.',
    'A ship’s nail has a hard life. Hot birth, cold feet, years of travel.',
    'I stamped a bell on your tools. I’ll know my work when your grandkids bring them back.'],
  lark:['Mayor','jam','I ask every new neighbor the same question. Do you prefer a parade with or without ducks?',
    'The council moved to the orchard. We get more done when our mouths are full.',
    'In this town we measure distance in pies. The ferry is half a pie from here.',
    'If you ever need a witness, a ribbon cut, or a second spoon, you know where to find me.'],
  finch:['Harbor tackle','carp','Red float, black stripe. That’s my missing tackle. The fish seem to collect it.',
    'Cast into the quiet patch beside the pier. The daring ones swim right up to your shoes.',
    'There’s a letter behind every stamp in my tackle box. I’m waiting to have something nice to write back.',
    'I sent my first letter home. I wrote about the day you turned up.'],
  rosie:['Orchard keeper','tart','The bees follow the lunch bell. They’re punctual about dessert.',
    'A storm took half the old apple tree. The other half bears twice as much fruit.',
    'Petal Isle has three seasons. Blossom, pie, and waiting.',
    'The bees have learned your footstep. See how they leave a little path?'],
  pearl:['Lightkeeper','glass','I polish the lamp on foggy days. That way someone always knows I’m awake.',
    'The tide leaves presents in the pools. Today I found one left shoe and a tiny blue teacup.',
    'A deep-water fish will always pull twice. Once for itself, once for the tale you’ll tell.',
    'On the way home, look back. Three flashes mean I’m glad you came.'],
  ivo:['Moon gardener','tea','I draw maps for moths. They only ever ask where the moon is.',
    'The mushroom ring moves a little every winter. I leave its old address on a sign.',
    'We once grew a lily so bright the owls put themselves to bed.',
    'That patch of moonlight beside the door is yours. Nobody else may stand in it.']
}
const quantity=(count,noun)=>count+' '+noun+(count===1?'':'s')
const sites={
  wild:'bramble',orchard:'apple',honey:'honey',coral:'glass',crystal:'stone',mushroom:'cap'
}
const shops={
  mira:['hen'],pipkin:['turnipSeed','carrotSeed','peaSeed','tomatoSeed','melonSeed','pumpkinSeed'],
  finch:['oar','rod'],flint:['sprinkler'],rosie:['roseSeed','hive','basketry'],pearl:['hook'],ivo:['berrySeed','lilySeed']
}
const recipes={clove:['jam','soup','tart','pie','tea','skewer','salad','pickle'],flint:['sickle','lure','chimes','lantern']}
const story=[
  ['mira','The spare key',{},'Meet Mira outside your farmhouse.',
    'A wave took our beacon. In its place we’ll grow a new one. Start with a turnip for Pipkin.'],
  ['pipkin','The little white moon',{turnip:1},'Grow a pearl turnip for Pipkin.',
    'That silver skin makes a lovely reflector. Finch knows where they kept the lamp plans.'],
  ['finch','A message in a bottle',{dace:1},'Catch a ribbon dace for Finch.',
    'Aha! The plans were in my old bait tin. Rosie can seal the lamp with beeswax.'],
  ['rosie','Postmarked in pink',{apple:1,honey:1},'Bring an apple and wild honey to Rosie.',
    'A ring of wax for you, a snack for me. Pearl knows the trick to bending light.'],
  ['pearl','The color of the tide',{glass:1},'Take tumbled sea glass to Pearl.',
    'The green glass points our sailors home. Ivo can wake a little moon inside it.'],
  ['ivo','Under the sleeping pines',{stone:1,cap:1},'Bring a moonstone and a mushroom to Ivo.',
    'One drop of mushroom dew, and see how it shines. Ask Flint to fit the frame.'],
  ['flint','A crooked handle',{carrot:1},'Bring a sun carrot to Flint for a handle mold.',
    'You can hold it by the leaves! The beacon is ready. Ask Clove to pack a supper.'],
  ['clove','Supper for the shore',{jam:1},'Make blush preserve with Clove.',
    'You stir exactly like Mira. Take the blue basket. It opens into a picnic blanket.'],
  ['lark','A seat at the table',{},'Make a three-heart friend, then invite Lark.',
    'You’ve put down roots. I’ll round up the neighbors. Take our lantern home to Mira.'],
  ['mira','A light in every window',{},'Light the new beacon with Mira.',
    'Look! Every boat in the bay is answering. Keep the Beacon blade. You brought us home.']
]
const errands=[
  ['mira','Sunday breakfast',{egg:2},'A double yolk is good luck. Two eggs ought to do it.'],
  ['pipkin','A very small parade',{pumpkin:1,pea:2},'For a pumpkin coach with green wheels.'],
  ['clove','Family recipe',{soup:1},'I want my mother to taste the harbor again.'],
  ['flint','Café repairs',{glass:2,stone:2},'Time to mend the windows at Clove’s.'],
  ['lark','The garden show',{rose:1,lily:1},'A rose and a moon lily to open the show.'],
  ['finch','First class postage',{skewer:1},'My post gull only accepts fish on a stick.'],
  ['rosie','For the hard freeze',{tea:1,pickle:1},'One last picnic before winter.'],
  ['pearl','Night shift',{pie:1},'I can smell that pie all the way from the lamp room.'],
  ['ivo','Moonlit wedding',{melon:1,rose:2},'The moths are getting married. Bring flowers.']
]
const orders=['turnip','dace','apple','cap','tomato','carrot','bramble','honey','glass','cod','pea','stone']
export function createFarm(){
  return {day:1,coins:25,chapter:0,weapon:'',bag:{turnipSeed:5,carrotSeed:3,tomatoSeed:1},
    plots:beds.map(()=>({tilled:false,crop:'',age:0,water:false})),
    skills:{Gardening:0,Fishing:0,Foraging:0,Cooking:0,Crafting:0},
    bonds:Object.fromEntries(villagers.map(v=>[v.id,0])),requests:{},today:{}}
}
export function farmSeason(f){return ['Spring','Summer','Autumn','Winter'][Math.floor((f.day-1)/7)%4]}
export function farmWeather(f){
  return [3,6].includes((f.day-1)%7)?farmSeason(f)==='Winter'?'Snow':'Rain':f.day%5===0?'Mist':'Sunny'
}
export function farmLevel(xp){return Math.min(6,1+Math.floor((xp||0)/10))}
export function farmBonus(f){return f&&Object.hasOwn(farmItems,f.weapon)?farmItems[f.weapon].damage||0:0}
const wet=f=>f.bag.sprinkler||['Rain','Snow'].includes(farmWeather(f))
const has=(f,id)=>f.bag[id]||0
const covers=(f,cost)=>Object.entries(cost).every(([id,n])=>has(f,id)>=n)
const tradeLabel=cost=>Object.entries(cost).map(([id,n])=>n+' × '+farmItems[id].name).join(' + ')
const earn=(f,skill,n)=>{f.skills[skill]=Math.min(50,f.skills[skill]+n)}
const add=(f,id,n=1)=>{const v=has(f,id)+n;if(v)f.bag[id]=v;else delete f.bag[id]}
const spend=(f,cost)=>{for(const [id,n] of Object.entries(cost))add(f,id,-n)}
const bond=(f,id)=>{f.bonds[id]=Math.min(5,f.bonds[id]+1)}
const anyFriend=f=>Object.values(f.bonds).some(n=>n>=3)
const newOrder=f=>orders[(f.day-1)%orders.length]
const seller=(id)=>Object.keys(shops).find(shop=>shops[shop].includes(id))
function sellPrice(f,id){
  const {sell,kind}=farmItems[id]
  const skill=kind==='Kitchen'?'Cooking':kind==='Artisan'?'Crafting':null
  return sell+(skill?(farmLevel(f.skills[skill])-1)*3:0)
}
const fishLimit=(f,id)=>3+Number(!!f.bag.rod)*2+Number(id==='pond'&&f.weapon==='oar')
const pointName=id=>villagers.find(v=>v.id===id)?.name||harvestSites.find(v=>v.id===id)?.name
const ready=(p)=>p.crop&&p.age>=farmCrops[p.crop].days
const restGoal=why=>({id:'mira',detail:why+' Rest with Mira to start tomorrow.'})
function plotGoal(f,i){
  const p=f.plots[i], id=beds[i].id, crop=farmCrops[p.crop], where=' in plot '+(i+1)+'.'
  if(!p.tilled)return {id,detail:'Till the soil'+where}
  if(!crop)return {id,detail:'Sow seeds'+where}
  if(ready(p))return {id,detail:'Pick the ripe '+crop.name+where}
  if(!p.water)return {id,detail:'Water the '+crop.name+where}
  return restGoal('Plot '+(i+1)+' is watered.')
}
// Recompute each hint from actual inventory. An item already obtained, sold or
// used in a recipe must never leave a permanent “go here” marker behind.
function itemGoal(f,id){
  const product=farmItems[id]
  if(farmCrops[id]){
    const {name,seed}=farmCrops[id]
    let i=f.plots.findIndex(p=>p.crop===id&&ready(p))
    if(i<0)i=f.plots.findIndex(p=>p.crop===id&&!p.water)
    if(i<0)i=f.plots.findIndex(p=>p.crop===id)
    if(i>=0)return plotGoal(f,i)
    if(!has(f,seed))return shopGoal(f,seed)
    i=f.plots.findIndex(p=>p.tilled&&!p.crop)
    if(i<0)i=f.plots.findIndex(p=>!p.crop)
    if(i>=0)return {id:beds[i].id,detail:(f.plots[i].tilled?'Sow '+name:'Till soil for '+name)+' in plot '+(i+1)+'.'}
    i=f.plots.findIndex(ready)
    if(i<0)i=f.plots.findIndex(p=>!p.water)
    return i<0?restGoal('All plots are watered.'):plotGoal(f,i)
  }
  if(product.kind==='Kitchen'){
    const need=missing(f,product.cost)
    return need?itemGoal(f,need):{id:'clove',detail:'Make '+product.name+' at Clove’s café.'}
  }
  if(id==='egg')return f.bag.hen?restGoal('Dottie lays an egg at dawn.'):shopGoal(f,'hen')
  if(id==='dace'||id==='cod'){
    const point=id==='dace'?'pond':'fishery'
    return f.today[point]>=fishLimit(f,point)?restGoal('The fish are resting.'):
      {id:point,detail:'Cast for '+product.name+' at '+pointName(point)+'.'}
  }
  const point=Object.keys(sites).find(key=>sites[key]===id)
  return f.today[point]?restGoal('The '+pointName(point)+' will refill.'):{id:point,detail:'Gather '+product.name+' at '+pointName(point)+'.'}
}
function shopGoal(f,id){
  const shop=seller(id), cost=shopPrice(f,shop,id)
  if(f.coins<cost){
    if(Object.keys(f.bag).some(key=>sellPrice(f,key)>0))return {id:'basket',detail:'Ship produce to earn '+quantity(cost-f.coins,'more shell')+'.'}
    return itemGoal(f,'bramble')
  }
  return {id:shop,detail:'Get '+farmItems[id].name+' from '+pointName(shop)+'.'}
}
function missing(f,cost){return Object.keys(cost).find(key=>has(f,key)<cost[key])}
function storyGoal(f,i){
  const [to,title,cost,task,reply]=story[i], done=i<f.chapter, active=i===f.chapter
  const goal={id:to,title,detail:done?reply:task,done,active,category:'Story'}
  if(!active)return goal
  const need=missing(f,cost)
  if(need)return {...goal,...itemGoal(f,need)}
  if(i===8&&!anyFriend(f)){
    // Choose the closest bond, breaking ties in favor of someone free today.
    const top=Object.keys(f.bonds).sort((a,b)=>f.bonds[b]-f.bonds[a]||(+!!f.today[a])-(+!!f.today[b]))[0]
    if(!f.today[top])return {...goal,id:top,detail:'Chat with '+pointName(top)+' for a heart. Reach three to invite Lark.'}
    return {...goal,...restGoal('A new day brings another chat.')}
  }
  if(Object.keys(cost).length)goal.detail='Bring '+tradeLabel(cost)+' to '+pointName(to)+'.'
  return goal
}
function orderGoal(f){
  const id=newOrder(f), done=!!f.today.order
  const hint=done||has(f,id)?{id:'lark',detail:(done?'Delivered ':'Take ')+farmItems[id].name+' to Lark.'}:itemGoal(f,id)
  return {title:'Market day · '+farmItems[id].name,...hint,done,active:f.chapter===story.length&&!done,category:'Daily'}
}
export function farmGoal(f){
  if(f.chapter<story.length)return storyGoal(f,f.chapter)
  if(!f.today.order)return orderGoal(f)
  return {id:'mira',title:'The harbor is aglow',detail:'Tend your garden or rest with Mira for a new order.',done:true,active:false,category:'Story'}
}
export function farmJournal(f){
  return [...story.map((_,i)=>storyGoal(f,i)),orderGoal(f),...errands.map(([id,title,cost,storylet])=>{
    const done=!!f.requests[id], need=missing(f,cost)
    const hint=!done&&need?itemGoal(f,need):{id,detail:storylet}
    return {id:hint.id,title,detail:pointName(id)+' · '+tradeLabel(cost)+' · '+hint.detail,done,active:false,category:'Request'}
  })]
}
export function farmTalk(f,id){
  if(typeof id!=='string')return ''
  if(Object.hasOwn(neighbors,id)){
    const [, ,a,b,c,d]=neighbors[id]
    if(!f.today[id])return greetings[id]
    if(f.bonds[id]===5&&f.day%2===1)return d
    return [a,b,c][(f.day-1+villagers.findIndex(v=>v.id===id))%3]
  }
  const i=beds.findIndex(b=>b.id===id)
  if(i>=0){
    const p=f.plots[i], plant=farmCrops[p.crop]
    if(!plant)return p.tilled?'Soft, damp soil. Choose a seed to sow.':'Loosen the earth, sow a seed and water it. Rest with Mira to grow your crops.'
    if(ready(p))return plant.name+' is ripe. Pick it whenever you’re ready.'
    return plant.name+' · '+p.age+'/'+plant.days+' nights · '+(p.water?'Watered. Rest with Mira to grow.':'Needs water. Missed days never hurt a crop.')
  }
  if(id==='well')return 'Buckets and rope. One trip waters every planted bed.'
  if(id==='basket')return 'Ship goods for shells. Keep ingredients for your neighbors or take them to Clove’s café.'
  if(id==='pond'||id==='fishery')return 'Cast into the ripples. '+quantity(fishLimit(f,id)-(f.today[id]||0),'cast')+' left here today.'
  if(Object.hasOwn(sites,id))return f.today[id]?'Come back tomorrow.':'Gather '+farmItems[sites[id]].name+'. This spot replenishes each morning.'
  return ''
}

function morning(f){
  f.day++
  f.today={}
  let grew=0
  for(const p of f.plots){
    if(!p.crop||ready(p))continue
    if(p.water){p.age++;grew++}
    p.water=!ready(p)&&!!wet(f)
  }
  if(f.bag.hen)add(f,'egg')
  if(f.bag.hive&&f.day%2===0)add(f,'honey')
  if(f.weapon==='beam')add(f,'honey')
  if(!has(f,'turnipSeed'))add(f,'turnipSeed')
  return farmSeason(f)+' · Day '+f.day+' · '+farmWeather(f)+' · '+quantity(grew,'plot')+' grew overnight.'
}
function shopPrice(f,npc,id){
  if(id==='turnipSeed'&&!has(f,id))return 0
  return Math.ceil(farmItems[id].buy*(f.bonds[npc]>=4 ? .9 : 1))
}
function menu(f,id){
  const options=[]
  function offer(action,item,label,detail,disabled,run){
    options.push({action,item,label,detail,disabled:!!disabled,run})
  }
  const i=beds.findIndex(p=>p.id===id)
  if(i>=0){
    const p=f.plots[i],crop=farmCrops[p.crop]
    if(!p.tilled){
      offer('till','','Till soil','Prepare a bed for seeds.',false,()=>{
        p.tilled=true
        return 'Fresh soil. Choose a seed to plant.'
      })
    }else if(!crop){
      for(const [key,c] of Object.entries(farmCrops)){
        const count=has(f,c.seed)
        if(count)offer('sow',key,'Sow '+c.name,count+(count===1?' seed · ':' seeds · ')+farmItems[c.seed].detail,false,()=>{
          add(f,c.seed,-1)
          p.crop=key
          p.water=!!wet(f)
          return c.name+' planted. '+(p.water?'Already watered.':'Water this bed or use the well.')
        })
      }
      if(!options.length)offer('sow','','Out of seeds','Visit Pipkin for a free turnip seed.',true)
    }else if(ready(p)){
      const n=1+Number(crop.season===Math.floor((f.day-1)/7)%4)+Number(farmLevel(f.skills.Gardening)>=4)
        +Number(crop.season===3&&f.weapon==='sickle')
      offer('harvest',p.crop,'Pick '+crop.name,'Collect '+n+' · +3 Gardening XP',false,()=>{
        add(f,p.crop,n)
        earn(f,'Gardening',3)
        p.crop='';p.age=0;p.water=false
        return '+'+n+' '+crop.name+'. Replant, ship at the crate, or save it for a neighbor.'
      })
    }else offer('water',p.crop,p.water?'Watered':'Water '+crop.name,p.water?'Rest with Mira to grow it.':'Grows one step overnight.',p.water,()=>{
      p.water=true
      return 'Watered. Rest with Mira when you’re ready.'
    })
  }
  if(id==='well'){
    const dry=f.plots.filter(p=>p.crop&&!ready(p)&&!p.water)
    offer('waterAll','','Water the garden',quantity(dry.length,'dry plot')+' · no cost',!dry.length,()=>{
      for(const p of dry)p.water=true
      return 'Watered '+quantity(dry.length,'plot')+'. Rest with Mira to see new growth.'
    })
  }
  if(id==='basket'){
    for(const [key,n] of Object.entries(f.bag)){
      const value=sellPrice(f,key)
      if(!value)continue
      const ship=count=>offer('sell',key+'_'+count,'Ship '+count+' × '+farmItems[key].name,'+'+value*count+' shells · '+n+' in bag',false,()=>{
        add(f,key,-count);f.coins+=count*value
        return 'Shipped '+count+' × '+farmItems[key].name+' · +'+value*count+' shells.'
      })
      ship(1)
      if(n>1)ship(n)
    }
    if(!options.length)offer('sell','','Nothing to ship','Bring crops, fish, forage or homemade goods.',true)
  }
  if(Object.hasOwn(sites,id)){
    const key=sites[id], name=farmItems[key].name
    const n=(1+Number(farmLevel(f.skills.Foraging)>=3)+Number(!!f.bag.basketry))*(id==='coral'&&f.weapon==='hook'?2:1)
    offer('gather',key,'Gather '+name,f.today[id]?'Come back tomorrow.':quantity(n,'item')+' · +3 Foraging XP',f.today[id],()=>{
      add(f,key,n);earn(f,'Foraging',3);f.today[id]=1
      return '+'+n+' '+name+'.'
    })
  }
  if(id==='pond'||id==='fishery'){
    const n=f.today[id]||0, deep=id==='fishery'
    const left=fishLimit(f,id)-n
    offer('cast','','Cast a line',left?quantity(left,'cast')+' · +2 Fishing XP':'Rest with Mira to replenish.',left<=0,()=>{
      const rarity=(f.day*3+7*n+(deep?2:0))%19
      const key=n&&rarity<farmLevel(f.skills.Fishing)?'koi':
        n&&rarity<11?(deep?'skate':'carp'):(deep?'cod':'dace')
      add(f,key);earn(f,'Fishing',2);f.today[id]=n+1
      return 'Landed a '+farmItems[key].name+' · '+farmItems[key].sell+' shells at the crate.'
    })
  }
  if(Object.hasOwn(neighbors,id))neighborMenu(f,id,offer)
  return options
}

function neighborMenu(f,id,offer){
  const who=pointName(id), today=f.today
  const chapter=f.chapter, step=story[chapter], goal=farmGoal(f)
  if(step?.[0]===id){
    const [,title,cost,,dialogue]=step
    const valid=covers(f,cost)&&(chapter!==8||anyFriend(f))
    const reward=chapter===9?100:10+chapter*3
    const detail=Object.keys(cost).length?'Give '+tradeLabel(cost):step[3]
    offer('story',String(chapter),title,valid?detail+' · +'+reward+' shells':goal.detail,!valid,()=>{
      spend(f,cost);f.chapter++;f.coins+=reward;bond(f,id)
      if(f.chapter===story.length){add(f,'beam');f.weapon='beam'}
      return who+' · '+dialogue
    })
  }
  if(id==='mira'){
    const dry=f.plots.filter(p=>p.crop&&!ready(p)&&!p.water).length
    offer('rest',String(f.day),'Rest until morning',dry?quantity(dry,'dry plot')+' will pause. Water at the well.':'Advance a day and grow watered crops.',false,()=>morning(f))
  }
  const thanks=f.bonds[id]>=5?'Best friends':'+1 heart'
  offer('talk',String(f.day),'Chat with '+who,today[id]?'Already chatted today.':thanks+' · four hearts unlock a shop discount',today[id],()=>{
    today[id]=1;bond(f,id)
    return who+' · '+farmTalk(f,id)
  })
  const favorite=neighbors[id][1]
  if(f.bonds[id]<5&&!today[id+'Gift']){
    offer('gift',favorite,'Give '+farmItems[favorite].name,'Favorite gift · +1 heart',!has(f,favorite),()=>{
      add(f,favorite,-1);today[id+'Gift']=1;bond(f,id)
      return who+' · You remembered my favorite! '+f.bonds[id]+'/5 hearts.'
    })
  }
  if(id==='lark'&&!today.order){
    const key=newOrder(f), reward=farmItems[key].sell*2+10
    offer('order',key,'Daily order · '+farmItems[key].name,'Deliver one for '+reward+' shells.',!has(f,key),()=>{
      add(f,key,-1);f.coins+=reward;today.order=1
      return 'Order delivered. +'+reward+' shells. A new order comes tomorrow.'
    })
  }
  const [,title,cost,detail]=errands.find(([npc])=>npc===id)
  if(!f.requests[id]){
    const reward=30+Object.entries(cost).reduce((sum,[key,n])=>sum+n*farmItems[key].sell,0)
    offer('request',id,title,tradeLabel(cost)+' · +'+reward+' shells',!covers(f,cost),()=>{
      spend(f,cost);f.requests[id]=1;bond(f,id);f.coins+=reward
      return who+' · '+detail+' +'+reward+' shells.'
    })
  }
  for(const key of shops[id]||[]){
    const it=farmItems[key], price=shopPrice(f,id,key)
    if(it.kind!=='Seed'&&has(f,key))continue
    offer('buy',key,(price?'Buy ':'Claim free ')+it.name,(price?price+' shells · ':'')+it.detail,price>f.coins,()=>{
      f.coins-=price;add(f,key)
      if(it.kind==='Weapon')f.weapon=key
      return it.name+(it.kind==='Weapon'?' equipped.':' received.')+' '+it.detail
    })
  }
  for(const key of recipes[id]||[]){
    const it=farmItems[key], forge=id==='flint', skill=forge?'Crafting':'Cooking', weapon=it.kind==='Weapon'
    if(weapon&&has(f,key))continue
    const outcome=weapon?it.detail:'Ships for '+sellPrice(f,key)+' shells'
    offer('craft',key,(forge?'Forge ':'Make ')+it.name,tradeLabel(it.cost)+' · '+outcome,!covers(f,it.cost),()=>{
      spend(f,it.cost);add(f,key);earn(f,skill,weapon?10:4)
      if(weapon)f.weapon=key
      return it.name+(weapon?' equipped.':' ready. Ship at the crate or share with a neighbor.')
    })
  }
  if(id==='flint'){
    for(const key of Object.keys(f.bag)){
      const it=farmItems[key]
      if(it.kind!=='Weapon'||key===f.weapon)continue
      offer('equip',key,'Equip '+it.name,it.detail,false,()=>{
        f.weapon=key
        return it.name+' equipped.'
      })
    }
  }
}
export function farmActions(f,pointId){
  if(typeof pointId!=='string')return []
  return menu(f,pointId).map(({run,...choice})=>choice)
}
export function farmAct(f,pointId,action,item=''){
  const denied={ok:false,msg:'That option is no longer available.'}
  if(!f||[pointId,action,item].some(k=>typeof k!=='string'||k.length>32))return denied
  // Execute on a copy so even a full bag cannot partially consume a trade.
  const next=structuredClone(f)
  const choice=menu(next,pointId).find(c=>c.action===action&&c.item===item)
  if(!choice||choice.disabled)return denied
  const msg=choice.run()
  if(!Number.isSafeInteger(next.coins)||next.coins<0||next.coins>1e9||
    !Number.isSafeInteger(next.day)||Object.values(next.bag).some(n=>!Number.isSafeInteger(n)||n<0||n>1e6)){
    return {ok:false,msg:'No room. Ship a stack or spend some shells first.'}
  }
  Object.assign(f,next)
  return {ok:true,msg}
}
