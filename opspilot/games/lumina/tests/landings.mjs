import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../realm/store.mjs';
import {confluence} from '../realm/confluence.mjs';
import {createRealm} from '../realm/rules.mjs';
import * as api from '../accord/mount.mjs';
import {isOpenSea} from '../accord/src/sea.js';
import {createWorld,join as embark,persist} from '../accord/src/sim.js';

test('Seven skiff approaches land only at the verified island and return to the harbor pier',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lumina-skiff-'));
  const store=openStore(dir);
  t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  const ledger=await confluence({dir,store,api,snapshot:false});
  const realm=createRealm(store);
  assert.equal(api.outerPorts.length,7);
  for(const port of api.outerPorts){
    const id=store.create('Sailor'+port.id,Buffer.alloc(64),Buffer.alloc(24),0,Date.now(),{job:2});
    const p=embark(createWorld(),id,ledger.hero(id).saved);
    assert.ok(isOpenSea(port.x,port.z));
    Object.assign(p,{zone:'sea',x:port.x,z:port.z});
    p.inv.crystal+=32;
    ledger.save(id,persist(p));ledger.release(id);
    const arrival=ledger.enterNine(id);
    assert.equal(arrival,port.id);
    const socket={send(){},close(){}};
    const now=Date.now();
    realm.join(id,socket,now+50000,arrival);
    const land=(item,dt)=>realm.message(id,socket,{type:'farm',action:'land',item},now+dt);
    land(port.id==='sun'?'mist':'sun',200);
    assert.equal(realm.me(id).zone,'field');
    land(port.id,500);
    const q=realm.me(id);
    assert.equal(q.zone,port.id);assert.equal(q.gold,57);
    assert.equal(q.farm.coins,57);
    assert.equal(q.job,2);
    realm.leave(id,socket);
    assert.equal(ledger.enterNine(id),undefined,'no replay of the same passage');
    const h=ledger.hero(id).saved;
    assert.deepEqual([h.zone,h.x,h.z,h.inv.crystal,h.shores.zone],['harbor',0,20,57,port.id]);
  }
  ledger.close();
});
