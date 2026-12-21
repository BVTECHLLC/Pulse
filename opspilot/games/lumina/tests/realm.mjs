// Exercise the real HTTP and WebSocket paths with independent local clients.
// No external service or existing data directory is used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, stat, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { DatabaseSync } from 'node:sqlite';
import { CLASSES } from '../vale/classes.js';

const cwd = new URL('../', import.meta.url);
const route = '/arcade/lumina/';
const host = '127.0.0.1';
const identity = username => ({
  username, password: randomBytes(18).toString('hex'), age18: true, palette: 2
});

async function until(check, label, timeout = 4000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await check()) return;
    await delay(20);
  }
  assert.fail('Timed out waiting for ' + label);
}

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'lumina-test-'));
  const data = join(dir, 'data');
  const probe = createServer().listen(0, host);
  await once(probe, 'listening');
  const port = String(probe.address().port);
  const origin = 'http://' + host + ':' + port;
  probe.close();
  await once(probe, 'close');
  let child;
  const peers = [];
  async function stop(signal = 'SIGTERM') {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill(signal);
    await exited;
  }
  t.after(async () => {
    for (const peer of peers) peer.socket.close();
    await stop();
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  });
  async function start(location = data) {
    child = spawn(process.execPath, ['realm/server.mjs'], {
      cwd, stdio: 'ignore',
      env: {
        HOST: host, PORT: port, PUBLIC_ORIGIN: origin, DATA_DIR: location,
        NODE_ENV: 'test', SystemRoot: process.env.SystemRoot
      }
    });
    await until(async () => {
      assert.equal(child.exitCode, null, 'realm exited during startup');
      try {
        const response = await fetch(origin + route + 'health', {
          headers: { Connection: 'close' }, signal: AbortSignal.timeout(500)
        });
        return response.ok && (await response.json()).ok;
      } catch { return false; }
    }, 'local service');
  }
  async function request(path, body, cookie = '', from = origin) {
    const response = await fetch(origin + route + 'api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json', Origin: from, Cookie: cookie,
        Connection: 'close'
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(5000)
    });
    return { status: response.status, payload: await response.json(),
      session: response.headers.get('set-cookie') || '' };
  }
  async function auth(user, path = 'register') {
    const response = await request(path, user);
    assert.ok([200, 201].includes(response.status), path + ' status ' + response.status);
    for (const part of ['vw_session=', 'httponly', 'samesite=', 'path=' + route]) {
      assert.ok(response.session.toLowerCase().includes(part), 'cookie missing ' + part);
    }
    return response.session.split(';')[0];
  }
  const me = async session => (await request('me', null, session)).payload.player;
  async function connect(cookie) {
    const socket = new WebSocket(origin.replace('http:', 'ws:') + route + 'ws', {
      headers: { Origin: origin, Cookie: cookie }
    });
    const send = msg => socket.send(JSON.stringify(msg));
    const peer = {
      socket, send, snapshots: 0,
      action: action => send({ type: 'action', action }),
      move: (dx, dy) => send({ type: 'input', dx, dy })
    };
    peers.push(peer);
    socket.onclose = event => { peer.code = event.code; };
    socket.onmessage = event => {
      const msg = JSON.parse(event.data);
      if (msg.type === 'welcome') peer.welcome = msg.player;
      if (msg.type === 'snapshot') {
        peer.snap = msg;
        peer.self = msg.self;
        peer.snapshots++;
      }
    };
    await until(() => peer.welcome && peer.self, 'welcome and private snapshot');
    return peer;
  }
  await start();
  return { dir, data, start, stop, request, auth, me, connect, origin };
}

// Follow a clear route by sending direction only. Never write a character's
// position or inject items into the DB as part of the progression tests.
async function walk(peer, x, y) {
  const arrived = () => Math.hypot(x - peer.self.x, y - peer.self.y) < 0.7;
  const deadline = Date.now() + 8000;
  while (!arrived()) {
    assert.ok(Date.now() < deadline, 'could not reach ' + [x, y]);
    const dx = x - peer.self.x, dy = y - peer.self.y, d = Math.hypot(dx, dy);
    peer.move(dx / d, dy / d);
    await delay(90);
  }
  peer.move(0, 0);
  await delay(160);
  assert.ok(Math.hypot(x - peer.self.x, y - peer.self.y) < 1.25);
}

function rewards(p) {
  const { level, xp, quest, gold, inventory, fishing, mining, mineAt, fishAt } = p;
  return { level, xp, quest, gold, inventory, fishing, mining, mineAt, fishAt };
}

test('registration validates class and login previews only the saved character', { timeout: 15000 }, async t => {
  const f = await fixture(t);
  const user = { ...identity('SpringVale'), hero:3, hair:4, skin:3, job:1 };
  for (const invalid of [{job:'1'},{job:-1},{job:4},{job:1.3},{job:null},{charge:100},{skillAAt:5},{hp:500}]) {
    const denied = await f.request('register',{...user,...invalid});
    assert.equal(denied.status,400);
    assert.equal(denied.session,'');
    assert.equal(denied.payload.player,undefined);
  }
  const register = await f.request('register',user);
  assert.equal(register.status,200);
  const profile = register.payload.player;
  assert.deepEqual(Object.keys(profile).sort(),
    ['id','name','hero','hair','skin','palette','job','level','zone','region','hp','maxHp','keys','prime','coast'].sort());
  assert.deepEqual([profile.name,profile.job,profile.hp,profile.maxHp,profile.hero,profile.level,profile.zone],
    [user.username,1,CLASSES[1].hp,CLASSES[1].hp,3,1,'field']);
  assert.ok(profile.region);
  const login = await f.request('login',{...user,job:0,hero:0,hp:999,charge:100});
  assert.equal(login.status,200);
  assert.deepEqual(login.payload.player,profile);
  const cookie = login.session.split(';')[0];
  const full = await f.me(cookie);
  assert.deepEqual([full.job,full.charge,full.skillAAt,full.skillBAt,full.ultimateAt],[1,0,0,0,0]);
  const joined = await f.connect(cookie);
  for (const view of [joined.self,joined.welcome,joined.snap.players[0]]) {
    assert.equal(view.job,1);
    assert.equal(view.hp,CLASSES[1].hp);
  }
  joined.send({type:'action',action:'class',job:3,hero:0});
  await until(()=>joined.self.job===3 && joined.self.hero===0,'class and hero changed in town');
  await f.stop();
  await f.start();
  const again = await f.request('login',user);
  assert.equal(again.status,200);
  assert.deepEqual(again.payload.player,{...profile,coast:'nine',job:3,hero:0,hp:CLASSES[3].hp,maxHp:CLASSES[3].hp});
});

test('account policy, login, authoritative input, socket replacement and logout', { timeout: 20000 }, async t => {
  const f = await fixture(t);
  const appearance = { hero: 3, hair: 4, skin: 2, palette: 1, job: 2 };
  const user = { ...identity('CairnFox'), ...appearance };
  function checkLook(row) {
    for (const [name, value] of Object.entries(appearance)) assert.equal(row[name], value, name);
  }
  assert.equal((await f.request('register', user, '', 'https://other.invalid')).status, 403);
  assert.equal((await f.request('register', { ...user, age18: false })).status, 400);
  assert.equal((await f.request('register', { ...user, age18: undefined, age13:true })).status, 400);
  assert.equal((await f.request('login', { ...user, age18: undefined })).status, 400);
  for (const invalid of [{hero:4},{skin:-1},{hair:'2'},{hair:1.2},{keys:4},{gold:99999}]) {
    assert.equal((await f.request('register',{...user,...invalid})).status,400);
  }
  const cookie = await f.auth(user);
  assert.equal((await f.request('login', identity(user.username))).status, 401);
  const a = await f.connect(cookie);
  checkLook(a.self);
  checkLook(a.snap.players.find(player=>player.id===a.self.id));
  const initial = rewards(a.self);
  a.send({ type: 'input', dx: 0, dy: 0, x: 10, y: 2, gold: 999, quest: 3 });
  a.send({ type: 'action', action: 'interact', x: 10, y: 2, inventory: { ore: 99 } });
  a.send({ type: 'action', action: 'attack', damage: 9999 });
  a.send({ type: 'action', action: 'equip', hero: 1, skin: 3, keys: 4, prime: 1 });
  a.send({ type: 'pickup', keys: 4, drops: [{ amount: 999, tier: 4 }] });
  await until(() => a.snapshots >= 5, 'server validation');
  assert.deepEqual(rewards(a.self), initial);
  assert.equal(a.self.y, 14);
  checkLook(a.self);
  assert.equal(a.self.keys, 0);
  assert.equal(a.self.prime, 0);
  assert.equal(a.snap.enemy.hp, a.snap.enemy.maxHp);
  a.move(0, -1);
  await until(() => a.self.y < 14, 'movement');
  await delay(700);
  const stopped = a.self.y;
  assert.ok(stopped >= 12, 'stale input stopped promptly');
  await delay(250);
  assert.equal(a.self.y, stopped);
  const b = await f.connect(cookie);
  await until(() => a.code === 4001, 'superseded socket termination');
  assert.equal(b.self.y, stopped);
  assert.equal((await f.request('logout', {}, cookie)).status, 200);
  await until(() => b.code === 4003, 'logout socket termination');
  assert.equal(await f.me(cookie), null);
  const fresh = await f.auth(user, 'login');
  assert.equal((await f.me(fresh)).id, b.self.id);
  checkLook(await f.me(fresh));
  assert.equal(await f.me(cookie), null);
});

test('co-op, committed loot across a crash, one quest payout and persistent bell', { timeout: 40000 }, async t => {
  const f = await fixture(t);
  const cookies = [await f.auth(identity('ReedFair')), await f.auth(identity('LarkAmber'))];
  const party = () => Promise.all(cookies.map(cookie => f.connect(cookie)));
  let friends = await party();
  await until(() => friends.every(p => p.snap.players.length === 2), 'mutual visibility');
  for (const p of friends) {
    assert.ok(p.snap.players.some(other => other.id !== p.self.id));
    for (const actor of p.snap.players) {
      for (const privateKey of ['inventory','gold','drops','nodes','tasks','charge','skillAAt','skillBAt','ultimateAt']) {
        assert.ok(!(privateKey in actor), 'private field in public view '+privateKey);
      }
    }
  }
  assert.notEqual(friends[0].self.x, friends[1].self.x, 'separate starting positions');
  await Promise.all(friends.map(p => walk(p, 0, 9)));
  for (const p of friends) p.action('interact');
  await until(() => friends.every(p => p.self.quest === 1), 'quest accepted');
  await Promise.all(friends.map(p => walk(p, 0, -4.5)));
  for (let i = 0; i < 8 && friends[0].snap.enemy.alive; i++) {
    for (const p of friends) p.action('attack');
    await delay(565);
  }
  await until(() => friends.every(p => !p.snap.enemy.alive && p.self.quest === 2), 'shared kill');
  const loot = friends.map(p => rewards(p.self));
  assert.ok(loot.every(p => p.inventory.scale === 1 && p.gold > 0));

  // Simulate loss of the test child only. No graceful disconnect or final save.
  await f.stop('SIGKILL');
  await f.start();
  friends = await party();
  assert.deepEqual(friends.map(p => rewards(p.self)), loot);
  for (const p of friends) p.action('attack');
  await delay(350);
  assert.deepEqual(friends.map(p => rewards(p.self)), loot);
  await Promise.all(friends.map(p => walk(p, 0, 9)));
  for (const p of friends) p.action('interact');
  await until(() => friends.every(p => p.self.quest === 3 && p.snap.bell), 'bell lit');
  const payouts = friends.map(p => rewards(p.self));
  assert.ok(payouts.every((p, i) => !p.inventory.scale && p.gold > loot[i].gold));
  for (const p of friends) p.action('interact');
  await delay(400);
  assert.deepEqual(friends.map(p => rewards(p.self)), payouts);
  await f.stop();
  await f.start();
  friends = await party();
  assert.ok(friends.every(p => p.snap.bell));
  assert.deepEqual(friends.map(p => rewards(p.self)), payouts);
  const db = new DatabaseSync(join(f.data, 'vesper.sqlite'), { readOnly: true });
  try {
    const counts = db.prepare('SELECT kind, count(*) n FROM rewards GROUP BY kind').all();
    assert.deepEqual(Object.fromEntries(counts.map(c => [c.kind, c.n])), { bell: 2, stag: 2 });
  } finally { db.close(); }
});

function utility(action, from, to, expectedCode = 0) {
  const result = spawnSync(process.execPath, ['ops/backup.mjs', action, from, to], {
    cwd, encoding: 'utf8', timeout: 10000
  });
  assert.equal(result.status, expectedCode, action + ': ' + result.stderr);
}

test('gathering cooldowns, live backup, restore and damaged snapshot refusal', { timeout: 35000 }, async t => {
  const f = await fixture(t);
  const user = identity('GoldWren');
  const cookie = await f.auth(user);
  const a = await f.connect(cookie);
  await walk(a, 0, 2);
  await walk(a, 10, 2);
  a.action('interact');
  await until(() => a.self.mining > 0 && a.self.inventory.ore > 0, 'mining');
  a.socket.close();
  await until(() => a.code, 'clean disconnect');
  const b = await f.connect(cookie);
  const first = rewards(b.self);
  b.action('interact');
  await delay(400);
  assert.deepEqual(rewards(b.self), first);
  await walk(b, -10, 2);
  b.action('interact');
  await until(() => b.self.fishing > 0 && b.self.inventory.fish > 0, 'fishing');
  const expected = rewards(b.self);
  const backup = join(f.dir, 'snapshot'), restored = join(f.dir, 'restored');
  utility('backup', f.data, backup);
  utility('backup', f.data, backup, 1);
  if (process.platform !== 'win32') {
    assert.equal((await stat(backup)).mode & 0o077, 0);
    assert.equal((await stat(join(backup, 'vesper.sqlite'))).mode & 0o077, 0);
  }
  utility('restore', backup, f.data, 1);
  utility('restore', backup, restored);
  assert.deepEqual(rewards(await f.me(cookie)), expected, 'live session unaffected');
  await f.stop();
  await f.start(restored);
  assert.equal(await f.me(cookie), null, 'snapshot session invalidated');
  const loggedIn = await f.auth(user, 'login');
  assert.deepEqual(rewards(await f.me(loggedIn)), expected);
  const manifest = join(backup, 'snapshot.json');
  const content = JSON.parse(await readFile(manifest, 'utf8'));
  await writeFile(manifest, JSON.stringify({ ...content, sha256: '0'.repeat(64) }));
  utility('restore', backup, join(f.dir, 'invalid'), 1);
});

test('two skippers share emotes, trade once and relog at sea',async t=>{
 const f=await fixture(t)
 const cookies=await Promise.all(['JuniperSea','HazelBay'].map(n=>f.auth(identity(n))))
 const [a,b]=await Promise.all(cookies.map(c=>f.connect(c)))
 for(const p of [a,b])p.send({type:'farm',action:'home'})
 await until(()=>[a,b].every(p=>p.self.zone==='harbor'&&p.snap.players.length===2),'same harbor')
 const act=(p,op,key,extra={})=>p.send({type:'tides',op,key,...extra})
 act(a,'say','Ahoy!')
 await until(()=>b.snap.players.some(q=>q.voice==='Ahoy!'),'greeting')
 await delay(230)
 act(a,'offer','Star seed',{want:'Sun seed',to:b.self.id})
 await until(()=>b.snap.offers?.length,'offer')
 const offer=b.snap.offers[0]
 act(b,'accept',offer.id)
 await until(()=>a.self.tasks.tides.bag['Sun seed']===2,'swap')
 await delay(230)
 act(b,'accept',offer.id)
 act(a,'ride')
 await until(()=>b.snap.players.some(q=>q.ride),'mounted')
 assert.equal(b.self.tasks.tides.bag['Star seed'],3)
 await walk(a,-5,16);await walk(a,0,16);await walk(a,0,25)
 act(a,'boat')
 await until(()=>b.snap.players.some(q=>q.skiff),'skiff')
 await delay(250)
 act(a,'fish')
 await until(()=>a.self.bite&&a.snap.serverTime>=a.self.bite,'bite',6000)
 act(a,'fish')
 await until(()=>a.self.tasks.tides.bag.Bellfin===1,'catch')
 a.socket.close()
 await delay(250)
 const c=await f.connect(cookies[0])
 assert.ok(c.self.skiff)
 assert.equal(c.self.tasks.tides.bag.Bellfin,1)
})

test('16 independent sockets share one moving scene and the 17th waits for a slot',{timeout:40000},async t=>{
 const f=await fixture(t),cookies=[]
 for(let i=0;i<17;i++){
   // Two registration batches in a disposable test database.
   if(i===9){await f.stop();await f.start()}
   cookies.push(await f.auth(identity('Brook'+i)))
 }
 const all=await Promise.all(cookies.slice(0,16).map(c=>f.connect(c)))
 await until(()=>all.every(p=>p.snap.players.length===16),'full group')
 const extra=new WebSocket(f.origin.replace('http:','ws:')+route+'ws',{headers:{Origin:f.origin,Cookie:cookies[16]}})
 await new Promise((resolve,reject)=>{extra.onerror=resolve;extra.onopen=()=>reject(Error('over capacity'))})
 const baseline=all.map(p=>p.snapshots)
 for(let i=0;i<15;i++){
   all.forEach((p,j)=>p.move(j%2?1:-1,0))
   await delay(95)
 }
 assert.ok(all.every((p,i)=>p.snapshots>=baseline[i]+5&&p.snap.players.length===16))
 all[0].socket.close()
 await until(()=>all[1].snap.players.length===15,'slot freed')
 const replacement=await f.connect(cookies[16])
 assert.equal(replacement.snap.players.length,16)
})

test('shared timber, private crops, forged gear and collection progress',async()=>{
 const {tideRealm}=await import('../realm/crew.mjs')
 const {bonus,sites,shores,recipes}=await import('../vale/tides.js')
 const {walkable}=await import('../vale/atlas.js')
 for(const z of shores)for(const q of sites(z))if(q.type!=='Shoal')assert.ok(walkable(q.x,q.y,z))
 const realm=tideRealm(new Map(),{},()=>{},()=>{},()=>{})
 const p={tasks:{},zone:'harbor',x:5,y:5},q={...p,tasks:{}}
 let now=100000
 const act=(who,op,key)=>realm.act(who,{op,key},now+=250)
 act(p,'take','harbor0');act(q,'take','harbor0')
 const a=p.tasks.tides
 assert.equal(a.bag.Cedar,1)
 assert.equal(q.tasks.tides.bag.Cedar,undefined)
 act(p,'grow','Star seed');act(p,'grow')
 assert.equal(a.bag.Starbloom,undefined)
 now+=46000
 act(p,'grow')
 assert.equal(a.bag.Starbloom,2)
 act(q,'take','harbor0')
 assert.equal(q.tasks.tides.bag.Cedar,1)
 act(p,'forge','Eclipse glaive')
 assert.equal(bonus(a,true),0)
 for(const [key,[cost]] of Object.entries(recipes)){
   Object.assign(a.bag,cost)
   act(p,'forge',key)
   assert.equal(a[key],true)
   for(const k of Object.keys(cost))assert.equal(a.bag[k],0)
 }
 assert.equal(bonus(a,true),19)
})

test('district clients share a layout once, see new builds and resync on reconnect',{timeout:20000},async t=>{
 const f=await fixture(t)
 const cookies=await Promise.all(['NightBloom','LakeBloom'].map(n=>f.auth(identity(n))))
 const [a,b]=await Promise.all(cookies.map(c=>f.connect(c)))
 for(const p of [a,b])p.send({type:'farm',action:'home'})
 await until(()=>[a,b].every(p=>p.self.zone==='harbor'),'home')
 await delay(950)
 for(const p of [a,b])p.send({type:'district',op:'travel',key:'willow'})
 await until(()=>a.self.zone==='willow'&&b.self.zone==='willow','willow')
 await delay(350)
 assert.ok(b.snap.town.revision)
 assert.ok(!b.snap.town.items)
 await walk(a,7,16);await walk(a,7,7)
 let built
 b.socket.addEventListener('message',e=>{
   const q=JSON.parse(e.data).town?.items?.find(o=>o.owner===a.self.id)
   if(q)built=q
 })
 a.send({type:'district',op:'build',key:'Vault'})
 await until(()=>built,'shared vault')
 assert.equal(built.kind,'Vault')
 assert.equal(built.stock,undefined)
 b.socket.close();await delay(260)
 const c=await f.connect(cookies[1])
 assert.equal(c.self.zone,'willow')
 assert.ok(c.snap.town.revision)
})
