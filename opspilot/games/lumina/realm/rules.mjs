import {ionaKit,ionaStance} from '../vale/iona-kit.js';
import {shoreVictory,shoreBook} from '../vale/shoreBook.js';
import {randomInt} from 'node:crypto';
import {settlements} from './settlements.mjs'
import {risky} from '../vale/frontier.js'
import {sailing,channel,pace,bonus} from '../vale/tides.js';
import {tideRealm} from './crew.mjs';
import {walkable,region} from '../vale/atlas.js';
import {nearest} from '../vale/points.js';
import {types,spawns,GATES,NODES,GUARDIANS,POWERS,MISSIONS,PRIME,ZONES,sanctuary,passGate,arenaSafe} from '../vale/luminaConfig.js';
import {wornLook} from '../vale/kin.js';
import {CLASSES,basicReach,shoreSpells} from '../vale/classes.js';
import {worldMaps as islands,islandPoints} from '../vale/archipelago.js';
import {createFarm,farmAct,farmBonus} from '../vale/hearth.js';
import {gardenReach} from '../vale/fieldwork.js';
import {economy,mirrorWallet} from './economy.mjs';

// The fixed simulation step is independent of client input frequency.
const FRAME = 50, SPELL_REACH = 7;
const near = (p,x,y,r) => Math.hypot(p.x-x,p.y-y) <= r;
const role = p => CLASSES[p.job??0];
const maxHp = p => role(p).hp + (p.level - 1) * 8;
const classAt = p => Math.max(p.attackedAt||0,p.hurtAt||0) + 5000;
const canClass = (p,now) => (Object.hasOwn(islands,p.zone)||['field','coast'].includes(p.zone)) && sanctuary(p) && classAt(p)<=now;
const slotKeys = ['skillA','skillB','ultimate'];
const isFieldSpell = action => typeof action==='string'&&Object.hasOwn(shoreSpells,action);
const fieldDeadline = (p,action) => p.tasks?.fieldSpells?.[action]||0;
const comboNow = (p,now) => p.comboUntil>now?p.combo:0;
const chargeKey = p => p.zone==='arena'?'duelCharge':'charge';
const chargeNow = p => p[chargeKey(p)]||0;
const gainCharge = (p,n) => { p[chargeKey(p)] = Math.min(100,chargeNow(p)+n); };
// Preserve world HP on the character. Convert each Halo Court attack
// and heal to a fraction of its recipient's level-one health pool.
const duelUnits=(p,n)=>Math.round(n*maxHp(p)/role(p).hp);
const xpNeeded = p => 100 + (p.level - 1) * (p.coast?40:35);
const canStand = (p,x,y) => sailing(p)?channel(x,y):walkable(x,y,p.zone) && passGate(x,y,p.zone,p.keys);
const keyName = n => GUARDIANS.find(k=>k.tier===n)?.key || 'Keystone';
const sealed = n => 'Sealed by Ancient Light — Requires '+keyName(n);
const guardian = id => GUARDIANS.find(k=>k.id===id);
const canEngage = (m,p) => !m.tier || p.keys>=m.tier-1;
const gateFor = id => GATES.find(g=>g.id===id);
const powerOf = id => POWERS.find(a=>a.id===id);
const arenaExit = GATES.find(g=>g.zone==='arena');
const inRing = p => p.zone==='arena' && p.pvp && !arenaSafe(p.x,p.y);
const experienceCap = 20;

function award(p,xp,gold) {
  p.gold += gold;
  p.xp += xp;
  while (p.xp >= xpNeeded(p) && (p.coast || p.level < experienceCap)) {
    p.xp -= xpNeeded(p);
    p.level++;
    p.hp = maxHp(p);
    p.wounds=null;
  }
  p.xp = Math.min(p.xp, xpNeeded(p));
}

function districtWeapon(p){
 return ['willow','brass','dusk'].includes(p.zone)?p.tasks?.camp?.gun||'Knife':p.tasks?.tides?.weapon
}
// Friendly duels have a separate resolve meter. Nothing from the match is
// written into either character, the expedition kill ledger or Halo Court.
const spars=new WeakMap();
function sparView(p,now){
 const m=spars.get(p);
 if(!m)return;
 const i=m.a===p?0:1,other=i?m.a:m.b;
 const card={token:m.token,id:other.id,name:other.name,seconds:Math.max(0,Math.ceil((m.until-now)/1000))};
 if(!m.round)return {...card,state:i?'offer':'waiting'};
 const seat=m.round[i],rival=m.round[1-i];
 return {...card,state:'fight',hp:seat.hp,other:rival.hp,guard:rival.ward>now,
  wait:Math.max(0,Math.ceil((m.ready-now)/1000)),shield:seat.ward>now,
  burst:Math.max(0,Math.ceil((seat.burst-now)/1000)),ward:Math.max(0,Math.ceil((seat.block-now)/1000))};
}
function shoreDuels(online,store,tell){
 let serial=0;
 const next=new WeakMap();
 const foot=(p,now)=>p&&online.get(p.id)===p&&p.expires>now&&p.hp>0&&!p.ride&&!sailing(p)&&p.zone!=='arena'&&!risky(p);
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function end(m,msg,winner){
  if(!m)return;
  for(const p of [m.a,m.b]){
   spars.delete(p);
   if(online.get(p.id)===p)tell(p,winner?(winner===p?'You win!':'Defeat · '+winner.name+' wins'):msg,'quest');
  }
 }
 function live(p,now){
  const m=spars.get(p);
  if(!m)return;
  const {a,b}=m;
  if(now>=m.until){
   if(!m.round)return end(m,'Duel invitation expired.');
   const diff=m.round[0].hp-m.round[1].hp;
   return end(m,'Time · Draw',diff===0?null:diff>0?a:b);
  }
  if(!foot(a,now)||!foot(b,now)||a.zone!==m.zone||b.zone!==m.zone||distance(a,b)>(m.round?26:14))
   return end(m,'Duel closed · stay together on foot.');
  return m;
 }
 function act(p,msg,now){
  if(store.offline)return;
  const {op}=msg,m=live(p,now);
  if(op==='invite'){
   if(m||now<(next.get(p)||0))return;
   const q=online.get(msg.id);
   if(!foot(p,now)||!foot(q,now)||p===q||q.zone!==p.zone||distance(p,q)>14||live(q,now))
    return tell(p,'Choose a free rival on foot within 14 m.');
   next.set(p,now+6000);
   const match={token:++serial,a:p,b:q,zone:p.zone,until:now+20000};
   spars.set(p,match);spars.set(q,match);
   return;
  }
  if(!m||m.token!==msg.token)return;
  if(op==='cancel')return end(m,m.round?'Sparring ended.':'Invitation closed.');
  if(!m.round){
   if(m.b!==p)return;
   if(op==='no')return end(m,'Duel declined.');
   if(op!=='yes')return;
   m.round=[0,1].map(()=>({hp:100,reload:0,ward:0,block:0,burst:0}));
   m.ready=now+2500;m.until=m.ready+90000;
   return;
  }
  if(now<m.ready)return;
  const i=p===m.a?0:1,q=i?m.a:m.b,seat=m.round[i],rival=m.round[1-i];
  if(seat.reload>now)return;
  if(op==='ward'&&seat.block<=now){
   seat.ward=now+940;seat.block=now+3900;seat.reload=now+350;
   return;
  }
  const burst=op==='burst';
  if(op!=='strike'&&!burst||burst&&seat.burst>now)return;
  const reach=burst?9:4.5;
  if(distance(p,q)>reach){
   seat.reload=now+420;
   return tell(p,'Move within '+reach+' m.');
  }
  seat.reload=now+(burst?900:585);
  if(burst)seat.burst=now+4000;
  seat.attack=now;
  if(rival.ward>now){
   tell(p,'Blocked!');tell(q,'Guard held!');return;
  }
  const amount=burst?25:13;
  rival.hp=Math.max(0,rival.hp-amount);
  if(!rival.hp)return end(m,'',p);
  tell(q,'−'+amount+' resolve','hurt');
  tell(p,'−'+amount+' resolve','hit');
 }
 return {live,act,leave:p=>end(spars.get(p),'Duel closed · opponent left.')};
}

function publicView(p,now) {
  const match=spars.get(p),i=match?.a===p?0:1,seat=match?.round?.[i];
  const swing=seat?.attack+340>now;
  const state = p.attackedAt+340>now && (p.targetId||p.targetPlayerId||p.castFx) ? 'attack' : p.waveAt+1300>now ? 'wave' : p.moving ? 'walk' : 'idle';
  return {id:p.id,name:p.name,palette:p.palette,zone:p.zone||'field',gear:p.gear||0,
    ...wornLook(p),job:p.job??0,weapon:districtWeapon(p),gem:p.tasks?.tides?.gem,ride:p.ride,skiff:sailing(p),voice:p.voiceUntil>now?p.voice:undefined,
    ...(p.castFx?.at+1200>now?{castFx:p.castFx}:{}),
    ...(p.mendUntil>now?{mendUntil:p.mendUntil}:{}),
    ...(p.guardUntil>now?{guardUntil:p.guardUntil}:{}),
    hero:p.hero??0,hair:p.hair??0,skin:p.skin??0,power:p.power||'flare',
    ...(p.shieldUntil>now?{shieldUntil:p.shieldUntil}:{}),
    ...(p.dashAt+500>now?{dashAt:p.dashAt}:{}),
    ...(p.flareAt+700>now?{flareAt:p.flareAt}:{}),
    ...(p.pvp?{pvp:true}:{}),
    ...(p.targetPlayerId&&state==='attack'?{targetPlayerId:p.targetPlayerId}:{}),
    sprint:!!(p.sprint&&p.moving),jumpAt:p.jumpAt||0,targetId:p.targetId||null,
    companion:p.quest===3 && p.mining>=2 && p.fishing>=2 ? (p.pearl ? 2 : 1) : 0,
    x:+p.x.toFixed(3),y:+p.y.toFixed(3),hp:p.hp,maxHp:maxHp(p),level:p.level,state,
    ...(swing?{state:'attack',targetPlayerId:(i?match.a:match.b).id}:{}),
    ...(seat?.ward>now?{guardUntil:seat.ward}:{})};
}
// Only the active traveler sees their escort. Never include the Harbor
// catalog, per-character quest progress or combat timers in publicView.
function shoreEscort(p) {
  const h=p.atlas?.harbor;
  if(!h || p.zone==='arena' || risky(p) || spars.has(p) || ionaStance(h)==='rest')return;
  return {catalog:h.catalog,level:p.level,maxHp:maxHp(p)};
}
function privateView(p,now) {
  const {gold,xp,quest,scale,ore,fish,pearl,mining,fishing,mineAt,fishAt,
    essence=0,shard=0,potion=3,kills=0,drake=0,golem=0,crafting=0,contract=-1,spellAt=0,healAt=0} = p;
  const h=p.atlas?.harbor;
  const harbor=h?{zone:h.zone||'harbor',quests:Object.keys(h.claims||{}).length,
    bosses:Object.keys(h.bosses||{}).filter(k=>!Object.hasOwn(shoreBook,k)).length,town:h.town||0}:undefined;
  const escort=shoreEscort(p);
  const iona=escort?{stance:ionaStance(escort),crowned:!!h.catalog['bell:finale'],
    cast:p.ionaCast?.at>now-650?p.ionaCast:undefined}:undefined;
  return {...publicView(p,now),iona,coast:p.coast||'harbor',harbor,faceX:p.faceX,faceY:p.faceY,bite:p.cast,...(p.farm?{farm:p.farm}:{}),gold,xp,xpNeeded:xpNeeded(p),quest,ack:p.ack??0,
    charge:chargeNow(p),combo:comboNow(p,now),classAt:classAt(p),canClass:canClass(p,now),
    skillAAt:p.skillAAt||0,skillBAt:p.skillBAt||0,ultimateAt:p.ultimateAt||0,
    rimeAt:fieldDeadline(p,'rime'),galeAt:fieldDeadline(p,'gale'),mendAt:fieldDeadline(p,'mend'),
    keys:p.keys??0,prime:p.prime??0,powerAt:p.powerAt||0,
    drops:p.drops??[],nodes:p.nodes??{},tasks:p.tasks??{},pvp:!!p.pvp,
    region:region(p.x,p.y,p.zone),safe:!risky(p)&&sanctuary(p),spellAt,healAt,kills,drake,golem,crafting,contract,
    inventory:{scale,ore,fish,pearl,essence,shard,potion},essence,shard,potion,mining,fishing,mineAt,fishAt};
}
function enemyView(m) {
  const {id,kind,name,zone,x,y,maxHp,range,boss,windupAt} = m;
  const {hp,respawnAt} = m.record;
  return {id,kind,name,zone,x:+x.toFixed(3),y:+y.toFixed(3),hp,maxHp,alive:hp>0,windupAt,respawnAt,
    range:windupAt&&m.replyRange||range,boss};
}

export function createRealm(store,away=()=>0) {
  const online = new Map();
  const world = store.world();
  world.encounters ||= {};
  // Keep the pre-expansion stag row and hit ledger. Other creatures use
  // stable spawn IDs and their own hit timestamps in the same transaction.
  const monsters = spawns.map(([id,x,y,zone='field']) => {
    const kind = id.replace(/\d+$/,'');
    const def = types[kind];
    const record = id === 'stag' ? world : (world.encounters[id] ??=
      {spawn:1,hp:def.hp,respawnAt:0,lastHit:0,hits:{}});
    // A migrated guardian may have moved to another room since its last hit.
    // Preserve its health and respawn clock. Only free-moving enemies keep
    // coordinates, and only inside the current leash.
    if (def.boss && id!=='stag' && record.x!==undefined && (record.x!==x || record.y!==y)) {
      record.x=x;
      record.y=y;
      record.hits={};
    }
    const keep = !def.boss && near(record,x,y,5) && walkable(record.x,record.y,zone);
    return {id,kind,zone,x:keep?record.x:x,y:keep?record.y:y,homeX:x,homeY:y,record,tier:guardian(id)?.tier,
      name:def.name,boss:!!def.boss,range:def.range,maxHp:def.hp,windupAt:0,nextWindup:0};
  });
  const inReach = (m,p) => m.zone === p.zone && m.record.hp>0 && canEngage(m,p) && !sanctuary(p) &&
    near(p,m.x,m.y,m.windupAt&&m.replyRange||m.range);
  let nextRecovery = 0, nextSave = 0, step = 0;
  const read = id => online.get(id) || store.player(id);
  const tell = (p,msg,kind='info') => p.socket?.send({type:'toast',kind,msg});
  function announce(p,msg,kind,omitSelf=false) {
    for (const other of online.values()) {
      if (p.zone === other.zone && (!omitSelf || other!==p)) tell(other,msg,kind);
    }
  }
  const duels=shoreDuels(online,store,tell);
  const district=settlements(world,online,store,save,travel,halt,maxHp,tell);
  const tides=tideRealm(online,store,tell,save,halt);
  function save(p) { store.save(mirrorWallet(p)); p.dirty = false; }
  function halt(p) {
    p.dx = p.dy = p.inputAt = p.jumpAt = 0;
    p.sprint = p.moving = false;
    p.targetId = p.targetPlayerId = null;
    p.faceX=0; p.faceY=-1;
    p.pvp=false;
    p.shieldUntil=p.flareAt=p.dashAt=0;
    p.combo=p.comboUntil=p.guardUntil=p.mendUntil=p.duelCharge=0;
    p.ionaCast=p.castFx=p.guardSource=p.wounds=null;
  }
  function arrival(p) {
    p.zone = 'field';
    halt(p);
    const others = [...online.values()].filter(a => a.id !== p.id && a.zone === p.zone);
    // The first pair can both reach Orra by walking straight north. Keep
    // later arrivals clear of stalls, interaction prompts and other players.
    for (const y of [14,12.6,15.55,17.1,18.65,20.2]) {
      for (const x of (y===12.6?[.75,-.75,2.3,-2.3]:[0,1.55,-1.55,3.1,-3.1,4.65,-4.65])) {
        if (!walkable(x,y) || nearest({x,y,zone:'field'})) continue;
        if (others.every(a => !near(a,x,y,1.24))) {
          p.x=x; p.y=y;
          return;
        }
      }
    }
    p.x=0; p.y=14;
  }
  function arenaLobby(p) {
    halt(p);
    p.x=arenaExit.x;
    p.y=arenaExit.y;
  }
  function join(id,socket,expires,arriving=false) {
    // The transport closes the previous controller synchronously before join.
    const p = {job:0,skillAAt:0,skillBAt:0,ultimateAt:0,charge:0,hurtAt:0,hero:0,hair:0,skin:0,keys:0,prime:0,power:'flare',powerAt:0,
      tasks:{},nodes:{},drops:[],zone:'field',essence:0,shard:0,potion:3,gear:0,kills:0,drake:0,golem:0,
      crafting:0,contract:-1,spellAt:0,healAt:0,...store.player(id),socket,expires,
      ack:undefined,actionAt:0,waveAt:0,doorAt:0};
    halt(p);
    const now = Date.now();
    if (!online.size) for (const m of monsters) resetIfDue(m,now);
    const needsKeys=Object.hasOwn(ZONES,p.zone) && ZONES[p.zone].required>p.keys;
    if (!Object.hasOwn(ZONES,p.zone) || needsKeys || !canStand(p,p.x,p.y)
        || (p.zone==='field' && p.x===0 && p.y===14 && online.size)) {
      // A legacy save inside a newly gated area returns to safety with its pack.
      arrival(p);
      save(p);
    } else if (p.zone==='arena') {
      // Disconnects revoke consent. Rejoin outside the combat ring.
      arenaLobby(p);
      save(p);
    }
    if(risky(p)||district.blocked(p,p.x,p.y)){p.x=0;p.y=16;save(p)}
    if(arriving){p.skiffArrival=now+30000;p.arrivalPort=arriving;}
    online.set(id,p);
    socket.send({type:'welcome',player:privateView(p,now)});
    snapshot(now,p);
    if (needsKeys) tell(p,'Welcome back to Dawnwell. Your pack is safe. Seek Briarhart’s Keystone to reopen the mine.','quest');
  }
  function leave(id,socket) {
    const p = online.get(id);
    if (p?.socket !== socket) return;
    if (p.dirty) save(p);
    online.delete(id);
    duels.leave(p);
    if (!online.size) for (const m of monsters) m.windupAt = 0;
  }
  function snapshot(now,one) {
    // Client never receives other zones' actors, inventories, hit ledgers or claims.
    const scenes = new Map();
    for (const p of one ? [one] : online.values()) {
      const zone = p.zone;
      if (!scenes.has(zone)) {
        const players = [...online.values()].filter(o=>o.zone===zone).map(o=>publicView(o,now));
        const enemies = monsters.filter(m=>m.zone===zone).map(enemyView);
        scenes.set(zone,{type:'snapshot',town:district.scene(zone,now),spent:tides.spent(zone,now),zone,players,enemies,enemy:enemies[0],bell:!!world.bell,serverTime:now});
      }
      const view=scenes.get(zone)
      let town=view.town
      // Socket delivery is ordered. Resend the layout after a change, warp or reconnect.
      if(town&&p.socket.compactTown){
        if(p.townZone===zone&&p.layout===town.revision&&!one)town={...town,items:undefined}
        else{
          p.layout=town.revision
          town={...town,items:town.items.map(q=>q.owner&&q.owner!==p.id?{...q,stock:undefined}:q)}
        }
      }
      p.townZone=zone
      p.socket.send({...view,town,spar:sparView(p,now),online:online.size+away(),offers:tides.incoming(p,now),self:privateView(p,now)});
    }
  }

  function orra(p,now) {
    if (p.quest < 2 && p.scale > 0) {
      p.quest = 2;
      save(p);
      tell(p,'Orra · Briarhart’s scale refracts pure light. Speak again to rekindle the dawn bell.','quest');
    } else if (p.quest === 0) {
      p.quest = 1;
      save(p);
      tell(p,'Orra · Briarhart guards the Verdant Keystone to the north. Bring me a scale to light the dawn bell.','quest');
    } else if (p.quest === 1) {
      tell(p,'Orra · Step outside the ring before it fills. Take the relic beneath the beam of light.','quest');
    } else if (p.quest === 2 && p.scale >= 1) {
      const first = !world.bell;
      store.atomic(() => {
        store.claim(p.id,'bell',1,now);
        p.scale--;
        p.quest = 3;
        award(p,60,30);
        world.bell = 1;
        save(p);
        store.saveWorld(world);
      });
      tell(p,'Orra · Hear the dawn bell? Its light will call you home.  +60 XP · +30 crystals','quest');
      if (first) announce(p,p.name+' rekindled the dawn bell of Dawnwell.','quest',true);
    } else {
      const relic=p.drops.find(d=>d.tier===p.keys+1);
      const next=GUARDIANS.find(g=>g.tier===p.keys+1);
      const hint=relic?'A beam marks your '+keyName(relic.tier)+'. Walk into its light.'
        : next?next.name+' holds the '+next.key+'. Your compass will guide you.'
        : p.prime?'The Prime Lumina Crystal shines again. Reed has a new errand each day.'
        :'The four keys resonate. Enter the final cavern and claim the Prime Lumina Crystal.';
      tell(p,'Orra · '+hint,'quest');
    }
  }

  function gather(p,node,now) {
    const fish = node==='fish', deep = p.zone==='mine';
    const deadline = fish ? 'fishAt' : 'mineAt';
    if (p[deadline] > now) {
      tell(p,'Try again in '+Math.ceil((p[deadline]-now)/1000)+'s.');
      return;
    }
    // A single atomic SQLite row update includes the reward and its cooldown.
    p[deadline] = now + 8000;
    const count = ++p[fish ? 'fishing' : 'mining'];
    const bonus = (count >= 5 ? 2 : 1) * (deep ? 2 : 1);
    p[fish ? 'fish' : 'ore'] += bonus;
    const rare = randomInt(deep ? 6 : 12) === 0;
    if (rare) p.pearl++;
    const gold = fish ? 1 : deep ? 10 : 4, xp = deep ? 17 : 8;
    award(p,xp,gold);
    save(p);
    tell(p,'+'+bonus+(fish?' fish':' gold ore')+' · +'+xp+' XP · +'+gold+(gold===1?' crystal':' crystals')+(rare?' · Rare pearl!':''),
      fish ? 'fish' : 'mine');
  }

  function travel(p,gate,now) {
    if (now < p.doorAt) return;
    const need=Math.max(gate.required,ZONES[gate.to].required);
    if (p.keys<need) return tell(p,sealed(need),'quest');
    const destination={zone:gate.to,keys:p.keys};
    if (!canStand(destination,gate.tx,gate.ty)) return tell(p,'This passage is blocked.');
    p.doorAt=now+900;
    p.ride=p.cast=p.offer=null;
    p.zone=gate.to;
    p.x=gate.tx; p.y=gate.ty;
    halt(p);
    save(p);
    snapshot(now,p);
    const name=region(p.x,p.y,p.zone);
    tell(p,name+(p.zone==='arena'?' · Press V at the safe rim to opt in. Both players must enter the ring.':''),'quest');
  }
  function embark(p,now,zone,tx,ty) {
    travel(p,{to:zone,tx,ty,required:0},now);
  }
  function homestead(p,msg,now) {
    if (now<p.doorAt || now<(p.farmAt||0)) return;
    p.farmAt=now+100;
    const {action,point,item=''}=msg;
    // Only an authenticated skiff arrival can consume this one-shot landing.
    if (action==='land') {
      if (item!==p.arrivalPort || !p.skiffArrival || now>p.skiffArrival || typeof item!=='string' ||
          !['harbor','bloom','shoal','mist','sun','frost','willow'].includes(item)) return;
      p.skiffArrival=0;
      if (p.zone==='arena'||risky(p)||classAt(p)>now||!p.farm) return tell(p,'Reach safety before landing.');
      if (!Object.hasOwn(islands,p.zone)) p.trail={zone:p.zone,x:p.x,y:p.y};
      return embark(p,now,item,0,24);
    }
    if (action==='home') {
      if (Object.hasOwn(islands,p.zone)) return;
      if ((p.zone==='arena'&&(p.farm||p.pvp))||classAt(p)>now) return tell(p,'Leave the court or wait five seconds after combat.');
      if (!p.farm) p.farm=createFarm();
      // Store the previous position so a returning player can resume the expedition.
      p.trail={zone:p.zone,x:p.x,y:p.y};
      return embark(p,now,'harbor',-5,1);
    }
    if (!p.farm || typeof action!=='string' || typeof item!=='string' || item.length>64) return;
    const spot=islandPoints.find(s=>s.id===point&&s.zone===p.zone);
    if (!spot||(!near(p,spot.x,spot.y,spot.range)&&!gardenReach(p,spot,action))) return tell(p,'Come a little closer.');
    if (action==='sail' && spot.kind==='ferry' && Object.hasOwn(islands,item)&&!islands[item].raid&&item!==p.zone)
      return embark(p,now,item,0,24);
    if (action==='expedition' && spot.kind==='expedition') {
      const t=p.trail;
      if (t && Object.hasOwn(ZONES,t.zone) && !Object.hasOwn(islands,t.zone) && t.zone!=='arena' &&
          p.keys>=ZONES[t.zone].required && canStand({...p,zone:t.zone},t.x,t.y)) return embark(p,now,t.zone,t.x,t.y);
      return embark(p,now,'field',0,14);
    }
    if (action==='retreat'&&spot.kind==='retreat') {
      p.trail=null;
      return embark(p,now,'harbor',18,2);
    }
    if (!Object.hasOwn(islands,p.zone)||!['garden','friend','gather'].includes(spot.kind)) return;
    const next=structuredClone(p.farm);
    const result=farmAct(next,point,action,item);
    if (result.ok) {
      // A seed purchase or shipment changes the same balance as the exchange.
      // Both fields commit before publishing either of them to the live player.
      const gold=p.coast?next.coins:p.gold;
      save({...p,farm:next,gold});
      p.farm=next;
      p.gold=gold;
      p.dirty=false;
      snapshot(now,p);
    }
    tell(p,result.msg,result.ok?'harvest':'info');
  }
  function harvest(p,node,now) {
    const left=(p.nodes[node.id]||0)-now;
    if (left>0) return tell(p,'This crystal will shine again in '+Math.ceil(left/1000)+'s.');
    p.nodes={...p.nodes,[node.id]:now+node.cooldown};
    award(p,6,node.amount);
    save(p);
    tell(p,'+'+node.amount+' crystals · +6 XP','mine');
  }
  function mission(p,job,now) {
    const state=p.tasks[job.id];
    if (state===2) return tell(p,job.name+' · '+job.title+' is complete. Thank you!','quest');
    if (!state) {
      p.tasks={...p.tasks,[job.id]:1};
      save(p);
      return tell(p,job.name+' · '+job.detail,'quest');
    }
    // Keep the unique bell turn-in and starter tonics out of delivery costs.
    const reserved=(job.item==='scale'&&p.quest!==3)?1:job.item==='potion'?3:0;
    if (!Number.isSafeInteger(p[job.item]) || p[job.item]-reserved<job.qty)
      return tell(p,job.name+' · '+job.detail,'quest');
    store.atomic(()=>{
      store.claim(p.id,'mission.'+job.id,1,now);
      p[job.item]-=job.qty;
      p.tasks={...p.tasks,[job.id]:2};
      award(p,40,job.reward);
      save(p);
    });
    tell(p,job.title+' complete · +40 XP · +'+job.reward+' crystals','loot');
  }
  function claimPrime(p,now) {
    if (p.keys<GUARDIANS.length) return tell(p,sealed(GUARDIANS.length),'quest');
    if (p.prime) return tell(p,'The Heart of Lumina is whole again.','quest');
    store.atomic(()=>{
      store.claim(p.id,'prime',1,now);
      p.prime=1;
      award(p,PRIME.xp,PRIME.reward);
      save(p);
    });
    tell(p,PRIME.name+' claimed · +'+PRIME.xp+' XP · +'+PRIME.reward+' crystals','quest');
    announce(p,p.name+' restored the Heart of Lumina.','quest',true);
  }
  function interact(p,now) {
    // Resolve the target from the server's current pose, never a client ID.
    const point = nearest(p);
    if (!point) return tell(p,'Move closer to a person, crystal or entrance.');
    const gate=gateFor(point.id);
    if (gate) return travel(p,gate,now);
    const node=NODES.find(o=>o.id===point.id);
    if (node) return harvest(p,node,now);
    const job=MISSIONS.find(o=>o.id===point.id);
    if (job) return mission(p,job,now);
    switch (point.id) {
      case PRIME.id: return claimPrime(p,now);
      case 'orra': return orra(p,now);
      case 'fish': case 'ore': case 'ore1': case 'ore2': return gather(p,point.id,now);
      case 'shop': case 'craft': case 'bounty':
        return p.socket.send({type:'open',page:point.id});
    }
  }

  // Each eligible contributor receives a private world drop. The encounter
  // claim, location and loot commit together, even for a disconnected player.
  // Repeated uncollected payouts from one spawn merge to bound the save size.
  function dropLoot(p,m,now) {
    const boss=guardian(m.id);
    const bonus=boss?.amount??types[m.kind].lumen;
    const anchor={x:+m.x.toFixed(3),y:+m.y.toFixed(3),zone:m.zone,at:now};
    const old=p.drops.find(d=>d.id===m.id);
    const drops=p.drops.filter(d=>d.id!==m.id);
    if (bonus>0) drops.push({...anchor,id:m.id,amount:bonus+(old?.amount||0),tier:0});
    if (boss && boss.tier===p.keys+1 && !drops.some(d=>d.tier===boss.tier))
      drops.push({...anchor,id:m.id+'-key',amount:0,tier:boss.tier});
    p.drops=drops;
  }
  function collect(p,now) {
    if (!p.drops.length) return;
    let gain=0,tier=0;
    const left=p.drops.filter(d=>{
      if (d.zone!==p.zone || now<d.at+500 || !near(p,d.x,d.y,d.tier?1.5:2.5)) return true;
      if (d.tier) {
        if (d.tier!==p.keys+1 || tier) return true;
        tier=d.tier;
      } else gain+=d.amount;
      return false;
    });
    if (left.length===p.drops.length) return;
    // Persist balance, ordered key count and pending-drop removal together.
    store.atomic(()=>{
      if (tier) {
        store.claim(p.id,'keystone',tier,now);
        p.keys=tier;
      }
      p.drops=left;
      p.gold+=gain;
      save(p);
    });
    const unlock=POWERS.find(a=>a.required===tier);
    const tip=tier?keyName(tier)+' collected'+(unlock?' · '+unlock.name+' unlocked':''):'';
    const amount=gain?'+'+gain+' crystals':'';
    tell(p,[tip,amount].filter(Boolean).join(' · '),'loot');
  }

  function grant(m,ally,now) {
    const def=types[m.kind], boss=guardian(m.id), items=[];
    store.claim(ally.id,m.id,m.record.spawn,now);
    ally.kills++;
    if (boss || randomInt(16)===0) {
      const a=ally.tasks.tides??={bag:{'Star seed':2,'Sun seed':1},book:[]};
      a.bag.Obsidian=(a.bag.Obsidian||0)+1;
      items.push('Obsidian');
    }
    if (boss) {
      items.push(...shoreVictory(ally,m.id,randomInt(100)));
      if (boss.scale) {
        ally.scale+=boss.scale;
        items.push('+'+boss.scale+' scale');
        if (ally.quest===1) ally.quest=2;
      }
      if (m.kind==='golem' || m.kind==='drake') ally[m.kind]++;
      ally.shard+=boss.shard;
      items.push('+'+boss.shard+' Crown shard');
    } else {
      ally.essence++;
      items.push('+1 essence');
    }
    const rare=randomInt(boss?.rare??16)===0;
    if (rare) ally.pearl++;
    award(ally,def.xp,def.gold);
    dropLoot(ally,m,now);
    save(ally);
    items.push('+'+def.xp+' XP','+'+def.gold+' crystals');
    if (rare) items.push('Rare pearl!');
    if (m.tier===ally.keys+1) items.push('Approach the beam!');
    return {ally,msg:items.join(' · ')};
  }

  function toggleDuel(p) {
    if (p.zone!=='arena') return tell(p,'Visit Halo Court by the south road to duel.');
    if (store.offline) return tell(p,'Join an online realm to spar with another player.');
    if (!arenaSafe(p.x,p.y)) return tell(p,'Move to the safe outer rim to change duel status.');
    p.pvp=!p.pvp;
    p.duelCharge=p.combo=p.guardUntil=0;
    tell(p,p.pvp?'Duel ready · Enter the central ring to fight other volunteers.':'Duel closed · You can watch safely.');
  }

  function equip(p,id) {
    const a=powerOf(id);
    if (!a) return;
    if (p.keys<a.required) return tell(p,sealed(a.required));
    if (p.power===a.id) return;
    // All Aether Crystals share one persisted cooldown. Swapping cannot
    // clear a cast timer or extend an existing shield.
    p.power=a.id;
    save(p);
    tell(p,a.name+' equipped.','quest');
  }

  function usePower(p,now,target) {
    const a=powerOf(p.power);
    if (!a || p.keys<a.required) return;
    if (now<p.powerAt) return tell(p,a.name+' ready in '+Math.ceil((p.powerAt-now)/1000)+'s.');
    if (a.id==='flare') return strike(p,now,'power',target,a);
    if (target!==undefined) return;
    if (a.id==='shield') {
      p.shieldUntil=now+a.duration;
    } else if (a.id==='dash') {
      // Sweep at 10 cm intervals. A dash cannot skip an obstacle, cross a
      // missing-key barrier or initiate a zone transition.
      const x=p.x, y=p.y;
      for (let n=1;n<=a.distance*10;n++) {
        const nextX=x+p.faceX*n/10, nextY=y+p.faceY*n/10;
        if (!canStand(p,nextX,nextY)) break;
        p.x=nextX;
        p.y=nextY;
      }
      if (x===p.x && y===p.y) return tell(p,'The path is blocked.');
      p.dashAt=now;
    } else return;
    p.powerAt=now+a.cooldown;
    save(p);
    tell(p,a.name+'!','loot');
  }

  function changeClass(p,now,job,hero=p.hero) {
    if (!Number.isInteger(job) || !CLASSES[job] ||
        !Number.isInteger(hero) || hero<0 || hero>3) return;
    if (!canClass(p,now)) return tell(p,'Change class in a town after 5 seconds out of combat.');
    if (p.job===job && p.hero===hero) return;
    if (p.job!==job) {
      p.job=job;
      p.hp=Math.min(maxHp(p),p.hp);
      p.combo=p.comboUntil=p.charge=0;
    }
    p.hero=hero;
    p.targetId=p.targetPlayerId=p.castFx=null;
    // Keep every existing deadline and remember this change across logins.
    p.attackedAt=now;
    save(p);
    tell(p,role(p).name+' · Ready for the road.','quest');
  }

  // A requested target must pass the same checks as auto-targeting. An
  // invalid or out-of-range selection never silently strikes another foe.
  function selectTargets(p,now,range,id,skill,single) {
    const duel=p.zone==='arena';
    const candidates=duel?[...online.values()].filter(q=>
        q!==p && q.expires>now && inRing(q) && near(p,q.x,q.y,range)):
      monsters.filter(m=>m.zone===p.zone && m.record.hp>0 && canEngage(m,p) && near(p,m.x,m.y,single&&!skill?basicReach(range,m):range));
    const distance=q=>Math.hypot(p.x-q.x,p.y-q.y);
    candidates.sort((a,b)=>distance(a)-distance(b));
    if (id!==undefined) {
      const index=candidates.findIndex(q=>q.id===id);
      if (index===-1) return [];
      candidates.unshift(...candidates.splice(index,1));
    }
    if (single) return candidates.slice(0,1);
    if (skill?.splash) return candidates.filter(q=>near(q,candidates[0].x,candidates[0].y,skill.radius));
    return candidates;
  }

  function markHit(p,m,now) {
    if (m.id==='stag') store.hit(p.id,now);
    else m.record.hits[p.id]=now;
  }
  function supportCredit(p,m,now) {
    if (p.expires<=now || p.zone!==m.zone || sanctuary(p) || !canEngage(m,p) ||
        !near(p,m.x,m.y,9) || !m.record.hp) return false;
    markHit(p,m,now);
    return true;
  }
  function restore(q,amount,now) {
    const gain=Math.max(0,Math.min(amount,maxHp(q)-q.hp));
    if (!gain) return 0;
    q.hp+=gain;
    q.mendUntil=now+1000;
    if (q.hp===maxHp(q)) q.wounds=null;
    return gain;
  }

  // Only actual healing on a combat wound or intercepting a real hit can
  // give co-op credit. No ally is chosen by a client-supplied player ID.
  function support(p,now,skill) {
    if (!skill?.heal && !skill?.guard) return 0;
    const duel=p.zone==='arena';
    let restored=0;
    for (const q of duel?[p]:online.values()) {
      if (q.zone!==p.zone || q.expires<=now || sanctuary(q) || !near(p,q.x,q.y,skill.radius)) continue;
      if (spars.get(q)?.round) continue;
      if (skill.guard && now+skill.guard>(q.guardUntil||0)) {
        q.guardUntil=now+skill.guard;
        q.guardSource=p.id;
      }
      if (!skill.heal) continue;
      const wounds=q.wounds;
      const gain=restore(q,duel?duelUnits(q,Math.ceil(skill.heal/2)):skill.heal,now);
      if (!gain) continue;
      restored+=gain;
      if (q!==p) {
        // One group heal can rescue someone hit by more than one creature.
        if (wounds) for (const [monster,wound] of wounds) {
          if (now-wound.at<=12000 && monster.record.spawn===wound.spawn)
            supportCredit(p,monster,now);
        }
        save(q);
      }
    }
    return restored;
  }

  function mitigate(q,n,now) {
    if (q.shieldUntil>now) return 0;
    return Math.round(n*(q.job===1 ? .8 : 1)*(q.guardUntil>now ? .5 : 1));
  }
  function damage(p,q,now,action,flare,skill,duel) {
    const basic=action==='attack';
    let n=duel
      ? (skill?.duel ?? flare?.duelDamage ?? (basic?(p.job===2?16:13):25))
      : (skill?.damage ?? flare?.damage ?? (basic?role(p).attack:42)) + Math.min(7,p.level-1) + 4*p.gear + bonus(p.tasks?.tides,basic) + (p.farm&&basic?farmBonus(p.farm):0);
    if (skill?.finisher) {
      const fraction=duel?q.hp/maxHp(q):q.record.hp/q.maxHp;
      n+=comboNow(p,now)*(duel?4:12);
      if (fraction<.35) n+=duel?7:24;
    }
    return duel?duelUnits(q,mitigate(q,n,now)):n;
  }

  function cast(p,now,action,flare,slot,skill,target,landed,restored) {
    const basic=action==='attack',duel=p.zone==='arena';
    p.attackedAt=now;
    p.targetId=duel?null:target?.id??null;
    p.targetPlayerId=duel?target?.id??null:null;
    if (action==='spell') p.spellAt=now+5000;
    if (flare) {
      p.powerAt=now+flare.cooldown;
      p.flareAt=now;
    }
    const field=isFieldSpell(action);
    if (field) {
      // The existing per-character mission store persists cooldowns across
      // portal crossings and reconnects, with no new database columns.
      const timers=p.tasks.fieldSpells??={};
      for(const key of Object.keys(shoreSpells))
        timers[key]=Math.max(timers[key]||0,now+(key===action?skill.cooldown:1400));
    } else if (skill) p[action+'At']=now+skill.cooldown;
    const slotFx=field?skill.fx:skill?slot:basic?-1:flare?-3:-2;
    const center=basic||skill?.single||skill?.splash?target:p;
    p.castFx={at:now,slot:slotFx,x:center.x,y:center.y,radius:skill?.radius??(basic ? .7 : SPELL_REACH)};
    if (slot===2) p[chargeKey(p)]=0;
    else if (!field && (landed || restored)) gainCharge(p,(basic?12:16)+(p.job===0&&landed>1?10:0));
    if (p.job===2 && landed) {
      if (skill?.finisher) p.combo=0;
      else if (basic || skill?.build) {
        p.combo=Math.min(3,comboNow(p,now)+(skill?.build??1));
        p.comboUntil=now+6000;
      }
    }
    if (p.job===3 && basic && landed) restore(p,duel?duelUnits(p,2):4,now);
    save(p);
  }

  function duelHit(q,n,now) {
    const amount=Math.min(n,q.hp);
    if (!amount) return {q,amount};
    q.hp-=amount;
    q.hurtAt=now;
    const defeated=q.hp===0;
    if (defeated) {
      arenaLobby(q);
      q.hp=maxHp(q);
    }
    save(q);
    return {q,amount,defeated};
  }
  function duelFeedback(p,{q,amount,defeated}) {
    if (defeated) {
      announce(p,p.name+' bested '+q.name+' in Halo Court.','quest');
      tell(q,'Back at the safe rim. Press V to volunteer again.','quest');
    } else if (amount) {
      tell(q,p.name+' · −'+amount+' HP','hurt');
      tell(p,q.name+' · −'+amount,'hit');
    } else {
      tell(p,q.name+' deflected the cast.','hit');
      tell(q,'Prism Shield · Deflected '+p.name+'’s cast.');
    }
  }

  function strike(p,now,action,id,flare=null) {
    const slot=slotKeys.indexOf(action);
    const field=isFieldSpell(action);
    const skill=field?shoreSpells[action]:role(p).skills[slot];
    const basic=action==='attack',duel=p.zone==='arena';
    if (field&&(duel||risky(p)||sailing(p)||spars.get(p)?.round)) return tell(p,'Field magic is for monster hunts.');
    if (basic && now-p.attackedAt<500 || action==='spell' && now<p.spellAt) return;
    const deadline=field?fieldDeadline(p,action):p[action+'At'];
    if (skill && now<deadline) return tell(p,skill.name+' ready in '+Math.ceil((deadline-now)/1000)+'s.');
    if (slot===2 && chargeNow(p)<100) return tell(p,'Build 100 charge for '+skill.name+'.');
    if (duel && !inRing(p)) return tell(p,'Volunteers only · Press V on the rim, then step into the ring.');
    if (sanctuary(p)) return tell(p,'Leave the sanctuary to fight.');
    const range=skill?.range??flare?.reach??(basic?role(p).range:SPELL_REACH);
    const defensive=skill && !skill.offensive;
    if (defensive && id!==undefined) return;
    const hits=defensive?[]:selectTargets(p,now,range,id,skill,basic||skill?.single);
    if (!defensive && !hits.length)
      return tell(p,duel?'No consenting rival within range.':id!==undefined?'Target unavailable or out of range.':'Move closer to a hostile creature.');
    const primary=hits[0];
    // A defeated opponent moves to the safe rim inside the transaction.
    // Freeze the impact position before that teleport for observers.
    const impact=primary&&{id:primary.id,x:primary.x,y:primary.y};
    const rewards=[],numbers=[],results=[];
    let restored=0,landed=0;
    // A cast, its resources, group healing, shared kill credit and drops
    // commit as one event before any result messages are sent.
    store.atomic(() => {
      restored=support(p,now,skill);
      if (defensive && skill.heal && !restored) return;
      for (const m of hits) {
        const power=damage(p,m,now,action,flare,skill,duel);
        if (duel) {
          const result=duelHit(m,power,now);
          if (result.amount) landed++;
          results.push(result);
          continue;
        }
        const r=m.record;
        // A volley augments only the validated primary monster hit. Damage
        // and credit settle through the original single loot transaction.
        let extra=0;
        if(m===primary&&power<r.hp&&now>=(p.ionaBoltAt||0)){
          const escort=shoreEscort(p);
          if(escort){
            const kit=ionaKit(escort);
            extra=Math.min(r.hp-power,kit.damage);
            p.ionaBoltAt=now+1000*kit.boltCD;
            p.ionaCast={at:now,x:m.x,y:m.y,kind:'bolt'};
          }
        }
        const amount=Math.min(r.hp,power+extra);
        r.hp-=amount;
        landed++;
        r.lastHit=now;
        markHit(p,m,now);
        // Only a real hit outside the ordinary ring invites a counter.
        // Never widen an attack that has already been shown to players.
        if (r.hp&&!m.windupAt&&!near(p,m.x,m.y,m.range)) {
          m.replyTo=p.id;
          m.replyUntil=now+2500;
        }
        if (r.hp&&skill?.chill) m.chillUntil=now+skill.chill;
        if (r.hp&&skill?.repel&&!m.boss) {
          const dx=m.x-p.x,dy=m.y-p.y,length=Math.hypot(dx,dy);
          for(let i=0;length>0&&i<8;i++){
            const x=m.x+dx/length*skill.repel/8,y=m.y+dy/length*skill.repel/8;
            if(!near({x,y},m.homeX,m.homeY,5)||!walkable(x,y,m.zone)||sanctuary({x,y,zone:m.zone}))break;
            m.x=x;m.y=y;
          }
        }
        if (m.id!=='stag') { r.x=m.x; r.y=m.y; }
        if (r.hp) {
          if (skill?.taunt) { m.tauntId=p.id; m.tauntUntil=now+skill.taunt; }
          if (skill?.interrupt && m.windupAt) {
            m.windupAt=0;
            m.nextWindup=now+skill.interrupt;
          }
          numbers.push(m.name+'   −'+amount+(extra?' · Iona '+extra:''));
          continue;
        }
        m.windupAt=m.tauntUntil=0;
        r.respawnAt = now + (guardian(m.id)?.respawn??12000);
        const contributors = m.id === 'stag' ? store.contributors(now-12000)
          : Object.entries(r.hits).filter(([,time])=>now-time<=12000).map(([id])=>({id:Number(id)}));
        for (const {id} of contributors) {
          const ally = read(id);
          if (!ally || (ally.zone||'field')!==m.zone || !canEngage(m,ally) || !near(ally,m.x,m.y,9)) continue;
          rewards.push(grant(m,ally,now));
        }
        if (m.id==='stag') store.clear();
        else r.hits={};
      }
      cast(p,now,action,flare,slot,skill,impact,landed,restored);
      if (!duel) store.saveWorld(world);
    });
    if (defensive && skill.heal && !restored) return tell(p,'No wounded allies in reach.');
    for (const result of results) duelFeedback(p,result);
    if (defensive || restored) tell(p,skill.name+(restored?' · +'+restored+' HP':''),'loot');
    if (numbers.length) tell(p,numbers.join(' · '),'hit');
    for (const {ally,msg} of rewards) tell(ally,msg,'loot');
  }

  function consume(p,now) {
    if (inRing(p)) return tell(p,'Tonics are disabled inside the duel ring.');
    if (now < p.healAt) return;
    if (!p.potion) return tell(p,'Out of potions. Visit Pip or Sella in Dawnwell.');
    if (p.hp===maxHp(p)) return tell(p,'Already at full health.');
    const gain = Math.min(60,maxHp(p)-p.hp);
    p.hp += gain;
    if (p.hp===maxHp(p)) p.wounds=null;
    p.potion--;
    p.healAt = now + 2000;
    save(p);
    tell(p,'Potion · +'+gain+' HP','loot');
  }
  function message(id,socket,msg,now) {
    const p = online.get(id);
    if (p?.socket !== socket) return;
    if (now >= p.expires) return socket.close(4003);
    if (msg.type==='spar')return duels.act(p,msg,now);
    if (msg.type!=='input'&&duels.live(p,now)?.round)return;
    if (msg.type==='district')return district.act(p,msg,now);
    if (msg.type==='tides') return tides.act(p,msg,now);
    if (msg.type === 'input') {
      const {dx,dy} = msg;
      if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.abs(dx)>1 || Math.abs(dy)>1) return;
      if (msg.seq !== undefined) {
        if (!Number.isSafeInteger(msg.seq) || msg.seq<0 || msg.seq<=(p.ack??-1)) return;
        p.ack = msg.seq;
      }
      p.sprint = msg.sprint===true;
      const norm = Math.max(1,Math.hypot(dx,dy));
      p.dx = dx/norm; p.dy = dy/norm; p.inputAt = now;
      if (Math.hypot(dx,dy)>.05) {
        const len=Math.hypot(dx,dy);
        p.faceX=dx/len; p.faceY=dy/len;
      }
    } else if (msg.type === 'farm') {
      homestead(p,msg,now);
    } else if (msg.type === 'economy') {
      const result = economy(store,online,p,msg,now);
      if (result?.msg) tell(p,result.msg,result.kind);
    } else if (msg.type === 'action' && now - p.actionAt >= 85) {
      p.actionAt = now;
      if (msg.action === 'attack' || msg.action === 'spell' || slotKeys.includes(msg.action) || isFieldSpell(msg.action))
        strike(p,now,msg.action,msg.target);
      if (msg.action === 'class') changeClass(p,now,msg.job,msg.hero);
      if (msg.action === 'interact') interact(p,now);
      if (msg.action === 'power') usePower(p,now,msg.target);
      if (msg.action === 'equip') equip(p,msg.power);
      if (msg.action === 'pvp') toggleDuel(p);
      if (msg.action === 'heal') consume(p,now);
      if (msg.action === 'jump' && now-p.jumpAt>=700) p.jumpAt=now;
      if (msg.action === 'wave' && now-p.waveAt >= 3000) {
        p.waveAt = now;
        announce(p,p.name+' waves hello.','wave');
      }
    }
  }

  function resetIfDue(m,now) {
    const r=m.record;
    const reset = r.hp && r.hp < m.maxHp && now-r.lastHit >= 30000;
    if ((!r.hp && now>=r.respawnAt) || reset) {
      store.atomic(() => {
        r.spawn++;
        r.hp = m.maxHp;
        r.lastHit = r.respawnAt = 0;
        if (m.id==='stag') store.clear();
        else {
          r.hits = {};
          r.x = m.homeX; r.y = m.homeY;
        }
        store.saveWorld(world);
      });
      m.x=m.homeX; m.y=m.homeY;
      m.windupAt = m.nextWindup = m.tauntUntil = 0;
      m.chillUntil=m.replyUntil=m.nextReply=m.replyRange=0;
    }
  }
  function follow(m,players,taunt,now) {
    // Roaming enemies pursue inside a short leash. Once their ring appears
    // they stand still so that moving outside the circle really dodges damage.
    let best = 8, target;
    for (const p of players) {
      if (sanctuary(p) || !near(p,m.homeX,m.homeY,9)) continue;
      const d = Math.hypot(m.x-p.x,m.y-p.y);
      if (p===taunt) { target=p; break; }
      if (d<best) { target=p; best=d; }
    }
    const dx = (target?.x??m.homeX) - m.x, dy = (target?.y??m.homeY) - m.y;
    const dist = Math.hypot(dx,dy);
    if (!dist || (target && dist<1.7)) return;
    const fraction = Math.min(1,types[m.kind].speed*FRAME/1000/dist*(m.chillUntil>now?.64:1));
    const x=m.x+dx*fraction, y=m.y+dy*fraction;
    if (near({x,y},m.homeX,m.homeY,5) && walkable(x,y,m.zone) && !sanctuary({x,y,zone:m.zone})) {
      m.x=x; m.y=y;
    }
  }
  function danger(m,now,players) {
    resetIfDue(m,now);
    if (!m.record.hp || !players.length) { m.windupAt=0; return; }
    const taunt=m.tauntUntil>now&&players.find(p=>p.id===m.tauntId&&p.job===1);
    if (!m.boss && !m.windupAt) follow(m,players,taunt,now);
    // Never let a tank on the other side of a portal or in a sanctuary
    // suppress the encounter. The telegraph still has to reach the tank.
    const targets = taunt&&inReach(m,taunt)?[taunt]:players.filter(p=>inReach(m,p));
    if (!m.windupAt && now>=m.nextWindup) {
      m.replyRange=0;
      if (!targets.length && m.replyUntil>now && !(m.nextReply>now)) {
        const q=players.find(p=>p.id===m.replyTo&&p.zone===m.zone&&!sanctuary(p)&&
          canEngage(m,p)&&near(p,m.x,m.y,9)&&!spars.get(p)?.round);
        if (q) {
          // Freeze the radius and the monster for the whole telegraph. A
          // player who retreats beyond the visible edge always dodges.
          m.replyRange=Math.hypot(q.x-m.x,q.y-m.y)+.75;
          m.nextReply=now+5000;
        }
      }
      if (targets.length||m.replyRange) {
        m.windupAt=now+(m.chillUntil>now?1950:1500);
        m.replyUntil=0;
      }
    }
    if (!m.windupAt || now<m.windupAt) return;
    m.nextWindup=now+1100;
    m.windupAt=0;
    const vulnerable=targets.filter(p=>p.shieldUntil<=now);
    for (const p of targets) if (p.shieldUntil>now) tell(p,'Prism Shield · Deflected '+m.name+'’s attack.');
    if (!vulnerable.length) return;
    const taken=[];
    store.atomic(() => {
      let assisted=false;
      for (const p of vulnerable) {
        const amount=mitigate(p,types[m.kind].power,now);
        p.hp -= amount;
        p.hurtAt=now;
        // This transient map is bounded by the number of spawns in the zone.
        (p.wounds??=new Map()).set(m,{spawn:m.record.spawn,at:now});
        // Only a real guarded hit on another player counts as support.
        if (p.guardUntil>now && p.guardSource!==p.id) {
          const tank=online.get(p.guardSource);
          if (tank?.job===1 && supportCredit(tank,m,now)) assisted=true;
        }
        const down=p.hp<=0;
        if (down) { arrival(p); p.hp=maxHp(p); }
        let heal=0;
        if(!down&&p.hp<=maxHp(p)*.55&&now>=(p.ionaHealAt||0)){
          const escort=shoreEscort(p);
          if(escort){
            const kit=ionaKit(escort);
            if(p.hp<=escort.maxHp*kit.threshold){
              heal=restore(p,kit.heal,now);
              p.ionaHealAt=now+1000*kit.healCD;
              p.ionaCast={at:now,x:p.x,y:p.y,kind:'heal'};
            }
          }
        }
        save(p);
        taken.push({p,amount,down,heal});
      }
      if (assisted) store.saveWorld(world);
    });
    for (const {p,amount,down,heal} of taken) {
      tell(p,down?'Dawnwell’s light called you home. Your pack is safe.':m.name+' · −'+amount+' HP'+(heal?' · Iona +'+heal:''),'hurt');
    }
  }
  function move(p,now,recover) {
    if (now - p.inputAt > 350) p.dx=p.dy=0;
    const speed=pace({weapon:p.tasks?.tides?.weapon,gem:p.tasks?.tides?.gem,ride:p.ride,skiff:sailing(p)},p.sprint)*FRAME/1000;
    const nx=p.x+p.dx*speed, ny=p.y+p.dy*speed;
    const oldX=p.x, oldY=p.y;
    if (p.dx && canStand(p,nx,p.y)&&!district.blocked(p,nx,p.y)) p.x=nx;
    if (p.dy && canStand(p,p.x,ny)&&!district.blocked(p,p.x,ny)) p.y=ny;
    p.moving=oldX!==p.x || oldY!==p.y;
    if (p.moving) p.dirty=true;
    if (recover && !risky(p) && !inRing(p) && p.hp<maxHp(p) && !monsters.some(m=>inReach(m,p))) {
      p.hp=Math.min(maxHp(p),p.hp+8);
      if (p.hp===maxHp(p)) p.wounds=null;
      p.dirty=true;
    }
  }
  function tick() {
    if (!online.size) return;
    const now=Date.now(), recover=now>=nextRecovery;
    if (recover) nextRecovery=now+1000;
    district.tick(now);
    const byZone=Object.create(null);
    for (const p of online.values()) {
      if (now>=p.expires) p.socket.close(4003);
      else {move(p,now,recover);duels.live(p,now);collect(p,now);(byZone[p.zone]??=[]).push(p);}
    }
    for (const m of monsters) danger(m,now,byZone[m.zone]||[]);
    if (now>=nextSave) {
      nextSave=now+1000;
      const dirty=[...online.values()].filter(p=>p.dirty);
      if (dirty.length) store.atomic(()=>dirty.forEach(save));
    }
    if (++step%2===0) snapshot(now);
  }
  return {
    tick,frame:FRAME,join,leave,message,
    me:id=>privateView(read(id),Date.now()),
    controller:id=>online.get(id)?.socket,
    size:()=>online.size,
    ping() { for (const p of online.values()) p.socket.ping(Date.now()); },
    stop() { for (const p of online.values()) p.socket.close(1001); }
  };
}
