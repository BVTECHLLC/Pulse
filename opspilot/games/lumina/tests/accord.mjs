// End-to-end handoff in a disposable realm. Local Node plays the gateway.
// No production data, external identities, real mailbox or signing key are used.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../realm/store.mjs';
import {createFarm} from '../vale/hearth.js';

const base='/arcade/lumina/', origin='https://lumina.test', host='127.0.0.1';
const issuer='accord-fixture',audience='accord-test';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const encoded=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const signal=()=>AbortSignal.timeout(6000);

function proof(route,sub) {
  const iat=Math.floor(Date.now()/1000);
  const claims={iss:issuer,aud:audience,sub,path:base+route,iat,exp:iat+25,
    method:route==='api/portal'?'POST':'GET',jti:randomBytes(18).toString('base64url')};
  if(sub.startsWith('mail:'))claims.scope='lumina-mail';
  const unsigned=encoded({alg:'EdDSA',typ:'vw-portal+jwt'})+'.'+encoded(claims);
  return unsigned+'.'+sign(null,Buffer.from(unsigned),privateKey).toString('base64url');
}

async function fixture(t) {
  const data=mkdtempSync(join(tmpdir(),'lumina-handoff-'));
  const probe=createServer().listen(0,host);
  await once(probe,'listening');
  const port=String(probe.address().port);
  const url='http://'+host+':'+port+base;
  probe.close();await once(probe,'close');
  let child;
  async function stop(){
    if(child?.pid&&child.exitCode===null&&child.signalCode===null){
      const done=once(child,'exit',{signal:signal()});
      child.kill('SIGTERM');await done;
    }
  }
  t.after(async()=>{await stop();rmSync(data,{recursive:true,force:true,maxRetries:3});});
  async function start(){
    child=spawn(process.execPath,['realm/server.mjs'],{
      cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','ignore'],
      env:{HOST:host,PORT:port,DATA_DIR:data,BASE_PATH:base,SystemRoot:process.env.SystemRoot,LUMINA_SNAPSHOT:'1',
        AUTH_MODE:'portal',PUBLIC_ORIGIN:origin,PORTAL_ISSUER:issuer,PORTAL_AUDIENCE:audience,
        PORTAL_PUBLIC_KEY:publicKey.export({type:'spki',format:'pem'})}
    });
    let logs='';
    const timeout=signal();
    while(!logs.includes('realm_ready')){
      const [part]=await once(child.stdout,'data',{signal:timeout});
      logs+=part.toString();
      assert.ok(!logs.includes('accord_unavailable'),'The mounted campaign did not start');
    }
    const health=await fetch(url+'health',{signal:signal()});
    assert.equal(health.status,200);
  }
  const headers=(route,sub,cookie='')=>({Origin:origin,Cookie:cookie,
    ...(sub?{'X-Vesper-Assertion':proof(route,sub)}:{})});
  async function request(route,sub,cookie,body){
    const res=await fetch(url+route,{method:body?'POST':'GET',signal:signal(),
      headers:{...headers(route,sub,cookie),'Content-Type':'application/json'},
      body:body&&JSON.stringify(body)});
    assert.equal(res.status,200,route+' should be reachable');
    return {data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
  }
  function socket(route,sub,cookie) {
    return new WebSocket(url.replace('http:','ws:')+route,{headers:headers(route,sub,cookie)});
  }
  async function accord(sub,cookie,slot) {
    const ws=socket('accord/ws',sub,cookie);
    await once(ws,'open',{signal:signal()});
    ws.send(JSON.stringify({type:'join',slot,job:'Knight',name:'Ignored',inv:{crystal:1e6}}));
    return ws;
  }
  return {data,start,stop,request,url,socket,accord};
}
async function event(ws){
  const [frame]=await once(ws,'message',{signal:signal()});
  return JSON.parse(frame.data);
}
async function until(ws,predicate) {
  for(let i=0;i<25;i++) {
    const value=await event(ws);
    if(predicate(value))return value;
  }
  assert.fail('Timed out waiting for a matching simulation packet');
}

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
  const signed=await f.request('api/portal',subject,'',{});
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
  const again=await f.request('api/portal',subject,'',{});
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
  const ready=await f.request('api/portal',null,pending.cookie,{email:true,username:'Winterfern',age13:true,job:3});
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
