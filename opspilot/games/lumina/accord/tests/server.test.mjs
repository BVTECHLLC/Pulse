import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes,generateKeyPairSync,sign} from 'node:crypto';
import WebSocket from 'ws';
import {start} from '../server.mjs';
import {intent,inView,entrant} from '../backend/protocol.mjs';
import {webConfig} from '../backend/web.mjs';
import {openStore} from '../backend/store.mjs';

const temp=()=>mkdtempSync(join(tmpdir(),'lumina-test-'));
const clean=d=>rmSync(d,{recursive:true,force:true});
async function fixture(t,env={},directory=temp()){
  const app=start({LUMINA_DATA_DIR:directory,PORT:'0',...env});
  t.after(async()=>{await app.stop();clean(directory);});
  const {port}=await app.ready;
  const origin='http://127.0.0.1:'+port;
  const base=origin+webConfig(env).base;
  async function guest() {
    const res=await fetch(base+'api/me');
    const cookie=res.headers.get('set-cookie');
    assert.match(cookie,/; HttpOnly; SameSite=Strict/);
    return cookie.split(';')[0];
  }
  function socket(cookie,site=origin,headers={}) {
    return new WebSocket(base.replace(/^http/,'ws')+'ws',
      {origin:site,headers:{...(cookie?{Cookie:cookie}:{}),...headers}});
  }
  return {host:app,origin,base,guest,socket,directory};
}
function send(ws,data) {ws.send(JSON.stringify(data));}
async function next(ws,timeout=4000) {
  const [raw]=await once(ws,'message',{signal:AbortSignal.timeout(timeout)});
  const event=JSON.parse(raw.toString());
  assert.equal(event.type,'state');
  return event;
}
async function play(ws,name='Holly',job='Knight'){
  if(ws.readyState!==WebSocket.OPEN)await once(ws,'open',{signal:AbortSignal.timeout(3000)});
  send(ws,{type:'join',name,job,age18:true});
  return next(ws);
}
function denied(ws) {
  return assert.rejects(once(ws,'open',{signal:AbortSignal.timeout(3000)}),/403/);
}

test('Input schema permits intentions only. Zone and recipient filters both apply',()=>{
  assert.deepEqual(intent({type:'move',dx:4,dz:3,yaw:1,sprint:true,crystal:999}),
    {type:'move',dx:.8,dz:.6,yaw:1,sprint:true});
  assert.deepEqual(intent({type:'act',action:'harvest',id:0,damage:999}),
    {type:'act',action:'harvest',id:0});
  for(const bad of [null,{}, {type:'move',dx:Infinity,dz:1},{type:'act',action:'__proto__'},
    {type:'act',action:'craft',id:[]},{type:'act',action:'craft',item:'x'.repeat(65)}])
    assert.equal(intent(bad),undefined);
  assert.deepEqual(entrant({name:'<tag>',job:'constructor'},3),{name:'Traveler 3',job:'Knight'});
  const p={id:2,zone:'ember'};
  assert.equal(inView({zone:'ember',to:2},p),true);
  assert.equal(inView({zone:'ember',to:3},p),false);
  assert.equal(inView({zone:'frost',to:2},p),false);
  assert.throws(()=>webConfig({HOST:'0.0.0.0'}));
  assert.throws(()=>webConfig({BASE_PATH:'//bad'}));
});

test('Loopback host and Origin checks, scoped static root, old controller replacement',async t=>{
  const {origin,base,guest,socket}=await fixture(t,{BASE_PATH:'/arcade/lumina/'});
  const cookie=await guest();
  assert.match(cookie,/^lumina_accord=/);
  await denied(socket(null));
  await denied(socket(cookie,'https://other.invalid'));
  for(const path of ['server.mjs','backend/store.mjs','.lumina/accord.sqlite','%2e%2e%2fserver.mjs'])
    assert.equal((await fetch(base+path)).status,404);
  const minor=socket(cookie);
  await once(minor,'open');
  const deniedAge=once(minor,'close');
  send(minor,{type:'join',name:'Willow',job:'Knight',age18:false});
  assert.equal((await deniedAge)[0],1008);
  const a=socket(cookie);
  await play(a,'Willow');
  const replaced=once(a,'close');
  const b=socket(cookie);
  await play(b,'Second');
  assert.equal((await replaced)[0],4001);
  assert.equal((await (await fetch(base+'health')).json()).players,1);
  const closed=once(b,'close');
  assert.equal((await fetch(base+'api/logout',{method:'POST',headers:{Cookie:cookie,Origin:origin}})).status,200);
  assert.equal((await closed)[0],4003);
  await denied(socket(cookie));
});

test('16 players share a simulation. A seventeenth connection cannot take another slot',async t=>{
  const {base,guest,socket}=await fixture(t);
  const cookies=await Promise.all(Array.from({length:17},()=>guest()));
  const all=cookies.map(c=>socket(c));
  const invitation=once(all[16],'open');
  const initial=await Promise.all(all.slice(0,16).map((ws,i)=>play(ws,'Holly'+i)));
  await invitation;
  const full=once(all[16],'close');
  send(all[16],{type:'join',name:'Full',job:'Mage',age18:true});
  assert.equal((await full)[0],4016);
  assert.deepEqual(await (await fetch(base+'health')).json(),{ok:true,players:16,capacity:16});
  assert.ok(initial.every(v=>v.state&&Array.isArray(v.events)));
  // A queued snapshot can precede the final join on a slow CI host.
  let snap=await next(all[0]);
  for(let i=0;i<6&&snap.state.online<16;i++)snap=await next(all[0]);
  assert.equal(snap.state.players.length,15);
  assert.equal(snap.state.online,16);
  assert.equal(new Set([snap.state.self.id,...snap.state.players.map(p=>p.id)]).size,16);
  assert.ok(snap.state.players.filter(p=>p.inv).length===0);
  assert.ok(!JSON.stringify(snap).includes('token_hash'));
  const x=snap.state.self.x;
  send(all[0],{type:'move',dx:1,dz:0,yaw:0,sprint:false});
  let moved=false;
  for(let i=0;i<5&&!moved;i++) {
    const event=await next(all[1]);
    moved=event.state.players.find(p=>p.name==='Holly0').x>x;
  }
  assert.equal(moved,true);
});

test('Save survives host shutdown. Guest cookie selects the original hero',async t=>{
  const directory=temp();
  const a=await fixture(t,{},directory), cookie=await a.guest();
  const first=await play(a.socket(cookie),'Maple','Ranger');
  await a.host.stop();
  const b=await fixture(t,{},directory);
  const nextHero=await play(b.socket(cookie),'Replacement','Mage');
  const p=nextHero.state.self;
  assert.equal(p.id,first.state.self.id);
  assert.equal(p.name,'Maple');assert.equal(p.job,'Ranger');
});

test('Signed Portal gateway and game-only mail use separate subjects and reject replay',async t=>{
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const env={AUTH_MODE:'portal',PUBLIC_ORIGIN:'https://portal.example.test',
    PORTAL_PUBLIC_KEY:publicKey.export({type:'spki',format:'pem'}),PORTAL_ISSUER:'portal',PORTAL_AUDIENCE:'lumina'};
  const {socket,base}=await fixture(t,env);
  const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  function proof(email=false,route='ws') {
    const now=Math.floor(Date.now()/1000);
    const data=enc({alg:'EdDSA',typ:'vw-portal+jwt'})+'.'+enc({
      iss:'portal',aud:'lumina',iat:now,exp:now+20,jti:randomBytes(16).toString('base64url'),
      path:'/arcade/lumina/'+(email?'api/portal':route),method:email?'POST':'GET',
      ...(email?{sub:'mail:'+randomBytes(18).toString('base64url'),scope:'lumina-mail'}:{sub:'u123'})
    });
    return {'X-Vesper-Assertion':data+'.'+sign(null,Buffer.from(data),privateKey).toString('base64url')};
  }
  const headers=proof(), site=env.PUBLIC_ORIGIN;
  const status=async custom=>(await fetch(base+'api/me',{headers:{Origin:site,...custom}})).json();
  assert.deepEqual(await status({}),{portal:true,signedIn:false,mode:'required',hero:null});
  assert.deepEqual(await status(proof(false,'api/me')),{portal:true,signedIn:true,mode:'portal',hero:null});
  await denied(socket(null,site));
  const a=await play(socket(null,site,headers),'Pine');
  await denied(socket(null,site,headers));
  await denied(socket(null,site,proof(true)));
  const res=await fetch(base+'api/portal',{method:'POST',headers:{Origin:site,...proof(true)}});
  assert.equal(res.status,200);
  const scoped=res.headers.get('set-cookie');
  assert.match(scoped,/vw_portal=.+HttpOnly; SameSite=Strict; Secure/);
  const b=await play(socket(scoped.split(';')[0],site),'Holly');
  assert.deepEqual(await status({Cookie:scoped.split(';')[0]}),{portal:true,signedIn:true,mode:'mail',hero:{name:'Holly',job:'Knight'}});
  assert.deepEqual(await status(proof(false,'api/me')),{portal:true,signedIn:true,mode:'portal',hero:{name:'Pine',job:'Knight'}});
  assert.equal(a.state.online,1);
  assert.equal(b.state.online,2);
});

test('Concurrent save writers are blocked and mail sessions cannot act as guests',()=>{
  const dir=temp(),store=openStore(dir);
  try {
    assert.throws(()=>openStore(dir));
    const token=store.createSession('mail',null,10);
    assert.equal(store.session(token,'guest'),undefined);
    assert.ok(store.session(token,'mail'));
  } finally {store.close();clean(dir);}
});

test('Two shipside players witness the same powder chain. The harbor receives none of it',async t=>{
  const dir=temp(),db=openStore(dir);
  const cookies=[];
  for(const [name,x] of [['Hazel',-2.5],['Moss',2]]){
    const token=db.createSession('guest',null,60);
    const session=db.session(token,'guest');
    db.importNew(session.owner,{name,zone:'ember',mode:'fight',x,z:15.4,auto:false});
    cookies.push('lumina_accord='+token);
  }
  db.close();
  const {guest,socket}=await fixture(t,{},dir);
  const a=socket(cookies[0]),b=socket(cookies[1]),c=socket(await guest());
  await Promise.all([play(a),play(b),play(c)]);
  const watch=ws=>{
    const record={explosions:[],last:null,packets:0};
    ws.on('message',raw=>{
      const {events,state}=JSON.parse(raw);
      record.last=state;
      record.packets++;
      record.explosions.push(...events.filter(e=>e.type==='explosion').map(e=>e.kind));
    });
    return record;
  };
  const [caster,witness,far]=[a,b,c].map(watch);
  send(a,{type:'move',dx:0,dz:-1,yaw:Math.PI});
  for(let i=0;i<20&&(await next(a)).state.self.z>14.6;i++){ /* Consume movement frames until the shoreline clears. */ }
  assert.ok(caster.last.self.z<15);
  send(a,{type:'move',dx:0,dz:0,yaw:Math.PI});
  send(a,{type:'act',action:'bomb'});
  for(let i=0;i<60&&witness.explosions.length<5;i++)await next(b);
  await next(a);
  assert.deepEqual(caster.explosions.slice(0,5),['bomb','barrel','keg','barrel','wall']);
  assert.deepEqual(witness.explosions.slice(0,5),caster.explosions.slice(0,5));
  assert.equal(caster.last.self.inv.bomb,1);
  assert.equal(witness.last.self.inv.bomb,2);
  assert.ok(far.packets>0);
  assert.deepEqual(far.explosions,[]);
  assert.equal(far.last.players.length,0);
  assert.equal(far.last.online,3);
});

test('A guest can change jobs, show or hide their pet, and send a preset emote',async t=>{
  const {base,socket,guest}=await fixture(t);
  const cookie=await guest(),other=await guest();
  const a=socket(cookie), b=socket(other);
  await Promise.all([play(a,'Sage'),play(b,'Juniper')]);
  const read=async Cookie=>await (await fetch(base+'api/me',{headers:{Cookie}})).json();
  assert.deepEqual(await read(cookie),{portal:false,signedIn:false,mode:'guest',hero:{name:'Sage',job:'Knight'}});
  const command=async(action,item,key,expected)=>{
    send(a,{type:'act',action,item});
    for(let i=0;i<8;i++) {
      const state=(await next(a)).state;
      if(state.self[key]===expected){await next(a);return;}
    }
    assert.fail('Expected '+action+' to change '+key);
  };
  await command('job','Rogue_Hooded','job','Rogue_Hooded');
  assert.equal((await read(cookie)).hero.job,'Rogue_Hooded');
  await command('pet','Husky','companion','Husky');
  await command('pet','','companion','');
  await command('emote','To the ferry!','gesture','To the ferry!');
  const witness=(await next(b)).state.players[0];
  assert.equal(witness.job,'Rogue_Hooded');
  assert.equal(witness.gesture,'To the ferry!');
  assert.equal(witness.inv,undefined);
  send(a,{type:'act',action:'emote',item:'Arbitrary text'});
  assert.equal((await next(b)).state.players[0].gesture,'To the ferry!');
});
