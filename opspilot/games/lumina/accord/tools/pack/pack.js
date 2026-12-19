// Build one self-contained, meshopt-compressed GLB. No user data or network at runtime.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {NodeIO, Document, Logger} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup, prune, join, joinPrimitives, mergeDocuments, unpartition, weld, meshopt, resample} from '@gltf-transform/functions';
import {MeshoptEncoder, MeshoptDecoder} from 'meshoptimizer';

const stage=path.resolve(process.argv[2]);
const dest=fileURLToPath(new URL('../../public/assets/models/',import.meta.url));
const files=fs.readdirSync(stage,{recursive:true}).filter(x=>/\.(gltf|glb)$/i.test(x)&&/^(provided|remote)[/\\]/.test(x)).map(x=>x.replaceAll('\\','/'));
const paths={};
function register(dir, words) {
  for(const id of words.trim().split(/\s+/)){
    const file = files.find(x=>x.startsWith(dir+'/')&&x.split('/').pop().replace(/(\.gltf)?\.(glb|gltf)$/,'')===id);
    if(!file||paths[id])throw Error('Missing or duplicate: '+id);
    paths[id]=file;
  }
}
const heroes=['Knight','Mage','Ranger','Barbarian','Rogue','Rogue_Hooded'];
const creatures=['Fox','Deer','Husky','Wasp','Spider','Frog','Snake'];
const skeletons=['Skeleton_Warrior','Skeleton_Mage'];
const actors=new Set([...heroes,...creatures,...skeletons]);
register('provided/heroes',heroes.join(' ')+' sword_1handed sword_2handed_color shield_round_color staff dagger axe_1handed crossbow_1handed bow_withString wand quiver mug_full spellbook_open smokebomb');
register('provided/nature',`CommonTree_1 CommonTree_3 DeadTree_1 TwistedTree_2 Pine_1 Pine_4 Bush_Common Bush_Common_Flowers
  Fern_1 Flower_3_Group Flower_4_Group Grass_Common_Short Grass_Wispy_Tall Mushroom_Common Rock_Medium_1 Rock_Medium_2 Rock_Medium_3 Plant_1 Plant_7 Clover_1`);
register('provided/props',`Anvil Anvil_Log Bag Banner_1 Barrel Barrel_Apples Bed_Twin1 Bed_Twin2 Bench Bookcase_2 BookStand
  Book_Stack_1 Cabinet CandleStick_Triple Cauldron Chair_1 Chandelier Chest_Wood Crate_Wooden Dummy FarmCrate_Apple FarmCrate_Carrot
  Lantern_Wall Mug Nightstand_Shelf Potion_1 Shelf_Arch Stall_Cart_Empty Stall_Empty Stool Table_Large Vase_2 WeaponStand Whetstone
  Workbench Workbench_Drawers CandleStick CandleStick_Stand Cage_Small Carrot Bottle_1 Coin_Pile Chain_Coil Bucket_Wooden_1
  Axe_Bronze Crate_Metal Pickaxe_Bronze SmallBottles_1 Torch_Metal`);
register('provided/medieval',`market_stall_blue market_stall_red market_stall_round_yellow barrel_apples haybale pumpkin basket_tomatoes
  window_round window_rounded window_square window_rectangle flower_box vine_hanging door_wood_rounded stone_archway flower_mixed`);
register('provided/house',`bed bookshelf carpet chair plant couchBig globe clock tableLamp painting teddybear chessboard broom cup pot plate pan
  ladder couchSmall carpet3 wallShelf tableSmall wallLight bookStack cabinetHigh cabinetLow bathtub table couchBig2 mirror windowCurtains`);
register('remote/shorepine',`tree-decorated tree-decorated-snow snowman-hat present-a-cube present-b-rectangle reindeer wreath-decorated
  candy-cane-red nutcracker sled lights-colored sock-red-cane tree-snow-a tree-snow-b fountain-round-detail cart-high lantern siege-catapult
  siege-trebuchet-demolished gate column-damaged pulley-crate canoe bridge_woodRound campfire_stones bedBunk bookcaseOpen lampRoundFloor`);
register('remote/trebeljahr',creatures.join(' ')+' Mill Well Stable Bell_Tower Cart Carrot_4 Pumpkin_4');
register('remote/KayKit-Game-Assets',skeletons.join(' ')+' keg_decorated barrel_large wall_broken rubble_large pillar_decorated table_long_decorated_A torch_lit chest building_castle_blue building_windmill_blue building_tower_catapult_blue');

await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const logger=new Logger(Logger.Verbosity.WARN);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder}).setLogger(logger);
const pack=new Document().setLogger(logger);
const scene=pack.createScene('Lumina');
pack.getRoot().setDefaultScene(scene);
const textureCache=new Map();
const read=async file=>(await io.read(path.join(stage,file))).setLogger(logger);
async function materials(doc,dir){
  const mips=new Set();
  for (const mat of doc.getRoot().listMaterials()) {
    mat.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setMetallicFactor(0.025).setRoughnessFactor(0.84);
    if(mat.getAlphaMode()==='BLEND') mat.setAlphaMode('MASK').setAlphaCutoff(.4);
    if (mat.getAlphaMode()==='MASK' && mat.getBaseColorTexture()) mips.add(mat.getBaseColorTexture());
    mat.setExtras({});
    if(mat.getExtension('KHR_materials_unlit')) mat.setExtension('KHR_materials_unlit',null);
  }
  for(const mesh of doc.getRoot().listMeshes())for(const p of mesh.listPrimitives()){
    for(const attr of ['TANGENT','TEXCOORD_1','_CUSTOM']) if(p.getAttribute(attr))p.setAttribute(attr,null);
  }
  await doc.transform(prune({keepSolidTextures:true,keepLeaves:true}));
  for(const tex of doc.getRoot().listTextures()){
    const bytes=tex.getImage();
    const key=createHash('sha256').update(bytes).digest('hex');
    if (!textureCache.has(key)){
      const nearest=dir.includes('heroes')||dir.includes('KayKit')||dir.includes('shorepine');
      const size=nearest?512:dir.includes('house')?192:dir.includes('nature')?256:384;
      const alpha=mips.has(tex);
      const image=sharp(bytes).resize(size,size,{fit:'inside',withoutEnlargement:true,kernel:nearest?'nearest':'lanczos3'});
      const png=nearest||alpha;
      const img = await (png ? image.png({compressionLevel:9,palette:!nearest,effort:4}) : image.jpeg({quality:82,mozjpeg:true})).toBuffer();
      textureCache.set(key,[img,png?'image/png':'image/jpeg']);
    }
    const [img,mime]=textureCache.get(key);
    tex.setImage(img).setMimeType(mime).setURI('').setName(key.slice(0,10));
  }
}

// KayKit's 2.0 animation mannequins and its older Knight use the same named
// deform bones. Copy matching channels without importing any control rig or mesh.
const clips=[];
async function retarget(doc,source,selected){
  const map=new Map(doc.getRoot().listNodes().map(n=>[n.getName(),n]));
  const rig=await read(source);
  const buffer=doc.getRoot().listBuffers()[0];
  for(const anim of rig.getRoot().listAnimations()){
    if(!selected.includes(anim.getName())) continue;
    const clip=doc.createAnimation('shared:'+anim.getName());clips.push(anim.getName());
    for (const channel of anim.listChannels()){
      const target=map.get(channel.getTargetNode().getName());if(!target)continue;
      const sampler=channel.getSampler();
      const copy=a=>doc.createAccessor().setBuffer(buffer).setType(a.getType()).setArray(a.getArray().slice());
      const data=doc.createAnimationSampler().setInput(copy(sampler.getInput())).setOutput(copy(sampler.getOutput())).setInterpolation(sampler.getInterpolation());
      clip.addSampler(data).addChannel(doc.createAnimationChannel().setTargetNode(target).setTargetPath(channel.getTargetPath()).setSampler(data));
    }
  }
}
function mergeSkin(doc){
  const body=doc.getRoot().listNodes().filter(n=>n.getSkin()&&n.getMesh());
  if(!body.length||!body.every(n=>n.getSkin()===body[0].getSkin()&&n.getParentNode()===body[0].getParentNode()&&n.getMatrix().every((x,i)=>Math.abs(x-body[0].getMatrix()[i])<1e-5)))return;
  const prims=body.flatMap(n=>n.getMesh().listPrimitives());
  if(!prims.every(p=>p.getMaterial()===prims[0].getMaterial()))return;
  const merged=joinPrimitives(prims);
  body[0].setMesh(doc.createMesh('Body').addPrimitive(merged));
  for(const n of body.slice(1))n.dispose();
}

for (const [id,src] of Object.entries(paths)) {
  console.log('Packing',id);
  const doc=await read(src);
  const root=doc.getRoot();
  const actor=actors.has(id);
  for (const clip of root.listAnimations()){
    const name=clip.getName().split('|').pop();
    if (!creatures.includes(id)||!'Attack Death Idle Eating Gallop Walk Jump Flying'.split(' ').includes(name.replace(id+'_',''))) {
      for (const channel of clip.listChannels()) channel.dispose();
      for (const sampler of clip.listSamplers()) sampler.dispose();
      clip.dispose();
    }
    else clip.setName(id+':'+name);
  }
  if(id==='Knight'){
    await retarget(doc,files.find(x=>x.endsWith('/Rig_Medium_General.glb')),['Idle_A','Idle_B','Death_A','Hit_A','PickUp','Interact','Throw']);
    await retarget(doc,files.find(x=>x.endsWith('/Rig_Medium_MovementBasic.glb')),['Running_A','Walking_A','Jump_Full_Short']);
    await retarget(doc,files.find(x=>x.startsWith('remote/')&&x.endsWith('/Knight.glb')),['1H_Melee_Attack_Chop','1H_Melee_Attack_Slice_Horizontal','1H_Melee_Attack_Slice_Diagonal','1H_Ranged_Shoot','1H_Ranged_Aiming','Block','Blocking','Dodge_Forward','Spellcast_Shoot']);
    await retarget(doc,paths.Skeleton_Warrior,['Idle_Combat']);
  }
  // Chest_Wood is supplied as a two-piece rig. Its bind pose is the
  // closed chest, so static batches can use those positions directly.
  if(id==='Chest_Wood') for(const n of root.listNodes()) if(n.getSkin()){
    n.setSkin(null);
    for(const p of n.getMesh().listPrimitives())p.setAttribute('JOINTS_0',null).setAttribute('WEIGHTS_0',null);
  }
  await materials(doc,src);
  if(heroes.includes(id)||skeletons.includes(id)) mergeSkin(doc);
  if(!actor) await doc.transform(dedup(),join());
  for (const n of root.listNodes()) n.setExtras({}).setName(actor?id+'__'+n.getName():'');
  for (const m of root.listMeshes())m.setName('');
  await doc.transform(prune({keepLeaves:actor,keepSolidTextures:true}));
  const remap=mergeDocuments(pack,doc);
  const wrapper=pack.createNode('model_'+id).setExtras({assetId:id,actor});
  for (const sc of root.listScenes()) {
    const mapped=remap.get(sc);
    for(const child of mapped.listChildren())wrapper.addChild(child);
    mapped.dispose();
  }
  scene.addChild(wrapper);
}
// Dispose accessors left behind by discarded source clips and unused rigs.
for(const clip of pack.getRoot().listAnimations()){
  for(const c of clip.listChannels()){
    const target=c.getTargetNode();
    const baseline={translation:target.getTranslation(),rotation:target.getRotation(),scale:target.getScale()}[c.getTargetPath()];
    if(!baseline)continue;
    const sampler=c.getSampler();
    const values=sampler.getOutput().getArray();
    if(values.every((v,i)=>Math.abs(v-baseline[i%baseline.length])<.0001)){
      c.dispose();
      if(!clip.listChannels().some(x=>x.getSampler()===sampler))sampler.dispose();
    }
  }
}
await pack.transform(unpartition(),prune({keepLeaves:true,keepSolidTextures:true}),dedup(),resample({tolerance:.0005}),weld(),
                     meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:14,quantizeTexcoord:13,quantizeNormal:8}));
const used=new Set();
for(const m of pack.getRoot().listMeshes())for(const p of m.listPrimitives()){
  used.add(p.getIndices());for(const a of p.listAttributes())used.add(a);
  for(const t of p.listTargets())for(const a of t.listAttributes())used.add(a);
}
for(const s of pack.getRoot().listSkins())used.add(s.getInverseBindMatrices());
for(const c of pack.getRoot().listAnimations())for(const s of c.listSamplers()){used.add(s.getInput());used.add(s.getOutput());}
for(const a of pack.getRoot().listAccessors())if(!used.has(a))a.dispose();
const bytes=await io.writeBinary(pack);
const check=await io.readBinary(bytes);
if(check.getRoot().listScenes()[0].listChildren().length!==Object.keys(paths).length)throw Error('Model count mismatch');
fs.mkdirSync(dest,{recursive:true});
fs.writeFileSync(path.join(dest,'pack.glb'),bytes);
const report={bytes:bytes.byteLength,sha256:createHash('sha256').update(bytes).digest('hex'),actors:[...actors],sharedAnimations:clips,animationCount:check.getRoot().listAnimations().length,textureCount:check.getRoot().listTextures().length,models:paths};
fs.writeFileSync(fileURLToPath(new URL('../../docs/model-index.json',import.meta.url)),JSON.stringify(report,null,2));
console.log('Packed',Object.keys(paths).length,'models,',report.animationCount,'animations,',report.textureCount,'textures,',bytes.byteLength,'bytes');
