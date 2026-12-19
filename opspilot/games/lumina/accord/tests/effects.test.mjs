import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Scene} from 'three';
import {Effects} from '../src/effects.js';
import {audio} from '../src/audio.js';

const snapshot = () => ({
  self:{id:'player',x:0,z:0,zone:'ember'},
  players:[],enemies:[],shots:[],hazards:[],
});
const read = rel => readFileSync(new URL('../'+rel,import.meta.url));

test('audio build has unique provenance, a matching hash and nonoverlapping cue bounds', () => {
  const bank=read('public/assets/sounds/sfx.mp3');
  const index=JSON.parse(read('docs/audio-sources.json'));
  assert.equal(createHash('sha256').update(bank).digest('hex'),index.outputSHA256);
  assert.equal(new Set(index.files.map(f=>f.sha256)).size,index.files.length);
  assert.ok(bank.length<1024*1024);
  const js=read('src/audio.js').toString();
  let end=0;
  for(const [name,[from,n]] of Object.entries(index.cues)){
    assert.ok(n>0 && from>end, name);
    assert.ok(js.includes(name+': ['+from+', '+n+']'), name);
    end=from+n;
  }
  for(const f of index.files)assert.ok(Object.hasOwn(index.cues,f.id));
  assert.doesNotThrow(()=>{
    audio.mute(true); audio.zone('harbor'); audio.play('explosion'); audio.mute(false);
  });
});

test('enemy and ally warnings retain their damage footprint, countdown and zone locality', () => {
  const fx=new Effects(new Scene()), s=snapshot();
  s.hazards.push({id:'a',x:1,z:2,r:3,zone:'ember',kind:'volley',t:.25,delay:1,arc:4},
    {id:'b',x:-2,z:1,r:4,zone:'ember',kind:'bomb',t:.1,delay:1},
    {id:'c',x:1,z:2,r:1,zone:'frost',kind:'hail',t:.8,delay:1});
  s.shots.push({id:'a',x:1,y:3.25,z:2,x0:1,y0:1,z0:2,kind:'volley',zone:'ember'});
  fx.update(s,.016,.15);
  const g=fx.glyphs.mesh;
  assert.equal(g.count,2);
  assert.equal(g.instanceMatrix.array[0],3);
  assert.equal(fx.glyphs.params.getY(0),.75);
  assert.ok(g.instanceColor.getX(0)>g.instanceColor.getY(0));
  assert.ok(g.instanceColor.getX(1)<g.instanceColor.getY(1));
  assert.equal(fx.shards.mesh.count,1);
  assert.ok(fx.lightSprites.mesh.count>=2);
  fx.dispose();
});

test('lock reticle, block and party shields clear on state change', () => {
  const scene=new Scene(), fx=new Effects(scene), s=snapshot();
  Object.assign(s.self,{target:'archer',block:true,shield:2,yaw:0});
  s.players.push({x:1,z:1,zone:'ember',shield:1});
  s.enemies.push({id:'archer',zone:'ember',x:3,y:3,z:-2,hp:34});
  fx.update(s,.016,.5);
  assert.equal(fx.glyphs.mesh.count,4);
  assert.ok(fx.glyphs.mesh.instanceMatrix.array[13]>3);
  fx.update(snapshot(),.016,.5);
  assert.equal(fx.glyphs.mesh.visible,false);
  fx.dispose();
  assert.equal(scene.children.length,0);
});

test('chain blasts reuse all meshes, scale particle count and empty their pools cleanly', () => {
  const scene=new Scene(), fx=new Effects(scene), s=snapshot();
  const objects=[...fx.root.children];
  for(let i=0;i<140;i++)fx.event({type:i%2?'explosion':'shatter',x:1,z:1,r:4});
  fx.update(s,.016,1);
  const count=()=>fx.shards.mesh.count+fx.lightSprites.mesh.count;
  const high=count();
  assert.ok(high>95 && high<=440);
  assert.ok(fx.flashLight.intensity>0);
  fx.update(s,.016,0);
  assert.ok(count()<=95);
  assert.deepEqual(fx.root.children,objects);
  for(const b of fx.batches){
    assert.ok(b.mesh.count<=b.capacity);
    assert.ok(b.mesh.instanceMatrix.array.every(Number.isFinite));
  }
  fx.clear();
  assert.equal(fx.flashLight.intensity,0);
  fx.update(s,.016,1);
  assert.ok(fx.batches.every(b=>!b.mesh.visible));
  fx.dispose();
});

test('Ranged streaks reach rooftop height and clear without allocating new meshes',()=>{
  const fx=new Effects(new Scene()), s=snapshot();
  const children=[...fx.root.children];
  fx.event({type:'attack',bolt:'bolt',x:0,z:0,yaw:0,tx:0,ty:4,tz:6});
  fx.update(s,.04,.8);
  const m=fx.shards.mesh;
  assert.equal(m.count,1);
  // The local positive Y tip of this unit octahedron is its forward end.
  for(const [i,n] of [0,4,6].entries()){
    assert.ok(Math.abs(m.instanceMatrix.array[12+i]+m.instanceMatrix.array[4+i]-n)<1e-4);
  }
  for(let j=0;j<150;j++)fx.event({type:'attack',bolt:'star',x:0,z:2,tx:2,ty:1,tz:2});
  fx.update(s,.02,.5);
  assert.equal(m.count,40);
  assert.deepEqual(children,fx.root.children);
  fx.clear();
  fx.update(s,.02,.5);
  assert.ok(fx.batches.every(b=>!b.mesh.visible));
  fx.dispose();
});
