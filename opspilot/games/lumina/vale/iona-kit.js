// Iona travels with the rescued character, alongside the cosmetic pet.
// Characters who freed her before this chapter need no second rescue.
export function ionaStance(p){
 if(!p.catalog?.['bell:rescue'])return 'rest'
 const stance=p.catalog['iona:stance']
 return stance==='guard'||stance==='rest'?stance:'strike'
}

export function ionaKit(p){
 const guard=ionaStance(p)==='guard',court=!!p.catalog?.['bell:finale']
 return {
  damage:(guard?7:12)+Math.min(5,(p.level||1)-1)+(court?4:0),
  heal:Math.round(p.maxHp*((guard?25:20)+(court?5:0))/100),
  threshold:guard?.55:.35,
  boltCD:2,healCD:guard?12:18,
  naval:court?12:8
 }
}

