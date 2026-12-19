import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import {assetURL} from '../asset-url.js';

export const heroIds=Object.freeze(['Knight','Mage','Ranger','Barbarian','Rogue','Rogue_Hooded']);
export const companionIds=Object.freeze(['Fox','Deer','Husky']);
export const creatureIds=Object.freeze(['Skeleton_Warrior','Skeleton_Mage','Wasp','Spider','Frog','Snake']);
export const propIds=[];
const templates=new Map();
const animations=new Map();
let loading;

export function loadAssets(){
  if(!loading)loading=decode().catch(error=>{loading=null;throw error;});
  return loading;
}

async function decode(){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // The Portal permits local object URLs as images. Use the browser's
  // image decoder for embedded glTF textures instead of fetching each blob.
  loader.register(parser=>{
    parser.textureLoader=new T.TextureLoader(parser.options.manager);
    return {name:'LuminaEmbeddedImages'};
  });
  const pack=await loader.loadAsync(assetURL('models/pack.glb'));
  const bounds=new T.Box3(), size=new T.Vector3(), center=new T.Vector3();
  pack.scene.updateMatrixWorld(true);
  for(const root of pack.scene.children){
    const {assetId,actor}=root.userData;
    if(!assetId)continue;
    if(!actor)propIds.push(assetId);
    root.traverse(n=>{
      if(!n.isMesh)return;
      n.castShadow=true;
      n.receiveShadow=true;
      if(n.isSkinnedMesh)n.frustumCulled=false;
    });
    bounds.setFromObject(root,true);
    bounds.getSize(size);bounds.getCenter(center);
    templates.set(assetId,{root,actor,h:size.y||1,w:size.x||1,dx:-center.x,dy:-bounds.min.y,dz:-center.z});
  }
  for(const clip of pack.animations)animations.set(clip.name,clip);
  for(const id of [...heroIds,...companionIds,...creatureIds]){
    if(!templates.has(id))throw Error('Missing rig '+id);
  }
  if(!animations.has('shared:Idle_A'))throw Error('Missing hero animations');
}

export function prop(id,height,width){
  const t=templates.get(id);if(!t||t.actor)return null;
  const o=new T.Group(), content=t.root.clone();
  const sy=height==null?1:height/t.h, sx=width==null?sy:width/t.w;
  content.scale.set(sx,sy,sx);
  content.position.set(t.dx*sx,t.dy*sy,t.dz*sx);
  o.name=id;o.add(content);
  return o;
}

const hands={
  Knight:['sword_1handed','shield_round_color'], Mage:['staff'], Ranger:['crossbow_1handed'],
  Barbarian:['axe_1handed','shield_round_color'], Rogue:['dagger','dagger'], Rogue_Hooded:['sword_2handed_color'],
  Skeleton_Warrior:['sword_1handed','shield_round_color'], Skeleton_Mage:['staff']
};
const swings=['1H_Melee_Attack_Slice_Horizontal','1H_Melee_Attack_Slice_Diagonal','1H_Melee_Attack_Chop'];
const sharedActions={idle:'Idle_A',run:'Running_A',walk:'Walking_A',hit:'Hit_A',roll:'Dodge_Forward',
  block:'Blocking',pickup:'PickUp',death:'Death_A',cast:'Spellcast_Shoot',interact:'Interact',throw:'Throw'};
const durations={attack:.37,hit:.25,roll:.41,pickup:.6,cast:.54,interact:.7,throw:.54};
const loops=new Set(['idle','run','walk','block']);
const animalActions={idle:'Idle',run:'Gallop',walk:'Walk',attack:'Attack',pickup:'Eating',death:'Death'};

// Each instance owns its bones and mixer. Templates, vertex data and textures are shared.
export function hero(id='Knight',height=1.75){
  const t=templates.has(id)&&templates.get(id).actor?templates.get(id):templates.get('Knight');
  if(!t)throw Error('Await loadAssets() before making an actor');
  id=t.root.userData.assetId;
  const model=new T.Group(), turn=new T.Group(), rig=cloneRig(t.root);
  model.name=id;model.add(turn);turn.add(rig);
  const scale=height/t.h, human=!!hands[id];
  rig.scale.setScalar(scale);
  rig.position.set(human?0:t.dx*scale,t.dy*scale,human?0:t.dz*scale);
  if(id==='Wasp'){
    rig.rotation.y=-Math.PI/2;
    rig.position.set(-t.dz*scale,t.dy*scale,t.dx*scale);
  }
  const weapons=[];
  if(human){
    // All humanoid clips target the same local skeleton names.
    rig.traverse(n=>{if(n.name.startsWith(id+'__'))n.name='Knight__'+n.name.slice(id.length+2);});
    hands[id].forEach((key,index)=>{
      const joint=rig.getObjectByName('Knight__handslot'+(index?'l':'r'));
      const item=templates.get(key).root.clone();
      item.visible=false;
      if(index&&key.startsWith('shield'))item.position.z=.155;
      else item.rotation.y=key==='crossbow_1handed'?Math.PI/2:Math.PI;
      joint.add(item);weapons.push(item);
    });
  }
  const mixer=new T.AnimationMixer(rig);
  let fighting=false, current=null, name='', next='idle', timer=0, combo=0, draw=0;
  function getClip(label){
    if(human){
      let key=sharedActions[label]||'Idle_A';
      if(label==='idle'&&fighting)key='Idle_Combat';
      if(label==='attack')key=id==='Ranger'?'1H_Ranged_Shoot':id.includes('Mage')?'Spellcast_Shoot':swings[combo++%swings.length];
      return animations.get('shared:'+key);
    }
    const animal=companionIds.includes(id), prefix=id+':'+(animal?'':id+'_');
    return animations.get(prefix+animalActions[label])||
      animations.get(prefix+(label==='run'?'Walk':'Idle'))||animations.get(prefix+'Jump')||animations.get(prefix+'Flying');
  }
  function play(label='idle', force=false){
    if(loops.has(label)){
      next=label;
      if(timer>0&&!force)return;
    }
    if(name===label&&!force)return;
    const clip=getClip(label);
    if(!clip)return;
    const action=mixer.clipAction(clip);
    if(current&&current!==action)current.fadeOut(.085);
    const loop=loops.has(label);
    action.reset().setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);
    action.clampWhenFinished=!loop;
    action.setEffectiveTimeScale(1);
    if(durations[label])action.setDuration(durations[label]);
    if(current&&current!==action)action.fadeIn(.085);
    action.play();
    current=action;name=label;timer=durations[label]||0;
  }
  function fight(value){
    if(fighting===!!value)return;
    fighting=!!value;
    if(name==='idle')play('idle',true);
  }
  function update(dt){
    if(timer>0){
      timer=Math.max(0,timer-dt);
      if(!timer)play(next,true);
    }
    draw=T.MathUtils.clamp(draw+(fighting?1:-1)*dt*7,0,1);
    for(const item of weapons){
      item.visible=draw>0;
      item.scale.setScalar(Math.max(.001,draw));
      item.rotation.x=(1-draw)*-1.1;
    }
    if(name==='roll'&&timer>0){
      const progress=1-timer/durations.roll;
      turn.rotation.x=progress*Math.PI*2;
      turn.position.y=height*(.5*(1-Math.cos(turn.rotation.x))+.1*Math.sin(progress*Math.PI));
    }else{turn.rotation.x=0;turn.position.y=0;}
    mixer.update(dt);
  }
  function dispose(){
    mixer.stopAllAction();mixer.uncacheRoot(rig);
    const unique=new Set();
    rig.traverse(n=>{if(n.isSkinnedMesh)unique.add(n.skeleton);});
    for(const s of unique)s.dispose();
  }
  Object.assign(model.userData,{play,fight,update,dispose});
  play('idle');update(0);
  return model;
}
