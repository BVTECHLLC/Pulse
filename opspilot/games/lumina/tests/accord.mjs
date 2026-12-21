import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {openStore} from '../realm/store.mjs';
import {createFarm} from '../vale/hearth.js';
import {fixture,issuer,signal,event,until} from './portal-fixture.mjs';

test('Portal roster and Accord share sign-in. Legacy saves survive restart and slot changes',
 {timeout:30000},async t=>{
  const f=await fixture(t), subject='u5201';
  const legacy=openStore(f.data);
  let owner,alt,baseline;
  try {
    owner=legacy.linkPortal(issuer,subject,'PineBirch',randomBytes(64),randomBytes(24),0,Date.now(),{job:0});
    alt=legacy.addCharacter(owner,'HollyBluff',{palette:0,job:2});
    const p=legacy.player(owner);
    p.gold=71;p.level=6;p.xp=4;p.gear=2;p.ore=8;
    p.farm=createFarm();p.farm.coins=19;p.farm.bonds.mira=3;
    p.farm.plots[0]={crop:'turnip',tilled:true,age:1,water:true};
    p.tasks.camp={wood:31,meals:2,scrap:5,ammo:4,harvest:9};
    p.tasks.tides={bag:{Bellfin:3,Prism:4},book:['Bellfin'],'Moon elk':true};
    legacy.save(p);
    baseline=[legacy.player(owner),legacy.player(alt)];
  } finally {legacy.close();}
  await f.start();
  const archive=join(f.data,'snapshot-before-union-v1');
  const digest=()=>createHash('sha256').update(readFileSync(join(archive,'vesper.sqlite'))).digest('hex');
  const manifest=JSON.parse(readFileSync(join(archive,'snapshot.json'),'utf8'));
  assert.equal(digest(),manifest.sha256);
  assert.equal(manifest.schema,5);
  const original=await fetch(f.url,{signal:signal()});
  assert.equal(original.status,200);
  assert.match(await original.text(),/Lumina/);
  for(const ext of ['','game.js','game.css']) {
    const result=await fetch(f.url+'accord/'+ext,{signal:signal()});
    assert.equal(result.status,200,'Missing '+ext);
    assert.equal(result.headers.has('set-cookie'),false);
    await result.arrayBuffer();
  }
  const signed=await f.request('api/portal',subject,'',{age18:true});
  assert.equal(signed.data.characters.length,2);
  const key=signed.cookie;
  const who=async(sub=subject)=>(await f.request('accord/api/me',sub,key)).data;
  assert.equal((await who('u900')).signedIn,false);
  const initial=await who();
  assert.equal(initial.signedIn,true);
  assert.equal(initial.slot,1);
  assert.deepEqual(initial.slots.map(s=>s?.name||null),['PineBirch','HollyBluff',null,null,null,null]);
  const oldSocket=f.socket('ws',subject,key);
  const welcome=await event(oldSocket);
  assert.equal(welcome.type,'welcome');assert.equal(welcome.player.gold,90);
  const closed=once(oldSocket,'close',{signal:signal()});oldSocket.close();await closed;
  const a=await f.accord(subject,key,1);
  const current=(await event(a)).state.self;
  assert.equal(current.name,'PineBirch');assert.equal(current.job,'Mage');
  assert.equal(current.level,6);assert.equal(current.gear,2);
  assert.equal(current.inv.crystal,90);assert.equal(current.inv.ore,8);
  assert.equal(current.inv.shard,0);assert.equal(current.inv.timber,31);
  assert.equal(current.inv.meals,2);assert.equal(current.inv.fish,0);
  assert.equal(current.bonds.mira,3);assert.equal(current.plots[0].ready,true);
  assert.equal(current.moonElk,true);
  a.send(JSON.stringify({type:'act',action:'job',item:'Ranger'}));
  await until(a,m=>m.state?.self.job==='Ranger');
  const gone=once(a,'close',{signal:signal()});
  await f.request('api/portal',subject,key,{roster:'select',id:alt});
  await gone;
  assert.equal((await who()).slot,2);
  const b=await f.accord(subject,key,2);
  const other=(await event(b)).state.self;
  assert.equal(other.name,'HollyBluff');assert.equal(other.job,'Rogue');
  assert.notEqual(other.id,current.id);
  const loggedOut=once(b,'close',{signal:signal()});
  await f.request('api/logout',null,key,{});
  await loggedOut;
  assert.equal((await who()).signedIn,false);
  await f.stop();
  const verify=openStore(f.data);
  try {
    for(const [index,id] of [owner,alt].entries()) {
      const after=verify.player(id),before=baseline[index];
      for(const name of ['name','level','gear','ore','quest','keys','hero'])
        assert.deepEqual(after[name],before[name],'Changed legacy '+name);
      assert.equal(after.coast,'harbor');
      assert.equal(after.gold,after.farm.coins);
      if(id===owner){
        assert.equal(after.gold,90);assert.equal(after.job,3);
        assert.equal(after.tasks.tides.bag.Bellfin,3);
        assert.equal(after.tasks.tides.bag.Prism,4);
        assert.equal(after.tasks.camp.wood,31);
        assert.equal(after.farm.bonds.mira,3);
      }
    }
  }finally{verify.close();}
  await f.start();
  assert.equal(digest(),manifest.sha256,'The first backup must survive restart unchanged');
  const again=await f.request('api/portal',subject,'',{age18:true});
  const restored=await f.accord(subject,again.cookie,1);
  const p=(await event(restored)).state.self;
  assert.equal(p.job,'Ranger');assert.equal(p.inv.crystal,90);assert.equal(p.id,current.id);
  restored.close();
});

test('Game-only email sign-in reaches the same mounted route without a Portal account',
 {timeout:16000},async t=>{
  const f=await fixture(t);await f.start();
  const subject='mail:'+randomBytes(22).toString('base64url');
  const pending=await f.request('api/portal',subject,'',{});
  assert.equal(pending.data.needsCharacter,true);
  assert.equal((await f.request('accord/api/me',null,pending.cookie)).data.signedIn,false);
  const ready=await f.request('api/portal',null,pending.cookie,{email:true,username:'Winterfern',age18:true,job:3});
  const current=(await f.request('accord/api/me',null,ready.cookie)).data;
  assert.equal(current.signedIn,true);
  assert.equal(current.mode,'mail');
  assert.equal(current.hero.name,'Winterfern');
  const ws=await f.accord(null,ready.cookie,1);
  const p=(await event(ws)).state.self;
  assert.equal(p.name,'Winterfern');
  assert.equal(p.job,'Ranger');
  const closed=once(ws,'close',{signal:signal()});
  await f.request('api/logout',null,ready.cookie,{});
  await closed;
});

test('Both entry documents and the running server identify the same release',async t=>{
  const {version}=await import('../vale/release.js');
  const f=await fixture(t);
  await f.start();
  for(const path of ['','accord/']){
    const page=await fetch(f.url+path,{signal:signal()});
    const html=await page.text();
    assert.ok(html.includes('v'+version+' | BVTech Arcade</title>'));
    assert.ok(html.includes('class="version-label mapVersion">v'+version));
    assert.ok(html.includes('src="./game.js"'),'the subdomain bridge must recognize game documents');
    const health=await fetch(f.url+path+'health',{signal:signal()});
    assert.equal((await health.json()).gameVersion,version);
  }
});
