// Real realm rules and SQLite, with a controlled clock and in-process sockets.
// Positions, equipment and drops are earned exclusively through normal inputs.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../realm/store.mjs';
import {createRealm} from '../realm/rules.mjs';
import {nearest} from '../vale/points.js';
import {GUARDIANS,GATES} from '../vale/luminaConfig.js';

export function expedition(t) {
  t.mock.timers.enable({apis:['Date'],now:1_800_000_000_000});
  const dir=mkdtempSync(join(tmpdir(),'lumina-expedition-'));
  let store=openStore(dir), realm=createRealm(store);
  function close() { realm.stop(); store.close(); }
  t.after(()=>{ close(); rmSync(dir,{recursive:true,force:true}); });
  function tick(frames) {
    for(let i=0;i<frames;i++) {
      t.mock.timers.tick(realm.frame);
      realm.tick();
    }
  }
  function hero(name) {
    const id=store.create(name,randomBytes(64),randomBytes(24),0,Date.now());
    const socket={
      send(msg) { if(msg.type==='snapshot')this.frame=msg;
        if(msg.type==='toast')this.toast=msg.msg; },
      close(){realm.leave(id,this);}
    };
    const connect=()=>realm.join(id,socket,Date.now()+3600000);
    const send=msg=>realm.message(id,socket,msg,Date.now());
    let seq=0;
    connect();
    return {
      id, send, connect, leave:()=>socket.close(),
      data:()=>realm.me(id), snap:()=>socket.frame, toast:()=>socket.toast,
      steer:(dx,dy,sprint=true)=>send({type:'input',dx,dy,sprint,seq:++seq}),
      act:(action,fields={})=>send({type:'action',action,...fields})
    };
  }
  // Follow an unobstructed segment one input at a time. Stop within one step.
  function march(team,x,y) {
    for(let i=0;i<320;i++) {
      let done=true;
      for(const p of team) {
        const pos=p.data(), u=x-pos.x,v=y-pos.y,d=Math.hypot(u,v);
        if(d<.23)p.steer(0,0);
        else {p.steer(u/d,v/d);done=false;}
      }
      if(done) { tick(2); return; }
      tick(1);
    }
    const p=team[0].data();
    assert.fail('Route blocked in '+p.zone+' at '+[p.x,p.y]+' on approach to '+[x,y]);
  }
  function enter(team,to) {
    const gate=GATES.find(g=>g.zone===team[0].data().zone&&g.to===to);
    assert.ok(gate,'gate into '+to);
    march(team,gate.x,gate.y);
    for(const p of team) {
      assert.equal(nearest(p.data())?.id,gate.id);
      p.act('interact');
    }
    tick(2);
    for(const p of team)assert.equal(p.data().zone,to);
  }
  // Fight at the edge of melee range so that drops are still visible at
  // the end. All input goes through the same rate and proximity checks.
  function defeat(team,tier) {
    const target=GUARDIANS.find(b=>b.tier===tier);
    const current=()=>team[0].snap().enemies.find(e=>e.id===target.id);
    march(team,target.x,target.y+3.6);
    assert.ok(current()?.alive,target.name+' present');
    for(let i=0;i<50&&current().alive;i++){
      for(const p of team) {
        const here=p.data(),casting=i%10===0;
        if(here.hp<45&&here.inventory.potion>0){
          p.act('heal');
        }else p.act(casting?'spell':'attack');
      }
      tick(10);
    }
    assert.equal(current()?.alive,false,target.name+' defeated');
    for(const p of team){
      assert.ok(p.data().drops.some(d=>d.tier===tier),target.name+' dropped a relic');
      assert.equal(p.data().keys,tier-1,'defeat alone does not award a key');
    }
  }
  function claim(team,tier) {
    const relic=team[0].data().drops.find(d=>d.tier===tier);
    assert.ok(relic);
    march(team,relic.x,relic.y);
    tick(12);
    for(const p of team)assert.equal(p.data().keys,tier);
  }
  function goUnderground(team) {
    defeat(team,1);claim(team,1);
    march(team,0,2);
    enter(team,'mine');
  }
  function reachCrucible(team) {
    goUnderground(team);defeat(team,2);claim(team,2);
    enter(team,'field');
    march(team,0,2);
    enter(team,'caldera');
  }
  function restart(team) {
    close();
    store=openStore(dir);realm=createRealm(store);
    for(const p of team)p.connect();
    tick(2);
  }
  return {tick,hero,march,goUnderground,restart,defeat,claim,enter,reachCrucible};
}

