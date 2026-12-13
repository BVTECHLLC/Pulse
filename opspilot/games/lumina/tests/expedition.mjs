import {test} from 'node:test';
import assert from 'node:assert/strict';
import {walkable,region,heightAt} from '../vale/atlas.js';
import {nearest,points} from '../vale/points.js';
import {GUARDIANS,GATES} from '../vale/luminaConfig.js';
import {expedition} from './expedition-fixture.mjs';

test('all 16 arrivals are clear, replayed input is ignored and idle characters remain safe',t=>{
  const {hero,tick}=expedition(t);
  const team=Array.from({length:16},(_,i)=>hero('Brook'+i));
  const p=team[0];
  const slots=team.map(a=>a.data());
  assert.ok(slots.every(a=>walkable(a.x,a.y,a.zone)));
  assert.ok(slots.every(a=>!nearest(a)),'spawn clear of interactions');
  assert.equal(new Set(slots.map(a=>[a.x,a.y].join(','))).size,team.length);
  tick(150);
  assert.ok(team.every(a=>a.data().hp===a.data().maxHp));
  p.send({type:'input',dx:0,dy:0,seq:1,zone:'mine',x:0,y:-34,gold:999});
  tick(2);
  assert.equal(p.data().zone,'field');
  assert.equal(p.data().y,14);
  assert.equal(p.data().gold,0);
  for(let i=2;i<12;i++) {
    p.send({type:'input',dx:0,dy:-1,sprint:true,seq:i});
    p.send({type:'input',dx:0,dy:1,sprint:true,seq:i-1});
    tick(2);
  }
  assert.equal(p.snap().self.ack,11);
  assert.equal(p.data().y,5.5,'one second of server-timed sprint');
  tick(15);
  const halted=p.data().y;
  assert.ok(halted>2 && halted<5.5);
  tick(20);
  assert.equal(p.data().y,halted,'no drift after stale input');
});

test('the overworld roads reach new regions, and the aqueduct has a traversable deck',t=>{
  const {hero,march}=expedition(t);
  const p=hero('Ridge');
  for(const point of points) {
    assert.ok(walkable(point.x,point.y,point.zone),point.name);
    assert.equal(nearest(point)?.id,point.id);
  }
  assert.ok(heightAt(0,-29)>0);
  assert.equal(walkable(4,-29),false,'cannot walk beside the bridge over the ravine');
  // Walk around the closed southern side of the mine mouth before earning a key.
  for(const [x,y,area] of [[0,2,'Dawnwell'],[11,2,'Dawnwell'],[11,8,'Dawnwell'],
    [20,8,'Dawnwell'],[29,2,'Emberwood'],[20,8,'Dawnwell'],[11,8,'Dawnwell'],
    [11,2,'Dawnwell'],[0,2,'Dawnwell'],
    [0,31,'Sunthread Downs'],[0,-59,'Starfall Rise']]) {
    march([p],x,y);
    const here=p.data();
    assert.equal(region(here.x,here.y,here.zone),area);
  }
  const gate=GATES.find(o=>o.to==='caldera');
  march([p],gate.x,gate.y+1.6);
  assert.equal(nearest(p.data())?.id,gate.id);
  p.act('interact',{keys:2});
  assert.match(p.toast(),/Cobalt Keystone/);
  assert.equal(p.data().zone,'field');
  assert.ok(p.snap().enemies.every(e=>e.kind!=='drake'),'the drake lives in the Crucible');
});

test('a creep encounter costs HP, healing consumes a real potion, and loot survives a restart',t=>{
  const {hero,march,tick,restart}=expedition(t);
  const p=hero('Bracken');
  const start=p.data();
  p.act('heal');
  assert.equal(p.data().inventory.potion,start.inventory.potion,'no potion wasted at full HP');
  march([p],0,31);
  for(let i=0;i<80 && p.data().hp===start.hp;i++)tick(1);
  const wounded=p.data().hp;
  assert.ok(wounded>0 && wounded<start.hp,'a bud can hit a nearby traveler');
  p.act('heal');
  assert.ok(p.data().hp>wounded);
  assert.equal(p.data().inventory.potion,start.inventory.potion-1);
  tick(2);
  for(let i=0;i<8 && !p.data().kills;i++){p.act('attack');tick(10);}
  const reward=p.data();
  assert.equal(reward.kills,1);
  assert.ok(reward.inventory.essence>0);
  restart([p]);
  assert.equal(p.data().kills,1);
  assert.deepEqual(p.data().inventory,reward.inventory);
});

test('the drake keeps its wounds across restart, and defeat sends the traveler home carrying their ore',t=>{
  const {hero,tick,march,restart,reachCrucible}=expedition(t);
  const p=hero('Wren');
  const drake=()=>p.snap().enemies.find(e=>e.kind==='drake');
  march([p],0,2);
  march([p],10,2);
  p.act('interact');
  assert.equal(p.data().inventory.ore,1);
  march([p],0,2);
  reachCrucible([p]);
  const target=GUARDIANS.find(o=>o.id==='drake');
  const pack=p.data().inventory;
  assert.equal(pack.ore,1);
  tick(100);
  march([p],target.x,target.y+4);
  assert.equal(p.data().safe,false);
  p.act('spell');tick(2);
  const wounded=drake().hp;
  assert.ok(wounded>0 && wounded<drake().maxHp);
  restart([p]);
  p.act('spell');tick(2);
  assert.equal(drake().hp,wounded,'restart cannot bypass the spell cooldown');
  for(let i=0;i<200 && !p.data().safe;i++)tick(1);
  const home=p.data();
  assert.ok(home.safe);
  assert.equal(home.region,'Dawnwell');
  assert.equal(home.hp,home.maxHp);
  assert.deepEqual(home.inventory,pack);
  restart([p]);
  assert.ok(p.data().safe);
  assert.deepEqual(p.data().inventory,pack);
});

test('mine travel filters nearby players, preserves ore cooldown and returns to the field',t=>{
  const {hero,tick,march,goUnderground,restart}=expedition(t);
  const a=hero('Cinder'), other=hero('Lark');
  goUnderground([a]);
  assert.deepEqual(a.snap().players.map(p=>p.id),[a.id]);
  assert.deepEqual(other.snap().players.map(p=>p.id),[other.id]);
  assert.ok(a.snap().enemies.some(e=>e.kind==='golem'));
  assert.ok(other.snap().enemies.every(e=>e.kind!=='golem'));
  march([a],-6,8);
  march([a],-6,-5);
  a.act('interact');
  const first=a.data();
  assert.equal(first.inventory.ore,2,'underground veins yield double ore');
  assert.ok(first.mineAt>Date.now());
  restart([a,other]);
  assert.equal(a.data().zone,'mine');
  a.act('interact');
  assert.equal(a.data().inventory.ore,2);
  assert.equal(a.data().mineAt,first.mineAt);
  march([a],-6,8);
  march([a],0,8);
  a.act('interact');tick(2);
  assert.equal(a.data().zone,'field');
  assert.equal(nearest(a.data())?.id,'enter');
  assert.equal(other.snap().players.length,2);
});

test('a shared dungeon kill commits both rewards once and keeps the boss down across restart',t=>{
  const {hero,tick,march,goUnderground,restart}=expedition(t);
  const team=[hero('Juniper'),hero('Copper')];
  const boss=()=>team[0].snap().enemies.find(e=>e.kind==='golem');
  goUnderground(team);
  march(team,0,-30.5);
  const full=boss().hp;
  for(const member of team)member.act('spell');
  tick(2);
  const afterCasts=boss().hp;
  assert.ok(afterCasts>0 && afterCasts<full);
  for(const member of team)member.act('spell');
  tick(8);
  assert.equal(boss().hp,afterCasts,'cannot recast inside spell cooldown');
  for(let i=0;i<10 && boss().alive;i++) {
    for(const member of team)member.act('attack');
    tick(10);
  }
  assert.equal(boss().alive,false);
  const saved=team.map(p=>p.data());
  for(const p of saved){
    assert.equal(p.golem,1);
    assert.ok(p.inventory.shard>=1);
  }
  restart(team);
  assert.equal(boss().alive,false);
  for(const p of team)p.act('attack');
  tick(4);
  for(const [i,p] of team.entries()) {
    assert.equal(p.data().zone,'mine');
    assert.equal(p.data().golem,1);
    assert.deepEqual(p.data().inventory,saved[i].inventory);
    assert.equal(p.data().gold,saved[i].gold);
  }
});
