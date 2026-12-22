import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrack} from '../src/shared/tracks.js';
import {RACERS,ITEMS,TUNING_HINTS,sanitizeKit,createKart,activateItem,stepKart,stepObstacles,hitKart} from '../src/shared/sim.js';

const track=createTrack('coast');
function use(item,mode,distance=10){
  const prefs=ITEMS.map(key=>key===item?mode:0);
  const k=createKart('p1','Test',7,0,0,track,{prefs});
  const p=createKart('p2','Rival',6,1,1,track);
  p.x=k.x+Math.sin(k.heading)*distance;p.z=k.z+Math.cos(k.heading)*distance;
  p.progress=10;p.speed=30;
  k.speed=33;k.item=item;
  const obstacles=[];
  assert.equal(activateItem(k,[k,p],3,obstacles),item);
  assert.equal(k.item,null);
  return {k,p,o:obstacles[0]};
}

test('all drivers have stable IDs and kit fields normalize independently',()=>{
  assert.deepEqual(RACERS.map(a=>a.id),['nova','jax','ivy','bolt','echo','rook','autumn','sonny','lumi','nori','moss','pip']);
  assert.deepEqual(RACERS.slice(6).map(a=>a.style),['dog','dog','cat','cat','sprite','robot']);
  const raw={trim:5,body:-1,wheels:4,trail:3,turret:0.5,prefs:[1,null,2,'2',Infinity,3,0,-1,1,2,1],bonus:55};
  const fixed=sanitizeKit(raw);
  assert.deepEqual(fixed,{body:0,trim:5,trail:3,wheels:0,turret:0,prefs:[1,0,2,0,0,0,0,0,1,2]});
  raw.prefs[0]=9;assert.equal(fixed.prefs[0],1);
  assert.deepEqual(sanitizeKit(null),sanitizeKit({prefs:'012'}));
  assert.deepEqual(sanitizeKit(),createKart('p','Driver').kit);
});

test('all 30 item settings execute, have hints and change tangible behavior',()=>{
  assert.equal(ITEMS.length,10);
  for(const item of ITEMS){
    const effects=[];
    for(const mode of [0,1,2]){
      assert(TUNING_HINTS[item][mode].length>3);
      const {k,p,o}=use(item,mode);
      const {kit,...result}=k;
      effects.push(JSON.stringify([result,p,o]));
    }
    assert.equal(new Set(effects).size,3,item);
  }
});
test('speed and overdrive trade higher speed for duration, while stock keeps original caps',()=>{
  for(const item of ['boost','overdrive']){
    const [stock,fast,long]=[0,1,2].map(mode=>use(item,mode).k);
    assert(fast.boostTimer<stock.boostTimer&&stock.boostTimer<long.boostTimer);
    // Isolate the caps from traction penalties by driving down the centerline.
    for(const k of [stock,fast,long])for(let j=0;j<30;j++){
      const p=track.sample(k.s);
      k.x=p.x;k.z=p.z;k.heading=Math.atan2(p.tx,p.tz);
      stepKart(k,{gas:true},1/30,track);
    }
    assert.equal(stock.speed,item==='boost'?45:51);
    assert(fast.speed>stock.speed&&stock.speed>long.speed);
  }
});
test('wider settings change hit reach, and focused hits need a close shot',()=>{
  for(const [item,d] of [['pulse',44],['shockwave',22]]){
    assert.equal(use(item,0,d).p.spinTimer,0);
    assert.equal(use(item,1,d).p.spinTimer,0);
    const light=use(item,2,d).p;
    assert(light.spinTimer>0&&light.spinTimer<use(item,1).p.spinTimer);
  }
  for(const item of ['oil','rocket']){
    for(const mode of [0,1,2]){
      const {k,p,o}=use(item,mode);
      p.x=o.x+4;p.z=o.z;
      stepObstacles([o],[k,p],0);
      assert.equal(p.hitSerial,mode===2?1:0);
    }
  }
  const wide=use('shield',2).k;
  assert.equal(hitKart(wide),false);
  assert.equal(wide.shieldTimer,0);assert(wide.invulnTimer<.8);
});

test('front and back rows both finish at the physical line, warp distance counts',()=>{
  for(const row of [0,7]){
    const k=createKart('grid','Starter',0,0,row,track);
    function move(distance){
      const p=track.sample(distance);
      k.x=p.x;k.z=p.z;
      stepKart(k,{},1/30,track);
    }
    move(-1);
    assert.equal(k.progress,0);
    move(1);
    assert(Math.abs(k.progress-1)<.01);
    move(-3);
    move(1);
    assert(Math.abs(k.progress-1)<.01);
    for(let lap=1;lap<=3;lap++){
      for(let j=1;j<=10;j++)move(j*track.length/11);
      move(-.25);
      assert.equal(k.completed,false);
      move(.25);
      assert.equal(k.laps,lap);
    }
    assert(k.completed);
  }
  const {k}=use('warp',1);
  stepKart(k,{},1/30,track);
  assert(k.startGap<1);
});
