import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {Scene} from 'three';
import {TRACKS,createTrack} from '../src/shared/tracks.js';
import {ITEM_GATES} from '../src/shared/sim.js';
import {buildWorld} from '../src/game/world.js';

test('crossover tracks have independent layouts with clearance between distant bends',()=>{
  const layouts=new Set();
  for(const id of ['bitopia','lumina','grove']){
    const t=createTrack(id);
    layouts.add(JSON.stringify(t.points));
    assert.ok(t.length>760,id);
    for(let i=0;i<120;i++){
      const p=t.sample(t.length*i/120);
      for(let j=9;j<=60;j++){
        const q=t.sample(t.length*(i+j)/120);
        assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>t.width*1.52,id+' shoulder overlap');
      }
    }
  }
  assert.equal(layouts.size,3);
});

test('visible item gates follow the shared timing and lane positions on every circuit',()=>{
  for(const id of Object.keys(TRACKS)){
    const scene=new Scene(),track=createTrack(id),world=buildWorld(scene,track,'low');
    assert.equal(world.pickups.length,ITEM_GATES.length*3);
    const core=world.group.getObjectByName('Item gates core');
    for(const [i,f] of ITEM_GATES.entries()){
      const center=track.sample(f*track.length);
      world.update(i+1,ITEM_GATES.map((_,j)=>i===j?1:0));
      world.pickups.forEach(({group},j)=>{
        const gone=Math.floor(j/3)===i;
        assert.equal(group.visible,!gone,id+' cooldown');
        const m=core.instanceMatrix.array;
        assert.equal(Math.hypot(...m.slice(j*16,j*16+3))===0,gone,id+' instance visibility');
        if(gone){
          const offset=(j%3-1)*track.width*.32;
          assert.ok(Math.abs(group.position.x-center.x-center.nx*offset)<1e-5);
          assert.ok(Math.abs(group.position.z-center.z-center.nz*offset)<1e-5);
        }
      });
    }
    world.update(7,ITEM_GATES.map(()=>0));
    assert.ok(world.pickups.every(p=>p.group.visible));
    world.dispose();
  }
});

test('static worlds stay within base geometry budgets and release instances on track change',()=>{
  const scene=new Scene();
  for(const id of Object.keys(TRACKS)){
    const track=createTrack(id);
    let previous=0;
    for(const tier of ['mobile','desktop']){
      const texture=(track.roadTexture||track.environment)+'-road-'+tier+'.webp';
      assert.ok(existsSync(new URL('../public/art/textures/'+texture,import.meta.url)),texture);
      const low=tier==='mobile';
      const world=buildWorld(scene,track,low?'low':'high');
      let batches=0,tris=0,instances=0,disposed=0;
      world.group.traverse(o=>{
        if(o.isInstancedMesh){
          instances++;
          o.addEventListener('dispose',()=>disposed++);
          assert.ok(o.instanceMatrix.array.every(Number.isFinite));
        }
        if(o.isMesh||o.isPoints)batches++;
        if(o.isMesh)tris+=(o.geometry.index||o.geometry.attributes.position).count*(o.count??1)/3;
      });
      assert.ok(batches<30,id+' base batches '+batches);
      assert.ok(tris>previous&&tris<(low?90000:200000),id+' '+tier+' triangles '+tris);
      previous=tris;
      world.dispose();
      assert.equal(scene.children.length,0);
      assert.ok(instances>3&&instances===disposed,id+' release all GPU instance buffers');
    }
  }
});
