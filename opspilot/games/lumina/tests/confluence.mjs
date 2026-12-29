// A real split save from the Tidebound storage format, a signed local Portal
// and both live transports. No production data, browser cookies or keys.
import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from '../realm/store.mjs';
import {version} from '../vale/release.js';
import {identity,openStore as openTidebound} from '../accord/backend/store.mjs';
import {convert} from '../accord/backend/convert.mjs';
import {toHarbor,toShores} from '../accord/backend/garden.mjs';
import {confluence} from '../realm/confluence.mjs';
import {createWorld,join as enter,persist,tick} from '../accord/src/sim.js';
import {createFarm} from '../vale/hearth.js';
import {DatabaseSync} from 'node:sqlite';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';

const issuer='island-test',audience='local-lumina',origin='https://island.test';
const base='/arcade/lumina/',host='127.0.0.1';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const encode=part=>Buffer.from(JSON.stringify(part)).toString('base64url');
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const deadline=()=>({signal:AbortSignal.timeout(6500)});
function proof(sub,path,method) {
  const iat=Math.floor(Date.now()/1000);
  const body=encode({alg:'EdDSA',typ:'vw-portal+jwt'})+'.'+encode({
    iss:issuer,aud:audience,sub,iat,exp:iat+25,method,path:base+path,jti:randomBytes(18).toString('base64url')
  });
  return body+'.'+sign(null,Buffer.from(body),privateKey).toString('base64url');
}
function seed(dir) {
  const old=openStore(dir);
  const prior=openTidebound(join(dir,'accord'));
  const account=(sub,name)=>old.linkPortal(issuer,sub,name,randomBytes(64),randomBytes(24),0,Date.now(),{job:1});
  try {
    const seller=account('seller','Everbloom');
    const alt=old.addCharacter(seller,'Northlight',{palette:2,job:3});
    const buyer=account('buyer','Pinebank');
    for(const id of [seller,alt,buyer]) {
      const p=old.player(id);
      p.farm=createFarm();
      p.gold=90;p.farm.coins=10;
      p.x=-2;p.y=14;
      if(id===seller) {
        p.level=6;p.gear=2;p.quest=3;p.keys=2;p.kills=121;
        p.farm.bag.stone=2;p.ore=7;
        p.farm.skills.Gardening=39;p.farm.bonds.mira=4;
        p.tasks.tides={bag:{'Star seed':4},book:['Bellfin'],'Moon elk':true};
        p.tasks.camp={wood:32,meals:4,scrap:6,ammo:8,harvest:19};
        p.pearl=2;
      }
      old.save(p);
      if(id===buyer)continue;
      // These saves include a prior copy of the original inventory. In
      // particular the two stone are already represented in the nine ore.
      const h=enter(createWorld(),id,convert(old.player(id)));
      const key=identity('lumina:accord:legacy-slot:v1',seller+'/'+id);
      if(id===seller) {
        h.level=8;h.gear=3;h.xp=15;h.inv.crystal=160;
        h.claims.moon=true;h.bosses.yule=1;h.inv.gift=2;
        h.fishBook=['Glacier cod'];h.moonElk=false;
        h.skills.gardening=22;h.bonds.mira=1;
        h.settlement.lots[0]={kind:'vault',level:2,age:0,batches:0,stock:7,crop:'',water:false};
      } else {
        h.inv.crystal=36;h.inv.apple=8;h.level=24;h.xp=27;
      }
      assert.equal(prior.importNew(key,persist(h)),true);
    }
    // An escrowed pearl is already outside the seller's pack at migration.
    const listing=old.list(seller,'pearl',1,9,Date.now());
    return {seller,alt,buyer,listing};
  }finally{prior.close();old.close();}
}
function inspect(path,fn) {
  const db=new DatabaseSync(path,{readOnly:true});
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.equal(db.prepare('PRAGMA foreign_key_check').get(),undefined);
    return fn(db);
  }finally{db.close();}
}

async function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'lumina-confluence-'));
  const probe=createServer().listen(0,host);
  await once(probe,'listening');
  const port=String(probe.address().port);
  probe.close();await once(probe,'close');
  const url='http://'+host+':'+port+base;
  let child;
  const sockets=new Set();
  async function stop(){
    for(const s of sockets)s.close();
    if(child?.pid&&child.exitCode===null&&child.signalCode===null){
      const done=once(child,'exit',deadline());
      child.kill('SIGTERM');
      const [code]=await done;
      assert.equal(code,0);
    }
  }
  t.after(async()=>{try{await stop();}finally{rmSync(dir,{recursive:true,force:true,maxRetries:3});}});
  async function start() {
    child=spawn(process.execPath,['realm/server.mjs'],{
      cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','pipe'],
      env:{HOST:host,PORT:port,DATA_DIR:dir,BASE_PATH:base,SystemRoot:process.env.SystemRoot,LUMINA_SNAPSHOT:'1',
        AUTH_MODE:'portal',PUBLIC_ORIGIN:origin,PORTAL_ISSUER:issuer,PORTAL_AUDIENCE:audience,
        PORTAL_PUBLIC_KEY:publicKey.export({type:'spki',format:'pem'})}
    });
    let logs='';
    const ready=new Promise((resolve,reject)=>{
      child.stdout.on('data',buf=>{logs+=buf;if(logs.includes('realm_ready'))resolve();});
      child.stderr.on('data',buf=>{logs+=buf;});
      child.once('exit',()=>reject(new Error('Realm exited before startup: '+logs)));
    });
    await Promise.race([ready,once(deadline().signal,'abort').then(()=>assert.fail('No realm ready event. '+logs))]);
    const health=await fetch(url+'accord/health',deadline());
    assert.equal(health.status,200,logs);
    assert.deepEqual(await health.json(),{ok:true,gameVersion:version,edition:'confluence-1',sharedProgress:true,
      release:'grand-voyage',saveVersion:2,preLaunchSnapshot:true,expansion:'lantern-coast-1',islandSnapshot:true,coastSnapshot:true,starfallSnapshot:true});
  }
  function account(sub){
    let cookie='';
    const headers=(path,method='GET')=>({Origin:origin,Cookie:cookie,'X-Vesper-Assertion':proof(sub,path,method)});
    async function request(path='api/portal',body=undefined,status=200){
      const method=body?'POST':'GET';
      const res=await fetch(url+path,{method,...deadline(),body:body&&JSON.stringify(body),
        headers:{...headers(path,method),'Content-Type':'application/json'}});
      assert.equal(res.status,status,path);
      cookie=res.headers.get('set-cookie')?.split(';')[0]||cookie;
      return res.json();
    }
    async function connect(path,slot,binding){
      const ws=new WebSocket(url.replace('http:','ws:')+path,{headers:headers(path)});
      sockets.add(ws);
      const closed=once(ws,'close').then(([e])=>{sockets.delete(ws);return e.code;});
      const send=msg=>ws.send(JSON.stringify(msg));
      const next=async (accept=()=>true)=>{
        const options=deadline();
        for(;;){
          const [event]=await once(ws,'message',options);
          const message=JSON.parse(event.data);
          const p=message.state?.self??message.self??message.player;
          if(p&&accept(p))return p;
        }
      };
      if(path==='accord/ws'){
        await once(ws,'open',deadline());
        send({type:'join',slot,binding,inv:{crystal:999999}});
      }
      return {send,next,closed};
    }
    return {request,connect};
  }
  return {dir,start,stop,account};
}

test('Both existing save sets merge once. Escrow, purchases, unlocks and slot boundaries survive travel and restart',
  {timeout:35000},async t=>{
  const realm=await fixture(t);
  const {dir}=realm;
  const {seller,alt,buyer,listing}=seed(dir);
  const source=join(dir,'accord','accord.sqlite');
  const oldDigest=digest(source);
  const archive=join(dir,'snapshot-before-union-v1');
  const snapshot=()=>['vesper.sqlite','accord.sqlite'].map(file=>digest(join(archive,file)));
  await realm.start();
  const before=snapshot();
  inspect(join(archive,'vesper.sqlite'),db=>{
    assert.equal(db.prepare('SELECT gold FROM players WHERE id=?').get(seller).gold,90);
    assert.equal(db.prepare('SELECT status FROM listings WHERE id=?').get(listing).status,'open');
  });
  inspect(join(archive,'accord.sqlite'),db=>assert.equal(db.prepare('SELECT COUNT(*) AS n FROM heroes').get().n,2));
  const a=realm.account('seller'),b=realm.account('buyer');
  assert.deepEqual((await a.request('api/portal',{age18:true})).characters.map(c=>c.id),[seller,alt]);
  assert.deepEqual((await b.request('api/portal',{age18:true})).characters.map(c=>c.id),[buyer]);
  await b.request('api/portal',{roster:'select',id:alt},404);
  const binding=(await a.request('accord/api/me')).hero.binding;
  assert.equal(await (await b.connect('accord/ws',1,binding)).closed,4004);
  assert.equal(await (await a.connect('accord/ws',2)).closed,4004);

  const harbor=await a.connect('accord/ws',1,binding);
  const original=await harbor.next();
  assert.equal(original.name,'Everbloom');
  assert.deepEqual([original.level,original.xp,original.gear],[8,15,3]);
  assert.deepEqual([original.inv.crystal,original.inv.potion,original.inv.ore],[160,3,7]);
  assert.deepEqual([original.skills.gardening,original.bonds.mira],[39,4]);
  assert.equal(original.settlement.lots[0].stock,7);
  assert.equal(original.moonElk,true);
  assert.deepEqual(original.fishBook,['Bellfin','Glacier cod']);
  assert.equal((await a.request('api/me')).player.coast,'harbor');
  harbor.send({type:'act',action:'market',item:'buy:potion'});
  assert.equal((await harbor.next(p=>p.inv.potion===4)).inv.crystal,148);

  const shop=await b.connect('ws');
  assert.equal((await shop.next()).gold,100);
  shop.send({type:'economy',op:'take',id:listing,nonce:'one-sale-only'});
  const receipt=await shop.next(p=>p.gold===91);
  assert.equal(receipt.inventory.pearl,1);
  const paid=await harbor.next(p=>p.inv.crystal===157);
  assert.equal(paid.inv.potion,4);
  // Observe an actual periodic checkpoint through a second read-only SQLite
  // connection while the player continues to receive live world updates.
  const reader=new DatabaseSync(join(dir,'vesper.sqlite'),{readOnly:true});
  try {
    const progress=reader.prepare('SELECT gold,potion,updated_at FROM players WHERE id=?');
    const first=progress.get(seller).updated_at;
    const saved=await harbor.next(()=>progress.get(seller).updated_at>first);
    const committed=progress.get(seller);
    assert.deepEqual([committed.gold,committed.potion,saved.inv.crystal,saved.inv.potion],[157,4,157,4]);
  }finally{reader.close();}

  // Intentionally cross before closing the other socket. Stale saves must
  // never replace the purchase or proceeds from the concurrent auction.
  const out=await a.connect('ws');
  const dawn=await out.next();
  await harbor.closed;
  assert.deepEqual([dawn.name,dawn.gold,dawn.farm.coins,dawn.potion],['Everbloom',157,157,4]);
  assert.deepEqual([dawn.quest,dawn.keys,dawn.kills,dawn.level,dawn.gear],[3,2,121,8,3]);
  assert.equal(dawn.farm.bag.stone,2);
  assert.equal(dawn.tasks.luminaAtlas,undefined);
  assert.equal(dawn.atlas,undefined);
  assert.deepEqual([dawn.harbor.quests,dawn.harbor.bosses],[1,1]);
  assert.equal(dawn.inventory.ore,7);
  assert.equal((await a.request('api/me')).player.coast,'nine');
  out.send({type:'economy',op:'buy',qty:1,item:'ore',nonce:'one-ore-only'});
  const after=await out.next(p=>p.gold===145);
  assert.equal(after.inventory.ore,8);
  const back=await a.connect('accord/ws',1,binding);
  const returned=await back.next();
  await out.closed;
  assert.deepEqual([returned.inv.crystal,returned.inv.ore,returned.inv.potion],[145,8,4]);
  assert.deepEqual([returned.bosses.yule,returned.claims.moon,returned.inv.gift],[1,true,2]);
  assert.equal(returned.settlement.lots[0].level,2);
  const selected=await a.request('api/portal',{roster:'select',id:alt});
  await back.closed;
  assert.equal(selected.player.id,alt);
  const alternate=await a.connect('accord/ws',2);
  const other=await alternate.next();
  assert.deepEqual([other.name,other.inv.crystal,other.inv.apple],['Northlight',100,8]);
  assert.equal(other.level,24,'The original SQL level cap must not truncate Harbor levels');
  const nineAlt=await a.connect('ws');
  const altInNine=await nineAlt.next();
  await alternate.closed;
  assert.deepEqual([altInNine.id,altInNine.level,altInNine.xp,altInNine.gold],[alt,24,27,100]);
  await realm.stop();
  assert.equal(digest(source),oldDigest);
  inspect(join(dir,'vesper.sqlite'),db=>{
    assert.equal(db.prepare('SELECT status FROM listings WHERE id=?').get(listing).status,'bought');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM trade_log').get().n,2);
  });
  await realm.start();
  assert.deepEqual(snapshot(),before);
  const relogin=await a.request('api/portal',{age18:true});
  assert.deepEqual(relogin.characters.map(c=>[c.coast,c.level]),[['harbor',8],['nine',24]]);
  const resumed=await a.connect('accord/ws',1,binding);
  const p=await resumed.next();
  assert.deepEqual([p.name,p.inv.crystal,p.inv.ore,p.inv.potion],['Everbloom',145,8,4]);
  assert.deepEqual([p.claims.moon,p.bosses.yule,p.settlement.lots[0].stock],[true,1,7]);
  const again=await a.connect('ws');
  const q=await again.next();
  assert.deepEqual([q.gold,q.farm.coins,q.inventory.ore,q.farm.bag.stone],[145,145,8,2]);
  await realm.stop();
  assert.equal(digest(source),oldDigest);
});

test('Unowned historical hero rolls back every traveler and leaves both source stores recoverable',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'lumina-recovery-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  const {seller,alt,buyer}=seed(dir);
  const previous=openTidebound(join(dir,'accord'));
  // simulate a header-valid Harbor database from a different roster
  try {previous.importNew(identity('unrelated','slot'),{name:'Unmatched'});}
  finally {previous.close();}
  const file=join(dir,'accord','accord.sqlite'),before=digest(file);
  const store=openStore(dir);
  try{
    const roster=()=>[seller,alt,buyer].map(id=>store.player(id));
    const expected=roster();
    await assert.rejects(confluence({dir,store,api:{convert,toHarbor,toShores}}),/Unmatched historical traveler/);
    assert.equal(store.united(),false);
    assert.deepEqual(roster(),expected);
    assert.equal(digest(file),before);
    assert.equal(store.market().length,1);
    assert.deepEqual(store.characterIds(seller),[seller,alt]);
  }finally{store.close();}
});

test('Grand Voyage snapshots an already united roster and its latest balances once, before opening play',async t=>{
  const tmp=mkdtempSync(join(tmpdir(),'lumina-voyage-'));
  t.after(()=>rmSync(tmp,{recursive:true,force:true,maxRetries:3}));
  const dir=join(tmp,'original'),api={convert,toHarbor,toShores};
  const {seller,alt,listing}=seed(dir);
  const archives=()=>readdirSync(dir).filter(n=>n.startsWith('snapshot-before-voyage-v2-'));
  let store=openStore(dir);
  try{
    (await confluence({dir,store,api,snapshot:false})).close();
    const p=store.player(seller);
    p.gold=p.farm.coins=517;
    delete p.atlas.harbor.saveVersion;
    store.save(p);
    assert.equal(store.united(),true);
    assert.equal(store.voyageArchived(),false);
  }finally{store.close();}
  store=openStore(dir);
  let expected;
  try{
    expected=store.player(seller);
    assert.equal(expected.gold,517);
    await assert.rejects(confluence({dir:join(tmp,'missing'),store,api}),{code:'ENOENT'});
    assert.equal(store.voyageArchived(),false);
    assert.deepEqual(store.player(seller),expected);
    (await confluence({dir,store,api})).close();
    assert.equal(store.voyageArchived(),true);
    const p=store.player(seller);
    p.gold=p.farm.coins=602;
    store.save(p);
  }finally{store.close();}
  store=openStore(dir);
  try{
    (await confluence({dir,store,api})).close();
    assert.equal(archives().length,1);
    assert.equal(store.player(seller).gold,602);
  }finally{store.close();}
  const restored=join(tmp,'restored');
  execFileSync(process.execPath,['ops/backup.mjs','restore',join(dir,archives()[0],'backup'),restored],
    {cwd:new URL('../',import.meta.url),stdio:'pipe',timeout:10000});
  store=openStore(restored);
  try{
    assert.equal(store.voyageArchived(),false);
    assert.deepEqual(store.player(seller),expected);
    assert.deepEqual(store.characterIds(seller),[seller,alt]);
    assert.equal(store.market()[0].id,listing);
  }finally{store.close();}
});

test('Late assist rewards combine with local XP once. A single restored database reopens both regions',async t=>{
  const tmp=mkdtempSync(join(tmpdir(),'lumina-restore-'));
  t.after(()=>rmSync(tmp,{recursive:true,force:true,maxRetries:3}));
  const dir=join(tmp,'original'),snapshot=join(tmp,'checkpoint'),restored=join(tmp,'restored');
  const {seller,alt}=seed(dir);
  const api={convert,toHarbor,toShores};
  let store=openStore(dir);
  try{
    const ledger=await confluence({dir,store,api});
    const before=store.player(seller);
    before.xp=360; // 20 XP from reaching level 9
    store.save(before);
    const w=createWorld(),p=enter(w,seller,ledger.hero(seller).saved);
    p.xp+=8;
    p.inv.crystal-=8;
    p.inv.fish++;
    // A shared monster kill settles after the crossing and grants +30 XP.
    const credit=store.player(seller);
    credit.level=9;credit.xp=10;credit.kills++;credit.essence++;
    credit.gold+=5;credit.farm.coins=credit.gold;
    store.save(credit);
    for(let i=0;i<3;i++){
      ledger.sync(p);
      tick(w,1/30);
      ledger.save(seller,persist(p));
    }
    assert.deepEqual([p.level,p.xp,p.inv.crystal,p.inv.essence,p.inv.fish,p.shores.kills],[9,18,157,1,1,122]);
    ledger.close();
  }finally{store.close();}
  const run=(op,src,dst)=>execFileSync(process.execPath,['ops/backup.mjs',op,src,dst],
    {cwd:new URL('../',import.meta.url),stdio:'pipe',timeout:10000});
  run('backup',dir,snapshot);
  run('restore',snapshot,restored);
  store=openStore(restored);
  try {
    assert.equal(store.united(),true);
    const ledger=await confluence({dir:restored,store,api});
    assert.deepEqual(store.characterIds(seller),[seller,alt]);
    assert.equal(store.player(alt).level,24);
    ledger.enterNine(seller);
    const q=store.player(seller);
    assert.deepEqual([q.level,q.xp,q.gold,q.essence,q.fish,q.kills],[9,18,157,1,1,122]);
    const h=ledger.hero(seller).saved;
    assert.deepEqual([h.level,h.inv.crystal,h.bosses.yule,h.claims.moon,h.settlement.lots[0].stock],[9,157,1,true,7]);
    ledger.close();
  }finally{store.close();}
});

test('Outer Isles copies the last Cannon Tides roster once and keeps personal progress across crossings', async t=>{
  const tmp=mkdtempSync(join(tmpdir(),'lumina-isles-'));
  t.after(()=>rmSync(tmp,{recursive:true,force:true,maxRetries:3}));
  const dir=join(tmp,'play'),api={convert,toHarbor,toShores};
  const {seller,alt,listing}=seed(dir);
  let store=openStore(dir),prior,siblingGold;
  const archive=join(dir,'snapshot-before-outer-isles-v1','backup');
  try{
    const old=await confluence({dir,store,api,snapshot:false});
    const p=enter(createWorld(),seller,old.hero(seller).saved);
    Object.assign(p,{
      duelStats:{sea:6,land:2,sinks:12,losses:1},fleet:{skin:'regal',dye:'jade',armor:2,cannon:3},
      furniture:[{x:-13,z:3,kind:'banner',angle:90}],chestSerial:3,
      parcels:[{kind:'yule',ordinal:1,id:'3',tier:4,stats:{hits:1,time:59},opened:false}],
      extension:{legacy:'kept'}
    });
    p.catalog['relic:rime']=true;
    p.inv.crystal=719;
    p.skills.fishing=27;
    const data=persist(p);
    delete data.frontier;delete data.caveTiers;
    old.save(seller,data);
    old.close();
    const row=store.player(seller);
    row.tasks.vivian=true;
    store.save(row);
    prior=store.player(seller);
    siblingGold=store.player(alt).gold;
  }finally{store.close();}
  store=openStore(dir);
  let original;
  try{
    const islands=await confluence({dir,store,api});
    assert.ok(islands.islandSnapshot);
    original=digest(join(archive,'vesper.sqlite'));
    const p=enter(createWorld(),seller,islands.hero(seller).saved);
    assert.equal(p.look.cat,true);
    assert.equal(p.inv.crystal,719);
    assert.equal(p.fleet.skin,'regal');
    assert.equal(p.catalog['relic:rime'],true);
    assert.equal(p.reward.id,'3');
    assert.deepEqual(Object.values(p.caveTiers),Array(11).fill(1));
    Object.assign(p.frontier.rime,{taken:true,open:true,solved:true,step:3,marks:[1,1,1],helped:true});
    p.caveTiers.rime=4;
    p.inv.ivoryChime=1;
    islands.save(seller,persist(p));
    islands.enterNine(seller);
    islands.close();
  }finally{store.close();}
  store=openStore(dir);
  try{
    const islands=await confluence({dir,store,api});
    const p=enter(createWorld(),seller,islands.hero(seller).saved);
    assert.equal(digest(join(archive,'vesper.sqlite')),original);
    for(const k of ['duelStats','fleet','furniture','parcels','fishBook','extension'])
      assert.deepEqual(p[k],prior.atlas.harbor[k],k);
    assert.equal(p.inv.crystal,719);
    assert.equal(p.frontier.rime.open,true);
    assert.equal(p.frontier.rime.helped,true);
    assert.equal(p.caveTiers.rime,4);
    assert.equal(p.inv.ivoryChime,1);
    assert.equal(p.claims.moon,true);
    assert.equal(p.look.cat,true);
    const sibling=enter(createWorld(),alt,islands.hero(alt).saved);
    assert.equal(sibling.frontier.rime.open,false);
    assert.equal(sibling.inv.crystal,siblingGold);
    islands.close();
  }finally{store.close();}
  const restored=join(tmp,'recovery');
  execFileSync(process.execPath,['ops/backup.mjs','restore',archive,restored],
    {cwd:new URL('../',import.meta.url),stdio:'pipe',timeout:10000});
  store=openStore(restored);
  try {
    assert.deepEqual(store.player(seller),prior);
    assert.deepEqual(store.characterIds(seller),[seller,alt]);
    assert.equal(store.market()[0].id,listing);
  }finally{store.close();}
});

test('Lantern Coast captures the current roster after the old expansion and restores it without touching earlier recovery points',async t=>{
 const tmp=mkdtempSync(join(tmpdir(),'lumina-lantern-'));
 t.after(()=>rmSync(tmp,{recursive:true,force:true,maxRetries:3}));
 const dir=join(tmp,'play'),api={convert,toHarbor,toShores};
 const {seller,alt,listing}=seed(dir);
 const store=openStore(dir);
 const archive=join(dir,'snapshot-before-lantern-coast-v1','backup');
 try{
   const old=await confluence({dir,store,api,snapshot:false});
   const p=enter(createWorld(),seller,old.hero(seller).saved);
   p.inv.crystal=478;
   p.settlement.lots[0]={kind:'cabin',level:2,age:1,batches:0,stock:0,crop:'',water:false};
   p.bosses={...p.bosses,wyrm:7};
   p.extension={futureField:'preserved'};
   p.frontier.rime.open=true;
   old.save(seller,persist(p));old.close();
   const before=store.player(seller),sibling=store.player(alt);
   const current=await confluence({dir,store,api});
   assert.equal(current.coastSnapshot,true);
   const digestAtRelease=digest(join(archive,'vesper.sqlite'));
   const q=enter(createWorld(),seller,current.hero(seller).saved);
   assert.equal(q.inv.crystal,478);
   assert.equal(q.settlement.lots[0].level,2);
   assert.equal(q.bosses.wyrm,7);
   assert.equal(q.extension.futureField,'preserved');
   q.inv.crystal=464;
   current.save(seller,persist(q));current.close();
   (await confluence({dir,store,api})).close();
   assert.equal(digest(join(archive,'vesper.sqlite')),digestAtRelease);
   const restored=join(tmp,'restored');
   execFileSync(process.execPath,['ops/backup.mjs','restore',archive,restored],{cwd:new URL('../',import.meta.url),stdio:'pipe',timeout:10000});
   const read=openStore(restored);
   try{
     assert.deepEqual(read.player(seller),before);
     assert.deepEqual(read.player(alt),sibling);
     assert.equal(read.market()[0].id,listing);
   }finally{read.close();}
   rmSync(join(archive,'vesper.sqlite'));
   await assert.rejects(()=>confluence({dir,store,api}),/Lantern Coast recovery/);
   assert.equal(store.player(seller).gold,464);
 }finally{store.close();}
});


test('Vesperi and Hartkin retain appearance, job and earned progress across both transports and restart',async t=>{
  const realm=await fixture(t);
  const {seller}=seed(realm.dir);
  const user=realm.account('seller');
  const appearance=p=>[p.race,p.cat,p.face,p.pattern,p.cut];
  await realm.start();
  await user.request('api/portal',{age18:true});
  for(const race of [2,3]){
    const attrs={race,face:race,pattern:race+2,cut:5};
    const expected=[race,false,race,race+2,5];
    const edited=await user.request('api/portal',{roster:'style',id:seller,...attrs});
    assert.equal(edited.player.race,race);
    const harbor=await user.connect('accord/ws',1);
    const previous=await harbor.next();
    assert.deepEqual(appearance(previous.look),expected);
    assert.equal(previous.settlement.lots[0].stock,7);
    const shores=await user.connect('ws');
    const arrived=await shores.next();
    await harbor.closed;
    assert.deepEqual(appearance(arrived),expected);
    assert.equal(arrived.gold,previous.inv.crystal);
    assert.equal(arrived.job,previous.look.job);
    await realm.stop();
    await realm.start();
    const after=await user.request('api/portal',{age18:true});
    assert.equal(after.characters[0].race,race);
    assert.equal(after.characters[1].race,0,'sibling unchanged');
    const returned=await (await user.connect('accord/ws',1)).next();
    assert.deepEqual(appearance(returned.look),expected);
    assert.equal(returned.inv.crystal,previous.inv.crystal);
    assert.equal(returned.bosses.yule,1);
  }
  await realm.stop();
});

test('Starfall Harbor preserves a current Lantern Coast realm once, including existing kitten slots',async t=>{
 const tmp=mkdtempSync(join(tmpdir(),'lumina-starfall-'));
 t.after(()=>rmSync(tmp,{recursive:true,force:true,maxRetries:3}));
 const dir=join(tmp,'live'),api={convert,toHarbor,toShores};
 const {seller,alt,listing}=seed(dir),store=openStore(dir);
 const path=join(dir,'snapshot-before-starfall-harbor-v1');
 const archive=join(path,'backup'),copy=join(archive,'vesper.sqlite');
 const old=join(dir,'snapshot-before-lantern-coast-v1','backup','vesper.sqlite');
 try{
   (await confluence({dir,store,api})).close();
   // Simulate the folder layout of a running v4 realm.
   rmSync(path,{recursive:true});
   const original=digest(old),row=store.player(seller);
   row.tasks.vivian=true;
   row.gold=263;row.farm.coins=263;
   store.save(row);
   const existing=store.player(seller),second=store.player(alt);
   const current=await confluence({dir,store,api});
   assert.equal(current.starfallSnapshot,true);
   assert.equal(current.hero(seller).saved.look.race,1);
   current.close();
   const once=digest(copy);
   row.gold=250;row.farm.coins=250;store.save(row);
   (await confluence({dir,store,api})).close();
   assert.equal(digest(copy),once);
   assert.equal(digest(old),original);
   const target=join(tmp,'restored');
   execFileSync(process.execPath,['ops/backup.mjs','restore',archive,target],{cwd:new URL('../',import.meta.url),stdio:'pipe',timeout:10000});
   const restored=openStore(target);
   try{
     assert.deepEqual(restored.player(seller),existing);
     assert.deepEqual(restored.player(alt),second);
     assert.equal(restored.market()[0].id,listing);
   }finally{restored.close();}
   rmSync(copy);
   await assert.rejects(()=>confluence({dir,store,api}),/Starfall Harbor recovery/);
   assert.equal(store.player(seller).gold,250);
 }finally{store.close();}
});
