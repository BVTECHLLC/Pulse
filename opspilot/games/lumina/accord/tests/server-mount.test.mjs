import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import WebSocket from 'ws';
import {mountAccord} from '../backend/mount.mjs';

const base='/arcade/lumina/accord/';
const open=async(host,cookie,slot,binding)=>{
  const socket=host.ws(cookie);
  await once(socket,'open',{signal:AbortSignal.timeout(3000)});
  socket.send(JSON.stringify({type:'join',name:'Pretender',job:'Knight',id:20,slot,binding,inv:{crystal:999999}}));
  return socket;
};
const next=async ws=>JSON.parse((await once(ws,'message',{signal:AbortSignal.timeout(3000)}))[0].toString());
const player=async ws=>(await next(ws)).state.self;
const send=(ws,action,item)=>ws.send(JSON.stringify({type:'act',action,item}));

async function stage(t){
  const tmp=mkdtempSync(join(tmpdir(),'accord-mount-')),dist=join(tmp,'dist'),dataDir=join(tmp,'vault');
  mkdirSync(dist);
  writeFileSync(join(dist,'index.html'),'The Crystal Accord');
  const roster={10:[10,11,12,13,14,15],20:[20],30:[30]};
  const auth={
    'slot=testA':{accountId:10,id:12,mode:'portal'},
    'slot=testB':{accountId:20,id:20,mode:'mail'},
    'slot=testC':{accountId:30,id:30,mode:'private'}
  };
  const rows=Object.fromEntries(Object.values(roster).flat().map(id=>[id,{
    id,name:'Legacy'+id,level:7,xp:21,job:0,hp:80,gear:2,gold:id*10,ore:3,fish:2,potion:4,
    farm:{coins:4,bag:{turnipSeed:3,apple:5,dace:1},skills:{Gardening:14},bonds:{mira:3},
      plots:[{crop:'turnip',age:1,water:true}]},
    tasks:{camp:{wood:11,meals:2,scrap:4,ammo:6,harvest:21},
      tides:{'Moon elk':true,book:['Bellfin'],bag:{Bellfin:1,Prism:3}}},
  }]));
  const lots=[{owner:12,kind:'Vault',stock:7},{owner:20,kind:'Tower',stock:4}];
  let reads=0;
  const config={base,dist,dataDir,origin:'',
    authenticate:req=>auth[req.headers.cookie]?{...auth[req.headers.cookie],expires:Date.now()+30000}:null,
    characterIds:owner=>roster[owner].slice(),loadCharacter:id=>rows[id],readLots:()=>{reads++;return lots;}};
  let mount=mountAccord(config);
  const httpServer=http.createServer((req,res)=>mount.handle(req,res));
  httpServer.on('upgrade',(req,socket,head)=>mount.upgrade(req,socket,head));
  httpServer.listen(0,'127.0.0.1');await once(httpServer,'listening');
  t.after(async()=>{
    mount.stop();
    httpServer.closeAllConnections();await new Promise(resolve=>httpServer.close(resolve));
    rmSync(tmp,{recursive:true,force:true});
  });
  const origin='http://127.0.0.1:'+httpServer.address().port;
  const endpoint=origin+base;
  return {
    endpoint,rows,roster,auth,lots,
    ws:(Cookie,site=origin,path='ws')=>new WebSocket(endpoint.replace(/^http/,'ws')+path,{origin:site,headers:{Cookie}}),
    me:async cookie=>(await fetch(endpoint+'api/me',{headers:{Cookie:cookie}})).json(),
    saved(){
      const db=new DatabaseSync(join(dataDir,'accord.sqlite'),{readOnly:true});
      try{return db.prepare('SELECT count(*) AS n FROM heroes').get().n;}finally{db.close();}
    },
    disconnect:owner=>mount.disconnect(owner),
    reads:()=>reads,
    restart(){mount.stop();mount=mountAccord(config);}
  };
}

test('Mounted sidecar has no login endpoints and uses exactly the authenticated roster',async t=>{
  const h=await stage(t);
  const index=await fetch(h.endpoint);
  assert.equal(index.headers.get('set-cookie'),null);
  assert.equal(await index.text(),'The Crystal Accord');
  for(const path of ['api/logout','api/portal','api/register','api/guest']){
    const res=await fetch(h.endpoint+path,{method:'POST'});
    assert.equal(res.status,405);
    assert.equal(res.headers.get('set-cookie'),null);
  }
  assert.equal((await fetch(h.endpoint+'health')).status,404);
  assert.equal((await h.me('absent')).mode,'required');
  assert.equal((await h.me('slot=testC')).signedIn,true);
  const a=await h.me('slot=testA');
  assert.equal(a.mode,'portal');
  assert.equal(a.slot,3);
  assert.deepEqual(a.hero,{name:'Legacy12',job:'Mage',level:7,binding:a.slots[2].binding});
  assert.match(a.hero.binding,/^[a-f0-9]{32}$/);
  assert.equal(new Set(a.slots.map(s=>s.binding)).size,6);
  assert.deepEqual(a.slots.map(s=>s.name),[10,11,12,13,14,15].map(i=>'Legacy'+i));
  const b=await h.me('slot=testB');
  assert.equal(b.mode,'mail');
  assert.equal(b.slots.filter(Boolean).length,1);
  assert.equal(b.slots[0].name,'Legacy20');
  assert.equal(h.saved(),0);
  for(const socket of [()=>h.ws('absent'),()=>h.ws('slot=testA','https://elsewhere.invalid'),
    ()=>h.ws('slot=testA',undefined,'ws?slot=2')])
    await assert.rejects(once(socket(),'open'),/403/);
  for(const slot of [0,7,10,'1',null,1.5]){
    const ws=await open(h,'slot=testA',slot);
    assert.equal((await once(ws,'close'))[0],4004);
  }
  const switched=await open(h,'slot=testB',1,a.slots[0].binding);
  assert.equal((await once(switched,'close'))[0],4004);
  const invalid=await open(h,'slot=testB',2);
  assert.equal((await once(invalid,'close'))[0],4004);
  assert.equal(h.saved(),0);
});

test('All six slots seed exactly once. Class effects, crops and vault contents stay separate',async t=>{
  const h=await stage(t);
  const before=structuredClone({rows:h.rows,lots:h.lots});
  const chosen=(await h.me('slot=testA')).hero.binding;
  let ws=await open(h,'slot=testA',undefined,chosen);
  const a=await player(ws);
  assert.equal(a.name,'Legacy12');assert.equal(a.job,'Mage');assert.equal(a.level,7);
  assert.equal(a.inv.crystal,124);assert.equal(a.gear,2);
  assert.equal(a.inv.apple,5);assert.equal(a.inv.shard,3);assert.equal(a.inv.fish,4);
  assert.equal(a.bonds.mira,3);assert.equal(a.skills.gardening,14);
  assert.equal(a.plots[0].crop,'turnip');assert.equal(a.plots[0].ready,true);
  assert.equal(a.moonElk,true);assert.deepEqual(a.fishBook,['Bellfin']);
  assert.equal(a.inv.timber,11);assert.equal(a.inv.scrap,11);
  assert.equal(a.inv.meals,2);assert.equal(a.inv.bomb,5);
  assert.equal(a.settlement.lots[0].kind,'vault');
  assert.equal(a.settlement.lots[1],null);
  send(ws,'job','Ranger');
  for(let count=0;count<6&&((await player(ws)).job!=='Ranger');count++){ /* Wait for the class change to reach this socket. */ }
  assert.equal((await h.me('slot=testA')).hero.job,'Ranger');
  const ids=new Set([a.id]);
  for(const slot of [1,2,4,5,6]){
    const replacing=once(ws,'close');
    ws=await open(h,'slot=testA',slot);
    assert.equal((await replacing)[0],4001);
    const hero=await player(ws);
    assert.equal(hero.name,'Legacy'+(slot+9));
    assert.equal(hero.job,'Mage');assert.equal(hero.inv.scrap,4);
    ids.add(hero.id);
  }
  assert.equal(ids.size,6);assert.equal(h.saved(),6);
  const another=await open(h,'slot=testB',1);
  const enemy=await player(another);
  assert.equal(enemy.name,'Legacy20');assert.equal(enemy.inv.scrap,8);
  assert.equal(enemy.settlement.lots[0].kind,'tower');
  assert.equal(h.saved(),7);
  assert.deepEqual({rows:h.rows,lots:h.lots},before);
  h.restart();
  h.rows[12].gold+=100;
  assert.equal((await h.me('slot=testA')).slots[2].binding,chosen);
  const again=await open(h,'slot=testA',3,chosen);
  const restored=await player(again);
  assert.equal(restored.job,'Ranger');
  assert.equal(restored.id,a.id);
  assert.equal(restored.inv.crystal,124);
  assert.equal(h.reads(),7);
  assert.equal(h.saved(),7);
  const gone=once(again,'close');
  h.disconnect(10);
  assert.equal((await gone)[0],4003);
});

test('An incomplete legacy read never creates a replacement character',async t=>{
  const h=await stage(t);
  const row=h.rows[10];
  delete h.rows[10];
  const failed=await open(h,'slot=testA',1);
  assert.equal((await once(failed,'close'))[0],4011);
  assert.equal(h.saved(),0);
  h.rows[10]=row;
  const ready=await open(h,'slot=testA',1);
  assert.equal((await player(ready)).inv.crystal,104);
  assert.equal(h.saved(),1);
});
