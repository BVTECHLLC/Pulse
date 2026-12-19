// Shared by the cartographer, collision system and the realm. Coordinates in metres.
export const islands={
 harbor:{name:'Honeybell Harbor',color:'#ffd78b',bounds:[-38,-34,38,29],required:0},
 bloom:{name:'Petal Isle',color:'#ffadc4',bounds:[-21,-22,21,29],required:0},
 shoal:{name:'Pearl Strand',color:'#6aeadf',bounds:[-21,-22,21,29],required:0},
 mist:{name:'Moonpine Isle',color:'#b5afff',bounds:[-21,-22,21,29],required:0},
 sun:{name:'Sunspoke Cay',color:'#ffc564',bounds:[-32,-32,32,29],required:0},
 frost:{name:'Snowbell Reach',color:'#a5e5ff',bounds:[-30,-36,30,29],required:0}
}
for(const map of Object.values(islands)){
 const [l,t,r]=map.bounds
 map.bounds=[l-10,t-12,r+10,48]
}
// Keep the six story islands separate from optional building districts.
export const districts={
 willow:{name:'Willowstead',color:'#89efb2',bounds:[-36,-42,36,48],required:0},
 brass:{name:'Brassfall',color:'#ffa970',bounds:[-36,-42,36,48],required:0,raid:true},
 dusk:{name:'Violet Reach',color:'#e0a5ff',bounds:[-36,-42,36,48],required:0,raid:true}
}
export const worldMaps={...islands,...districts}
export const buildings={
 willow:[],brass:[],dusk:[],
 harbor:[[-12,-12,3,'home'],[0,-15,3.5,'hall'],[12,-10,3,'cafe'],[23,-10,3,'smith'],[-24,2,3,'mill'],[-27,-17,2.8,'villa'],[-32,-8,3,'barn'],[25,5,3,'villa'],[15,10,2.8,'stall'],[-17,13,3,'villa'],[-27,15,2.6,'tower'],[24,17,3,'lighthouse'],[3,-28,3,'villa'],[18,-25,3,'villa'],[31,-20,3,'villa'],[0,1,1.7,'fountain']],
 bloom:[[-8,-8,3,'mill'],[9,-11,3,'villa']],shoal:[[9,-8,3,'lighthouse'],[-11,0,3,'stall']],mist:[[-8,-9,3,'tower'],[9,0,3,'villa']],
 sun:[[-9,9,2.5,'stall'],[10,7,3,'villa'],[-16,-15,3.5,'observatory'],[24,-15,2.8,'observatory'],[-26,-9,2.8,'villa']],
 frost:[[-9,6,3,'mill'],[11,11,3,'villa'],[-18,-4,3,'villa'],[-21,-22,2.8,'lodge'],[18,-10,3.1,'lodge'],[15,-22,3,'tower']]
}
export const beds=Array.from({length:12},(_,i)=>({id:'bed'+i,zone:'harbor',x:-14.5+(i%4)*2,y:-4+2*Math.floor(i/4),name:'Garden plot '+(i+1),kind:'garden',range:1.38,verb:'Tend plot'}))
export const ports=Object.keys(worldMaps).map(zone=>({id:'dock_'+zone,zone,x:0,y:25,name:'Island ferry',kind:'ferry',range:3,verb:'Set sail'}))
export const villagers=[
 ['mira',-11,-8,'Mira'],['pipkin',-6,-3,'Pipkin'],['clove',12,-6,'Clove'],['flint',23,-6,'Flint'],['lark',0,-10,'Lark'],['finch',15,14,'Finch'],
 ['rosie',-8,-4,'Rosie','bloom'],['pearl',9,-4,'Pearl','shoal'],['ivo',-8,-5,'Ivo','mist']
].map(([id,x,y,name,zone='harbor'])=>({id,x,y,name,zone,kind:'friend',range:2.65,verb:'Talk to '+name}))
export const harvestSites=[
 ['basket',-18,-5,'Shipping crate'],['well',-16,4,'Old well'],['wild',-23,-7,'Wild berries'],['pond',7,20,'Fishing spot'],['orchard',10,1,'Apple grove','bloom'],['honey',-12,8,'Wild honey','bloom'],['coral',-9,8,'Tide pools','shoal'],['fishery',6,18,'Deep sea fishing','shoal'],['crystal',11,-9,'Moonstone','mist'],['mushroom',-10,8,'Mushroom ring','mist'],
 ['citrus',-15,3,'Citron orchard','sun'],['cacao',16,-7,'Cacao bowers','sun'],
 ['ice',13,2,'Glacier spring','frost'],['fir',-16,-12,'Silver firs','frost'],
 ['relic_harbor',-32,9,'Tidekeeper’s bell'],['relic_bloom',2,-15,'The wishing tree','bloom'],
 ['relic_shoal',-8,-12,'Conch altar','shoal'],['relic_mist',0,-17,'Moon dial','mist'],
 ['relic_sun',0,-25,'Sunbird gate','sun'],['relic_frost',5,-28,'Aurora harp','frost']
].map(([id,x,y,name,zone='harbor'])=>({id,x,y,name,zone,kind:'gather',range:2.5,verb:id.startsWith('relic_')?'Discover '+name.replace(/^The /,'the '):name}))
export const trailheads=[
 {id:'expedition',zone:'harbor',x:19,y:1,name:'Wilds & caves',kind:'expedition',range:2.6,verb:'Optional combat'},
 {id:'retreat',zone:'field',x:-5,y:10,name:'Honeybell Harbor',kind:'retreat',range:2.4,verb:'Return home'}
]
export const islandPoints=[...villagers,...beds,...ports,...harvestSites,...trailheads]
export function islandWalk(x,y,zone,margin=0){
 const [l,t,r,b]=worldMaps[zone].bounds
 return x>=l&&x<=r&&y>=t&&y<=Math.min(b,29)&&(y<=21-margin||Math.abs(x)<=1.65-margin)&&
   !buildings[zone].some(([a,c,r])=>(x-a)**2+(y-c)**2<(r+margin)**2)
}
