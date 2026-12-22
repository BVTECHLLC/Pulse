import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {createVoltServer} from '../server/index.js';
import {REJOIN_MS} from '../server/race.js';
import {NET_PROTOCOL,sanitizeKit} from '../src/shared/sim.js';

const kit={body:2,wheels:3,trim:4,turret:1,trail:3,prefs:[0,1,2,1,2,1,2,1,0,2]};
async function setup(t){
  let now=1_000_000;
  const relay=createVoltServer({clock:()=>now,manual:true});
  t.after(()=>relay.close());
  relay.app.listen(0,'127.0.0.1');
  await once(relay.app,'listening');
  const host='127.0.0.1:'+relay.app.address().port;
  const health=await fetch('http://'+host+'/kart/health');
  assert.equal((await health.json()).ok,true);
  async function client(){
    const ws=new WebSocket('ws://'+host+'/kart/ws',{origin:'http://'+host});
    const inbox=[];
    ws.on('message',buf=>inbox.push(JSON.parse(buf)));
    const send=(type,body={})=>ws.send(JSON.stringify({type,protocol:NET_PROTOCOL,...body}));
    async function receive(type,predicate=()=>true){
      const find=()=>inbox.findIndex(m=>m.type===type&&predicate(m));
      while(find()<0){
        const signal=AbortSignal.timeout(2500);
        try{await once(ws,'message',{signal});}
        catch{assert.fail('Expected '+type+' from server, queued '+inbox.map(m=>m.type));}
      }
      return inbox.splice(0,find()+1).at(-1);
    }
    const welcome=await receive('welcome');
    assert.equal(welcome.protocol,NET_PROTOCOL);
    return {ws,send,receive,id:welcome.id,
      async enter(type,body){send(type,body);return receive('joined');},
      async close(){const done=once(ws,'close');ws.close();await done;}
    };
  }
  function advance(ms){now+=ms;relay.tick();}
  return {client,rooms:relay.rooms,advance};
}

test('private rooms require their code, public opt-in and quick match update browsing sockets',async t=>{
  const {client}=await setup(t);
  const observer=await client(),privateHost=await client(),first=await client(),friend=await client();
  const privateRoom=await privateHost.enter('create',{name:'Invite',public:'true',track:'__proto__'});
  const initial=await privateHost.receive('state');
  assert.equal(initial.track,'coast');
  assert.equal(initial.public,false);
  observer.send('list');
  assert.deepEqual((await observer.receive('rooms')).rooms,[]);
  const joined=await first.enter('quick',{name:'Host!',track:'moon',avatar:7,kit});
  assert.notEqual(joined.room,privateRoom.room);
  assert.deepEqual((await observer.receive('rooms')).rooms,
    [{room:joined.room,track:'moon',players:1,limit:8,host:'Host'}]);
  const guest=await friend.enter('quick',{name:'Guest',avatar:10,color:5,kit,track:'forest'});
  assert.equal(guest.room,joined.room);
  const pair=await first.receive('state',m=>m.online===2);
  assert.equal(pair.players.length,2);
  assert.equal(pair.players[1].avatar,10);
  assert.deepEqual(pair.players[1].kit,kit);
  assert(!JSON.stringify(pair).includes(guest.token));
  assert.equal((await observer.receive('rooms')).rooms[0].players,2);
  friend.send('track',{track:'forest'});friend.send('start');
  friend.send('kit',{kit:{...kit,body:-8,wheels:99,prefs:[1.1,'2',-1]},avatar:-11,color:100});
  const changed=await first.receive('state',m=>m.players[1]?.kit.body===0);
  assert.equal(changed.phase,'lobby');
  assert.equal(changed.track,'moon');
  assert.deepEqual(changed.players[1].kit,sanitizeKit({trim:4,turret:1,trail:3}));
  assert.equal(changed.players[1].avatar,0);assert.equal(changed.players[1].color,0);
  first.send('track',{track:'forest'});
  assert.equal((await observer.receive('rooms')).rooms[0].track,'forest');
  first.send('leave');
  assert.deepEqual((await observer.receive('rooms')).rooms,
    [{room:guest.room,track:'forest',players:1,limit:8,host:'Guest'}]);
  assert.equal((await friend.receive('state',s=>s.online===1)).host,guest.id);
  const invite=await first.enter('join',{room:privateRoom.room.toLowerCase()});
  assert.equal(invite.public,false);
  friend.send('start');
  assert.deepEqual((await observer.receive('rooms')).rooms,[]);
  observer.send('join',{room:joined.room});
  assert.match((await observer.receive('error')).message,/started/);
});

test('full public rooms are hidden, a free seat restores visibility, stale protocols are rejected',async t=>{
  const {client}=await setup(t);
  const host=await client(),watch=await client(),members=[];
  host.send('quick',{protocol:NET_PROTOCOL-1});
  assert.match((await host.receive('error')).message,/update/);
  const joined=await host.enter('create',{public:true,track:'forest'});
  for(let i=0;i<7;i++){
    const p=await client();members.push(p);
    assert.equal((await p.enter('quick',{})).room,joined.room);
  }
  watch.send('list');
  assert.deepEqual((await watch.receive('rooms')).rooms,[]);
  watch.send('join',{room:joined.room});
  assert.match((await watch.receive('error')).message,/full/);
  await members.at(-1).close();
  assert.equal((await watch.receive('rooms')).rooms[0].players,7);
  assert.equal((await watch.enter('quick')).room,joined.room);
  const state=await watch.receive('state');
  assert.equal(state.players.length,8);
  assert(state.players.every(k=>!k.disconnected));
  const spare=await client();
  assert.notEqual((await spare.enter('quick')).room,joined.room);
});

test('stale socket close cannot evict the new owner, lobby reservations expire',async t=>{
  const {client,advance,rooms}=await setup(t);
  const old=await client(),friend=await client(),other=await client();
  const j=await old.enter('create',{public:true,name:'A',kit});
  await friend.enter('join',{room:j.room});
  other.send('rejoin',{room:j.room,token:'invalid'});
  assert.match((await other.receive('error')).message,/rejoin/);
  const stale=once(old.ws,'close');
  const owner=await other.enter('rejoin',{room:j.room,token:j.token});
  assert.equal(owner.id,j.id);
  assert.equal((await stale)[0],4001);
  other.send('track',{track:'neon'});
  const after=await friend.receive('state',s=>s.track==='neon');
  assert.equal(after.online,2);
  assert.equal(after.host,j.id);
  await other.close();
  const gone=await friend.receive('state',s=>s.online===1);
  assert.equal(gone.host,friend.id);assert.equal(gone.players.length,1);
  const returner=await client();
  await returner.enter('rejoin',{room:j.room,token:j.token});
  const back=await returner.receive('state');
  assert.equal(back.host,friend.id);
  assert.equal(back.online,2);
  assert.deepEqual(back.players.find(k=>k.id===j.id).kit,kit);
  await returner.close();await friend.close();
  // Synchronize on the server processing both close frames.
  const last=await client();last.send('list');
  assert.deepEqual((await last.receive('rooms')).rooms,[]);
  advance(REJOIN_MS+100);
  assert.equal(rooms.size,0);
  last.send('rejoin',{room:j.room,token:j.token});
  assert.match((await last.receive('error')).message,/rejoin/);
});

test('authoritative driving, spectator grace, offline racing and clean rematch preserve human kits',async t=>{
  const {client,advance,rooms}=await setup(t);
  const host=await client(),guest=await client();
  const j=await host.enter('create',{public:true,kit,avatar:11,track:'moon'});
  const g=await guest.enter('join',{room:j.room,avatar:6,kit});
  host.send('start');
  const countdown=await guest.receive('state',m=>m.phase==='countdown');
  assert.equal(countdown.players.length,8);
  advance(1000);
  const next=await guest.receive('state',m=>m.countdown<3&&m.phase==='countdown');
  assert(next.countdown>2);
  advance(2600);
  const racing=await host.receive('state',m=>m.phase==='racing');
  assert.equal(racing.players[0].avatar,11);
  assert.deepEqual(racing.players[0].kit,kit);
  const r=rooms.get(j.room);
  host.send('input',{gas:true,x:1e6,progress:1e6,completed:true});
  host.send('list');await host.receive('rooms');
  advance(120);
  assert(r.players[0].speed>0&&r.players[0].progress<1&&r.players[0].x<1000);
  await guest.close();
  const lost=await host.receive('state',m=>m.phase==='racing'&&m.online===1);
  assert(lost.players[1].ai&&lost.players[1].disconnected);
  advance(150);
  assert(r.players[1].speed>0);
  const back=await client();
  assert.equal((await back.enter('rejoin',{room:g.room,token:g.token,wasBot:true})).id,g.id);
  assert.equal((await back.receive('state')).players[1].ai,false);
  // Move the finish line close to each racer on the server to avoid a real-time race.
  r.players[2].startGap=0;r.players[2].progress=r.track.length*3;
  advance(100);
  assert(r.players[2].completed);
  assert.equal(r.finishSeconds,0);
  r.players[0].startGap=0;r.players[0].progress=r.track.length*3;
  advance(100);
  const watching=await back.receive('state',m=>m.players[0].completed);
  assert.equal(watching.phase,'racing');
  assert(watching.finishRemaining>44&&watching.finishRemaining<=45);
  host.send('input',{gas:true,item:true,progress:0});host.send('list');await host.receive('rooms');
  const finishTime=r.players[0].finishTime;
  r.seconds=r.finishSeconds+44.99;
  advance(100);
  const result=await back.receive('state',m=>m.phase==='finished');
  assert.equal(result.finishRemaining,0);
  assert.equal(result.players[0].finishTime,finishTime);
  await back.close();
  await host.receive('state',m=>m.phase==='finished'&&m.online===1);
  const again=await client();
  await again.enter('rejoin',{room:g.room,token:g.token});
  assert.equal((await again.receive('state')).phase,'finished');
  host.send('rematch');
  const reset=await again.receive('state',m=>m.phase==='lobby');
  assert.equal(reset.online,2);assert.equal(reset.players.length,2);assert.equal(reset.seconds,0);
  assert(reset.players.every(k=>!k.completed&&k.progress===0&&k.item===null&&!k.ai));
  assert.deepEqual(reset.players[1].kit,kit);
  assert.deepEqual(reset.gates,[0,0,0,0,0]);
  assert.equal(reset.public,true);
});

test('last player can recover an offline race, but a deliberate exit releases the room',async t=>{
  const {client,advance,rooms}=await setup(t);
  const host=await client();
  const j=await host.enter('quick',{kit});
  host.send('start');
  await host.receive('state',s=>s.phase==='countdown');
  await host.close();
  const other=await client();
  other.send('list');
  assert.deepEqual((await other.receive('rooms')).rooms,[]);
  advance(5200);
  const r=rooms.get(j.room);
  assert.equal(r.connections.size,0);
  assert.equal(r.phase,'racing');
  assert(r.players[0].ai&&r.players[0].speed>0);
  r.players[0].startGap=0;r.players[0].progress=3*r.track.length;
  advance(100);
  assert(r.players[0].completed);
  assert.equal(r.finishSeconds,0);
  const back=await other.enter('rejoin',{room:j.room,token:j.token});
  const state=await other.receive('state');
  assert.equal(back.id,j.id);
  assert.equal(state.host,j.id);
  assert.equal(state.online,1);
  assert.equal(state.players[0].ai,false);
  assert.deepEqual(state.players[0].kit,kit);
  assert.equal(state.finishRemaining,45);
  other.send('leave');await other.receive('left');
  assert.equal(rooms.size,0);
  other.send('rejoin',{room:j.room,token:j.token});
  assert.match((await other.receive('error')).message,/rejoin/);
});
