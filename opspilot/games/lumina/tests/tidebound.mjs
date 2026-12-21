// Exercise the shipped mount and gateway on loopback with two real connections.
// No simulation edits, teleport commands or injected kills after sign-in.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {openStore} from '../realm/store.mjs';
import {ports} from '../accord/src/sea.js';
import {fixture,issuer,event,signal} from './portal-fixture.mjs';

const island=ports.find(p=>p.id==='orchid');
const boss=s=>s.enemies.find(m=>m.id==='briar');
const send=(ws,msg)=>ws.send(JSON.stringify(msg));
const act=(ws,action,id,item)=>send(ws,{type:'act',action,id,item});
const walk=(ws,x,z)=>send(ws,{type:'walk',x,z,range:1});
async function waitFor(ws,label,match){
  let state;
  for(let i=0;i<240;i++){
    ({state}=await event(ws));
    assert.ok(state,'expected an active connection');
    if(match(state))return state;
  }
  const {name,x,z,zone,hp,target}=state.self;
  assert.fail(label+' timed out '+JSON.stringify({name,x,z,zone,hp,target,briar:boss(state)?.hp}));
}

test('Two Portal travelers pilot skiffs, lock onto the same guardian and keep separate rewards',
 {timeout:60000},async t=>{
  const f=await fixture(t);
  const store=openStore(f.data);
  const players=[['u6101','SeaStar'],['u6102','MoonPine']];
  try {
    for(const [sub,name] of players){
      const owner=store.linkPortal(issuer,sub,name,randomBytes(64),randomBytes(24),0,Date.now(),{job:3});
      const p=store.player(owner);
      p.level=6;p.gear=2;store.save(p);
    }
  } finally {store.close();}
  await f.start();
  const party=await Promise.all(players.map(async ([sub,name])=>{
    const {cookie}=await f.request('api/portal',sub,'',{age18:true});
    const ws=await f.accord(sub,cookie,1);
    const start=await waitFor(ws,'Harbor',s=>s.online===2&&s.players.length===1);
    assert.equal(start.self.job,'Ranger');
    assert.equal(start.self.name,name);
    return {ws,sub,cookie,hero:start.self};
  }));
  const both=fn=>Promise.all(party.map((p,i)=>fn(p,party[1-i])));
  assert.notEqual(party[0].hero.id,party[1].hero.id);
  const [captain,mate]=party;
  act(captain.ws,'crew',mate.hero.id,'invite');
  await waitFor(mate.ws,'Invitation',s=>s.invite?.id===captain.hero.id);
  act(mate.ws,'crew',captain.hero.id,'accept');
  await both(async({ws},peer)=>{
    await waitFor(ws,'Crew pairing',s=>s.mate?.id===peer.hero.id);
    walk(ws,0,22);
    await waitFor(ws,'Dock',s=>s.self.z>=20);
    act(ws,'boat');
    const sea=await waitFor(ws,'Skiffs',s=>s.self.zone==='sea'&&s.players.some(p=>p.id===peer.hero.id));
    assert.equal(sea.online,2);
    walk(ws,island.x,island.z);
    await waitFor(ws,'Sail to Orchid',s=>Math.hypot(s.self.x-island.x,s.self.z-island.z)<island.range-1);
  });
  // The captain casts while the second boat watches. Both see the same fish
  // breach, but only its angler earns a trophy and the item.
  act(captain.ws,'fish',undefined,'cast');
  await waitFor(captain.ws,'Bite',s=>s.self.fishing&&s.time>=s.self.fishing.bite+.5);
  const catches=both(async({ws,hero})=>{
    for(let i=0;i<30;i++){
      const {state,events}=await event(ws);
      const landed=events.find(e=>e.type==='landed'&&e.who===captain.hero.id);
      if(!landed)continue;
      if(hero.id===captain.hero.id){
        assert.ok(state.self.inv.fish>hero.inv.fish);
        assert.equal(state.self.angling.best[landed.kind],landed.cm);
      }else assert.equal(state.self.inv.fish,hero.inv.fish);
      return landed;
    }
    assert.fail('No catch event for '+hero.name);
  });
  act(captain.ws,'fish',undefined,'reel');
  const [own,seen]=await catches;
  assert.deepEqual(own,seen);
  await both(async({ws},peer)=>{
    await waitFor(ws,'Boat ready',s=>s.time>s.self.actionAt);
    act(ws,'land',island.id);
    const dock=await waitFor(ws,'Shared landing',s=>s.self.zone===island.id&&s.players.some(p=>p.id===peer.hero.id));
    assert.equal(dock.self.mode,'fight');
    assert.equal(dock.mate.zone,island.id);
    assert.ok(boss(dock)?.boss);
  });
  await both(async({ws})=>{
    walk(ws,0,-11);
    await waitFor(ws,'Approach',s=>s.self.z<=0);
    act(ws,'lock','briar');
    await waitFor(ws,'Target lock',s=>s.self.target==='briar');
  });
  const battle=await both(({ws})=>waitFor(ws,'Duo battle',s=>{
    const m=boss(s);
    return m?.party===2&&m.hp>0&&m.hp<m.maxHp;
  }));
  assert.equal(boss(battle[0]).maxHp,boss(battle[1]).maxHp);
  await both(async({ws,hero})=>{
    act(ws,'skill');
    const won=await waitFor(ws,'Shared victory',s=>boss(s)?.hp===0);
    assert.equal(won.self.bosses.briar,1);
    assert.equal(won.self.counts['kill:briar'],1);
    assert.ok(won.self.hp>0);
    assert.equal(won.self.reward.kind,'briar');
    assert.equal(won.self.reward.opened,false);
    assert.equal(won.self.parcels.length,1);
    const {x,z}=won.self.reward;
    walk(ws,x,z);
    await waitFor(ws,'Treasure in reach',s=>Math.hypot(s.self.x-x,s.self.z-z)<2.2&&s.time>s.self.actionAt);
    act(ws,'reward','chest');
    const opened=await waitFor(ws,'Chest opened',s=>s.self.reward?.opened);
    assert.equal(opened.self.parcels.length,0);
    assert.equal(opened.self.bosses.briar,1);
    assert.equal(opened.self.counts['kill:briar'],1);
    assert.equal(opened.self.inv.crystal,won.self.inv.crystal+24);
    assert.ok(opened.self.inv.crystal>hero.inv.crystal);
    assert.ok(opened.self.raidLog.cards.length>0);
    assert.ok(opened.self.hp>0);
    const closed=once(ws,'close',{signal:signal()});ws.close();await closed;
  });
  await both(async({sub,cookie,hero})=>{
    const ws=await f.accord(sub,cookie,1);
    const {state:{self}}=await event(ws);
    assert.equal(self.id,hero.id);
    if(self.id===captain.hero.id)assert.equal(self.angling.best[own.kind],own.cm);
    assert.equal(self.bosses.briar,1);
    assert.equal(self.counts['kill:briar'],1);
    assert.ok(self.inv.crystal>hero.inv.crystal);
    ws.close();
  });
});
