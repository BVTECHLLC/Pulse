// Stable numeric values are shared by the editor, realm and both coasts.
// The original kitten flag stays in mission_state so older saves and the
// reversible Honeybell transformation keep their existing meaning.
export const kinNames=['Human','The Kittens','Vesperi','Hartkin']
export const kinButtons=['humanKin','catKin','vesperiKin','hartkinKin']
export const detailLimits={race:kinNames.length-1,face:3,pattern:5}

export function kinOf(look){
 return Number.isInteger(look.race)&&look.race>=0&&look.race<kinNames.length?look.race:look.cat?1:0
}

export function cosmetics({build=0,cut=0,iris=0,adorn=0,mark=0,kit=0,race,face,pattern}={}){
 const out={build,cut,iris,adorn,mark,kit}
 // Keep existing outfits unchanged on disk. Race 1 is the legacy kitten
 // switch, so a deer or hare can turn into a kitten and then back again.
 if(race===2||race===3)out.race=race
 if(Number.isInteger(face)&&face>0&&face<=detailLimits.face)out.face=face
 if(Number.isInteger(pattern)&&pattern>0&&pattern<=detailLimits.pattern)out.pattern=pattern
 return out
}

export function wornLook(p){
 const cat=!!p.tasks?.vivian
 return {...p.style,cat,race:cat?1:p.style?.race??0}
}
