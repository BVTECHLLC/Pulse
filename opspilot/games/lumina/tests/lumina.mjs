// Full simulations use real combat, server movement, individual drop queues,
// ordered gates and SQLite transactions. No rewards or keys are injected.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {expedition} from './expedition-fixture.mjs';
import {GATES, GUARDIANS, NODES, POWERS, MISSIONS} from '../vale/luminaConfig.js';
import {nearest,points} from '../vale/points.js';

const balance=p=>({
  gold:p.gold,inventory:p.inventory,keys:p.keys,prime:p.prime,
  xp:p.xp,level:p.level,kills:p.kills,tasks:p.tasks,nodes:p.nodes,drops:p.drops
});
const toward=(p,target)=>Math.hypot(p.x-target.x,p.y-target.y);

test('guardian rewards are personal, magnetic and durable on both sides of collection',t=>{
  const {tick,hero,restart,march,defeat}=expedition(t);
  const a=hero('Leaf'), b=hero('Creek'), spectator=hero('Spark');
  const group=[a,b,spectator];
  march([spectator],0,-1);
  defeat([a,b],1);
  const before=group.map(member=>structuredClone(balance(member.data())));
  assert.equal(spectator.data().keys,0);
  assert.deepEqual(spectator.data().drops,[],'bystanders do not earn a share');
  const lumen=before[0].drops.find(d=>d.tier===0);
  const relic=before[0].drops.find(d=>d.tier===1);
  assert.ok(lumen?.amount>0 && relic);
  for (const entry of a.snap().players){
    for(const key of ['drops','tasks','nodes','inventory'])assert.equal(entry[key],undefined);
  }
  restart(group);
  assert.deepEqual(group.map(m=>balance(m.data())),before,'unclaimed drops survived restart');
  // No direct client operation can grant a pickup or move an unearned relic.
  for(const p of [a,spectator]){
    p.send({type:'pickup',id:relic.id,tier:4,amount:9999,x:relic.x,y:relic.y});
    p.act('claim',{id:lumen.id,amount:9999,keys:4});
  }
  tick(12);
  assert.deepEqual(group.map(m=>balance(m.data())),before);
  march([a],lumen.x,lumen.y+2.05);tick(4);
  assert.equal(a.data().gold,before[0].gold+lumen.amount,'Lumen pulled in at close range');
  assert.equal(a.data().keys,0,'keystone uses a smaller pickup radius');
  march([a,spectator],relic.x,relic.y);tick(10);
  assert.equal(a.data().keys,1);
  assert.equal(a.data().drops.length,0);
  assert.equal(spectator.data().keys,0,'standing beside another player does not grant their relic');
  assert.deepEqual(balance(b.data()),before[1]);
  const after=structuredClone(balance(a.data()));
  restart(group);
  march([a,b],relic.x,relic.y);tick(12);
  assert.equal(b.data().keys,1,'second participant retained their own share');
  assert.deepEqual(balance(a.data()),after,'the first share was not issued again');
});

test('a sealed mine stops movement and refuses a forged gate request',t=>{
  const {tick,hero,march,restart}=expedition(t);
  const p=hero('Nacre');
  const gate=GATES.find(g=>g.zone==='field'&&g.to==='mine');
  march([p],0,gate.y);march([p],gate.x-1.6,gate.y);
  for(let i=0;i<20;i++){p.steer(1,0);tick(1);}
  p.steer(0,0);
  assert.equal(nearest(p.data())?.id,gate.id);
  assert.ok(p.data().x<gate.x&&toward(p.data(),gate)>=.94,'trigger collider held');
  p.act('interact',{gate:gate.id,keys:4,prime:1,zone:'heart'});
  assert.match(p.toast(),/Verdant Keystone/i);
  tick(5);
  restart([p]);
  assert.equal(p.data().zone,'field');
  assert.equal(p.data().keys,0);
  assert.equal(p.data().prime,0);
});

test('Lumen nodes grant only their configured yield and keep personal cooldowns',t=>{
  const {tick,hero,march,restart}=expedition(t);
  const p=hero('Crescent'), q=hero('Rain');
  const node=NODES.find(n=>n.zone==='field');
  p.act('interact',{node:node.id,x:node.x,y:node.y,amount:999});
  assert.equal(p.data().gold,0);
  march([p,q],node.x,node.y);
  assert.equal(nearest(p.data())?.id,node.id);
  p.act('interact',{amount:99999,cooldown:0});
  const ready=p.data().nodes[node.id];
  assert.equal(p.data().gold,node.amount);
  assert.equal(ready,Date.now()+node.cooldown);
  assert.equal(q.data().gold,0);
  q.act('interact');
  assert.equal(q.data().gold,node.amount);
  restart([p,q]);
  p.act('interact');tick(4);
  assert.equal(p.data().gold,node.amount);
  assert.equal(p.data().nodes[node.id],ready);
  tick(Math.ceil((ready-Date.now())/50));
  p.act('interact');
  assert.equal(p.data().gold,node.amount*2);
  assert.equal(q.data().gold,node.amount);
});

test('a party can clear four guardians in order and each claim the Prime Crystal only once',t=>{
  const {hero,tick,march,restart,enter,defeat,claim,reachCrucible}=expedition(t);
  const team=[hero('Trellis'),hero('Echo')];
  reachCrucible(team);
  for(const [tier,destination] of [[3,'astral'],[4,'heart']]){
    const gate=GATES.find(g=>g.to===destination);
    const boss=GUARDIANS.find(g=>g.tier===tier);
    march(team,gate.x,gate.y+1.7);
    for(const p of team){
      assert.equal(p.data().keys,tier-1);
      p.act('interact',{id:gate.id,keys:4,zone:'heart'});
      assert.equal(p.data().zone,boss.zone);
      assert.equal(p.toast(),'Sealed by Ancient Light — Requires '+boss.key);
    }
    defeat(team,tier);
    restart(team);
    claim(team,tier);
    enter(team,destination);
  }
  const prime=points.find(o=>o.id==='prime');
  for(const p of team){
    p.act('interact',{id:prime.id,keys:4});
    assert.equal(p.data().prime,0,'arrival is not a remote claim');
  }
  march(team,prime.x,prime.y);
  const before=team.map(p=>p.data().gold);
  for(const p of team)p.act('interact');
  tick(4);
  const earned=team.map(p=>structuredClone(balance(p.data())));
  for(const [i,p] of team.entries()){
    assert.ok(p.data().safe);
    assert.equal(p.data().keys,4);
    assert.equal(p.data().prime,1);
    assert.ok(p.data().gold>before[i]);
  }
  restart(team);
  for(const p of team)p.act('interact');
  tick(5);
  assert.deepEqual(team.map(p=>balance(p.data())),earned,'one Prime reward per character');
  // The last link in the return route is the same safe stair used on arrival.
  for(const zone of ['astral','caldera','field']){
    tick(20);
    enter(team,zone);
  }
  assert.ok(team.every(p=>p.data().zone==='field'&&p.data().prime===1));
});

test('a delivery in Aurora Quay consumes supplies once and the ferry reaches a second sanctuary',t=>{
  const {hero,tick,march,restart,enter}=expedition(t);
  const p=hero('Willow');
  const job=MISSIONS.find(m=>m.id==='sage');
  march([p],0,2);
  march([p],10,2);
  for(let i=0;i<job.qty;i++){
    p.act('interact');
    tick(161);
  }
  for(const [x,y] of [[11,8],[20,8],[29,2],[job.x,job.y]])march([p],x,y);
  assert.equal(p.data().region,'Aurora Quay');
  assert.equal(p.data().safe,true);
  assert.equal(nearest(p.data())?.id,job.id);
  p.act('interact');
  assert.equal(p.data().tasks[job.id],1,'mission accepted');
  assert.equal(p.data().inventory[job.item],job.qty);
  restart([p]);
  const before=p.data().gold;
  p.act('interact');
  assert.equal(p.data().tasks[job.id],2);
  assert.equal(p.data().inventory[job.item],0);
  assert.equal(p.data().gold,before+job.reward);
  restart([p]);
  const after=structuredClone(balance(p.data()));
  p.act('interact');
  assert.deepEqual(balance(p.data()),after);
  enter([p],'coast');
  assert.equal(p.data().region,'Mirrorhaven');
  assert.ok(p.data().safe);
  const coast=MISSIONS.find(m=>m.zone==='coast');
  march([p],coast.x,coast.y);
  p.act('interact');
  tick(3);
  p.act('interact',{item:coast.item,qty:coast.qty});
  assert.equal(p.data().tasks[coast.id],1,'empty delivery cannot complete a mission');
  assert.equal(p.data().gold,after.gold);
  enter([p],'field');
  assert.equal(p.data().region,'Aurora Quay');
});

test('Solar Flare deals real damage, prerequisites and cooldowns survive equipment swaps and reconnects',t=>{
  const {hero,tick,march,claim,restart}=expedition(t);
  const p=hero('Glow');
  for(const id of ['shield','dash','unknown']){
    p.act('equip',{power:id,keys:4});
    tick(2);
    assert.equal(p.data().power,'flare');
  }
  const stag=GUARDIANS[0],flare=POWERS.find(d=>d.id==='flare');
  march([p],stag.x,stag.y+4);
  const hp=p.snap().enemy.hp;
  p.act('power',{damage:99999});
  const timer=Date.now()+flare.cooldown;
  tick(2);
  assert.equal(p.snap().enemy.hp,hp-60);
  assert.equal(p.data().powerAt,timer);
  p.act('power');tick(2);
  assert.equal(p.snap().enemy.hp,hp-60);
  for(let n=0;n<4&&p.snap().enemy.alive;n++){
    tick(10);
    p.act('attack');
    tick(2);
  }
  claim([p],1);
  p.act('equip',{power:'shield'});tick(2);
  assert.equal(p.data().power,'shield');
  restart([p]);
  assert.equal(p.data().power,'shield');
  assert.equal(p.data().powerAt,timer);
  assert.ok(timer>Date.now());
  p.act('power');
  assert.ok(!p.data().shieldUntil,'a new crystal cannot skip cooldown');
  tick(Math.ceil((timer-Date.now())/50));
  p.act('power');
  assert.ok(p.data().shieldUntil>Date.now());
  assert.equal(p.data().powerAt,Date.now()+POWERS.find(a=>a.id==='shield').cooldown);
});

test('Prism Shield stops enemy contact and wears off before the next attack',t=>{
  const {hero,defeat,claim,tick,march}=expedition(t);
  const p=hero('Silver');
  defeat([p],1);
  claim([p],1);
  march([p],0,3);
  p.act('equip',{power:'shield'});
  tick(370);
  march([p],0,-4);
  assert.ok(p.snap().enemy.windupAt>Date.now());
  const health=p.data().hp;
  p.act('power');
  tick(35);
  assert.equal(p.data().hp,health,'first hit is deflected');
  tick(54);
  assert.ok(p.data().hp<health,'the shield expired');
});

test('Astral Dash is server swept against a locked doorway and cannot replay on reconnect',t=>{
  const {hero,tick,march,reachCrucible,restart}=expedition(t);
  const p=hero('Agate');
  reachCrucible([p]);
  const gate=GATES.find(g=>g.to==='astral');
  p.act('equip',{power:'dash'});
  march([p],gate.x,gate.y+4);
  assert.equal(p.data().power,'dash');
  const before=p.data().y;
  p.steer(0,-1);
  p.steer(0,0);
  p.act('power',{distance:999,x:0,y:-42,keys:4});
  const after=p.data();
  assert.ok(after.y<before-2,'dash activated');
  assert.ok(after.y>gate.y&&toward(after,gate)>=.94,'failed to pass a sealed barrier');
  assert.equal(after.zone,'caldera');
  assert.equal(after.keys,2);
  restart([p]);
  p.steer(0,1);p.steer(0,0);
  p.act('power');
  assert.equal(p.data().y,after.y);
  assert.equal(p.data().powerAt,after.powerAt);
});

test('dueling requires mutual consent inside the ring, protects spectators and creates no loot',t=>{
  const {hero,tick,enter,march,restart}=expedition(t);
  const a=hero('Sun'),b=hero('Rain'),watcher=hero('Sky');
  const team=[a,b,watcher];
  const before=team.map(p=>structuredClone(balance(p.data())));
  a.act('pvp');tick(2);
  assert.equal(a.data().pvp,false,'town blocks duels');
  enter(team,'arena');
  for(const p of [a,b])p.act('pvp');
  tick(3);
  for(const p of [a,b]){
    assert.equal(p.data().pvp,true);
    assert.equal(p.data().safe,true,'protected lobby');
  }
  march([a,watcher],0,8);
  a.act('spell',{targetPlayerId:b.id});
  tick(3);
  assert.equal(b.data().hp,b.data().maxHp,'rim remains safe');
  assert.equal(watcher.data().hp,watcher.data().maxHp);
  watcher.act('pvp');tick(2);
  assert.equal(watcher.data().pvp,false,'cannot opt in while inside combat area');
  march([b],0,7);
  assert.equal(b.data().safe,false);
  a.act('attack',{targetPlayerId:watcher.id,damage:9999});
  tick(10);
  assert.equal(watcher.data().hp,watcher.data().maxHp);
  assert.equal(b.data().hp,b.data().maxHp-13,'realm selects the eligible target and damage');
  a.act('power');tick(10);
  assert.equal(b.data().hp,b.data().maxHp-47);
  assert.equal(watcher.data().hp,watcher.data().maxHp);
  for(let n=0;n<8 && b.data().pvp;n++){
    a.act('attack');
    tick(10);
  }
  assert.equal(b.data().pvp,false);
  assert.ok(b.data().safe);
  assert.ok(Math.hypot(b.data().x,b.data().y)>=9);
  assert.equal(b.data().hp,b.data().maxHp);
  assert.equal(a.data().pvp,true);
  restart(team);
  for(const p of team){
    assert.equal(p.data().pvp,false,'disconnect ends duel consent');
    assert.equal(p.data().safe,true);
    assert.ok(Math.hypot(p.data().x,p.data().y)>=9);
  }
  assert.deepEqual(team.map(p=>balance(p.data())),before);
  enter(team,'field');
  assert.equal(a.data().safe,true);
  assert.equal(a.data().zone,'field');
});
