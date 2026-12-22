/** Original GLB kart/mascot assets. Shared geometries, per-player paint, mobile LOD. */
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RACERS,KART_COLORS} from '../shared/sim.js';
import {Parts,joint} from './kart-parts.js';

const cache=new Map();
let inFlight=null;
const modelTier=()=>{
  const touch=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;
  return (touch||(typeof navigator!=='undefined'&&navigator.deviceMemory&&navigator.deviceMemory<=4))?'mobile':'desktop';
};
const base=()=>import.meta.env&&import.meta.env.BASE_URL || '/kart/';
const loader=new GLTFLoader();

export function preloadHeroAssets(){
  if(inFlight)return inFlight;
  const tier=modelTier();
  inFlight=Promise.allSettled(RACERS.slice(0,6).map(async r=>{
    const gltf=await loader.loadAsync(`${base()}art/models/${r.id}-${tier}.glb`);
    const scene=gltf.scene;
    scene.traverse(o=>{if(o.isMesh){
      if(o.geometry){
        // The authored GLBs contain POSITION only. Supply normals once, on
        // the cached source, before baking the hard-surface material batches.
        if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();
        o.geometry.userData.voltShared=true;
      }
      const materials=Array.isArray(o.material)?o.material:[o.material];
      for(const mat of materials)if(mat)mat.userData.voltShared=true;
      o.frustumCulled=true;
    }});
    cache.set(r.id,scene);
    return r.id;
  })).then(results=>({ready:results.filter(x=>x.status==='fulfilled').length,failed:results.filter(x=>x.status==='rejected').length}));
  return inFlight;
}

// Only the original six pilots ship as GLBs. Keep the live procedural
// chassis for explicit wheel or body selections and the new crossover cast.
export function installHeroModel(kartVisual,kart){
  const data=kartVisual.userData;
  const id=RACERS[kart.avatar]?.id;
  if(data.disposed||data.customKart||data.hero||!id||!cache.has(id))return false;
  const source=cache.get(id),paint=new THREE.Color(KART_COLORS[kart.color]||KART_COLORS[0]);
  const hull=new Parts(),axles=new Map();
  // Original material groups are opaque and untextured. Combine them into
  // one per-instance shell and four rotating wheels instead of 27 draws.
  source.updateMatrixWorld(true);
  source.traverse(o=>{
    if(!o.isMesh)return;
    // These six source files store their 8-bit palette as normalized RGB.
    const color=o.material.name==='Paint'?paint:o.material.color.clone().convertSRGBToLinear();
    const suffix=/^(?:Wheel|Rim|Hub)_([LR][BF])$/.exec(o.name)?.[1];
    if(!suffix){hull.add(o.geometry,color,o.matrixWorld);return;}
    if(!axles.has(suffix)){
      axles.set(suffix,{parts:new Parts(),center:new THREE.Vector3().setFromMatrixPosition(o.matrixWorld)});
    }
    const {parts,center}=axles.get(suffix);
    const relative=o.matrixWorld.clone();
    relative.elements[12]-=center.x;relative.elements[13]-=center.y;relative.elements[14]-=center.z;
    parts.add(o.geometry,color,relative);
  });
  if(!hull.vertices.length||axles.size!==4)return false;
  const hero=joint(data.root,'Original3DHero');
  hull.mesh(hero,'Classic GLB',.16,.42);
  data.heroWheels=[];
  for(const [key,{parts,center}] of axles){
    const w=parts.mesh(hero,'Wheel_'+key,.17,.52);w.position.copy(center);w.rotation.order='YXZ';
    data.heroWheels.push(w);
  }
  // Keep the kit-specific launcher, trim, spoiler, steering and effects.
  data.body.visible=data.pilot.visible=data.axle.inst.visible=false;
  data.hero=hero;
  return true;
}
export function hasHeroAsset(avatar){return cache.has(RACERS[avatar]?.id);}
