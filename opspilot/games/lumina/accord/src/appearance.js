// Only the visual roster fields travel with a peer. Never pass the save or
// character-creation record through to another player.
const fields=['job','palette','hero','hair','skin','cat','race','face','pattern','build','cut','iris','adorn','mark','kit','weapon','gem']
export const travelerKey=look=>fields.map(k=>look[k]).join('|')
export function publicLook(look){
 if(!look)return
 const out={cat:!!look.cat}
 for(const k of fields){
  const v=look[k]
  if(k==='weapon'||k==='gem'){
   if(typeof v==='string')out[k]=v.slice(0,42)
  }else if(k!=='cat'&&Number.isInteger(v)&&v>=0&&v<=32)out[k]=v
 }
 return out
}
