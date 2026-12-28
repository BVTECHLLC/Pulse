// The south quay is unchanged. All streets run in the original harbor scene.
// This table drives map pins, placement, trades and the host's proximity checks.
import {inEarshot} from './earshot.js'
import crops from './data/lore/crops.json' with {type:'json'}
export const capital={east:135,north:-115,south:20}
const records=[
 ['brine',-88,0,'Brinewatch','Anchor','#137a92','#7cdcc9',
 'Jory Della Eel Marn Tav Wren','navy angler builder','fish ore fir apple turnip pearl',
 'The drowned pilot','A bronze sailor stands watch for the boat that carried his son away. Each winter a wet handprint appears on his sleeve.',
 'I stay behind when the ship leaves and return when it stops. What am I?','The anchor|The sail|The helm','A chain rises from the green water. A little brass compass hangs from the last link.','Brass compass','sonarFlare'],
 ['saffron',-44,0,'Saffron Hill','Wheat','#b75c27','#ffda72',
 'Anise Paz Winnie Fig Cress Tobin','farm builder cloth','turnip bramble carrot lettuce corn apple',
 'When bread takes flight','Wind lifted the roof off the bakery. Someone has been dropping warm loaves onto every doorstep since.',
 'What makes the baker’s dough rise without a gust of wind?','Yeast|Salt|Flour','A fledgling nesting in the mill carries one last roll to the baker.','Goldfinch feather','wardDraught'],
 ['ribbon',44,0,'Ribbon Row','Shirt','#bf4168','#ffb9cd',
 'Vela Kit Damask Roan Aida Merrin','cloth colors gems','bramble apple fir rose radish beet',
 'The last stitch','A widow sewed a map into a coat. Her daughter can read every island but the one where her mother grew up.',
 'I have an eye but never see. What passed through the map?','A needle|A button|A thimble','You unpick a silver thread. Beneath it lies a tiny embroidered harbor.','Silver skein','attunement'],
 ['keel',88,0,'Keelstrand','Sailboat','#1a6370','#ecc682',
 'Rafe Echo Selkie Oren Lido Spar','navy arms angler','fir fish ore honey tomato scale',
 'A house for the tide','Three families sheltered under an upturned hull when the sea took the first shipyard. The shipwrights still leave one hull unfinished.',
 'Which long timber forms the backbone of a ship?','Keel|Bowsprit|Mast','Sawdust streams through a seam in the keel, tracing three front doors on the sand.','Driftwood key','sonarFlare'],
 ['moss',-88,-38,'Mossmere','Leaf','#23754e','#a9e58b',
 'Sylvan Eve Hester Rush Fenn Dusk','farm elixir angler','honey fish pea lettuce bramble lavender',
 'The borrowed chorus','A marsh singer traded her voice for a jar of sunlight. At night the reeds hum her songs back to her.',
 'I need no tongue to repeat the singer. What am I?','An echo|A shadow|A lantern','A ripple runs upstream. All along the bank the rushes sing in harmony.','Reed whistle','wardDraught'],
 ['oak',-44,-38,'Oak & Iron','Hammer','#894832','#efb972',
 'Corin Nail Nia Alby Bran Larch','builder plate arms','ore fir carrot apple pumpkin pepper',
 'The carpenter’s debt','The oldest tree holds the names of everyone who helped rebuild after the flood. There is room for one last name.',
 'Where would you count the years of a fallen oak?','Growth rings|Moss patches|Leaf tips','You find a name inside the first ring. The carpenter carved it before planting the tree.','Heartwood stamp','attunement'],
 ['hour',0,-38,'Hourglass','Clock','#53489b','#c5aaff',
 'Tess Dario Noon Rill Gwen Beck','gems colors elixir','ore essence fish tomato honey pea',
 'The hour between','The clockmakers keep a thirteenth hour for people who missed their farewells. Tonight the tower has stopped.',
 'How many times do both hands meet in twelve hours, counting the start but not the end?','Eleven|Twelve|Thirteen','The hands slip past one another. An old sailor waves to someone only he can see.','Lost minute','attunement'],
 ['kiln',44,-38,'Kiln Court','Flame','#a23237','#ff976d',
 'Arden Tilda Soot Ferris Red Flintlock','plate arms builder','ore fir pepper cabbage beet fish',
 'A colder flame','The armorers keep a flame that burns blue under ice. It dims whenever a sword is drawn in anger.',
 'Which part of a sword protects your fingers?','Guard|Pommel|Point','The flame roars. A smith quenches the last sword of the war and hangs it above the hearth.','Tempered guard','wardDraught'],
 ['glass',88,-38,'Seaglass','Gem','#187982','#70ede8',
 'Lapis Pasha Cleo Hart Linn Rio','gems navy colors','pearl essence ore honey bramble lily',
 'Light in pieces','A prism made from wreck glass casts colors no one can name. The divers want to see the light their grandparents saw.',
 'Which beam splits into a rainbow through a prism?','White light|Pure red|Pure blue','Seven colors stretch over the roofs. For a moment you see ships sailing across the sky.','Prism heart','sonarFlare'],
 ['heath',-88,-76,'Violet Heath','Flower2','#794598','#dda2ee',
 'Thyme Vivi Ambrose June Aster Yarrow','elixir farm cloth','lavender bramble rose turnip honey strawberry',
 'The herbwife’s oath','The healers bury a flower for every fever they break. A purple field marks the winter they saved the entire port.',
 'I carry pollen and save summer in a honeycomb. Who am I?','A bee|A moth|A worm','The field stirs like a blanket. Beneath it, a sleepy hive wakes to a second spring.','Wax flower','wardDraught'],
 ['snow',-44,-76,'Snowcap','Snowflake','#3565a0','#baf2ff',
 'Eira Sol Nell Tundra Oona Birch','plate cloth builder','fir berry leek cabbage ore apple',
 'A promise in the snow','A rescue team returns a coat to this post after every storm. The same coat is always dry by morning.',
 'Which shape hides in the branches of a perfect six-sided snow crystal?','Hexagon|Pentagon|Octagon','Six silver hooks catch the coat. The lining glows with banked embers.','Ember lining','wardDraught'],
 ['zenith',0,-76,'Zenith','Moon','#433989','#82cfff',
 'Altair Mirae Lyra Vega Amal Comet','gems elixir arms','essence honey ore melon lily lavender',
 'Letters from the dark','Every clear night the watch lays out letters in lamps. Last night a new constellation spelled a reply.',
 'I grow from a crescent to a full disc, yet cast no light of my own. What am I?','The moon|The sun|A torch','A crescent blinks twice. The star charts record the first greeting from beyond the shoals.','Star letter','attunement'],
 ['kite',44,-76,'Kitefields','Wind','#277863','#ffee91',
 'Skye Teo Aya Kestrel Gale Birchie','colors angler farm','corn fish lettuce carrot squash apple',
 'The quiet race','Two children built a kite large enough to tow their father’s cart. Now it hovers over the hill without a breeze.',
 'What must you hold to keep a kite from flying away?','The line|The tail|The sail','A taut line leads down to a sleeping fox. It trots home pulling the cart.','Fox ribbon','sonarFlare'],
 ['crown',88,-76,'Crown Vale','Castle','#813654','#efcb6c',
 'Alma Regis Leonora Vale Thorn Willa','arms plate','scale ore apple pumpkin rose essence',
 'A throne for no one','The first queen left her seat empty so that anyone could bring a grievance. Today the gilded chair faces a blank wall.',
 'An empty throne serves the whole city. Who should it face?','The people|The gold vault|The crown','The seat turns. An apprentice steps forward with a proposal to open the high road to all.','Council seal','attunement']
]
const trades={
 cloth:['Tailor','Shirt'],plate:['Armorer','Shield'],arms:['Weaponsmith','Swords'],farm:['Seed house','Sprout'],
 navy:['Boatyard','Sailboat'],builder:['Joiner','Hammer'],angler:['Tackle shop','Fish'],elixir:['Apothecary','FlaskConical'],
 gems:['Jeweler','Gem'],colors:['Dye house','Flower2']
}
// All stock is useful for crafting, cooking or exploration. Prices stay above
// ordinary resale. A once-only work order pays a premium for local produce.
const goods=[
 ['potion',12,'Recover health'],['sonarFlare',26,'Boost fishing for 90 seconds'],['ore',12,'Forge equipment and furniture'],
 ['fish',8,'Cook at the workshop'],['fir',21,'Build a dock or prepare a fire flask'],['apple',13,'Cook a Blush preserve'],
 ['wardDraught',24,'Shield for 12 seconds'],['essence',14,'Brew a Pearl ward'],['honey',17,'Prepare tea or a sonar flare'],
 ['bramble',8,'Brew a tonic'],['pearl',65,'Craft chimes and lunar bindings'],['attunement',46,'Increase damage against monsters for 180 seconds'],
 ['bomb',18,'Ignite powder stores'],['carrotSeed',5,'Grow carrots for weapon bindings']
]
const valuation={fish:3,ore:5,fir:11,apple:7,pearl:22,honey:10,bramble:4,essence:4,scale:8}
const layouts=[
 [[-12,-10],[0,-12],[12,-10],[-12,9],[0,11],[12,9]],
 [[-14,-6],[0,-11],[14,-6],[-14,6],[0,11],[14,6]],
 [[-11,-12],[2,-10],[14,-8],[-14,8],[-2,10],[11,12]]
]
const hats=['bonnet','straw','chef','cap','crown','sailor','flower','hood','wizard']
const lines={}
export const districts=records.map(([id,x,z,name,icon,dye,silk,names,stores,needs,title,story,riddle,options,ending,seal,prize],i)=>{
 // Preserve district and merchant IDs while spacing their centers farther apart.
 x=x/44*54
 z=z/38*46
 const types=stores.split(' '),layout=layouts[i%3],requests=needs.split(' ')
 const merchants=names.split(' ').map((person,j)=>{
  const [u,v]=layout[j],side=Math.sign(v),need=requests[j]
  const type=types[j],line=type?(lines[type]??0):0
  if(type)lines[type]=line+1
  const [stock,price,detail]=goods[(i+(j-3)*5+28)%goods.length]
  const [shop,symbol]=type?trades[type]:['Provisions','ShoppingBag']
  const amount=1+Number((i+j)%3===1),pay=amount*(crops[need]?.sell||valuation[need])+8
  return {id:id+j,ward:id,name:person,x:x+u,z:z+v-side*2.9,side,yaw:side>0?Math.PI:0,
   shop,symbol,stall:{x:x+u,z:z+v,w:5.6,d:3.4},index:i*6+j,
   hat:hats[(i+j*4)%hats.length],color:[dye,silk,'#ae5166','#306287','#459770','#cb7246'][(i*2+j)%6],
   boutique:type?type+(line%4?'-'+line%4:''):'',stock,price,detail,need,amount,pay,bit:1<<j}
 })
 const side=i%2?1:-1,back=i%4<2?1:-1
 return {id,x,z,name,icon,dye,silk,title,story,riddle,choices:options.split('|'),ending,seal,prize,merchants,
  tower:{x,z,w:3.5,d:3.5},beacon:{id,x,z:z+2.8,name,range:2.6,action:'district'},
  cache:{id:id+'-cache',x:x+side*18,z:z+back*15,name:'Buried parcel',range:2,action:'district'},
  clue:(back>0?'South':'North')+(side>0?'east':'west')+' grove · Look for three glowing stones.'}
})
export const traders=districts.flatMap(d=>d.merchants)
export const districtSolids=districts.flatMap(d=>[d.tower,...d.merchants.map(m=>m.stall)])
export const districtPoints=districts.flatMap(d=>[d.beacon,
 ...d.merchants.map(({id,x,z,name})=>({id,x,z,name,npc:true,range:2.65,action:'district'})),d.cache])
export const districtAt=id=>districts.find(d=>d.id===id||d.cache.id===id||d.merchants.some(m=>m.id===id))
export const districtFlags=(p,d)=>(p.wardBook?.[d.id]||0)&255
export const orders=(p,d)=>d.merchants.filter(m=>districtFlags(p,d)&m.bit).length
export const seals=p=>districts.filter(d=>districtFlags(p,d)&64).length
export const cacheVisible=(p,d)=>(districtFlags(p,d)&192)===64
export function addDistrictPoints(list,p){
 // The map and directory hold all destinations. Keep interaction checks and
 // overhead labels local, including the traders across a district boundary.
 for(const [index,d] of districts.entries()){
  if(Math.abs(p.x-d.x)>29||Math.abs(p.z-d.z)>27)continue
  const i=index*8
  for(let j=0;j<7;j++)list.push(districtPoints[i+j])
  if(cacheVisible(p,d)&&Math.hypot(p.x-d.cache.x,p.z-d.cache.z)<4)list.push(d.cache)
 }
}
const grant=(p,item,n=1)=>{
 p.inv[item]=Math.max(p.inv[item]||0,Math.min(1e9,(p.inv[item]||0)+n))
}
export const priceFor=(p,d,m)=>m.price-Number(!!(districtFlags(p,d)&64))*Math.floor(m.price*.1)
export function districtAct(p,{id,item},go){
 if(p.zone!=='harbor'||p.mode!=='farm'||p.duel||p.travel||p.hp<=0)return 'Visit the harbor in Explore mode.'
 const home=id==='honeybell'
 const d=districtAt(id)
 if(item==='coach'){
  if(!home&&(!d||id!==d.id||!(districtFlags(p,d)&64)))return 'Restore this beacon first.'
  const q=home?{x:0,z:5}:d.beacon
  go('harbor',q.x,q.z)
  return home?'Honeybell Square':d.name+' · Beacon passage'
 }
 const point=districtPoints.find(q=>q.id===id)
 if(!d||!point||Math.hypot(point.x-p.x,point.z-p.z)>point.range+.15&&!inEarshot(p,point))return 'Move closer to interact.'
 const flags=districtFlags(p,d)
 const mark=bit=>{p.wardBook??={};p.wardBook[d.id]=flags|bit}
 if(id===d.id){
  if(flags&64)return 'Beacon already restored.'
  if(orders(p,d)<2)return 'Complete two local orders first.'
  if(item!=='answer0')return 'The beacon stays dark. Try another answer.'
  mark(64);grant(p,'crystal',20);p.xp+=24
  return d.seal+' collected · +20 crystals · +24 XP'
 }
 if(id===d.cache.id){
  if(item!=='unearth'||!cacheVisible(p,d))return 'The parcel is sealed.'
  mark(128);grant(p,d.prize);grant(p,'crystal',10)
  return 'Buried parcel recovered · +10 crystals and supplies'
 }
 const m=d.merchants.find(q=>q.id===id)
 if(item==='order'){
  if(flags&m.bit)return 'Order already filled.'
  if(!(p.inv[m.need]>=m.amount))return 'Bring the requested goods.'
  p.inv[m.need]-=m.amount
  grant(p,'crystal',m.pay);mark(m.bit);p.xp+=8
  return m.name+' thanks you · +'+m.pay+' crystals · +8 XP'
 }
 if(item==='buy-'+(p.wardSerial||0)&&!m.boutique){
  const price=priceFor(p,d,m)
  if(!(p.inv.crystal>=price)||(p.inv[m.stock]||0)>=1e9)return 'Check your crystals and carrying capacity.'
  p.inv.crystal-=price;grant(p,m.stock);p.wardSerial=(p.wardSerial||0)+1
  return 'Goods collected · −'+price+' crystals'
 }
 return 'That offer has expired.'
}
