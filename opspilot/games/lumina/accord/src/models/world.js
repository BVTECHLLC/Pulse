import {headlands} from './headlands.js'
import {bellRooms,bellPorts} from '../bellspire.js'
import {bellScene} from './bellspire.js'
import {lightAtlas} from './pigment.js'
import {scenery} from '../landmarks.js'
import {districtSolids} from '../districts.js'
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
import {zones,terrainMap,houses} from '../map.js'
import {court,willowstead} from './commons.js'
import {passage} from './passage.js'

export function buildWorld(id,quality=1,landings){
  const room=!Object.hasOwn(zones,id)&&!bellRooms[id]
  const atlas=id!=='sea'&&scenery[id]?lightAtlas(id,room,quality):null
  if(atlas){
    for(const [kind,x,z,width,depth] of scenery[id]){
      // The pools keep the shadows of permanent fixtures at every device tier.
      if(kind==='millrace')continue
      const margin=room?.68:1.2
      atlas.pool(x,z,width*.74+margin,depth*.74+margin,.72)
      if(kind==='fire'||kind==='furnace')atlas.pool(x,z+.77,2.52,2.68,.87,1)
      if(kind==='crystals'||kind==='ice')atlas.pool(x,z,2.56,2.67,.76,2)
    }
    if(id==='harbor')for(const {x,z,w,d} of [...houses,...districtSolids]){
      atlas.pool(x,z,w*.78+1.4,d*.78+1.4,.79)
    }
    if(room){
      atlas.pool(0,-4.46,4.8,3.95,.64,2)
      for(const side of [-1,1])atlas.pool(side*5.8,-.22,1.8,7.95,.57)
    }
  }
  const w=workspace(id,atlas)
  w.quality=quality
  w.b.simple=quality<.64
  if(atelier(id))frontierInterior(w,atelier(id))
  else if(isDepth(id))hall(w)
  else if(id==='sea')passage(w,landings)
  else if(bellRooms[id])bellScene(w)
  else if(Object.hasOwn(zones,id)){
    coast({...w,id:terrainMap(id),zone:id})
    headlands(w)
    if(bellPorts[id])bellScene(w)
    else if(id==='arena')court(w)
    else if(id==='settlement')willowstead(w)
    else if(id==='harbor'){village(w);capitalScene(w)}
    else if(!frontierScene(w)){battleground(w);mouth(w)}
  }else interior(w)
  const root=w.finalize()
  root.userData.dispose=()=>{
    atlas?.dispose()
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
