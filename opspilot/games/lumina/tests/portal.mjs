// The test process plays a private gateway. Only temporary keys, a loopback
// listener and a disposable SQLite directory are used. No external login.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {request as httpRequest} from 'node:http';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {portalVerifier} from '../realm/portal.mjs';

const base='/arcade/lumina/', origin='https://game.example.test';
const issuer='https://identity.example.test', audience='realm-test';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const config={AUTH_MODE:'portal',PUBLIC_ORIGIN:origin,PORTAL_ISSUER:issuer,PORTAL_AUDIENCE:audience,
  PORTAL_PUBLIC_KEY:publicKey.export({type:'spki',format:'pem'})};
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
function ticket(route,sub='person-37',change={},key=privateKey) {
  const now=Math.floor(Date.now()/1000);
  const header=encode({alg:'EdDSA',typ:'vw-portal+jwt'});
  const body=encode({iss:issuer,aud:audience,sub,iat:now,exp:now+25,jti:randomBytes(20).toString('base64url'),
    method:route==='api/portal'?'POST':'GET',path:base+route,...change});
  const data=header+'.'+body;
  return data+'.'+sign(null,Buffer.from(data),key).toString('base64url');
}

test('portal mode fails closed on missing HTTPS, wrong key or incomplete configuration',()=>{
  assert.equal(portalVerifier({}),null);
  for (const patch of [{AUTH_MODE:'unknown'},{PUBLIC_ORIGIN:'http://localhost'},{PORTAL_PUBLIC_KEY:''},
    {PORTAL_PUBLIC_KEY:generateKeyPairSync('ed448').publicKey.export({type:'spki',format:'pem'})},
    {AUTH_MODE:undefined},{PORTAL_ISSUER:''},{PORTAL_AUDIENCE:''}]) {
    assert.throws(()=>portalVerifier({...config,...patch}));
  }
});

async function fixture(t) {
  const data=mkdtempSync(join(tmpdir(),'vw-portal-'));
  const host='127.0.0.1', probe=createServer().listen(0,host);
  await once(probe,'listening');
  const port=String(probe.address().port), url='http://'+host+':'+port+base;
  probe.close();
  await once(probe,'close');
  let child;
  async function stop(){
    if (child?.pid && child.exitCode===null && child.signalCode===null) {
      const done=once(child,'exit');child.kill('SIGTERM');await done;
    }
  }
  t.after(async()=>{await stop();rmSync(data,{recursive:true,force:true,maxRetries:3});});
  async function start(local=false){
    await stop();
    child=spawn(process.execPath,['realm/server.mjs'],{
      cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','ignore'],
      env:{HOST:host,PORT:port,DATA_DIR:data,SystemRoot:process.env.SystemRoot,
        ...(local?{PUBLIC_ORIGIN:origin}:config)}
    });
    const [msg]=await once(child.stdout,'data',{signal:AbortSignal.timeout(5000)});
    assert.equal(JSON.parse(msg).event,'realm_ready');
  }
  const headers=(proof,cookie)=>({Origin:origin,Cookie:cookie,
    ...(proof?{'X-Vesper-Assertion':proof}:{'X-Forwarded-User':'person-37'})});
  async function request(route,body,proof='',cookie=''){
    const res=await fetch(url+route,{method:body?'POST':'GET',
      headers:{...headers(proof,cookie),'Content-Type':'application/json',Connection:'close'},
      body:body&&JSON.stringify(body),signal:AbortSignal.timeout(5000)});
    const set=res.headers.get('set-cookie')||'';
    return {status:res.status,data:await res.json(),cookie:set.split(';')[0],secure:set.includes('Secure')};
  }
  async function socket(proof,cookie){
    const ws=new WebSocket(url.replace('http:','ws:')+'ws',{headers:headers(proof,cookie)});
    const signal=AbortSignal.timeout(3000);
    const [msg]=await once(ws,'message',{signal});
    assert.equal(JSON.parse(msg.data).type,'welcome');
    return ws;
  }
  function rejectUpgrade(proof,cookie) {
    return new Promise((resolve,reject)=>{
      const req=httpRequest(url+'ws',{signal:AbortSignal.timeout(3000),headers:{
        ...headers(proof,cookie),Connection:'Upgrade',Upgrade:'websocket',
        'Sec-WebSocket-Key':randomBytes(16).toString('base64'),'Sec-WebSocket-Version':'13'
      }});
      req.once('error',reject);
      req.once('response',res=>{res.resume();resolve(res.statusCode);});
      req.once('upgrade',(_,ws)=>{ws.destroy();resolve(101);});
      req.end();
    });
  }
  return {start,stop,data,request,socket,rejectUpgrade};
}

test('gateway proof binds identity, time, nonce, audience, path and method',async t=>{
  const f=await fixture(t);
  await f.start();
  const route='api/portal', call=proof=>f.request(route,{},proof);
  const now=Math.floor(Date.now()/1000);
  assert.deepEqual((await f.request('api/me')).data,{player:null,portal:true});
  for (const proof of ['', 'invalid', ticket(route,'x',{},generateKeyPairSync('ed25519').privateKey),
    ...[{iss:'other'},{aud:'wrong'},{sub:''},{iat:now-50,exp:now-20},{iat:now+10,exp:now+20},
      {exp:now+600},{path:base+'ws'},{method:'GET'},{jti:'too-short'}].map(c=>ticket(route,'x',c))]) {
    assert.equal((await call(proof)).status,401);
  }
  const fresh=ticket(route);
  assert.deepEqual((await call(fresh)).data,{needsCharacter:true});
  assert.equal((await call(fresh)).status,401);
  await f.start();
  assert.equal((await call(fresh)).status,401,'single-use across restart');
  assert.equal((await f.request(route,{sub:'other'},ticket(route))).status,400);
  assert.equal((await f.request('api/register',{})).status,403);
  assert.equal((await f.request('api/login',{})).status,403);
});

test('separate accounts, signed profile, refreshed socket, replay refusal and logout',async t=>{
  const f=await fixture(t);
  const route='api/portal', profile='api/me';
  const local={username:'CloverLocal',age18:true,palette:1,password:randomBytes(24).toString('hex')};
  await f.start(true);
  const first=await f.request('api/register',local);
  assert.equal(first.status,200);
  await f.start();
  assert.equal((await f.request(profile,null,ticket(profile),first.cookie)).data.player,null);
  const look={hero:2,skin:3,hair:2,palette:3,job:3};
  const character={username:'ReedSong',...look,age18:true};
  for (const invalid of [{hero:4},{skin:-1},{hair:'2'},{hair:1.2},{keys:4},{gold:99999},
    {job:4},{job:'2'},{charge:100}]) {
    assert.equal((await f.request(route,{...character,...invalid},ticket(route))).status,400);
  }
  assert.equal((await f.request(route,{...character,username:local.username},ticket(route))).status,409);
  assert.equal((await f.request(route,{...character,age18:false},ticket(route))).status,400);
  const created=await f.request(route,character,ticket(route));
  assert.equal(created.status,200);
  assert.equal(created.data.player.name,character.username);
  for(const [field,value] of Object.entries(look))assert.equal(created.data.player[field],value);
  assert.deepEqual(Object.keys(created.data.player).sort(),
    ['id','name','hero','hair','skin','palette','job','level','zone','region','hp','maxHp','keys','prime','coast'].sort());
  assert.ok(created.secure && created.cookie.startsWith('vw_portal='));
  const read=proof=>f.request(profile,null,proof,created.cookie);
  assert.equal((await read('')).data.player,null);
  assert.equal((await read(ticket(profile,'person-53'))).data.player,null);
  const proof=ticket(profile);
  const me=(await read(proof)).data;
  assert.ok(me.portal && me.player.name===character.username);
  for(const [field,value] of Object.entries(look))assert.equal(me.player[field],value);
  assert.equal((await read(proof)).data.player,null);
  assert.equal(await f.rejectUpgrade('',created.cookie),401);
  assert.equal(await f.rejectUpgrade(ticket('ws','person-53'),created.cookie),401);
  const upgrade=ticket('ws');
  const ws=await f.socket(upgrade,created.cookie);
  assert.equal(await f.rejectUpgrade(upgrade,created.cookie),401);
  const closing=once(ws,'close',{signal:AbortSignal.timeout(3000)});
  const handover=[];
  ws.addEventListener('message',e=>handover.push(JSON.parse(e.data).type));
  const refreshed=await f.request(route,{hero:1,job:1,age18:true},ticket(route));
  assert.equal(refreshed.status,200);
  assert.deepEqual(refreshed.data.player,{...created.data.player,coast:'nine'});
  assert.equal((await closing)[0].code,4001);
  assert.equal(handover.at(-1),'replaced','the old browser stops even if a proxy normalizes the close code');
  assert.equal((await read(ticket(profile))).data.player,null);
  const back=await f.socket(ticket('ws'),refreshed.cookie);
  const swapped=once(back,'close',{signal:AbortSignal.timeout(3000)});
  const events=[];
  back.addEventListener('message',e=>events.push(JSON.parse(e.data).type));
  const active=await f.socket(ticket('ws'),refreshed.cookie);
  assert.equal((await swapped)[0].code,4001);
  assert.equal(events.at(-1),'replaced');
  const ended=once(active,'close',{signal:AbortSignal.timeout(3000)});
  assert.equal((await f.request('api/logout',{},'',refreshed.cookie)).status,200);
  assert.equal((await ended)[0].code,4003);
  assert.equal((await f.request(profile,null,ticket(profile),refreshed.cookie)).data.player,null);
  assert.equal((await f.request(route,{},ticket(route))).status,400);
  const again=await f.request(route,{age18:true},ticket(route));
  const resumed=(await f.request(profile,null,ticket(profile),again.cookie)).data.player;
  assert.equal(resumed.id,me.player.id);
  for(const [field,value] of Object.entries(look))assert.equal(resumed[field],value);
  await f.start(true);
  assert.equal((await f.request(profile,null,'',again.cookie.replace('vw_portal=','vw_session='))).data.player,null);
  assert.equal((await f.request('api/login',{...local,username:character.username})).status,401);
  assert.equal((await f.request('api/login',local)).status,200);
});

test('only a single-use gateway mail proof can start email signup',async t=>{
  const f=await fixture(t);
  await f.start();
  const route='api/portal', sub='mail:'+randomBytes(24).toString('base64url');
  const mail=()=>ticket(route,sub,{scope:'lumina-mail'});
  const character={email:true,username:'SnowLark',age18:true,hero:1};
  for (const bad of [ticket(route,sub),ticket(route,'u37',{scope:'lumina-mail'}),
      ticket(route,'mail:bad',{scope:'lumina-mail'}),ticket(route,sub,{scope:'wrong'})]) {
    assert.equal((await f.request(route,{},bad)).status,401);
  }
  assert.equal((await f.request(route,character,ticket(route))).status,401);
  assert.equal((await f.request(route,character,mail())).status,400);
  const proof=mail();
  const pending=await f.request(route,{},proof);
  assert.deepEqual(pending.data,{needsCharacter:true,email:true});
  assert.ok(pending.secure && pending.cookie.startsWith('vw_portal='));
  assert.equal((await f.request(route,{},proof)).status,401);
  const {cookie}=pending;
  assert.deepEqual((await f.request('api/me',null,ticket('api/me'),cookie)).data,
    {player:null,portal:true,needsCharacter:true,email:true});
  assert.equal((await f.request(route,{roster:'list'},'',cookie)).status,401);
  assert.equal(await f.rejectUpgrade('',cookie),401);
  const request=body=>f.request(route,body,ticket(route),cookie);
  assert.equal((await request({...character,age18:false})).status,400);
  assert.equal((await request({...character,sub})).status,400);
  await f.request('api/logout',{},'',cookie);
  assert.equal((await request(character)).status,401);
  const old=await f.request(route,{},mail());
  const fresh=await f.request(route,{},mail());
  assert.equal((await f.request(route,character,'',old.cookie)).status,401);
  await f.start();
  assert.equal((await f.request(route,character,ticket(route),fresh.cookie)).status,401);
  assert.deepEqual((await f.request(route,{},ticket(route))).data,{needsCharacter:true});
});

test('mail saves are isolated from Portal, survive restart and use a revocable game-only session',async t=>{
  const f=await fixture(t);
  await f.start();
  const route='api/portal', sub='mail:'+randomBytes(24).toString('base64url');
  const mail=()=>ticket(route,sub,{scope:'lumina-mail'});
  const profile={username:'SnowLark',age18:true,hero:1};
  const signed=await f.request(route,profile,ticket(route));
  const pending=await f.request(route,{},mail(),signed.cookie);
  const create=body=>f.request(route,{...body,email:true},ticket(route),pending.cookie);
  assert.equal((await create(profile)).status,409);
  const game=await create({...profile,username:'SnowFinch'});
  assert.ok(game.secure && game.cookie!==pending.cookie);
  const {player}=game.data;
  assert.equal(player.name,'SnowFinch');
  assert.notEqual(player.id,signed.data.player.id);
  assert.equal((await create(profile)).status,401);
  assert.equal((await f.request('api/me',null,'',game.cookie)).data.player.id,player.id);
  assert.equal((await f.request('api/me',null,ticket('api/me'),game.cookie)).data.player.id,player.id);
  assert.equal((await f.request('api/me',null,ticket('api/me'),signed.cookie)).data.player.id,signed.data.player.id);
  const roster=await f.request(route,{roster:'list'},'',game.cookie);
  assert.deepEqual(roster.data.characters.map(c=>c.id),[player.id]);
  assert.equal((await f.request(route,{roster:'select',id:signed.data.player.id},ticket(route),game.cookie)).status,404);
  const ws=await f.socket('',game.cookie);
  const ended=once(ws,'close',{signal:AbortSignal.timeout(3000)});
  assert.equal((await f.request('api/logout',{},'',game.cookie)).status,200);
  assert.equal((await ended)[0].code,4003);
  assert.equal(await f.rejectUpgrade('',game.cookie),401);
  assert.equal((await f.request('api/me',null,'',game.cookie)).data.player,null);
  await f.start();
  const proof=mail(), again=await f.request(route,{},proof);
  assert.equal(again.data.player.id,player.id);
  assert.equal((await f.request(route,{},proof)).status,401);
  assert.equal((await f.request('api/me',null,'',again.cookie)).data.player.id,player.id);
  const active=await f.socket(ticket('ws'),again.cookie);
  active.close();
});

test('only the retired game-only identity is removed, along with its sessions and slots',async t=>{
 const {openStore}=await import('../realm/store.mjs');
 const {DatabaseSync}=await import('node:sqlite');
 const {join}=await import('node:path');
 const f=await fixture(t), issuer='urn:lumina:game-only:v1';
 const db=openStore(f.data);
 const add=name=>db.create(name,randomBytes(64),randomBytes(24),1,Date.now());
 const unrelated=add('Other69'),owner=add('OldTraveler');
 const alt=db.addCharacter(owner,'OldCaptain',{palette:1});
 db.close();
 const sql=new DatabaseSync(join(f.data,'vesper.sqlite'));
 sql.prepare('INSERT INTO portal_identities VALUES(?,?,?,?)').run(issuer,'b8a8b8026beb46380fe2224b8ecbed2b563a9ae5c8cf68cca0e54b490fc23e2a',owner,Date.now());
 sql.prepare("INSERT INTO listings(seller_id,item,qty,price,created_at) VALUES(?,'ore',1,5,1)").run(alt);
 sql.prepare("INSERT INTO trade_log VALUES(?,'receipt','sale',1,'ore',1,5,5,1)").run(unrelated);
 sql.close();
 const before=openStore(f.data);
 before.issue('a'.repeat(64),owner,Date.now()+60000,'portal:'+issuer);
 before.chooseCharacter(owner,alt);
 before.issue('b'.repeat(64),unrelated,Date.now()+60000,'local');
 before.close();
 await f.start();
 assert.equal((await f.request('api/traveler',{age18:true})).status,403);
 assert.equal((await f.request('api/me',null)).data.traveler,undefined);
 await f.stop();
 const after=openStore(f.data);
 assert.equal(after.retireGameOnly(),0);
 assert.deepEqual(after.travelers().map(p=>p.id),[unrelated]);
 assert.equal(after.session('b'.repeat(64),'local').player_id,unrelated);
 assert.ok(!after.session('a'.repeat(64),'portal:'+issuer));
 assert.ok(after.create('NextHero',randomBytes(64),randomBytes(24),1,Date.now())>alt);
 after.close();
 const check=new DatabaseSync(join(f.data,'vesper.sqlite'),{readOnly:true});
 assert.equal(check.prepare('SELECT listing_id FROM trade_log WHERE player_id=?').get(unrelated).listing_id,null);
 assert.equal(check.prepare('PRAGMA foreign_key_check').get(),undefined);
 check.close();
})

test('an existing session must confirm 18+ before either coast and keeps the selected traveler',async t=>{
 const {createHash}=await import('node:crypto')
 const {openStore}=await import('../realm/store.mjs')
 const f=await fixture(t)
 const token=randomBytes(32).toString('hex')
 const cookie='vw_portal='+token
 const historical=openStore(f.data)
 let alt
 try{
   const owner=historical.linkPortal(issuer,'person-37','SpruceDock',randomBytes(64),randomBytes(24),0,Date.now(),{})
   alt=historical.addCharacter(owner,'BayClover',{job:2,palette:1})
   historical.issue(createHash('sha256').update(token).digest('hex'),owner,Date.now()+60000,'portal:'+issuer)
   historical.chooseCharacter(owner,alt)
 }finally{historical.close()}
 await f.start()
 const me=async()=> (await f.request('api/me',null,ticket('api/me'),cookie)).data
 const harbor=async()=> (await f.request('accord/api/me',null,ticket('accord/api/me'),cookie)).data
 const attest=(age18,sub)=>f.request('api/portal',{confirmSession:true,age18},ticket('api/portal',sub),cookie)
 assert.deepEqual(await me(),{player:null,portal:true,needsAge:true})
 assert.equal((await harbor()).signedIn,false)
 assert.equal(await f.rejectUpgrade(ticket('ws'),cookie),401)
 assert.equal((await attest(false)).status,400)
 assert.equal((await attest('true')).status,400)
 assert.equal((await attest(true,'another-account')).status,401)
 assert.equal((await attest(true)).status,200)
 assert.equal((await me()).player.id,alt)
 assert.equal((await harbor()).slot,2)
 await f.start()
 assert.equal((await me()).player.id,alt)
})
