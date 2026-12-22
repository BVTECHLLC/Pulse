import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {WebSocketServer,WebSocket} from 'ws';
import {NET_PROTOCOL} from '../src/shared/sim.js';
import {LIMIT,REJOIN_MS,DT,newRoom,addPlayer,editPlayer,expireSeats,listings,resetGrid,
  snapshot,stepRoom,validTrack} from './race.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const DIST=path.join(ROOT,'dist');
const PORT=Number(process.env.PORT)||3108;
const MAX_ROOMS=80,MAX_CLIENTS=150;
const parseCode=v=>typeof v==='string'?v.toUpperCase().trim():'';
function send(ws,msg){
  if(ws.readyState!==WebSocket.OPEN)return;
  if(ws.bufferedAmount>1024*1024){ws.terminate();return;}
  ws.send(typeof msg==='string'?msg:JSON.stringify(msg));
}
const fail=(ws,message)=>send(ws,{type:'error',message});

// Each instance owns its timers, connections and physics. Tests use a loopback
// port and the same tick loop with a controlled clock.
export function createVoltServer({clock=Date.now,manual=false}={}){
  const rooms=new Map(), peers=new Map(), ipCounts=new Map();
  let nextId=1;
  function broadcast(r,now=clock()){
    if(!r.connections.size)return;
    const packet=JSON.stringify(snapshot(r,now));
    for(const id of r.connections){
      const peer=peers.get(id);
      if(peer?.room===r.code)send(peer.ws,packet);
    }
  }
  let priorDirectory='';
  function updateDirectory(){
    const packet=JSON.stringify({type:'rooms',rooms:listings(rooms)});
    if(packet===priorDirectory)return;
    priorDirectory=packet;
    for(const peer of peers.values())if(peer.browsing)send(peer.ws,packet);
  }
  function connect(peer,r,k){
    const now=clock();
    peer.room=r.code;peer.browsing=false;
    k.disconnected=false;k.ai=false;k.dcAt=0;
    // A player can reclaim a kart that crossed the line while under AI control.
    if(k.completed&&r.phase==='racing'&&!r.finishSeconds)r.finishSeconds=r.seconds;
    r.lastActive=now;r.inputs.delete(k.id);r.connections.add(k.id);
    if(!r.connections.has(r.host))r.host=k.id;
    send(peer.ws,{type:'joined',id:k.id,room:r.code,token:k.token,public:r.public});
    broadcast(r,now);updateDirectory();
  }
  function leave(peer,dropped=false){
    const r=rooms.get(peer.room),id=peer.ws._pid;
    peer.room=null;
    if(!r)return;
    r.connections.delete(id);r.inputs.delete(id);
    const k=r.players.find(k=>k.id===id);
    if(k){
      if(dropped||r.phase!=='lobby'){
        k.disconnected=true;k.ai=true;k.dcAt=clock();
        if(!dropped)k.token=null;
      }else r.players.splice(r.players.indexOf(k),1);
    }
    if(r.host===id)r.host=r.connections.values().next().value??null;
    if(!r.players.some(p=>p.token))rooms.delete(r.code);
    else broadcast(r);
    updateDirectory();
  }
  function rejoin(peer,msg){
    const ws=peer.ws,r=rooms.get(parseCode(msg.room));
    const k=typeof msg.token==='string'&&msg.token&&r?.players.find(p=>p.token===msg.token);
    if(!k||(k.disconnected&&clock()-k.dcAt>=REJOIN_MS))
      return fail(ws,'Could not rejoin that race. The seat may have expired.');
    if(peer.room&&peer.room!==r.code)leave(peer);
    if(peer.room&&ws._pid!==k.id)return fail(ws,'Leave this room before reclaiming another seat.');
    // The old tab can close *after* its replacement is driving. Install the
    // new owner first, then ignore all late messages and closes on the old one.
    const old=peers.get(k.id);
    peers.delete(ws._pid);ws._pid=k.id;peers.set(k.id,peer);
    if(old&&old!==peer)old.ws.close(4001,'Seat reclaimed');
    connect(peer,r,k);
  }
  function enter(peer,msg){
    const ws=peer.ws,now=clock();
    let r;
    if(msg.type==='join'){
      r=rooms.get(parseCode(msg.room));
      if(!r)return fail(ws,'Room not found. Check the five-character code.');
      if(r.phase!=='lobby')return fail(ws,'This race has started. Ask the host for the next round.');
      if(r.connections.size>=LIMIT)return fail(ws,'That race room is full.');
    }
    if(msg.type==='quick'){
      const first=listings(rooms)[0];
      if(first)r=rooms.get(first.room);
    }
    if(peer.room&&r?.code===peer.room){
      const existing=r.players.find(k=>k.id===ws._pid);
      if(existing)return connect(peer,r,existing);
    }
    if(!r&&rooms.size>=MAX_ROOMS)return fail(ws,'The arcade is busy. Please try again.');
    if(peer.room)leave(peer);
    if(!r)r=newRoom(rooms,msg,now);
    const k=addPlayer(r,ws._pid,msg);
    if(!k)return fail(ws,'That race room is full.');
    connect(peer,r,k);
  }
  function message(ws,buf,binary){
    const id=ws._pid,peer=peers.get(id);
    if(binary||peer?.ws!==ws)return;
    let msg;
    try{msg=JSON.parse(buf.toString());}catch{return;}
    if(!msg||typeof msg.type!=='string')return;
    const now=clock(),r=rooms.get(peer.room);
    if(msg.type==='input'){
      if(!r||r.phase!=='racing'||now-peer.lastInput<22)return;
      const k=r.players.find(k=>k.id===id);
      if(!k||k.completed)return;
      peer.lastInput=now;r.lastActive=now;
      // A quick tap must survive a following input frame before the physics tick.
      const previous=r.inputs.get(id);
      r.inputs.set(id,{at:now,gas:msg.gas===true,brake:msg.brake===true,drift:msg.drift===true,
        steer:Number.isFinite(msg.steer)?Math.max(-1,Math.min(1,msg.steer)):0,
        item:msg.item===true||!!(previous?.item&&now-previous.at<=750)});
      return;
    }
    if(now-peer.windowStart>=1000){peer.windowStart=now;peer.requests=0;}
    if(++peer.requests>24){ws.close(1008,'Too many lobby requests');return;}
    if(msg.type==='list'){
      peer.browsing=!peer.room;
      return send(ws,{type:'rooms',rooms:listings(rooms)});
    }
    if(msg.type==='leave'){leave(peer);return send(ws,{type:'left'});}
    if(['create','join','quick','rejoin'].includes(msg.type)){
      if(msg.protocol!==NET_PROTOCOL)return fail(ws,'A game update is available. Refresh VOLT RUSH on both devices.');
      if(msg.type==='rejoin')return rejoin(peer,msg);
      return enter(peer,msg);
    }
    if(!r)return;
    r.lastActive=now;
    if(msg.type==='emote'){
      const k=r.players.find(k=>k.id===id);
      if(k&&r.phase==='racing'&&!k.completed&&['gg','wow','nice'].includes(msg.emote)){
        k.emote=msg.emote;k.emoteTimer=2;
      }
      return;
    }
    if(msg.type==='kit'&&r.phase==='lobby')editPlayer(r,id,msg);
    else if(id!==r.host)return;
    else if(msg.type==='track'&&r.phase==='lobby'&&validTrack(msg.track)){
      r.trackId=msg.track;resetGrid(r,false,now);
    }else if(msg.type==='start'&&r.phase==='lobby')resetGrid(r,true,now);
    else if(msg.type==='rematch'&&r.phase==='finished')resetGrid(r,false,now);
    else return;
    broadcast(r,now);updateDirectory();
  }
  const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.ico':'image/x-icon','.woff2':'font/woff2','.ttf':'font/ttf','.webp':'image/webp'};
  const app=http.createServer((req,res)=>{
    let url;
    try{url=new URL(req.url||'/','http://localhost');}catch{res.writeHead(400);return res.end();}
    if(url.pathname==='/kart/health'){res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});return res.end(JSON.stringify({ok:true,build:"world-tour-1",protocol:NET_PROTOCOL,rooms:rooms.size,connections:peers.size,uptime:Math.round(process.uptime())}));}
    if(url.pathname!=='/kart'&&!url.pathname.startsWith('/kart/')){res.writeHead(404);return res.end('Not found');}
    let sub=url.pathname.slice('/kart'.length);
    if(!sub||sub==='/')sub='/index.html';
    let file;
    try{file=path.resolve(DIST,'.'+decodeURIComponent(sub));}catch{res.writeHead(400);return res.end();}
    if(file.includes('\0')){res.writeHead(400);return res.end();}
    if(!file.startsWith(DIST+path.sep)){res.writeHead(403);return res.end('Forbidden');}
    if(!fs.existsSync(file)||!fs.statSync(file).isFile()){
      if(!sub.includes('.'))file=path.join(DIST,'index.html');
      else {res.writeHead(404);return res.end('Not found');}
    }
    if(!fs.existsSync(file)){res.writeHead(503);return res.end('Run npm run build first.');}
    res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream',
      'cache-control':file.includes('/assets/')?'public,max-age=31536000,immutable':'no-cache',
      'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'});
    fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  });
  const wss=new WebSocketServer({noServer:true,maxPayload:800,perMessageDeflate:false});
  app.on('upgrade',(req,socket,head)=>{
    let pathname;try{pathname=new URL(req.url||'/',`http://${req.headers.host}`).pathname;}catch{socket.destroy();return;}
    if(pathname!=='/kart/ws'||peers.size>=MAX_CLIENTS){socket.destroy();return;}
    // Same-site browser Origin enforcement. Explicit override for controlled reverse-proxy setups.
    const origin=req.headers.origin,host=String(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();
    if(origin){try{if(new URL(origin).host!==host && process.env.ALLOW_CROSS_ORIGIN!=='true' && !(process.env.NODE_ENV!=='production' && ['localhost','127.0.0.1'].includes(new URL(origin).hostname))){socket.destroy();return;}}catch{socket.destroy();return;}}
    const ip=String(req.headers['x-real-ip']||req.socket.remoteAddress||'unknown').slice(0,100);
    // Allow an eight-person room and a reconnect per seat on the same Wi-Fi.
    if((ipCounts.get(ip)||0)>=16){socket.destroy();return;}
    wss.handleUpgrade(req,socket,head,ws=>{ws.ip=ip;wss.emit('connection',ws,req);});
  });
  wss.on('connection',ws=>{
    const pid='p'+(nextId++).toString(36);
    ws._pid=pid;ws.isAlive=true;
    peers.set(pid,{ws,room:null,browsing:false,lastInput:-Infinity,windowStart:clock(),requests:0});
    ipCounts.set(ws.ip,(ipCounts.get(ws.ip)||0)+1);
    ws.on('pong',()=>{ws.isAlive=true;ws._warned=false;});
    ws.on('message',(buf,binary)=>message(ws,buf,binary));
    ws.on('error',()=>{});
    ws.on('close',()=>{
      const peer=peers.get(ws._pid);
      if(peer?.ws===ws){leave(peer,true);peers.delete(ws._pid);}
      const left=(ipCounts.get(ws.ip)||1)-1;
      if(left)ipCounts.set(ws.ip,left);else ipCounts.delete(ws.ip);
    });
    send(ws,{type:'welcome',id:pid,protocol:NET_PROTOCOL});
  });

  let last=clock(),acc=0,lastSweep=last;
  function tick(){
    const now=clock();
    acc+=Math.max(0,Math.min(.15,(now-last)/1000));last=now;
    if(now-lastSweep>=1000){
      lastSweep=now;
      for(const [code,r] of rooms){
        if(expireSeats(r,now)){rooms.delete(code);continue;}
        if(now-r.lastActive>12*60*60*1000){
          for(const id of r.connections)peers.get(id)?.ws.close(4000,'Room expired');
          rooms.delete(code);
        }
      }
      updateDirectory();
    }
    while(acc>=DT){
      for(const r of rooms.values()){
        if(r.phase!=='countdown'&&r.phase!=='racing')continue;
        const before=r.phase;
        stepRoom(r,now);
        if((++r.tick%2===0||before!==r.phase)&&r.connections.size)broadcast(r,now);
      }
      acc-=DT;
    }
  }
  function heartbeat(){
    for(const client of wss.clients){
      if(!client.isAlive){
        if(client._warned){client.terminate();continue;}
        client._warned=true;
      }
      client.isAlive=false;
      if(client.readyState===WebSocket.OPEN)client.ping();
    }
  }
  const loop=manual?null:setInterval(tick,1000/30);
  const keepAlive=setInterval(heartbeat,30000).unref();
  app.once('close',()=>{clearInterval(loop);clearInterval(keepAlive);wss.close();});
  return {app,rooms,tick,close(){
    for(const client of wss.clients)client.terminate();
    return new Promise(resolve=>app.close(resolve));
  }};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {app}=createVoltServer();
  app.listen(PORT,process.env.HOST||'0.0.0.0',()=>console.log(`VOLT RUSH ready: port ${app.address().port}`));
}
