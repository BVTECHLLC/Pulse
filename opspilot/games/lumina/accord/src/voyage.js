import {outports} from './outer-isles.js'
// Shared units are metres, seconds and integer item counts.
/** @typedef {'Common'|'Uncommon'|'Rare'|'Epic'|'Mythic'} Rarity
 * @typedef {{kind:string,rarity:Rarity,item:string,count:number}} Loot
 * @typedef {{x:number,z:number,r:number,name:string}} Trap
 * @typedef {{x:number,z:number,name:string}} Room
 * @typedef {{port:string,tier:number,rooms:Room[]}} Dungeon
 * @typedef {{crop:string,age:number,duration:number,ready:boolean,water:boolean,days:number,color:string}} Plot
 * @typedef {{x:number,z:number,kind:string,angle:number}} Decor
 * @typedef {Record<string,boolean>} Catalog
 * @typedef {'idle'|'patrol'|'chase'|'windup'|'strike'|'recovery'|'stagger'|'transition'|'enrage'|'dead'} CombatState
 * @typedef {{damage:number,time:number,dps:number,dodges:number,interrupts:number,hits:number}} RaidStats
 * @typedef {{id:string,kind:string,ordinal:number,tier:number,stats:RaidStats,opened:boolean}} Parcel
 * @typedef {Parcel & {x:number,z:number,zone:string,portal?:{x:number,z:number},altar?:{x:number,z:number},rarity?:Rarity,openedAt?:number}} Chest
 * @typedef {{saveVersion:2,inv:Record<string,number>,plots:Plot[],catalog:Catalog,pityCounter:number,parcels:Parcel[],mastery:Record<string,number>,furniture:Decor[],savedAt:number}} SaveV2
 */
export const tuning={
 sailing:{cruise:15,boost:10,duration:4,recharge:8,tailwind:4},
 spinner:{damage:.08,floor:1,wobble:1.3,grace:.95,pull:6.5,radius:2.5},
 combat:{cap:100,dodge:28,iframes:.32,delay:.55,regen:21,parry:.22,heavy:24,phases:[.65,.30],affixes:['swift','armored','volatile','regenerating']},
 loot:{weights:[45,30,16,7.5,1.5],dry:10,pity:1.5,fast:14,bonus:.45,cap:5},
 farm:{min:30,max:180,offline:43200,mastery:5,sprinkler:5},
 depth:{ports:['orchid','ember','caldera','frost','gale','lagoon',...Object.keys(outports)],gate:{x:4,z:18},tiers:5},
 decor:{grid:1,types:['sprinkler','brazier','arch','banner','dock','trophy']},
 catalog:['fish','creature','enemy','trap','relic','loot'],
 camera:{Sail:[56,.255,16],Surf:[60,.37,17],Dungeon:[53,.36,12],BossIntro:[59,.29,13],VictoryOrbit:[50,.28,10]}
}
export const rarities=['Common','Uncommon','Rare','Epic','Mythic']
export const prizes={
 ...Object.fromEntries(Object.values(outports).map(d=>[d.boss,d.prizes])),
 briar:['Thornwood','Roseglass','Moth silk','Orchid diadem','Heart of Spring'],
 admiral:['Brass ring','Fuse coil','Admiral’s seal','Storm chronometer','Crown of Thunder'],
 oracle:['Salt tablet','Reef bell','Choir coral','Abyssal lens','Voice of the Deep'],
 colossus:['Iron stud','Siege stamp','Marshal’s crest','Cinder chalice','Vault Eternal'],
 wyvern:['Drake tooth','Prism chip','Iris plume','Sunlit pinion','Wings of Dawn'],
 breaker:['Basalt core','Rift iron','Titan rune','Faultline idol','Worldsplitter'],
 yule:['Pine resin','Rime thorn','Winter bell','Silver antler','Crown of Solstice']
}
