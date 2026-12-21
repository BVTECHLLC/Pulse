import {atelier} from '../frontier-houses.js'
import {frontierInterior} from './frontier-interiors.js'
import {capitalScene} from './districts.js'
import {frontierScene} from './frontiers.js'
import {isDepth} from '../depth-plan.js'
import {hall,mouth} from './depths.js'
import {workspace} from './compiler.js'
import {coast} from './coast.js'
import {village} from './village.js'
import {battleground} from './battlelands.js'
import {interior} from './interiors.js'
import {zones,terrainMap} from '../map.js'
import {court,willowstead} from './commons.js'
import {passage} from './passage.js'

export function buildWorld(id,quality=1,landings){
  const w=workspace(id)
  w.quality=quality
  w.b.simple=quality<.64
  if(atelier(id))frontierInterior(w,atelier(id))
  else if(isDepth(id))hall(w)
  else if(id==='sea')passage(w,landings)
  else if(Object.hasOwn(zones,id)){
    coast({...w,id:terrainMap(id),zone:id})
    if(id==='arena')court(w)
    else if(id==='settlement')willowstead(w)
    else if(id==='harbor'){village(w);capitalScene(w)}
    else if(!frontierScene(w)){battleground(w);mouth(w)}
  }else interior(w)
  const root=w.finalize()
  root.userData.dispose=()=>{
    const geometries=new Set(),materials=new Set()
    root.traverse(o=>{
      if(!o.isMesh)return
      if(o.isInstancedMesh)o.dispose()
      else geometries.add(o.geometry)
      materials.add(o.material)
      if(o.name.endsWith(' · soil')){
        o.material.map?.dispose()
        o.material.normalMap?.dispose()
        o.material.roughnessMap?.dispose()
      }
    })
    for(const g of geometries)g.dispose()
    for(const m of materials)m.dispose()
  }
  return root
}
