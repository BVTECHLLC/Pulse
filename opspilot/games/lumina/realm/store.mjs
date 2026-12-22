// Signal v3 uses node:sqlite and WAL. These tables belong only to the new realm.
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomBytes} from 'node:crypto';
import {mkdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {worldMaps as islands} from '../vale/archipelago.js';
import {ZONES} from '../vale/luminaConfig.js';
import {cosmetics,kinOf} from '../vale/kin.js';
import {CLASSES} from '../vale/classes.js';

const identityPart = s => typeof s==='string' && /^[\x20-\x7e]{1,255}$/.test(s);
const identityHash = (issuer,value) => createHash('sha256').update(issuer).update('\0').update(value).digest('hex');

const retiredIssuer='urn:lumina:game-only:v1';
const retiredSubject='b8a8b8026beb46380fe2224b8ecbed2b563a9ae5c8cf68cca0e54b490fc23e2a';
export const reservedName=name=>identityHash(retiredIssuer,name.toLowerCase())==='901013cd4195e66a48e4ba37d83670e4be001ce7e547917c60b1f300c2fa1dfe';

export function openStore(dir) {
  mkdirSync(dir, {recursive:true, mode:0o700});
  // OS-managed lock released even on abrupt exit. Separate from the world DB
  // so that SQLite online backup can always read committed state.
  const lock = new DatabaseSync(join(dir, 'writer.lock.sqlite'));
  let db;
  try {
    lock.exec('PRAGMA busy_timeout=0; BEGIN EXCLUSIVE');
    db = new DatabaseSync(join(dir, 'vesper.sqlite'));
    return initializeStore(db,lock);
  } catch (error) {
    db?.close();
    lock.close();
    throw error;
  }
}

function initializeStore(db,lock) {
  const query = sql => db.prepare(sql);
  const version = query('PRAGMA user_version').get().user_version;
  const app = query('PRAGMA application_id').get().application_id;
  if (version === 0 ? (app !== 0 || query('SELECT 1 FROM sqlite_schema LIMIT 1').get()) : app !== 0x56535052) {
    throw new Error('Unrecognized realm data');
  }
  const upgrades = ['001-realm.sql','002-exchange.sql','003-portal.sql','004-lumina.sql','005-classes.sql'];
  if (version > upgrades.length || version < 0) throw new Error('Unsupported schema');
  if (version > 0 && version < upgrades.length) {
    // Do not stamp an incomplete or unrelated file as migrated. Prepare these
    // reads before the first schema write and fail if columns are missing.
    query(`SELECT id,username,password_hash,salt,palette,created_at,updated_at,x,y,hp,level,xp,
      gold,quest,scale,ore,fish,pearl,mining,fishing,mine_at,fish_at,attacked_at FROM players LIMIT 0`);
    query('SELECT player_id,token_hash,expires_at FROM sessions LIMIT 0');
    query('SELECT player_id,kind,cycle,awarded_at FROM rewards LIMIT 0');
    query('SELECT player_id,hit_at FROM hits LIMIT 0');
    if (version>=2) {
      query('SELECT world_x,world_y,zone,gear,potion,shard,kills,contract FROM players LIMIT 0');
      query('SELECT encounters FROM world LIMIT 0');
      query('SELECT player_id,kind,cycle,awarded_at FROM field_rewards LIMIT 0');
      query('SELECT id,seller_id,buyer_id,status,item,qty,price FROM listings LIMIT 0');
      query('SELECT player_id,request_id,action,listing_id,item,qty FROM trade_log LIMIT 0');
    }
    if (version>=3) {
      query('SELECT auth_mode FROM sessions LIMIT 0');
      query('SELECT issuer,subject_hash,player_id,created_at FROM portal_identities LIMIT 0');
      query('SELECT issuer,jti_hash,expires_at FROM portal_nonces LIMIT 0');
      if (query(`SELECT 1 FROM sessions s LEFT JOIN portal_identities i ON i.player_id=s.player_id
        WHERE s.auth_mode!=coalesce('portal:'||i.issuer,'local') LIMIT 1`).get()) {
        throw new Error('Inconsistent source session mode');
      }
    }
    if (version>=4) {
      query(`SELECT active_x,active_y,active_zone,hero,hair,skin,key_count,prime,power,power_at,
        pending_drops,node_timers,mission_state FROM players LIMIT 0`);
    }
    if (!query('SELECT spawn,hp,bell,respawn_at,last_hit FROM world WHERE id=1').get() ||
        query('PRAGMA quick_check').get().quick_check!=='ok' || query('PRAGMA foreign_key_check').get()) {
      throw new Error('Invalid source realm data');
    }
  }
  db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000');
  function atomic(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
  if (version<upgrades.length) atomic(() => {
    for (let index=version; index<upgrades.length; index++) {
      const migration = readFileSync(new URL('./migrations/'+upgrades[index],import.meta.url),'utf8');
      db.exec(migration);
      if (query('PRAGMA user_version').get().user_version !== index+1 ||
          query('PRAGMA foreign_key_check').get()) throw new Error('Migration verification failed');
    }
  });
  // Additive extension of v5. Slot one is always the original player row.
  // Only the account row authenticates. A new token starts at slot one.
  atomic(()=>db.exec(`
    CREATE TABLE IF NOT EXISTS voyage_before_v2 (
      id INTEGER PRIMARY KEY, mission_state TEXT NOT NULL, changed INTEGER NOT NULL
    ) STRICT;
    INSERT OR IGNORE INTO voyage_before_v2
      SELECT id,mission_state,updated_at FROM players
      WHERE json_type(mission_state,'$.luminaAtlas.harbor')='object'
        AND COALESCE(json_extract(mission_state,'$.luminaAtlas.harbor.saveVersion'),1)=1;
    CREATE TABLE IF NOT EXISTS retired_player_ids (
      id INTEGER PRIMARY KEY
    ) STRICT;
    CREATE TABLE IF NOT EXISTS character_slots (
      owner_id INTEGER NOT NULL REFERENCES players(id),
      slot INTEGER NOT NULL CHECK(slot BETWEEN 2 AND 6),
      character_id INTEGER NOT NULL UNIQUE REFERENCES players(id),
      CHECK(owner_id <> character_id),
      PRIMARY KEY(owner_id,slot)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS character_selection (
      owner_id INTEGER PRIMARY KEY REFERENCES sessions(player_id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      slot INTEGER NOT NULL,
      FOREIGN KEY(owner_id,slot) REFERENCES character_slots(owner_id,slot)
    ) STRICT;
  `));
  const sql = {
    add: query(`INSERT INTO players(id,username,password_hash,salt,palette,created_at,updated_at,hero,hair,skin,job,hp,mission_state)
      VALUES (1+max(coalesce((SELECT max(id) FROM players),0),coalesce((SELECT max(id) FROM retired_player_ids),0)),
              ?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(username) DO NOTHING RETURNING id`),
    byName: query(`SELECT id,password_hash,salt FROM players WHERE username=?
      AND NOT EXISTS (SELECT 1 FROM character_slots WHERE character_id=players.id)
      AND NOT EXISTS (SELECT 1 FROM portal_identities WHERE player_id=players.id)`),
    slots: query('SELECT character_id FROM character_slots WHERE owner_id=? ORDER BY slot'),
    addSlot: query('INSERT INTO character_slots(owner_id,slot,character_id) VALUES(?,?,?)'),
    resetSlot: query('DELETE FROM character_selection WHERE owner_id=?'),
    selectSlot: query(`INSERT INTO character_selection(owner_id,token_hash,slot)
      SELECT s.player_id,s.token_hash,c.slot FROM sessions s JOIN character_slots c ON c.owner_id=s.player_id
      WHERE s.player_id=? AND c.character_id=?
      ON CONFLICT(owner_id) DO UPDATE SET token_hash=excluded.token_hash,slot=excluded.slot`),
    outfit: query(`UPDATE players SET palette=?,hero=?,hair=?,skin=?,updated_at=?,
      mission_state=json_set(mission_state,'$.outfit',json(?),'$.vivian',json(?)) WHERE id=?`),
    linked: query('SELECT player_id FROM portal_identities WHERE issuer=? AND subject_hash=?'),
    isPortal: query('SELECT 1 FROM portal_identities WHERE player_id=?'),
    bind: query('INSERT INTO portal_identities(issuer,subject_hash,player_id,created_at) VALUES (?,?,?,?)'),
    nonce: query(`INSERT INTO portal_nonces(issuer,jti_hash,expires_at) VALUES (?,?,?)
      ON CONFLICT(issuer,jti_hash) DO UPDATE SET expires_at=excluded.expires_at
      WHERE portal_nonces.expires_at<=?`),
    reapNonces: query('DELETE FROM portal_nonces WHERE expires_at<=?'),
    createSession: query(`INSERT INTO sessions(token_hash,player_id,expires_at,auth_mode)
      SELECT ?,p.id,?,? FROM players p LEFT JOIN portal_identities i ON i.player_id=p.id
      WHERE p.id=? AND ?=coalesce('portal:'||i.issuer,'local')
      AND NOT EXISTS (SELECT 1 FROM character_slots WHERE character_id=p.id)
      ON CONFLICT(player_id) DO UPDATE SET token_hash=excluded.token_hash,
      expires_at=excluded.expires_at,auth_mode=excluded.auth_mode`),
    endSession: query('DELETE FROM sessions WHERE token_hash=? AND auth_mode=?'),
    session: query(`SELECT s.player_id,s.expires_at,c.character_id FROM sessions s
      LEFT JOIN portal_identities i ON i.player_id=s.player_id
      LEFT JOIN character_selection a ON a.owner_id=s.player_id AND a.token_hash=s.token_hash
      LEFT JOIN character_slots c ON c.owner_id=s.player_id AND c.slot=a.slot
      WHERE s.token_hash=? AND s.expires_at>? AND s.auth_mode=?
      AND NOT EXISTS (SELECT 1 FROM character_slots WHERE character_id=s.player_id)
      AND s.auth_mode=coalesce('portal:'||i.issuer,'local')`),
    reap: query('DELETE FROM sessions WHERE expires_at<=?'),
    player: query(`SELECT id,username name,palette,hero,hair,skin,active_x x,active_y y,active_zone zone,
      key_count keys,prime,power,power_at powerAt,pending_drops drops,node_timers nodes,mission_state tasks,
      job,skill_a_at skillAAt,skill_b_at skillBAt,ultimate_at ultimateAt,hurt_at hurtAt,charge,
      hp,level,xp,gold,quest,
      scale,ore,fish,pearl,mining,fishing,mine_at mineAt,fish_at fishAt,attacked_at attackedAt,
      spell_at spellAt,heal_at healAt,kills,drake,golem,essence,shard,potion,gear,crafting,contract
      FROM players WHERE id=?`),
    save: query(`UPDATE players SET active_x=?,active_y=?,active_zone=?,hp=?,level=?,xp=?,gold=?,quest=?,scale=?,ore=?,fish=?,pearl=?,
      mining=?,fishing=?,mine_at=?,fish_at=?,attacked_at=?,spell_at=?,heal_at=?,kills=?,drake=?,golem=?,
      essence=?,shard=?,potion=?,gear=?,crafting=?,contract=?,
      key_count=?,prime=?,power=?,power_at=?,pending_drops=?,node_timers=?,mission_state=?,
      hero=?,job=?,skill_a_at=?,skill_b_at=?,ultimate_at=?,hurt_at=?,charge=?,
      updated_at=? WHERE id=?`),
    world: query('SELECT spawn,hp,bell,respawn_at respawnAt,last_hit lastHit,encounters FROM world WHERE id=1'),
    saveWorld: query('UPDATE world SET spawn=?,hp=?,bell=?,respawn_at=?,last_hit=?,encounters=? WHERE id=1'),
    hit: query(`INSERT INTO hits(player_id,hit_at) VALUES (?,?)
      ON CONFLICT(player_id) DO UPDATE SET hit_at=excluded.hit_at`),
    contributors: query('SELECT player_id id FROM hits WHERE hit_at>=?'),
    clear: query('DELETE FROM hits'),
    claim: query('INSERT INTO rewards(player_id,kind,cycle,awarded_at) VALUES (?,?,?,?)'),
    fieldClaim: query('INSERT INTO field_rewards(player_id,kind,cycle,awarded_at) VALUES (?,?,?,?)'),
    market: query(`SELECT a.id,p.username seller,a.seller_id owner,a.item,a.qty,a.price
      FROM listings a JOIN players p ON p.id=a.seller_id WHERE a.status='open' ORDER BY a.id DESC`),
    offer: query("SELECT id,seller_id owner,item,qty,price FROM listings WHERE id=? AND status='open'"),
    list: query('INSERT INTO listings(seller_id,item,qty,price,created_at) VALUES(?,?,?,?,?) RETURNING id'),
    settle: query("UPDATE listings SET status=?,buyer_id=?,closed_at=? WHERE id=? AND status='open'"),
    seen: query('SELECT 1 FROM trade_log WHERE player_id=? AND request_id=?'),
    last: query('SELECT recorded_at FROM trade_log WHERE player_id=? ORDER BY recorded_at DESC LIMIT 1'),
    record: query(`INSERT INTO trade_log(player_id,request_id,action,listing_id,item,qty,gold_delta,gold_after,recorded_at)
      VALUES(?,?,?,?,?,?,?,?,?)`)
  };
  function create(name,hash,salt,palette,now,look={}) {
    if(reservedName(name))return;
    const {hero=0,hair=0,skin=0,job=0}=look;
    if (!Number.isInteger(job) || !CLASSES[job]) throw new RangeError('Invalid character class');
    const state={outfit:cosmetics(look),...(kinOf(look)===1?{vivian:true}:{})};
    return sql.add.get(name,hash,salt,palette,now,now,hero,hair,skin,job,CLASSES[job].hp,JSON.stringify(state))?.id;
  }
  function portalId(issuer,subject) {
    if (!identityPart(issuer) || !identityPart(subject)) return undefined;
    return sql.linked.get(issuer,identityHash(issuer,subject))?.player_id;
  }
  return {
    atomic,
    // Match the immutable issuer + subject, never a partial name or display
    // name. Keep unrelated trade receipts even if their listing is retired.
    retireGameOnly(){
      return atomic(()=>{
        const owner=sql.linked.get(retiredIssuer,retiredSubject)?.player_id;
        if(owner===undefined)return 0;
        const ids=[owner,...sql.slots.all(owner).map(s=>s.character_id)];
        if(query('SELECT 1 FROM character_slots WHERE character_id=?').get(owner)
           ||ids.slice(1).some(id=>sql.isPortal.get(id)||sql.slots.all(id).length))
          throw Error('Inconsistent roster ownership');
        query('DELETE FROM sessions WHERE player_id=?').run(owner);
        query('DELETE FROM character_slots WHERE owner_id=?').run(owner);
        query('DELETE FROM portal_identities WHERE issuer=? AND subject_hash=? AND player_id=?')
          .run(retiredIssuer,retiredSubject,owner);
        for(const id of ids){
          query('INSERT OR IGNORE INTO retired_player_ids(id) VALUES (?)').run(id);
          query('DELETE FROM sessions WHERE player_id=?').run(id);
          query('DELETE FROM voyage_before_v2 WHERE id=?').run(id);
          for(const table of ['hits','rewards','field_rewards','trade_log'])
            query('DELETE FROM '+table+' WHERE player_id=?').run(id);
          query('UPDATE trade_log SET listing_id=NULL WHERE listing_id IN (SELECT id FROM listings WHERE seller_id=? OR buyer_id=?)').run(id,id);
          query('DELETE FROM listings WHERE seller_id=? OR buyer_id=?').run(id,id);
          if(query('DELETE FROM players WHERE id=?').run(id).changes!==1)throw Error('Unknown character');
        }
        if(query('PRAGMA foreign_key_check').get())throw Error('Inconsistent realm references');
        return ids.length;
      });
    },
    // The marker and all roster changes commit together. On restoration an
    // already merged backup is self-contained, even without the extinct DB.
    united:()=>!!query("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='lumina_union_v1'").get(),
    markUnited(){
      db.exec("CREATE TABLE lumina_union_v1 (completed INTEGER NOT NULL) STRICT");
      query("INSERT INTO lumina_union_v1 VALUES (?)").run(Date.now());
    },
    voyageArchived:()=>!!query("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='lumina_voyage_snapshot_v2'").get(),
    markVoyageArchived(sha256){
      if(!/^[a-f0-9]{64}$/.test(sha256))throw Error('Invalid voyage archive digest');
      atomic(()=>{
        db.exec('CREATE TABLE lumina_voyage_snapshot_v2 (completed INTEGER NOT NULL, sha256 TEXT NOT NULL) STRICT');
        query('INSERT INTO lumina_voyage_snapshot_v2 VALUES (?,?)').run(Date.now(),sha256);
      });
    },
    // Read once on startup. Duel totals travel in the same atomic save as the hero.
    duelBoard:()=>query(`SELECT id,username AS name,
         json_extract(mission_state,'$.luminaAtlas.harbor.duelStats.sea') AS sea,
         json_extract(mission_state,'$.luminaAtlas.harbor.duelStats.land') AS land,
         json_extract(mission_state,'$.luminaAtlas.harbor.duelStats.sinks') AS sinks
       FROM players WHERE sea>0 OR land>0 OR sinks>0
       ORDER BY sea DESC,land DESC,sinks DESC,id LIMIT 10`).all(),
    travelers:()=>query('SELECT p.id,coalesce(c.owner_id,p.id) owner,p.updated_at updated FROM players p LEFT JOIN character_slots c ON p.id=c.character_id').all(),
    create,
    characterIds: owner=>[owner,...sql.slots.all(owner).map(row=>row.character_id)],
    addCharacter(owner,name,look) {
      const slot=sql.slots.all(owner).length+2;
      if(slot>6)return;
      const id=create(name,randomBytes(64),randomBytes(24),look.palette,Date.now(),look);
      if(id)sql.addSlot.run(owner,slot,id);
      return id;
    },
    chooseCharacter(owner,id) {
      if(id===owner)sql.resetSlot.run(owner);
      else if(sql.selectSlot.run(owner,id).changes!==1)throw Error('Invalid character selection');
    },
    styleCharacter(id,look) {
      sql.outfit.run(look.palette,look.hero,look.hair,look.skin,Date.now(),
        JSON.stringify(cosmetics(look)),JSON.stringify(kinOf(look)===1),id);
    },
    account: name => sql.byName.get(name),
    portalId,
    isPortal: id => !!sql.isPortal.get(id),
    linkPortal(issuer,subject,name,hash,salt,palette,now,appearance) {
      if(issuer===retiredIssuer)return;
      if (!identityPart(issuer) || !identityPart(subject)) return undefined;
      function register() {
        const existing=portalId(issuer,subject);
        if (existing!==undefined) return existing;
        // Never adopt an existing local account on a name collision.
        const id=create(name,hash,salt,palette,now,appearance);
        if (id===undefined) return undefined;
        sql.bind.run(issuer,identityHash(issuer,subject),id,now);
        return id;
      }
      return db.isTransaction ? register() : atomic(register);
    },
    consumeNonce(issuer,jti,expires,now) {
      if (!identityPart(issuer) || typeof jti!=='string' || !/^[A-Za-z0-9_-]{22,128}$/.test(jti)
          || !Number.isSafeInteger(now) || !Number.isSafeInteger(expires) || expires<=now) return false;
      return sql.nonce.run(issuer,identityHash(issuer,jti),expires,now).changes===1;
    },
    // Move a verified old session to the adult-only scope without changing
    // its expiry, selected traveler, identity or any gameplay records.
    confirmAdult(previous,next) {
      return atomic(()=>{
        const result=query('UPDATE sessions SET token_hash=? WHERE token_hash=? AND expires_at>?').run(next,previous,Date.now());
        if(result.changes!==1)return false;
        query('UPDATE character_selection SET token_hash=? WHERE token_hash=?').run(next,previous);
        return true;
      });
    },
    issue(hash,id,expires,mode='local') {
      const result=sql.createSession.run(hash,expires,mode,id,mode);
      if (result.changes!==1) throw new Error('Session issuer does not match account');
      return result;
    },
    revoke: (hash,mode='local') => sql.endSession.run(hash,mode),
    session: (hash,mode='local') => sql.session.get(hash,Date.now(),mode),
    reap() {
      const now=Date.now();
      sql.reap.run(now);
      sql.reapNonces.run(now);
    },
    player(id) {
      const p=sql.player.get(id);
      if (!p) return undefined;
      p.drops=JSON.parse(p.drops);
      p.nodes=JSON.parse(p.nodes);
      p.tasks=JSON.parse(p.tasks);
      // Never expose the private region extension on a game packet.
      if(p.tasks.luminaAtlas){
        p.atlas=p.tasks.luminaAtlas;
        delete p.tasks.luminaAtlas;
        p.coast=p.atlas.coast;
        if(p.atlas.level>20)p.level=p.atlas.level;
      }
      p.style=cosmetics(p.tasks.outfit);
      delete p.tasks.outfit;
      const {homestead}=p.tasks;
      if (homestead?.v===1) {
        delete p.tasks.homestead;
        p.farm=homestead.farm;
        p.trail=homestead.trail;
        const loc=homestead.at;
        if (loc && Object.hasOwn(ZONES,loc.zone) && Number.isFinite(loc.x) && Number.isFinite(loc.y)) {
          p.zone=loc.zone; p.x=loc.x; p.y=loc.y;
        }
      }
      return p;
    },
    save(p) {
      // Keep v5 SQL coordinates readable by the previous release and its backup tool.
      // The new position, farm and prior quest progress commit in this same row.
      // Use the versioned position envelope outside migration 004's fixed rectangles.
      const legacy=['field','coast'].includes(p.zone)?[-11,-78,67,52]:
        p.zone==='arena'?[-13,-13,13,13]:[-12,-42,12,12];
      const island=Object.hasOwn(islands,p.zone)||p.x<legacy[0]||p.y<legacy[1]||p.x>legacy[2]||p.y>legacy[3];
      if (island) {
        const [l,t,r,b]=ZONES[p.zone].bounds;
        if (!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<l||p.x>r||p.y<t||p.y>b)
          throw Error('Invalid island position');
      }
      if (!p.tasks||typeof p.tasks!=='object'||Array.isArray(p.tasks)) throw Error('Invalid missions');
      const at=island?{zone:p.zone,x:p.x,y:p.y}:undefined;
      const tasks={...p.tasks,outfit:cosmetics(p.style)};
      if(p.atlas)tasks.luminaAtlas={...p.atlas,coast:p.coast,level:p.level};
      if(island||p.farm)tasks.homestead={v:1,farm:p.farm,trail:p.trail,at};
      sql.save.run(island?0:p.x,island?14:p.y,island?'field':p.zone,p.hp,p.atlas?Math.min(20,p.level):p.level,p.xp,p.gold,p.quest,p.scale,p.ore,p.fish,p.pearl,
        p.mining,p.fishing,p.mineAt,p.fishAt,p.attackedAt,p.spellAt,p.healAt,p.kills,p.drake,p.golem,
        p.essence,p.shard,p.potion,p.gear,p.crafting,p.contract,
        p.keys,+p.prime,p.power,p.powerAt,JSON.stringify(p.drops),JSON.stringify(p.nodes),JSON.stringify(tasks),
        p.hero,p.job,p.skillAAt,p.skillBAt,p.ultimateAt,p.hurtAt,p.charge,
        Date.now(),p.id);
    },
    world() {
      const w = sql.world.get();
      w.encounters = JSON.parse(w.encounters);
      return w;
    },
    saveWorld: w => sql.saveWorld.run(w.spawn,w.hp,+w.bell,w.respawnAt,w.lastHit,JSON.stringify(w.encounters ?? {})),
    hit: (id,now) => sql.hit.run(id,now),
    contributors: since => sql.contributors.all(since),
    clear: () => sql.clear.run(),
    claim: (id,kind,cycle,now) => (kind==='stag'||kind==='bell'?sql.claim:sql.fieldClaim).run(id,kind,cycle,now),
    market: () => sql.market.all(),
    offer: id => sql.offer.get(id),
    list: (id,item,qty,price,now) => sql.list.get(id,item,qty,price,now).id,
    settle(id,buyer,now) {
      const row = sql.settle.run(buyer===null?'cancelled':'bought',buyer,now,id);
      if (row.changes!==1) throw new Error('Listing was already closed');
    },
    seen: (id,nonce) => !!sql.seen.get(id,nonce),
    tradedAt: id => sql.last.get(id)?.recorded_at ?? 0,
    record: (id,nonce,action,listing,item,qty,delta,balance,now) =>
      sql.record.run(id,nonce,action,listing,item,qty,delta,balance,now),
    close() { db.close(); lock.close(); }
  };
}
