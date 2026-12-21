// No real accounts or server data. The tests own each temporary directory.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {request as httpRequest} from 'node:http';
import {gunzipSync} from 'node:zlib';
import {setTimeout as delay} from 'node:timers/promises';
import {openStore} from '../realm/store.mjs';
import {economy} from '../realm/economy.mjs';
import {createRealm} from '../realm/rules.mjs';
import {createFarm,farmAct} from '../vale/hearth.js';
import {bounty,BUY,SELL} from '../vale/catalog.js';
import {ZONES,NODES} from '../vale/luminaConfig.js';
import {CLASSES} from '../vale/classes.js';

function fixture(t) {
  const temp=mkdtempSync(join(tmpdir(),'lumina-economy-'));
  const data=join(temp,'world');
  const online=new Map();
  let now=Date.UTC(2027,2,12), store;
  t.after(()=>{
    store?.close();
    rmSync(temp,{recursive:true,force:true,maxRetries:3});
  });
  function start(directory=data) {
    online.clear();
    store?.close();
    store=openStore(directory);
    return store;
  }
  function stop() { store.close(); store=null; }
  function connect(id) {
    const messages=[];
    const actor={...store.player(id),socket:{send:msg=>messages.push(msg)},messages,expires:now+604800000};
    online.set(id,actor);
    return actor;
  }
  function create(name,values={}) {
    const id=store.create(name,randomBytes(64),randomBytes(24),1,now);
    const actor=Object.assign(connect(id),{x:-3,y:14},values);
    store.save(actor);
    return actor;
  }
  function send(actor,op,fields={},delay=350) {
    now+=delay;
    return economy(store,online,actor,{type:'economy',op,nonce:randomUUID(),...fields},now);
  }
  return {start,stop,create,send,connect,temp,data,online,get now(){return now;}};
}

function snapshot(op,from,to) {
  const result=spawnSync(process.execPath,['ops/backup.mjs',op,from,to],
    {cwd:new URL('../',import.meta.url),timeout:10000,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
}

test('v1 snapshot upgrades in a fresh folder, preserves legacy data and restores expanded state',t=>{
  const f=fixture(t);
  const old=new DatabaseSync(join(f.temp,'vesper.sqlite'));
  old.exec(readFileSync(new URL('../realm/migrations/001-realm.sql',import.meta.url),'utf8'));
  const digest=randomBytes(64);
  old.prepare(`INSERT INTO players(username,password_hash,salt,palette,created_at,updated_at,
    x,y,gold,ore,quest,level,xp) VALUES(?,?,?,3,1,2,12.5,-13.75,138,11,3,4,5)`)
    .run('Tarrin',digest,randomBytes(24));
  old.exec(`INSERT INTO rewards VALUES(1,'bell',1,130);
    INSERT INTO hits VALUES(1,140); UPDATE world SET bell=1,hp=75;`);
  old.close();
  const first=join(f.temp,'first'), next=join(f.temp,'next'), restored=join(f.temp,'restored');
  snapshot('backup',f.temp,first);
  snapshot('restore',first,f.data);
  const s=f.start();
  assert.ok(digest.equals(s.account('Tarrin').password_hash));
  const p=s.player(1);
  assert.deepEqual([p.x,p.y,p.gold,p.ore,p.quest,p.level,p.xp,p.zone,p.contract,p.potion],
    [12.5,-13.75,138,11,3,4,5,'field',-1,3]);
  assert.equal(s.world().hp,75);
  assert.equal(s.world().bell,1);
  assert.equal(s.contributors(135)[0].id,1);
  assert.throws(()=>s.claim(1,'bell',1,105));
  s.claim(1,'drake',3,123);
  Object.assign(p,{x:67,y:-78,gear:2,shard:2,kills:8});
  s.save(p);
  assert.equal(s.player(1).x,67);
  assert.throws(()=>s.save({...p,zone:'mine'}));
  Object.assign(p,{x:-12,y:-42,zone:'mine'});
  s.save(p);
  const w=s.world();
  w.encounters={drake:{hits:{1:108},hp:216,spawn:4}};
  s.saveWorld(w);
  snapshot('backup',f.data,next);
  snapshot('restore',next,restored);
  const again=f.start(restored);
  assert.deepEqual(again.world().encounters,w.encounters);
  assert.deepEqual(again.player(1),p);
  assert.throws(()=>again.claim(1,'drake',3,194));
});

test('escrow and cancellation check owner, durable receipts and available inventory',t=>{
  const f=fixture(t), s=f.start();
  const a=f.create('Liron',{ore:8}), b=f.create('Yori',{gold:40});
  const command={item:'ore',qty:4,price:22,nonce:randomUUID()};
  assert.ok(f.send(a,'list',command).ok);
  assert.equal(a.ore,4);
  const [{id}]=s.market();
  assert.equal(b.messages.at(-1).listings[0].id,id);
  assert.ok(!f.send(a,'list',command).ok);
  assert.ok(!f.send(a,'take',{id}).ok);
  assert.ok(!f.send(b,'cancel',{id}).ok);
  assert.ok(!f.send(b,'take',{id,price:1}).ok);
  const after=f.start();
  const owner=f.connect(a.id), other=f.connect(b.id);
  assert.equal(owner.ore,4);
  assert.equal(after.market()[0].price,22);
  assert.ok(!f.send(owner,'list',command).ok);
  assert.ok(f.send(owner,'cancel',{id}).ok);
  assert.equal(after.player(owner.id).ore,8);
  assert.ok(!f.send(owner,'cancel',{id}).ok);
  assert.ok(!f.send(other,'take',{id}).ok);
  assert.equal(after.market().length,0);
  assert.equal(owner.ore,8);
  assert.equal(other.gold,40);
});

test('full-lot settlement credits one sale exactly once for live and disconnected sellers',t=>{
  const f=fixture(t), s=f.start();
  const seller=f.create('Willa',{fish:5}), a=f.create('Muir',{gold:32}), b=f.create('Surin',{gold:25});
  assert.ok(f.send(seller,'list',{item:'fish',qty:3,price:28}).ok);
  const [{id}]=s.market();
  assert.ok(!f.send(b,'take',{id}).ok);
  b.gold=32; s.save(b);
  const request={id,nonce:randomUUID()};
  assert.ok(f.send(a,'take',request).ok);
  assert.ok(!f.send(b,'take',{id}).ok);
  assert.ok(!f.send(a,'take',request).ok);
  assert.equal(seller.gold,28);
  assert.equal(s.player(seller.id).gold,28);
  assert.equal(a.gold+b.gold+seller.gold,64);
  assert.equal(a.fish+b.fish+seller.fish,5);
  assert.ok(f.send(seller,'list',{item:'fish',qty:2,price:10}).ok);
  f.online.delete(seller.id);
  assert.ok(f.send(b,'take',{id:s.market()[0].id}).ok);
  assert.equal(f.connect(seller.id).gold,38);
  const db=new DatabaseSync(join(f.data,'vesper.sqlite'),{readOnly:true});
  try {
    assert.equal(db.prepare("SELECT sum(price) n FROM listings WHERE status='bought'").get().n,38);
    assert.equal(db.prepare("SELECT count(*) n FROM trade_log WHERE action='take'").get().n,2);
  } finally { db.close(); }
});

test('shops, crops, quests and mining share one crystal balance across restarts',t=>{
  const f=fixture(t), s=f.start(), p=f.create('Linnet',{farm:createFarm(),gold:25,coast:'nine',ore:1});
  assert.ok(f.send(p,'sell',{item:'ore',qty:1}).ok);
  const balance=25+SELL.ore;
  assert.equal(p.gold,balance);
  assert.equal(p.farm.coins,balance);
  const next=f.start();
  // This fixture exercises the realm separately from the Portal migration.
  const read=id=>({...next.player(id),coast:'nine'});
  const realm=createRealm({...next,player:read});
  function at(x,y,point,action,item) {
    next.save({...read(p.id),zone:'harbor',x,y});
    const wire={send(){}};
    realm.join(p.id,wire,Date.now()+60000);
    realm.message(p.id,wire,{type:'farm',point,action,item},Date.now());
    const live=realm.me(p.id);
    realm.leave(p.id,wire);
    assert.equal(live.gold,live.farm.coins);
    assert.equal(read(p.id).gold,live.gold);
    assert.equal(read(p.id).farm.coins,live.gold);
    return live;
  }
  const after=at(-6,-3,'pipkin','buy','turnipSeed');
  assert.equal(after.gold,balance-3);
  assert.equal(after.farm.bag.turnipSeed,6);
  assert.equal(at(-11,-8,'mira','story','0').gold,balance-3+10);
  assert.equal(at(-11,-8,'mira','story','0').gold,balance-3+10);
  const site=NODES.find(n=>n.zone==='field');
  next.save({...read(p.id),zone:'field',x:site.x,y:site.y});
  const wire={send(){}};
  realm.join(p.id,wire,Date.now()+60000);
  realm.message(p.id,wire,{type:'action',action:'interact'},Date.now());
  assert.equal(realm.me(p.id).farm.coins,balance+7+site.amount);
  realm.leave(p.id,wire);
  const latest=f.start().player(p.id);
  assert.equal(latest.farm.coins,balance+7+site.amount);
  assert.equal(latest.gold,latest.farm.coins);
});

test('exchange rollback cannot leak a credit to farm wallets or overwrite unconverted shells',t=>{
  const f=fixture(t), s=f.start();
  const trader=(name,extra)=>f.create(name,{coast:'nine',farm:createFarm(),gold:25,...extra});
  const seller=trader('Esther',{ore:2}), buyer=trader('Dillon');
  assert.ok(f.send(seller,'list',{item:'ore',qty:1,price:10}).ok);
  const [{id}]=s.market();
  const record=s.record;
  s.record=()=>{throw Error('Receipt unavailable');};
  assert.throws(()=>f.send(buyer,'take',{id}),/Receipt unavailable/);
  s.record=record;
  for(const p of [seller,buyer]) {
    assert.equal(p.farm.coins,25);
    assert.equal(s.player(p.id).farm.coins,25);
  }
  assert.ok(f.send(buyer,'take',{id}).ok);
  assert.equal(seller.farm.coins,35);
  assert.equal(buyer.farm.coins,15);
  assert.equal(s.player(seller.id).farm.coins,35);
  assert.equal(s.player(buyer.id).farm.coins,15);
  const old=f.create('Coral',{farm:createFarm(),gold:8,ore:1});
  assert.ok(f.send(old,'list',{item:'ore',qty:1,price:4}).ok);
  f.online.delete(old.id);
  assert.ok(f.send(buyer,'take',{id:s.market()[0].id}).ok);
  assert.equal(s.player(old.id).gold,12);
  assert.equal(s.player(old.id).farm.coins,25);
});

test('a merged wallet above the intake cap still allows spending and farm upkeep',()=>{
  const f=createFarm();
  f.coins=1000000009;
  f.bag.bramble=1000002;
  assert.ok(farmAct(f,'pipkin','buy','turnipSeed').ok);
  assert.equal(f.coins,1000000006);
  assert.ok(farmAct(f,'mira','rest','1').ok);
  assert.equal(farmAct(f,'mira','story','0').ok,false);
  assert.equal(farmAct(f,'wild','gather').ok,false);
  assert.equal(f.bag.bramble,1000002);
  assert.equal(f.coins,1000000006);
});

test('invalid scope, malformed requests, remote trades and forged identity never debit a player',t=>{
  const f=fixture(t), s=f.start(), a=f.create('Sunna',{gold:80,ore:12,scale:1});
  const valid={item:'ore',qty:1,price:4};
  const before=s.player(a.id);
  for (const bad of [0,-1,1.1,null,'1',true,NaN,Infinity,1e17]) {
    for (const field of ['qty','price']) assert.ok(!f.send(a,'list',{...valid,[field]:bad}).ok);
  }
  for (const bad of [{owner:a.id},{seller:42},{item:'__proto__'},{item:'gold'},
                      {qty:100},{price:100000},{nonce:'!'}, {item:'scale'}, {item:'potion'}]) {
    assert.ok(!f.send(a,'list',{...valid,...bad}).ok);
  }
  assert.ok(!f.send({...a},'list',valid).ok);
  a.zone='mine';
  assert.ok(!f.send(a,'list',valid).ok);
  a.zone='field'; a.x=0;
  assert.ok(!f.send(a,'buy',{item:'ore',qty:1}).ok);
  assert.ok(!f.send(a,'craft',{item:'copper'}).ok);
  assert.ok(!f.send(a,'bounty').ok);
  a.x=-3; a.expires=f.now;
  assert.ok(!f.send(a,'list',valid).ok);
  assert.deepEqual(s.player(a.id),before);
  assert.deepEqual(s.market(),[]);
});

test('rollback after a failed receipt keeps the lot and both live balances intact',t=>{
  const f=fixture(t), s=f.start(), seller=f.create('Kaito',{ore:2}), buyer=f.create('Dew',{gold:20});
  assert.ok(f.send(seller,'list',{item:'ore',qty:2,price:20}).ok);
  const [{id}]=s.market();
  const write=s.record;
  s.record=()=>{throw new Error('simulated receipt fault');};
  assert.throws(()=>f.send(buyer,'take',{id}),/receipt fault/);
  assert.equal(s.offer(id).qty,2);
  assert.equal(s.player(seller.id).gold,0);
  assert.equal(seller.gold,0);
  assert.equal(buyer.gold,20);
  assert.equal(s.player(buyer.id).ore,0);
  s.record=write;
  assert.ok(f.send(buyer,'take',{id}).ok);
});

test('server-priced shop, rate gate, recipes, ordered upgrades and once per UTC day',t=>{
  const f=fixture(t), s=f.start();
  const p=f.create('Gali',{gold:200,fish:20,essence:20,ore:20,pearl:10,scale:10,shard:10});
  const qty=2,item='fish',nonce=randomUUID();
  assert.ok(f.send(p,'buy',{item,qty,nonce}).ok);
  assert.ok(!f.send(p,'buy',{item,qty},5).ok);
  assert.ok(!f.send(p,'buy',{item,qty,nonce}).ok);
  assert.equal(p.gold,200-qty*BUY[item]);
  assert.ok(f.send(p,'sell',{item,qty}).ok);
  assert.equal(p.gold,200-qty*(BUY[item]-SELL[item]));
  p.x=3;p.y=6;
  assert.ok(!f.send(p,'craft',{item:'lunar'}).ok);
  for (const item of ['potion','copper','lunar','crown']) assert.ok(f.send(p,'craft',{item}).ok);
  assert.equal(p.gear,3);
  assert.equal(p.potion,4);
  assert.equal(p.crafting,4);
  assert.ok(!f.send(p,'craft',{item:'crown'}).ok);
  p.y=15;
  const gold=p.gold, job=bounty(f.now+350);
  assert.ok(f.send(p,'bounty').ok);
  assert.equal(p.gold,gold+job.gold);
  assert.ok(!f.send(p,'bounty').ok);
  assert.ok(f.send(p,'bounty',{},86400000).ok);
  assert.equal(s.player(p.id).contract,job.day+1);
});

test('local practice shares the shop while blocking the network exchange',t=>{
  const f=fixture(t);f.start();
  const p=f.create('Corin',{gold:50});
  let saved;
  const local={offline:true,atomic:fn=>fn(),save:actor=>{saved=actor.gold;}};
  const order={type:'economy',op:'buy',item:'potion',qty:1,nonce:randomUUID()};
  assert.ok(economy(local,f.online,p,order,f.now).ok);
  assert.equal(saved,50-BUY.potion);
  assert.ok(!economy(local,f.online,p,order,f.now+400).ok);
  assert.ok(!economy(local,f.online,p,{type:'economy',op:'market'},f.now+800).ok);
});

test('sales survive buyer disconnect, moved sellers and stale purchase requests',t=>{
  const f=fixture(t), s=f.start();
  const seller=f.create('Oriole',{shard:2}), buyer=f.create('Shore',{gold:100});
  const late=f.create('Sedge',{gold:100});
  assert.ok(f.send(seller,'list',{item:'shard',qty:1,price:30}).ok);
  const [{id}]=s.market(), nonce=randomUUID();
  late.x=8;
  seller.zone='mine';seller.x=3;seller.y=-2;
  assert.ok(f.send(buyer,'take',{id,nonce}).ok);
  assert.equal(buyer.messages.at(-1).listings.length,0);
  assert.equal(s.player(seller.id).zone,'mine');
  late.x=-3;
  assert.ok(!f.send(late,'take',{id}).ok);
  assert.equal(late.messages.at(-1).listings.length,0);
  assert.equal(late.gold,100);
  const next=f.start();
  const again=f.connect(buyer.id);
  assert.ok(!f.send(again,'take',{id,nonce}).ok);
  assert.ok(!f.send(again,'buy',{item:'fish',qty:1,nonce}).ok);
  assert.equal(again.shard,1);
  assert.equal(again.gold,70);
  assert.equal(next.player(seller.id).gold,30);
});

test('trade limits refuse overflowing balances and let sellers reclaim escrow',t=>{
  const f=fixture(t), s=f.start();
  const seller=f.create('Haze',{gold:1000000000,ore:3});
  const buyer=f.create('Plover',{gold:100,ore:1000000});
  assert.ok(!f.send(seller,'sell',{item:'ore',qty:1}).ok);
  assert.ok(!f.send(buyer,'buy',{item:'ore',qty:1}).ok);
  assert.ok(f.send(seller,'list',{item:'ore',qty:1,price:10}).ok);
  const [{id}]=s.market();
  assert.ok(!f.send(buyer,'take',{id}).ok);
  assert.equal(seller.ore,2);
  assert.equal(buyer.gold,100);
  assert.ok(f.send(seller,'buy',{item:'ore',qty:1}).ok);
  assert.ok(!f.send(buyer,'take',{id}).ok);
  assert.equal(s.market().length,1);
  assert.equal(seller.gold,1000000000-BUY.ore);
  seller.ore=1000000;
  s.save(seller);
  assert.ok(f.send(seller,'cancel',{id}).ok);
  assert.equal(s.player(seller.id).ore,1000001);
  assert.equal(s.market().length,0);
});

test('market bounds cap 5 lots per player and 60 outstanding across the realm',t=>{
  const f=fixture(t), s=f.start();
  const lot={item:'fish',qty:99,price:99999};
  for(let i=0;i<12;i++) {
    const p=f.create('Merchant'+i,{fish:600});
    for(let j=0;j<5;j++) assert.ok(f.send(p,'list',lot).ok);
    assert.ok(!f.send(p,'list',lot).ok);
    assert.equal(p.fish,105);
  }
  const spare=f.create('Newcomer',{fish:99});
  assert.ok(!f.send(spare,'list',lot).ok);
  assert.equal(spare.fish,99);
  assert.equal(s.market().length,60);
});

test('exclusive writer, incompatible schema refusal and rollback on a failed migration',t=>{
  const f=fixture(t);
  f.start();
  assert.throws(()=>openStore(f.data),/locked/);
  const file=join(f.temp,'vesper.sqlite');
  const v1=new DatabaseSync(file);
  v1.exec(readFileSync(new URL('../realm/migrations/001-realm.sql',import.meta.url),'utf8'));
  // Simulate a conflicting staging modification. The upgrade has already run
  // several ALTERs when it reaches this name. All of them must roll back.
  v1.exec('CREATE TABLE listings(legacy INTEGER);');
  v1.close();
  assert.throws(()=>openStore(f.temp),/already exists/);
  const inspect=new DatabaseSync(file);
  assert.equal(inspect.prepare('PRAGMA user_version').get().user_version,1);
  assert.equal(inspect.prepare('PRAGMA table_info(players)').all().some(c=>c.name==='world_x'),false);
  inspect.exec('PRAGMA user_version=44');
  inspect.close();
  assert.throws(()=>openStore(f.temp),/Unsupported schema/);
});

test('two live sockets receive the same order book and private settlement balances', {timeout:20000}, async t=>{
  // Seed temporary credentials, positions and inventories, then release the
  // writer lock. The child service handles every trade through its normal socket.
  const f=fixture(t), s=f.start();
  const actors=[f.create('Ochre',{ore:4}),f.create('Indigo',{gold:27})];
  const cookies=actors.map(p=>{
    const token=randomBytes(32).toString('hex');
    s.issue(createHash('sha256').update('lumina:18+:'+token).digest('hex'),p.id,Date.now()+60000);
    return 'vw_session='+token;
  });
  f.stop();
  const host='127.0.0.1', probe=createServer().listen(0,host);
  await once(probe,'listening');
  const port=String(probe.address().port), origin='http://'+host+':'+port;
  probe.close();
  await once(probe,'close');
  const child=spawn(process.execPath,['realm/server.mjs'],{
    cwd:new URL('../',import.meta.url),stdio:'ignore',
    env:{PORT:port,HOST:host,PUBLIC_ORIGIN:origin,DATA_DIR:f.data,
      SystemRoot:process.env.SystemRoot,NODE_ENV:'test'}
  });
  const peer=[];
  async function wait(label,predicate) {
    for(let i=0;i<150;i++) {
      assert.equal(child.exitCode,null,'service exited');
      if(await predicate()) return;
      await delay(30);
    }
    assert.fail('Timeout waiting for '+label);
  }
  try {
    const base=origin+'/arcade/lumina/';
    await wait('health',async()=>{
      try {return (await fetch(base+'health',{headers:{Connection:'close'}})).ok;}
      catch {return false;}
    });
    for (const cookie of cookies) {
      const ws=new WebSocket(base.replace('http:','ws:')+'ws',{headers:{Origin:origin,Cookie:cookie}});
      const client={ws,request:fields=>ws.send(JSON.stringify({type:'economy',nonce:randomUUID(),...fields}))};
      ws.onmessage=event=>{
        const msg=JSON.parse(event.data);
        if(msg.type==='market') client.book=msg.listings;
        if(msg.type==='snapshot') client.self=msg.self;
      };
      peer.push(client);
    }
    await wait('both clients',()=>peer.every(c=>c.self));
    const [seller,buyer]=peer;
    // Each of these first-time farmers receives the 25 starting crystals once.
    assert.deepEqual(peer.map(c=>[c.self.gold,c.self.farm.coins]),[[25,25],[52,52]]);
    seller.request({op:'list',item:'ore',qty:2,price:13});
    await wait('new lot',()=>peer.every(c=>c.book?.length===1));
    assert.deepEqual(buyer.book,seller.book);
    buyer.request({op:'take',id:buyer.book[0].id});
    await wait('settlement',()=>peer.every(c=>c.book.length===0) &&
      seller.self.gold===38 && buyer.self.gold===39);
    assert.deepEqual(peer.map(c=>c.self.inventory.ore),[2,2]);
  } finally {
    for (const c of peer) c.ws.close();
    if (child.exitCode===null && child.signalCode===null) {
      const closed=once(child,'exit');
      child.kill('SIGTERM');
      await closed;
    }
  }
});

test('schema 2 upgrades with balances, escrow and local-only sessions intact',t=>{
  const f=fixture(t);
  const db=new DatabaseSync(join(f.temp,'vesper.sqlite'));
  for(const migration of ['001-realm.sql','002-exchange.sql']) {
    db.exec(readFileSync(new URL('../realm/migrations/'+migration,import.meta.url),'utf8'));
  }
  const oldHash=randomBytes(32).toString('hex');
  db.prepare(`INSERT INTO players(username,password_hash,salt,palette,created_at,updated_at,
    world_x,world_y,gold,essence,gear,contract) VALUES(?,?,?,2,1,2,33.5,-47,84,11,2,20200)`)
    .run('Valerian',randomBytes(64),randomBytes(24));
  db.prepare('INSERT INTO sessions VALUES(?,1,?)').run(oldHash,Date.now()+60000);
  db.exec("INSERT INTO listings(seller_id,item,qty,price,created_at) VALUES(1,'ore',4,12,1)");
  db.close();
  const archive=join(f.temp,'legacy'), restored=join(f.temp,'restored');
  snapshot('backup',f.temp,archive);
  snapshot('restore',archive,restored);
  const upgraded=f.start(f.temp);
  assert.equal(upgraded.session(oldHash).player_id,1);
  assert.equal(upgraded.session(oldHash,'portal:alpha'),undefined);
  assert.equal(upgraded.isPortal(1),false);
  const copy=f.start(restored);
  assert.equal(copy.session(oldHash),undefined);
  assert.equal(copy.account('Valerian').id,1);
  const p=copy.player(1), [lot]=copy.market();
  assert.deepEqual([p.gold,p.essence,p.gear,p.contract,p.x,p.y],[84,11,2,20200,33.5,-47]);
  assert.deepEqual([lot.owner,lot.qty,lot.price],[1,4,12]);
});

test('issuer and exact subject bind a fresh character without adopting local usernames',t=>{
  const f=fixture(t), s=f.start(), local=f.create('Lupine');
  const link=(issuer,sub,name)=>s.linkPortal(issuer,sub,name,randomBytes(64),randomBytes(24),1,Date.now());
  const subject=randomUUID(), other=randomUUID();
  assert.equal(link('alpha',subject,'LUPINE'),undefined);
  assert.equal(s.portalId('alpha',subject),undefined);
  assert.equal(s.account('lupine').id,local.id);
  const first=link('alpha',subject,'Brindle');
  assert.ok(first && first!==local.id);
  assert.equal(link('alpha',subject,'Fen'),first,'repeated sign-in must not mint another character');
  assert.equal(s.account('Brindle'),undefined);
  assert.equal(s.isPortal(first),true);
  assert.equal(s.portalId('alpha',subject+'A'),undefined);
  assert.equal(s.portalId('beta',subject),undefined);
  const second=link('beta',subject,'Fen');
  assert.notEqual(first,second);
  assert.equal(link('beta',other,'Brindle'),undefined);
  assert.equal(s.portalId('beta',other),undefined);
  assert.throws(()=>s.atomic(()=>{
    link('alpha',other,'Mirren');
    throw new Error('interrupt registration');
  }),/interrupt registration/);
  assert.equal(s.portalId('alpha',other),undefined);
  assert.ok(f.create('Mirren').id,'failed mapping must release the proposed name');
  const reopened=f.start();
  assert.equal(reopened.portalId('alpha',subject),first);
  assert.equal(reopened.portalId('beta',subject),second);
  assert.equal(reopened.account('Brindle'),undefined);
});

test('issuer-scoped sessions and one-time portal proofs survive restart and restore safely',t=>{
  const f=fixture(t), s=f.start(), local=f.create('Celandine');
  const now=Date.now(), expires=now+60000;
  const subject=randomUUID(), jti=randomBytes(24).toString('base64url');
  const id=s.linkPortal('alpha',subject,'Meadow',randomBytes(64),randomBytes(24),0,now);
  const localHash=randomBytes(32).toString('hex'), portalHash=randomBytes(32).toString('hex');
  const mode='portal:alpha';
  s.issue(localHash,local.id,expires);
  s.issue(portalHash,id,expires,mode);
  assert.throws(()=>s.issue(portalHash,id,expires),/issuer/);
  assert.throws(()=>s.issue(localHash,local.id,expires,mode),/issuer/);
  assert.throws(()=>s.issue(portalHash,id,expires,'portal:beta'),/issuer/);
  assert.equal(s.session(localHash,mode),undefined);
  assert.equal(s.session(portalHash),undefined);
  assert.equal(s.session(portalHash,'portal:beta'),undefined);
  s.revoke(portalHash,'local');
  assert.equal(s.session(portalHash,mode).player_id,id);
  assert.equal(s.consumeNonce('alpha',jti,now-1,now),false);
  assert.equal(s.consumeNonce('alpha',jti,expires,now),true);
  assert.equal(s.consumeNonce('alpha',jti,expires,now+1),false);
  assert.equal(s.consumeNonce('beta',jti,expires,now+1),true);
  const reopened=f.start();
  assert.equal(reopened.session(portalHash,mode).player_id,id);
  assert.equal(reopened.consumeNonce('alpha',jti,expires,now+2),false);
  const archive=join(f.temp,'portal'), restored=join(f.temp,'recovered');
  snapshot('backup',f.data,archive);
  snapshot('restore',archive,restored);
  const copy=f.start(restored);
  assert.equal(copy.session(localHash),undefined);
  assert.equal(copy.session(portalHash,mode),undefined);
  assert.equal(copy.portalId('alpha',subject),id);
  assert.equal(copy.consumeNonce('alpha',jti,expires,now+3),false);
  const raw=readFileSync(join(archive,'vesper.sqlite'));
  assert.ok(!raw.includes(subject) && !raw.includes(jti),'raw subject or proof identifier leaked');
});

function legacyThree(directory) {
  const db=new DatabaseSync(join(directory,'vesper.sqlite'));
  for (const name of ['001-realm.sql','002-exchange.sql','003-portal.sql']) {
    db.exec(readFileSync(new URL('../realm/migrations/'+name,import.meta.url),'utf8'));
  }
  db.prepare(`INSERT INTO players(username,password_hash,salt,palette,created_at,updated_at,
    zone,world_x,world_y,gold,quest,gear,golem,drake) VALUES(?,?,?,4,1,2,'mine',-5,-11,71,3,1,2,1)`)
    .run('Iris',randomBytes(64),randomBytes(24));
  return db;
}

test('schema 3 backup migrates without inventing relics or losing portal links, balances or old coordinates',t=>{
  const f=fixture(t);
  const db=legacyThree(f.temp);
  const issuer='test-gateway',subject=randomUUID();
  const subjectHash=createHash('sha256').update(issuer).update('\0').update(subject).digest('hex');
  const sessionHash=randomBytes(32).toString('hex');
  db.prepare('INSERT INTO portal_identities VALUES(?,?,1,?)').run(issuer,subjectHash,Date.now());
  db.prepare('INSERT INTO sessions VALUES(?,1,?,?)').run(sessionHash,Date.now()+60000,'portal:'+issuer);
  db.exec("INSERT INTO listings(seller_id,item,qty,price,created_at) VALUES(1,'fish',2,11,1)");
  db.close();
  const snap=join(f.temp,'v3-snapshot');
  snapshot('backup',f.temp,snap);
  snapshot('restore',snap,f.data);
  const store=f.start();
  const p=store.player(1);
  assert.equal(store.session(sessionHash,'portal:'+issuer),undefined);
  assert.equal(store.portalId(issuer,subject),1);
  assert.equal(store.account('Iris'),undefined);
  assert.deepEqual([p.zone,p.x,p.y,p.gold,p.quest,p.palette,p.gear,p.golem,p.drake],['mine',-5,-11,71,3,4,1,2,1]);
  assert.deepEqual([p.hero,p.hair,p.skin,p.keys,p.prime,p.power,p.powerAt,p.nodes,p.drops,p.tasks],
    [0,0,0,0,0,'flare',0,{},[],{}]);
  assert.deepEqual(store.market().map(m=>[m.owner,m.item,m.qty,m.price]),[[1,'fish',2,11]]);
  // A returning traveler leaves the old mine in the active position only.
  store.save({...p,x:0,y:14,zone:'field'});
  const check=new DatabaseSync(join(f.data,'vesper.sqlite'),{readOnly:true});
  try {
    const row=check.prepare('SELECT zone,world_x,world_y,active_zone,active_x,active_y FROM players').get();
    assert.deepEqual(Object.values(row),['mine',-5,-11,'field',0,14]);
    assert.equal(check.prepare('PRAGMA user_version').get().user_version,5);
  } finally { check.close(); }
});

function legacyFour(directory) {
  const db=legacyThree(directory);
  db.exec(readFileSync(new URL('../realm/migrations/004-lumina.sql',import.meta.url),'utf8'));
  db.exec(`UPDATE players SET active_zone='astral',active_x=3,active_y=-17,hp=68,
    hero=2,hair=4,skin=1,key_count=3,power='dash',power_at=1888888888123,
    pending_drops='[{"id":"ray1","zone":"astral","x":0,"y":-7,"amount":6,"tier":0,"at":88}]',
    node_timers='{"vein_astral_0":1888888888888}',mission_state='{"scout":2}';
    INSERT INTO listings(seller_id,item,qty,price,created_at) VALUES(1,'ore',1,5,7);`);
  return db;
}

test('schema 4 restore defaults returning players to Arcanist and keeps partial health, keys and escrow',t=>{
  const f=fixture(t);
  legacyFour(f.temp).close();
  const archive=join(f.temp,'v4-snapshot');
  snapshot('backup',f.temp,archive);
  assert.equal(JSON.parse(readFileSync(join(archive,'snapshot.json'),'utf8')).schema,4);
  snapshot('restore',archive,f.data);
  const s=f.start(),p=s.player(1);
  assert.deepEqual([p.job,p.skillAAt,p.skillBAt,p.ultimateAt,p.charge,p.hurtAt],[0,0,0,0,0,0]);
  assert.deepEqual([p.name,p.hero,p.hair,p.skin,p.palette,p.hp,p.gold,p.zone,p.x,p.y,p.keys,p.power,p.powerAt],
    ['Iris',2,4,1,4,68,71,'astral',3,-17,3,'dash',1888888888123]);
  assert.deepEqual(p.drops,[{id:'ray1',zone:'astral',x:0,y:-7,amount:6,tier:0,at:88}]);
  assert.deepEqual([p.nodes,p.tasks],[{vein_astral_0:1888888888888},{scout:2}]);
  assert.deepEqual(s.market().map(l=>[l.owner,l.item,l.qty,l.price]),[[1,'ore',1,5]]);
  s.save({...p,job:1,hero:0,skillAAt:f.now+5100,skillBAt:f.now+3600,ultimateAt:f.now+8600,charge:68});
  const after=f.start().player(1);
  assert.deepEqual([after.job,after.hero,after.skillAAt,after.skillBAt,after.ultimateAt,after.charge],
    [1,0,f.now+5100,f.now+3600,f.now+8600,68]);
  const old=new DatabaseSync(join(f.temp,'vesper.sqlite'),{readOnly:true});
  try {
    assert.equal(old.prepare('PRAGMA user_version').get().user_version,4);
    assert.equal(old.prepare('SELECT hero FROM players').get().hero,2);
  } finally { old.close(); }
});

test('schema 5 collision leaves a recoverable schema 4 world and no partial class fields',t=>{
  const f=fixture(t);
  const legacy=legacyFour(f.temp);
  legacy.exec('ALTER TABLE players ADD COLUMN charge TEXT');
  legacy.close();
  assert.throws(()=>openStore(f.temp),/duplicate column/i);
  const db=new DatabaseSync(join(f.temp,'vesper.sqlite'),{readOnly:true});
  try {
    assert.equal(db.prepare('PRAGMA user_version').get().user_version,4);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM pragma_table_info('players') WHERE name IN ('job','skill_a_at','skill_b_at','ultimate_at','hurt_at')").get().n,0);
    assert.equal(db.prepare('SELECT hero FROM players').get().hero,2);
  } finally { db.close(); }
});

test('schema 5 keeps class, charge, custom looks, loot and cooldowns on restart and restore',t=>{
  const f=fixture(t),store=f.start();
  const look={hero:3,hair:4,skin:2,job:1};
  const local=store.create('Lark',randomBytes(64),randomBytes(24),2,f.now,look);
  const subject=randomUUID();
  const linked=store.linkPortal('test',subject,'Luna',randomBytes(64),randomBytes(24),3,f.now,look);
  const again=store.linkPortal('test',subject,'Other',randomBytes(64),randomBytes(24),0,f.now,{hero:0,hair:2,skin:0});
  assert.equal(linked,again);
  const p=store.player(local);
  assert.equal(p.hp,CLASSES[look.job].hp);
  Object.assign(p,{
    zone:'caldera',x:0,y:-33,keys:2,prime:0,power:'dash',powerAt:f.now+2000,
    charge:91,skillAAt:f.now+7200,skillBAt:f.now+4000,ultimateAt:f.now+9999,hurtAt:f.now-60,
    drops:[{id:'drake-key',zone:'caldera',x:0,y:-34,amount:0,tier:3,at:f.now}],
    nodes:{seam:f.now+8100},tasks:{archivist:2}
  });
  store.save(p);
  const reopening=f.start();
  assert.deepEqual(reopening.player(local),p);
  const archive=join(f.temp,'v5-snapshot'), recovered=join(f.temp,'v5-recovery');
  snapshot('backup',f.data,archive);
  assert.equal(JSON.parse(readFileSync(join(archive,'snapshot.json'),'utf8')).schema,5);
  snapshot('restore',archive,recovered);
  const copy=f.start(recovered);
  for (const id of [local,linked]) {
    const v=copy.player(id);
    assert.deepEqual([v.hero,v.hair,v.skin,v.palette,v.job,v.hp],[3,4,2,id===local?2:3,1,CLASSES[1].hp]);
  }
  assert.deepEqual(copy.player(local),p);
  copy.save({...p,zone:'heart',keys:4,prime:1,power:'shield',drops:[]});
  const done=f.start(recovered).player(local);
  assert.deepEqual([done.zone,done.keys,done.prime,done.power,done.drops],['heart',4,1,'shield',[]]);
});

test('invalid Lumina bounds, progression and serialized containers are refused atomically',t=>{
  const f=fixture(t), s=f.start(), p=f.create('Aria');
  for (const [zone,{bounds:[x0,y0,x1,y1]}] of Object.entries(ZONES)) {
    // Fail the suite if a config edit and the durable position bounds drift.
    for (const [x,y] of [[x0,y0],[x1,y1]]) {
      s.save({...p,zone,x,y});
      assert.equal(s.player(p.id).zone,zone);
    }
    const old=s.player(p.id);
    for (const [x,y] of [[x0-1,y0],[x1+1,y1],[x0,y0-1],[x1,y1+1]]) {
      assert.throws(()=>s.save({...p,zone,x,y,gold:2000}));
      assert.deepEqual(s.player(p.id),old);
    }
  }
  s.save(p);
  const before=s.player(p.id);
  for (const change of [
    {zone:'unlisted'}, {keys:5}, {keys:3,prime:1}, {keys:-1}, {power:'foreign'},
    {powerAt:-5}, {drops:{}}, {tasks:[]}, {nodes:null}, {job:-1}, {job:4}, {hero:4},
    {charge:-1}, {charge:1.8}, {charge:101}, {ultimateAt:-4}, {skillAAt:-4},
    {skillBAt:2**53}, {skillBAt:-1}, {hurtAt:-1}
  ]) {
    assert.throws(()=>s.save({...p,gold:2000,...change}));
    assert.deepEqual(s.player(p.id),before);
  }
  for (const invalid of [{hero:4},{hair:5},{skin:-1},{job:4},{job:'1'},{job:-1},{job:1.1}]) {
    assert.throws(()=>s.create('Invalid',randomBytes(64),randomBytes(24),0,f.now,invalid));
    assert.equal(s.account('Invalid'),undefined);
  }
});

test('schema 4 migration collision rolls back all additions and leaves the old world recoverable',t=>{
  const f=fixture(t);
  const legacy=legacyThree(f.temp);
  legacy.exec('ALTER TABLE players ADD COLUMN hair TEXT');
  legacy.close();
  assert.throws(()=>openStore(f.temp),/duplicate column/);
  const inspect=new DatabaseSync(join(f.temp,'vesper.sqlite'),{readOnly:true});
  try {
    assert.equal(inspect.prepare('PRAGMA user_version').get().user_version,3);
    assert.equal(inspect.prepare('PRAGMA table_info(players)').all().some(c=>c.name==='active_zone'),false);
    assert.deepEqual(Object.values(inspect.prepare('SELECT zone,world_x,world_y,gold FROM players').get()),['mine',-5,-11,71]);
  } finally { inspect.close(); }
});

test('static assets use negotiated gzip and ETags while session responses stay uncached',async t=>{
  const f=fixture(t);
  const host='127.0.0.1', probe=createServer().listen(0,host);
  await once(probe,'listening');
  const port=String(probe.address().port), origin='http://'+host+':'+port;
  probe.close();
  await once(probe,'close');
  const child=spawn(process.execPath,['realm/server.mjs'],{
    cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','ignore'],
    env:{PORT:port,HOST:host,PUBLIC_ORIGIN:origin,DATA_DIR:f.data,SystemRoot:process.env.SystemRoot,NODE_ENV:'test'}
  });
  function load(route,encoding,etag,method='GET') {
    const headers={'Accept-Encoding':encoding,Connection:'close'};
    if (etag) headers['If-None-Match']=etag;
    return new Promise((resolve,reject)=>{
      const req=httpRequest(origin+'/arcade/lumina/'+route,
        {method,headers,signal:AbortSignal.timeout(4000)},res=>{
          const chunks=[];
          res.on('data',chunk=>chunks.push(chunk));
          res.on('error',reject);
          res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));
        });
      req.on('error',reject);
      req.end();
    });
  }
  try {
    const [data]=await once(child.stdout,'data',{signal:AbortSignal.timeout(5000)});
    assert.equal(JSON.parse(data).event,'realm_ready');
    const file='geometry.js', bytes=readFileSync(new URL('../vale/'+file,import.meta.url));
    const [regular,full,other]=await Promise.all([
      load(file,'gzip;q=0, *;q=1'),load(file,'deflate, gzip'),load(file,'GZIP;q=0.7')
    ]);
    assert.equal(regular.status,200);
    assert.equal(regular.headers['content-encoding'],undefined);
    assert.deepEqual(regular.body,bytes);
    assert.ok(regular.headers.etag);
    assert.notEqual(regular.headers.etag,full.headers.etag);
    assert.equal(full.status,200);
    assert.equal(full.headers['content-encoding'],'gzip');
    assert.equal(full.headers['cache-control'],'no-cache');
    assert.equal(full.headers.vary,'Accept-Encoding');
    assert.match(full.headers['content-security-policy'],/script-src 'self'/);
    assert.ok(full.body.length<bytes.length);
    assert.deepEqual(gunzipSync(full.body),bytes);
    assert.deepEqual(other.body,full.body);
    const revalidate=await load(file,'gzip','W/'+full.headers.etag);
    assert.equal(revalidate.status,304);
    assert.equal(revalidate.headers.etag,full.headers.etag);
    assert.equal(revalidate.body.length,0);
    const switched=await load(file,'identity',full.headers.etag);
    assert.equal(switched.status,200);
    assert.deepEqual(switched.body,bytes);
    const head=await load(file,'gzip',undefined,'HEAD');
    assert.equal(head.body.length,0);
    assert.equal(Number(head.headers['content-length']),full.body.length);
    assert.equal(head.headers.etag,full.headers.etag);
    for (const [route,expected] of [['api/me',200],['health',200],['absent.js',404]]) {
      const result=await load(route,'gzip','*');
      assert.equal(result.status,expected);
      assert.equal(result.headers['cache-control'],'no-store');
      assert.equal(result.headers.etag,undefined);
      assert.equal(result.headers['content-encoding'],undefined);
    }
  } finally {
    if (child.exitCode===null && child.signalCode===null) {
      const closed=once(child,'exit');
      child.kill('SIGTERM');
      await closed;
    }
  }
});
