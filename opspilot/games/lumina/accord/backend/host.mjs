import {WebSocketServer,WebSocket} from 'ws';
import {estateAudience} from '../src/settlement.js';
import {shareCatalog} from '../src/homestead.js';
import {seedDuelBoard} from '../src/duels.js';
import {advanceHarbor} from '../src/harbor-battle.js';
import {advanceSiege} from '../src/siege.js';
import {createWorld,join,leave,command,tick,snapshot,persist,drain} from '../src/sim.js';
import {routes} from './web.mjs';
import {entrant,intent,inView} from './protocol.mjs';

const STEP=1/30, CAP=16;
const wireNumber=(_,v)=>typeof v==='number'&&!Number.isInteger(v)?Math.round(v*1000)/1000:v;
export function createHost(config,store) {
  const world=createWorld(),players=new Map(),connections=new Set();
  seedDuelBoard(world,store.duelBoard?.()||[]);
  const ws=new WebSocketServer({
    noServer:true,maxPayload:2048,
    perMessageDeflate:{zlibDeflateOptions:{level:1,memLevel:5},threshold:1024,
      serverNoContextTakeover:true,clientNoContextTakeover:true,concurrencyLimit:4}
  });
  // Coalesce purchases and building/quest actions per hero. A multiplayer
  // reward transaction supersedes individual dirty flags on the same tick.
  const economic=new Set(['merch','settle','district','frontier','fleet','homestead','market','craft']);
  const dirty=new Set();
  let stopping=false,failed=false;
  function suspend(error) {
    if(failed)return;
    failed=true;
    console.error('Accord paused',error?.code||error?.name||'internal');
    for(const peer of connections)peer.socket.terminate();
  }
  function run(fn){
    if(stopping||failed)return;
    try {return fn();} catch(error){suspend(error);}
  }
  function savePlayer(p) {
    // Fold late receipts into the live controller, not just a serialized copy.
    store.sync?.(p);
    store.save(p.id,persist(p));
    dirty.delete(p);
  }
  function exit(peer,code=1000) {
    if(peer.closed)return;
    peer.closed=true;
    connections.delete(peer);
    const p=peer.player;
    if(p&&players.get(peer.owner)===peer) {
      if(!failed)savePlayer(p);
      store.release?.(p.id);
      players.delete(peer.owner);
      leave(world,p.id);
      if(!players.size)drain(world);
    }
    if(peer.socket.readyState===WebSocket.OPEN){
      if(config.bridge && [4001,4003,4010].includes(code))
        peer.socket.send(JSON.stringify({type:code===4010?'expired':'replaced'}));
      peer.socket.close(code);
    }
  }
  function disconnect(owner) {
    run(()=>{for(const peer of connections)if(peer.owner===owner)exit(peer,4003);});
  }
  const web=routes(config,store,disconnect,()=>players.size,(owner,key)=>{
    const peer=players.get(owner);
    if(key) {
      const p=peer?.key===key?peer.player:store.read(key)?.saved;
      return p?{name:p.name,job:p.job,level:p.level}:null;
    }
    const p=peer?.player;
    return p?{name:p.name,job:p.job}:store.preview(owner);
  });
  function upgrade(req,socket,head) {
    socket.on('error',()=>socket.destroy());
    let session;
    try {session=!stopping&&!failed&&web.authenticate(req);}catch{session=null;}
    if(!session||ws.clients.size>=48) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    ws.handleUpgrade(req,socket,head,connection=>{
      const peer={...session,socket:connection,player:null,closed:false,alive:true};
      connections.add(peer);
      let frames=0,acts=0,windowStart=Date.now();
      const deadline=setTimeout(()=>run(()=>exit(peer,4008)),10000);
      connection.on('close',()=>{clearTimeout(deadline);run(()=>exit(peer));});
      connection.on('error',()=>connection.terminate());
      connection.on('pong',()=>{peer.alive=true;});
      connection.on('message',(data,binary)=>run(()=>{
        if(peer.closed)return;
        const now=Date.now();
        if(now>=peer.expires)return exit(peer,4010);
        if(binary)return exit(peer,1003);
        if(now-windowStart>=1000){frames=acts=0;windowStart=now;}
        if(++frames>180)return exit(peer,1008);
        let msg;
        try {msg=JSON.parse(data.toString());}
        catch{return exit(peer,1007);}
        if(!peer.player) {
          // Mounted sessions already passed the adult check at the realm.
          if(msg?.type!=='join'||(!config.bridge&&msg.age18!==true))return exit(peer,1008);
          const old=players.get(peer.owner);
          if(!old&&players.size>=CAP)return exit(peer,4016);
          const selected=config.bridge?.select(peer,msg);
          if(config.bridge&&!selected)return exit(peer,4004);
          if(selected?.claim && !selected.claim())return exit(peer,4016);
          if(old)exit(old,4001);
          clearTimeout(deadline);
          peer.key=selected?.key??peer.owner;
          // Resolve the prior slot once, then commit the new identity and save
          // in one transaction. Never create an empty profile on an import error.
          let imported=null;
          if(selected&&!selected.claim&&!store.read(peer.key)) {
            try {imported=selected.load();}catch{return exit(peer,4011);}
            if(!imported)return exit(peer,4011);
          }
          try {
            store.atomic(()=>{
              if(imported)store.importNew(peer.key,imported);
              const {id,saved}=store.hero(peer.key);
              if(selected&&!saved)throw Error('Incomplete imported slot');
              peer.player=join(world,id,saved,entrant(msg,id));
              if(selected?.siblings)shareCatalog(peer.player,selected.siblings());
              store.save(id,persist(peer.player));
            });
          } catch {
            // The transaction has already rolled back. A malformed slot
            // must neither evict other accounts nor be checkpointed on exit.
            if(peer.player){
              leave(world,peer.player.id);
              store.release?.(peer.player.id);
              peer.player=null;
            }
            return exit(peer,4011);
          }
          players.set(peer.owner,peer);
          return;
        }
        const input=intent(msg);
        if(!input || (input.type==='act'&&++acts>24))return;
        const prior=peer.player.actionAt;
        command(world,peer.player.id,input);
        if(input.type==='act'&&economic.has(input.action)&&peer.player.actionAt!==prior)
          dirty.add(peer.player);
      }));
    });
  }
  function broadcast() {
    const events=drain(world);
    for(const peer of players.values()) {
      const p=peer.player,s=peer.socket;
      if(s.readyState!==WebSocket.OPEN)continue;
      if(s.bufferedAmount>512*1024){exit(peer,1013);continue;}
      const state=snapshot(world,p.id);
      state.online+=config.away?.()||0;
      const message={type:'state',state,events:events.filter(e=>inView(e,p)&&estateAudience(world,p,e))};
      s.send(JSON.stringify(message,wireNumber));
    }
  }
  let last=performance.now(),debt=0,counter=0;
  function advance() {
    const now=performance.now();
    debt+=Math.max(0,Math.min(.05,(now-last)/1000));
    last=now;
    if(!players.size){advanceSiege(world,debt);advanceHarbor(world,debt);debt=0;return;}
    let send=false;
    while(debt>=STEP) {
      debt-=STEP;
      tick(world,STEP);
      if(++counter%2===0)send=true;
    }
    // Save both participants in one transaction before the result is shown.
    if(world.duelCheckpoint||world.rewardCheckpoint){
      checkpoint();delete world.duelCheckpoint;delete world.rewardCheckpoint;
    }
    if(send&&dirty.size)store.atomic(()=>{for(const p of dirty)savePlayer(p);});
    if(send)broadcast();
  }
  function checkpoint() {
    if(!players.size)return;
    store.atomic(()=>{for(const {player:p} of players.values())savePlayer(p);});
  }
  function heartbeat() {
    for(const peer of players.values()) {
      if(Date.now()>=peer.expires){exit(peer,4010);continue;}
      if(!peer.alive){peer.socket.terminate();continue;}
      peer.alive=false;
      peer.socket.ping();
    }
  }
  const schedule=(fn,ms)=>setInterval(()=>run(fn),ms).unref();
  const timers=[schedule(advance,16),schedule(checkpoint,5000),
    schedule(()=>{if(store.sync)for(const {player} of players.values())store.sync(player);},1000),
    schedule(heartbeat,10000),schedule(()=>store.reap(),60000)];
  function stop(){
    if(stopping)return;
    stopping=true;
    timers.forEach(clearInterval);
    try {if(!failed)checkpoint();}
    finally {
      for(const client of ws.clients)client.terminate();
      ws.close();
      store.close();
    }
  }
  async function handle(req,res) {
    try {
      if(failed||stopping)throw Error('Service paused');
      await web.handle(req,res);
    } catch {
      if(!res.headersSent)res.writeHead(503,{'Cache-Control':'no-store'});
      res.end();
    }
  }
  return {handle,upgrade,disconnect,stop,size:()=>players.size,has:owner=>players.has(owner),
    healthy:()=>!failed&&!stopping};
}
