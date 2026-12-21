import {outerRewards} from './outer-isles.js'
// Each participant has their own counter per guardian, including across saves.
export const expeditions={
 orchid:{boss:'briar',name:'Briar Matriarch',relic:'roseheart',title:'Roseheart',power:'Recover 4 HP on each defeat of a foe.',tactic:'Roll through the gap between petal fans. Leave the blossoms before they open.',loot:'Honey and briar scales'},
 gale:{boss:'admiral',name:'The Brass Admiral',relic:'fuse',title:'Shipwright’s fuse',power:'Recover a fire flask every fourth kill.',tactic:'Buy mortars from Mara. Move across the broadside lanes and attack between volleys.',loot:'Fire flasks and gold ore'},
 lagoon:{boss:'oracle',name:'The Sunken Oracle',relic:'deepEye',title:'Eye of the deep',power:'Gain 5 extra XP per kill.',tactic:'Dodge out of the vortex. Save a guard for the pulse that follows.',loot:'Moon pearls and wild essence'}
}
export const guardianRelics={...expeditions,...outerRewards}
const byBoss=Object.fromEntries(Object.values(guardianRelics).map(a=>[a.boss,a]))
export function relicDrop(p,kind,roll=Math.random,ordinal=p.bosses[kind]){
 const spec=byBoss[kind]
 if(!spec||p.inv[spec.relic])return ''
 if(ordinal%5!==0&&roll()>=.2)return ''
 p.inv[spec.relic]=1
 return 'Rare find · '+spec.title+' · '+spec.power
}
