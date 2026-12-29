import {rescued} from './bellspire.js'
import {ionaStance} from '../../vale/iona-kit.js'
export {ionaStance,ionaKit} from '../../vale/iona-kit.js'

export function ionaAct(w,p,stance){
 if(!rescued(p))return 'Free Princess Iona in the Midnight Belfry first.'
 if(!['strike','guard','rest'].includes(stance))return
 if(ionaStance(p)!==stance){
  p.catalog['iona:stance']=stance
  w.rewardCheckpoint=true
 }
 return {
  strike:'Iona · Strike · I’ll follow your lead.',
  guard:'Iona · Guard · Let me watch your back.',
  rest:'Iona · Rest · Call me when you need me.'
 }[stance]
}
