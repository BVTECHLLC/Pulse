import {randomBytes,randomInt} from 'node:crypto';
import {createTrack,TRACKS} from '../src/shared/tracks.js';
import {createKart,inputForAI,stepKart,simulatePickups,stepGates,activateItem,
  resolveKartCollisions,stepObstacles,LAPS,RACERS,ITEM_GATES,KART_COLORS} from '../src/shared/sim.js';

export const LIMIT=8, REJOIN_MS=90000, DT=1/30;
const FINISH_GRACE=45, MAX_RACE=450;
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code=()=>Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join('');
const cleanName=v=>typeof v==='string'?v.replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,16)||'Guest':'Guest';
export const validTrack=t=>typeof t==='string'&&Object.hasOwn(TRACKS,t);

export function newRoom(rooms,msg,now){
  let key;
  do{key=code();}while(rooms.has(key));
  const trackId=validTrack(msg.track)?msg.track:'coast';
  const room={code:key,public:msg.public===true||msg.type==='quick',trackId,track:createTrack(trackId),
    host:null,phase:'lobby',connections:new Set(),players:[],inputs:new Map(),seconds:0,
    countdownEnd:0,finishSeconds:0,obstacles:[],gateTimers:ITEM_GATES.map(()=>0),lastActive:now,tick:0};
  rooms.set(key,room);
  return room;
}

export function listings(rooms){
  const result=[];
  for(const r of rooms.values()){
    if(!r.public||r.phase!=='lobby'||!r.connections.size||r.connections.size>=LIMIT)continue;
    const host=r.players.find(k=>k.id===r.host);
    if(host)result.push({room:r.code,track:r.trackId,players:r.connections.size,limit:LIMIT,host:host.name});
  }
  return result.sort((a,b)=>b.players-a.players);
}

export function addPlayer(r,id,msg){
  // Keep a lobby seat for a reconnecting browser unless a live player needs it.
  if(r.players.length>=LIMIT){
    const absent=r.players.filter(k=>k.disconnected).sort((a,b)=>a.dcAt-b.dcAt)[0];
    if(!absent)return;
    r.players.splice(r.players.indexOf(absent),1);
  }
  const k=createKart(id,cleanName(msg.name),msg.avatar,msg.color,r.players.length,r.track,msg.kit);
  k.token=randomBytes(24).toString('base64url');
  r.players.push(k);
  return k;
}

export function editPlayer(r,id,msg){
  const i=r.players.findIndex(k=>k.id===id);
  if(i<0)return;
  const old=r.players[i];
  const k=createKart(id,cleanName(msg.name??old.name),msg.avatar??old.avatar,msg.color??old.color,
    i,r.track,msg.kit??old.kit);
  k.token=old.token;
  r.players[i]=k;
}

export function resetGrid(r,race,now){
  r.track=createTrack(r.trackId);
  r.obstacles=[];r.seconds=0;r.finishSeconds=0;r.tick=0;
  r.phase=race?'countdown':'lobby';r.countdownEnd=race?now+3500:0;
  r.gateTimers=ITEM_GATES.map(()=>0);
  r.players=r.players.filter(k=>k.token).sort((a,b)=>Number(!!a.disconnected)-Number(!!b.disconnected))
    .map((k,i)=>{
      const fresh=createKart(k.id,k.name,k.avatar,k.color,i,r.track,k.kit);
      fresh.token=k.token;
      if(k.disconnected)Object.assign(fresh,{ai:true,disconnected:true,dcAt:k.dcAt});
      return fresh;
    });
  r.inputs.clear();
  if(!race)return;
  const available=RACERS.map((_,i)=>i).filter(i=>!r.players.some(k=>k.avatar===i));
  while(r.players.length<LIMIT){
    const i=r.players.length,avatar=available.splice(randomInt(available.length),1)[0];
    const k=createKart('bot'+i,RACERS[avatar].name+' AI',avatar,(i+3)%KART_COLORS.length,i,r.track);
    k.ai=true;r.players.push(k);
  }
}

// A racing kart stays in the standings when its driver drops, including after
// the rejoin window closes. A rematch only carries over reclaimable racers.
export function expireSeats(r,now){
  const expired=k=>k.disconnected&&k.token&&now-k.dcAt>=REJOIN_MS;
  if(r.phase==='lobby')r.players=r.players.filter(k=>!expired(k));
  else for(const k of r.players)if(expired(k))k.token=null;
  return !r.players.some(k=>k.token);
}

const publicKart=k=>({
  id:k.id,name:k.name,avatar:k.avatar,color:k.color,kit:k.kit,disconnected:!!k.disconnected,
  x:+k.x.toFixed(3),z:+k.z.toFixed(3),heading:+k.heading.toFixed(3),speed:+k.speed.toFixed(2),
  steer:+k.steer.toFixed(2),s:+k.s.toFixed(2),progress:+k.progress.toFixed(2),laps:k.laps,
  completed:k.completed,finishTime:k.finishTime,boostTimer:k.boostTimer,shieldTimer:k.shieldTimer,
  spinTimer:k.spinTimer,driftCharge:k.driftCharge,drifting:k.drifting,item:k.item,
  overdriveTimer:k.overdriveTimer,itemSerial:k.itemSerial,useSerial:k.useSerial,usedItem:k.usedItem,
  hitSerial:k.hitSerial,ai:k.ai,emote:k.emoteTimer>0?k.emote:''
});
function remaining(r){
  if(!r.finishSeconds)return null;
  return Math.max(0,Math.min(MAX_RACE,r.finishSeconds+FINISH_GRACE)-r.seconds);
}
export function snapshot(r,now){
  const roster=r.phase==='lobby'?r.players.filter(k=>r.connections.has(k.id)):r.players;
  return {type:'state',room:r.code,public:r.public,online:r.connections.size,limit:LIMIT,
    track:r.trackId,host:r.host,phase:r.phase,countdown:r.phase==='countdown'?Math.max(0,(r.countdownEnd-now)/1000):0,
    seconds:r.seconds,laps:LAPS,players:roster.map(publicKart),obstacles:r.obstacles,
    gates:r.gateTimers.map(t=>+t.toFixed(2)),finishSeconds:r.finishSeconds,
    finishRemaining:r.phase==='finished'?0:remaining(r)};
}

// A human finishing starts the spectator window. Fast bots cannot eliminate
// slower friends while everyone is still racing. Finished karts cannot interact.
export function stepRoom(r,now){
  if(r.phase==='countdown'&&now>=r.countdownEnd)r.phase='racing';
  if(r.phase!=='racing')return;
  r.seconds+=DT;
  stepGates(r.gateTimers,DT);
  for(const k of r.players){
    if(k.completed)continue;
    const held=r.inputs.get(k.id);
    const input=k.ai?inputForAI(k,r.track,r.seconds,r.players):held&&now-held.at<=750?held:{};
    stepKart(k,input,DT,r.track);
    if(k.completed){
      k.finishTime=r.seconds;k.item=null;k.drifting=false;k.emoteTimer=0;
      if(!r.finishSeconds&&!k.ai)r.finishSeconds=r.seconds;
      continue;
    }
    simulatePickups(k,r.track,r.seconds,Math.random,r.players,r.gateTimers);
    if(input.item){activateItem(k,r.players,r.seconds,r.obstacles);input.item=false;}
    if(k.ai&&k.item&&Math.random()<.007)activateItem(k,r.players,r.seconds,r.obstacles);
  }
  resolveKartCollisions(r.players);
  r.obstacles=stepObstacles(r.obstacles,r.players,DT);
  if(r.seconds>=MAX_RACE||remaining(r)===0||r.players.every(k=>k.completed))r.phase='finished';
}
