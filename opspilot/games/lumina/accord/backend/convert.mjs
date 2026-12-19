import {initTown,crops,items} from '../src/town.js';
import {importSettlement} from '../src/settlement.js';

const count=(v,max=1e9)=>Number.isSafeInteger(v)?Math.min(max,Math.max(0,v)):0;
const classMap=['Mage','Knight','Rogue','Ranger'];
const aliases={dace:'fish',carp:'fish',cod:'fish',skate:'fish',koi:'fish',
  stone:'ore',glass:'pearl',cap:'essence',ice:'essence'};
const fish=['Bellfin','Rose carp','Pearl skate','Lantern eel','Solar marlin','Glacier cod'];

// Legacy rows come only from the authenticated host or its offline backup.
export function profileOf(row) {
  if(!row || !Number.isSafeInteger(row.id) || row.id<1)throw Error('Missing historical traveler');
  const name=row.name??row.username;
  if(typeof name!=='string'||!name.trim())throw Error('Missing historical name');
  return {name:name.slice(0,18),job:classMap[row.job]||'Knight',level:Math.max(1,count(row.level,20))};
}
export function convert(row,pieces=[]) {
  const tasks=row.tasks??JSON.parse(row.mission_state||'{}');
  const farm=row.farm??(tasks?.homestead?.v===1 ? tasks.homestead.farm : null);
  const tides=tasks?.tides?.bag||{};
  const p=initTown({...profileOf(row),xp:count(row.xp),gear:count(row.gear,3)});
  // Replace the introductory stock if an existing farm bag was present.
  if(farm?.bag)p.inv={bomb:2};
  p.inv.crystal=count(count(row.gold)+count(farm?.coins));
  for(const id of ['potion','ore','fish','pearl','scale','essence','shard'])p.inv[id]=count(row[id]);
  const add=(id,n)=>{p.inv[id]=count((p.inv[id]||0)+count(n));};
  for(const [key,n] of Object.entries(farm?.bag||{})) {
    if(Object.hasOwn(aliases,key))add(aliases[key],n);
    else if(Object.hasOwn(items,key))add(key,n);
  }
  for(const kind of fish)add('fish',tides[kind]);
  add('fir',tides.Cedar); add('ore',tides.Obsidian); add('shard',tides.Prism);
  for(const id of Object.keys(p.bonds))p.bonds[id]=count(farm?.bonds?.[id],5);
  for(const id of Object.keys(p.skills)){
    const legacy=id[0].toUpperCase()+id.slice(1);
    p.skills[id]=count(farm?.skills?.[legacy]);
  }
  for(const [i,plot] of p.plots.entries()) {
    const old=farm?.plots?.[i];
    if(typeof old?.crop!=='string'||!Object.hasOwn(crops,old.crop))continue;
    const {days,color,duration}=crops[old.crop],age=12*count(old.age,days);
    Object.assign(plot,{crop:old.crop,age,duration,days,water:!!old.water,ready:age>=duration,color});
  }
  p.moonElk=!!tasks?.tides?.['Moon elk'];
  p.mount=row.ride?(p.moonElk?'elk':'stag'):'';
  p.fishBook=fish.filter(name=>Array.isArray(tasks?.tides?.book)&&tasks.tides.book.includes(name));
  importSettlement(p,tasks?.camp||{},pieces);
  return p;
}

