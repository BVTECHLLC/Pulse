import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../realm/store.mjs';
import {activeId} from '../realm/roster.mjs';

const makeToken=()=>randomBytes(32).toString('hex');
const outfit={build:1,cut:4,adorn:2,iris:5,mark:1,kit:4};
const look={...outfit,hero:3,hair:2,job:1,palette:4,skin:2,cat:1};

function temp(t) {
  const dir=mkdtempSync(join(tmpdir(),'lumina-roster-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  return dir;
}

test('a slot inherits no login and is bound to a single player session',t=>{
  const dir=temp(t);
  let s=openStore(dir);
  try {
    const now=Date.now(),expires=now+60000;
    const first=s.linkPortal('alpha','identity','First',randomBytes(64),randomBytes(24),3,now);
    const token=makeToken(),mode='portal:alpha';
    s.issue(token,first,expires,mode);
    const original=s.player(first);
    original.gold=86;
    original.tasks.camp={wood:89};
    s.save(original);
    const id=s.atomic(()=>{
      const second=s.addCharacter(first,'Second',look);
      s.chooseCharacter(first,second);
      return second;
    });
    assert.equal(s.account('Second'),undefined);
    assert.throws(()=>s.issue(makeToken(),id,expires),/issuer/);
    assert.equal(s.linkPortal('alpha','other','SECOND',randomBytes(64),randomBytes(24),1,now),undefined);
    assert.deepEqual(s.characterIds(first),[first,id]);
    assert.equal(activeId(s.session(token,mode)),id);
    const p=s.player(id);
    assert.deepEqual(p.style,outfit);
    assert.equal(p.tasks.vivian,true);
    assert.equal(p.gold,0);
    p.gold=18;
    s.save(p);
    s.close();
    s=openStore(dir);
    assert.equal(s.session(token,mode).player_id,first);
    assert.equal(activeId(s.session(token,mode)),id);
    assert.equal(s.player(id).gold,18);
    assert.equal(s.player(id).tasks.vivian,true,'The Kittens selection survives a restart');
    assert.deepEqual(s.player(id).style,outfit);
    assert.equal(s.player(first).gold,86);
    assert.equal(s.player(first).tasks.camp.wood,89);
    const next=makeToken();
    s.issue(next,first,expires,mode);
    assert.equal(s.session(token,mode),undefined);
    assert.equal(activeId(s.session(next,mode)),first);
    s.chooseCharacter(first,id);
    s.revoke(next,mode);
    assert.equal(s.session(next,mode),undefined);
    s.issue(next,first,expires,mode);
    assert.equal(activeId(s.session(next,mode)),first);
  } finally { s.close(); }
});

test('two accounts keep separate six-slot rosters, previews and WebSocket controllers',async t=>{
  const dir=temp(t),host='127.0.0.1',probe=createServer().listen(0,host);
  await once(probe,'listening');
  const port=String(probe.address().port),origin='http://'+host+':'+port,url=origin+'/arcade/lumina/';
  probe.close();
  await once(probe,'close');
  const server=spawn(process.execPath,['realm/server.mjs'],{
    cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','inherit'],
    env:{HOST:host,PORT:port,DATA_DIR:dir,SystemRoot:process.env.SystemRoot}
  });
  t.after(async()=>{
    if (server.exitCode===null) {
      const done=once(server,'exit');server.kill('SIGTERM');await done;
    }
  });
  const signal=()=>AbortSignal.timeout(5000);
  assert.equal(JSON.parse((await once(server.stdout,'data',{signal:signal()}))[0]).event,'realm_ready');
  async function call(cookie='',body,path='portal',status=200) {
    const res=await fetch(url+'api/'+path,{
      method:body?'POST':'GET',signal:signal(),
      headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json',Connection:'close'},
      body:body&&JSON.stringify(body)
    });
    const data=await res.json();
    assert.equal(res.status,status,JSON.stringify(data));
    return {...data,cookie:res.headers.get('set-cookie')?.split(';')[0]};
  }
  const register=username=>call('',{username,password:makeToken(),age18:true,...look},'register');
  const a=await register('FrostFern'), b=await register('PineNeedle');
  await call('',{roster:'list'},'portal',401);
  const list=(await call(a.cookie,{roster:'list'}));
  assert.equal(list.characters.length,1);
  assert.equal(list.player.iris,look.iris);
  assert.equal(list.player.cat,1);
  assert.equal(list.player.race,1,'Legacy kitten');
  for (const key of ['tasks','inventory','gold','salt','password_hash','token_hash']) assert.ok(!(key in list.player));
  const make=(username,fields={})=>({roster:'create',username,...look,...fields});
  await call(a.cookie,make('pineneedle'),'portal',409);
  await call(a.cookie,make('adminCrew'),'portal',400);
  await call(a.cookie,make('NewHero',{kit:6}),'portal',400);
  await call(a.cookie,make('NewHero',{xp:1}),'portal',400);
  for(const field of [{race:4},{race:-1},{race:'2'},{race:1.5},{face:4},{pattern:6}])
    await call(a.cookie,make('NewHero',field),'portal',400);
  const alt=await call(a.cookie,make('NewHero'));
  const id=alt.player.id;
  assert.equal(alt.characters.length,2);
  assert.notEqual(a.player.id,id);
  assert.equal((await call(a.cookie,null,'me')).player.id,id);
  const ws=new WebSocket(url.replace('http:','ws:')+'ws',{headers:{Cookie:a.cookie,Origin:origin}});
  t.after(()=>ws.close());
  const welcome=JSON.parse((await once(ws,'message',{signal:signal()}))[0].data);
  assert.equal(welcome.player.id,id);
  assert.equal(welcome.player.cut,look.cut);
  for (const roster of ['style','select']) await call(b.cookie,{roster,id},'portal',404);
  assert.equal((await call(b.cookie,{roster:'list'})).characters.length,1);
  const closed=once(ws,'close',{signal:signal()});
  const updated=await call(a.cookie,{roster:'style',id,job:3,adorn:3,cat:0});
  await closed;
  assert.equal(updated.player.job,1);
  assert.equal(updated.player.adorn,3);
  assert.equal(updated.player.cat,0);
  assert.equal(updated.player.race,0,'Legacy style request can switch back to human');
  assert.equal(updated.player.cut,look.cut);
  assert.equal(updated.characters[0].cat,1);
  const edit=async fields=>(await call(a.cookie,{roster:'style',id,...fields})).player;
  const hare=await edit({race:2,face:1,cut:5,pattern:3});
  assert.deepEqual([hare.race,hare.cat,hare.face,hare.cut,hare.pattern],[2,0,1,5,3]);
  const legacy=await edit({adorn:2,cat:0});
  assert.deepEqual([legacy.race,legacy.face,legacy.cut,legacy.pattern],[2,1,5,3]);
  const deer=await edit({race:3,pattern:4});
  assert.deepEqual([deer.race,deer.cat,deer.face,deer.pattern],[3,0,1,4]);
  const kitten=await edit({race:1});
  assert.deepEqual([kitten.race,kitten.cat,kitten.pattern],[1,1,4]);
  assert.equal((await edit({race:0})).cat,0);
  for (const username of ['NorthStar','Snowglobe','Cherry','Foxglove']) await call(a.cookie,make(username));
  await call(a.cookie,make('Seventh'),'portal',409);
  const back=await call(a.cookie,{roster:'select',id:a.player.id});
  assert.deepEqual(back.player,list.player);
  assert.equal(back.characters.length,6);
  assert.equal((await call(a.cookie,null,'me')).player.id,a.player.id);
});
