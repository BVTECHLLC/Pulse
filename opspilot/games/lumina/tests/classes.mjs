// In-process controllers use real input, real movement and the SQLite store.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {expedition} from './expedition-fixture.mjs';
import {CLASSES} from '../vale/classes.js';

test('Nine Shores field spells share recovery, check targets and save deadlines with the character',t=>{
  const {hero,tick,march,restart}=expedition(t);
  const p=hero('Holly');
  p.act('rime',{target:'stag'});tick(2);
  assert.equal(p.data().rimeAt,0,'sanctuary');
  march([p],0,-4.3);
  p.act('rime',{target:'drake'});tick(2);
  assert.equal(p.data().rimeAt,0,'no fallback on a bad target');
  p.act('mend');tick(2);
  assert.equal(p.data().mendAt,0,'no wasted heals');
  const at=Date.now();
  p.act('rime',{target:'stag',damage:1000,cooldown:0});tick(2);
  assert.equal(p.snap().enemy.hp,89);
  assert.equal(p.data().rimeAt,at+7000);
  assert.equal(p.data().mendAt,at+1400);
  assert.equal(p.snap().players[0].rimeAt,undefined);
  p.act('gale');tick(2);
  assert.equal(p.snap().enemy.hp,89);
  tick(30);
  assert.equal(p.data().hp,70);
  p.act('mend');tick(2);
  assert.equal(p.data().hp,90);
  tick(27);
  assert.ok(p.snap().enemy.windupAt>Date.now());
  p.act('gale');tick(2);
  assert.equal(p.snap().enemy.windupAt,0);
  assert.equal(p.snap().enemy.hp,79);
  assert.equal(p.data().charge,0);
  const {galeAt,mendAt}=p.data();
  restart([p]);
  assert.deepEqual([p.data().galeAt,p.data().mendAt,p.data().rimeAt],[galeAt,mendAt,at+7000]);
});

test('Nine Shores return rings stay fixed, reward a sidestep and leave the original attack radius intact',t=>{
  const {hero,tick,march}=expedition(t);
  const p=hero('Skye');
  march([p],0,-1.9);
  assert.equal(p.snap().enemy.range,4.5);
  p.act('rime',{target:'stag'});tick(2);
  const {range,windupAt}=p.snap().enemy;
  assert.ok(range>6&&windupAt>Date.now()+1500);
  march([p],4,-1.9);
  assert.equal(p.snap().enemy.range,range);
  assert.equal(p.snap().enemy.windupAt,windupAt);
  tick(42);
  assert.equal(p.data().hp,100);
  assert.equal(p.snap().enemy.range,4.5);
  march([p],0,-1.9);
  tick(100);
  p.act('rime',{target:'stag'});tick(42);
  assert.ok(p.data().hp<100);
});

test('No field spell can resolve against Halo Court volunteers',t=>{
  const {hero,tick,enter,march}=expedition(t);
  const team=[hero('Reef'),hero('Pine')];
  enter(team,'arena');
  for(const p of team)p.act('pvp');
  tick(2);march(team,0,7);
  const [p,q]=team;
  q.act('attack',{target:p.id});tick(2);
  const hp=p.data().hp;
  assert.ok(hp<100);
  p.act('rime',{target:q.id});tick(2);
  p.act('gale');tick(2);
  p.act('mend');tick(2);
  assert.deepEqual([p.data().hp,q.data().hp],[hp,100]);
  assert.deepEqual([p.data().rimeAt,p.data().galeAt,p.data().mendAt],[0,0,0]);
});

function tune(hero,job,tick) {
  hero.act('class',{job,hero:3-job});
  tick(120);
  assert.equal(hero.data().job,job);
  assert.equal(hero.data().hero,3-job);
  assert.equal(hero.data().hp,CLASSES[job].hp);
}
const relic=member=>member.data().drops.some(d=>d.tier===1);

test('class selection and appearance validate independently and switching cannot refill HP or erase timers',t=>{
  const {hero,tick,march,restart}=expedition(t);
  const p=hero('River');
  for (const job of [-1,4,2.5,'1',null,{},[2]]) {
    p.act('class',{job,hero:1});tick(2);
    assert.deepEqual([p.data().job,p.data().hero],[0,0]);
  }
  p.act('class',{job:1,hero:4});tick(2);
  assert.equal(p.data().job,0);
  p.act('class',{job:1,hero:2,charge:100,hp:9999});
  const first=p.data();
  assert.deepEqual([first.hp,first.maxHp,first.job,first.hero,first.charge],[100,140,1,2,0]);
  restart([p]);
  assert.equal(p.data().canClass,false);
  p.act('class',{job:2});tick(2);
  assert.equal(p.data().job,1);
  tick(100);march([p],0,-4.5);
  p.act('skillB');tick(2);
  const until=p.data().skillBAt;
  p.act('class',{job:3});tick(2);
  assert.equal(p.data().job,1);
  march([p],0,2);
  assert.equal(p.data().canClass,false);
  tick(104);
  p.act('class',{job:3});tick(2);
  const after=p.data();
  assert.deepEqual([after.job,after.hero,after.hp,after.skillBAt],[3,2,100,until]);
  assert.ok(until>Date.now());
  restart([p]);
  assert.equal(p.data().skillBAt,until);
});

test('a supplied invalid target cannot fall back to a nearby monster, attack while safe or spend cooldowns',t=>{
  const {hero,tick,march}=expedition(t);
  const p=hero('Tower');
  p.act('skillA',{target:'stag'});tick(2);
  assert.equal(p.data().skillAAt,0);
  march([p],0,-4.4);
  for (const [action,target] of [['attack','bud1'],['spell',null],['power',p.id],['skillA','drake'],['skillB',['stag']],['attack',{id:'stag'}]]) {
    p.act(action,{target,damage:9999,range:999});tick(2);
    assert.equal(p.snap().enemy.hp,105);
    assert.equal(p.data().charge,0);
  }
  p.act('skillA',{target:'stag',damage:99999,cooldown:0});tick(2);
  assert.equal(p.snap().enemy.hp,71);
  assert.equal(p.data().charge,16);
  assert.equal(p.data().castFx.slot,0);
  assert.equal(p.snap().players[0].castFx.y,-8);
  assert.equal(p.snap().players[0].charge,undefined);
  assert.ok(p.snap().enemy.windupAt>Date.now());
  p.act('skillB',{target:'stag'});tick(2);
  assert.equal(p.snap().enemy.windupAt,0);
  tick(33);
  assert.equal(p.data().hp,100);
});

test('Bastion guards genuine hits, redirects the next swing and shares personal rewards',t=>{
  const {hero,tick,march}=expedition(t);
  const tank=hero('Turtle'),ally=hero('Fox'),idle=hero('Moss');
  tune(tank,1,tick);
  march([tank,ally,idle],0,-4.25);
  tank.act('skillB');tick(36);
  assert.equal(tank.data().hp,128);
  assert.equal(ally.data().hp,85);
  ally.act('spell');tick(10);
  ally.act('power');tick(10);
  ally.act('attack');tick(2);
  assert.equal(ally.snap().enemy.alive,false);
  assert.ok(relic(ally));
  assert.ok(relic(tank),'guarded a hit on a second character without landing a strike');
  assert.equal(relic(idle),false);
  tick(365);
  assert.equal(ally.snap().enemy.alive,true);
  tank.act('skillA');tick(36);
  assert.equal(ally.data().hp,100,'taunt kept the swing away from caster');
  assert.equal(tank.data().hp,116);
});

test('Lifebinder supports an active expedition and only earns credit for a genuine heal',t=>{
  const {hero,tick,march}=expedition(t);
  const healer=hero('Fern'),ally=hero('Spruce'),idle=hero('Lily');
  tune(healer,3,tick);tune(idle,3,tick);
  march([healer,idle],0,-1.5);
  march([ally],0,-4.3);
  idle.act('skillB');tick(2);
  assert.equal(idle.data().skillBAt,0);
  assert.equal(idle.data().charge,0);
  tick(36);
  assert.equal(ally.data().hp,70);
  healer.act('skillB');tick(2);
  assert.equal(ally.data().hp,100);
  assert.ok(ally.data().mendUntil>Date.now());
  assert.equal(healer.data().charge,16);
  ally.act('spell');tick(10);
  ally.act('power');tick(10);
  ally.act('attack');tick(2);
  assert.ok(relic(healer));
  assert.equal(relic(idle),false);
  assert.ok(relic(ally));
});

test('Nightblade point building, six-second expiry, finisher and execution use server damage',t=>{
  const {hero,tick,march}=expedition(t);
  const p=hero('Finch');
  tune(p,2,tick);
  march([p],0,-4.3);
  p.act('skillA',{target:'stag'});tick(10);
  assert.equal(p.data().combo,2);
  p.act('attack');tick(10);
  assert.equal(p.data().combo,3);
  p.act('skillB',{combo:900});tick(2);
  assert.equal(p.data().combo,0);
  assert.ok(relic(p));
  tick(362);
  p.act('skillA');tick(2);
  assert.equal(p.data().combo,2);
  march([p],0,-1);tick(121);
  assert.equal(p.data().combo,0);
  march([p],0,-4.5);
  p.act('skillB',{combo:3});tick(2);
  assert.equal(p.snap().enemy.hp,38);
});

for(const [job,profile] of CLASSES.entries())test(profile.name+' charges and spends a real ultimate once across restart',t=>{
  const {hero,tick,march,restart}=expedition(t);
  const p=hero('Birch');
  tune(p,job,tick);
  march([p],0,-4.3);
  p.act('ultimate',{charge:100,target:'stag'});tick(2);
  assert.equal(p.snap().enemy.hp,105);
  for(let n=0;n<3&&p.data().charge<100;n++){
    for (let i=0;i<15 && p.snap().enemy.alive && p.data().charge<100;i++){
      p.act('attack');tick(10);
    }
    if (!p.snap().enemy.alive) tick(365);
  }
  assert.equal(p.data().charge,100);
  restart([p]);
  assert.equal(p.data().charge,100);
  p.act('ultimate',{target:'bud1'});tick(3);
  assert.equal(p.data().charge,100);
  const before=p.snap().enemy.hp;
  p.act('ultimate',{target:'stag'});tick(2);
  assert.equal(p.data().charge,0);
  assert.equal(p.data().castFx.slot,2);
  assert.equal(p.snap().enemy.hp,Math.max(0,before-profile.skills[2].damage));
  const deadline=p.data().ultimateAt;
  restart([p]);
  p.act('ultimate',{charge:100});tick(2);
  assert.equal(p.data().ultimateAt,deadline);
  assert.equal(p.data().charge,0);
});

test('duel skill targeting chooses the requested volunteer, blocks spectators and keeps charge separate',t=>{
  const {hero,tick,enter,march,restart}=expedition(t);
  const healer=hero('Jade'),blade=hero('Ash'),other=hero('Pearl'),idle=hero('Eel');
  tune(healer,3,tick);tune(blade,2,tick);
  const team=[healer,blade,other,idle];
  enter(team,'arena');
  for(const p of [healer,blade,other])p.act('pvp');
  tick(2);march(team,0,7);
  blade.act('skillA',{target:idle.id});tick(2);
  assert.equal(blade.data().skillAAt,0);
  blade.act('skillA',{target:healer.id});tick(2);
  assert.equal(idle.data().hp,100);
  assert.equal(other.data().hp,100);
  assert.equal(healer.data().hp,81);
  assert.equal(blade.data().charge,16);
  other.act('skillA',{target:healer.id});tick(2);
  assert.equal(idle.data().hp,100);
  assert.equal(blade.data().hp,80);
  healer.act('skillB');tick(2);
  assert.equal(healer.data().hp,82);
  assert.equal(blade.data().hp,80);
  restart(team);
  assert.equal(blade.data().charge,0);
  assert.equal(blade.data().pvp,false);
});

test('changing appearance preserves earned charge while changing combat class spends it',t=>{
  const {hero,tick,march,restart}=expedition(t);
  const p=hero('Lapis');
  march([p],0,-4.25);
  p.act('attack');tick(2);
  march([p],0,2);tick(100);
  assert.equal(p.data().charge,12);
  p.act('class',{hero:1,job:0,charge:99});
  restart([p]);
  assert.equal(p.data().hero,1);
  assert.equal(p.data().charge,12);
  tick(100);
  p.act('class',{job:2});tick(2);
  assert.equal(p.data().job,2);
  assert.equal(p.data().charge,0);
});

test('an incoming hit starts a class lock that survives reconnect even if the player never attacks',t=>{
  const {hero,tick,march,restart}=expedition(t);
  const p=hero('Aster');
  march([p],0,-4.25);
  tick(35);
  assert.ok(p.data().hp<100);
  march([p],0,2);
  const until=p.data().classAt;
  assert.ok(until>Date.now());
  restart([p]);
  assert.equal(p.data().classAt,until);
  assert.equal(p.data().canClass,false);
  p.act('class',{job:1});tick(2);
  assert.equal(p.data().job,0);
  tick(100);
  p.act('class',{job:1});tick(2);
  assert.equal(p.data().job,1);
});

test('healing an ally by a field monster cannot earn a different guardian reward',t=>{
  const {hero,tick,march}=expedition(t);
  const medic=hero('Juniper'),fighter=hero('Birch');
  tune(medic,3,tick);
  march([medic,fighter],0,29);tick(48);
  assert.ok(fighter.data().hp<100);
  medic.act('skillB');tick(2);
  march([medic,fighter],0,-4.25);
  fighter.act('spell');tick(10);
  fighter.act('power');tick(10);
  fighter.act('attack');tick(2);
  assert.ok(relic(fighter));
  assert.equal(relic(medic),false);
});
