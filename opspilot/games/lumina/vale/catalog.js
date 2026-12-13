// Shared presentation and recipe data. Prices and balances are recomputed on
// the server for every network command, independent of this browser copy.
export const ITEMS = {
  fish:'River fish', ore:'Gold ore', pearl:'Moon pearl', scale:'Briar scale',
  essence:'Wild essence', shard:'Crown shard', potion:'Healing tonic'
}
export const SELL = {fish:3,ore:5,pearl:22,scale:8,essence:4,shard:24,potion:5}
export const BUY = {fish:8,ore:12,pearl:65,essence:14,potion:12}
export const RECIPES = [
  {id:'potion',name:'Healing tonic',cost:{fish:1,essence:1},gold:0,tier:0,
   detail:'Brew a tonic to restore health.'},
  {id:'copper',name:'Copper binding',cost:{ore:2,essence:1},gold:10,tier:1,
   detail:'Tier I · +4 damage per strike.'},
  {id:'lunar',name:'Moonseal binding',cost:{ore:3,pearl:1,scale:1},gold:30,tier:2,
   detail:'Tier II · +8 total damage per strike.'},
  {id:'crown',name:'Crownfire binding',cost:{ore:5,essence:6,shard:2},gold:75,tier:3,
   detail:'Tier III · +12 total damage per strike.'}
]
export const MARKET = {x:-3,y:14,r:2.6}
export const FORGE = {x:3,y:6,r:2.6}
export const BOARD = {x:3,y:15,r:2.6}
export function bounty(now) {
  const day = Math.floor(now/86400000)
  const cycle = [['fish',3,18],['ore',3,26],['essence',4,30],['scale',1,28],['pearl',1,48]]
  const [item,qty,gold] = cycle[day % cycle.length]
  return {day,item,qty,gold}
}
