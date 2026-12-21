// Only opaque identity digests and game saves reach this database. This is a
// separate file, never a migration in place of a live Vesperwake database.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash} from 'node:crypto';
import {mkdirSync,realpathSync} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../',import.meta.url));
export const digest = value => createHash('sha256').update(value).digest('hex');
export const identity = (issuer,subject) => digest(issuer+'\0'+subject);
export const mailIssuer = 'urn:lumina:mail:v1';
export const guestLifetime = 90*86400;
export const mailLifetime = 8*3600;

export function openStore(directory=process.env.LUMINA_DATA_DIR || join(root,'.lumina')) {
  const dist=resolve(root,'dist');
  const inside=path=>path===dist || path.startsWith(dist+sep);
  if (inside(resolve(directory))) throw Error('Keep LUMINA_DATA_DIR outside dist.');
  mkdirSync(directory,{recursive:true,mode:0o700});
  directory=realpathSync(directory);
  if (inside(directory)) throw Error('Keep LUMINA_DATA_DIR outside dist.');
  const lock=new DatabaseSync(join(directory,'accord.lock.sqlite'));
  let db;
  try {
    lock.exec('PRAGMA busy_timeout=0; BEGIN EXCLUSIVE');
    db=new DatabaseSync(join(directory,'accord.sqlite'));
    const app=db.prepare('PRAGMA application_id').get().application_id;
    if (app!==0x4C554D41 && (app!==0 || db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()))
      throw Error('Not an Accord save database.');
    if (db.prepare('PRAGMA user_version').get().user_version>1) throw Error('Newer save version.');
    db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA synchronous=FULL;
      PRAGMA trusted_schema=OFF;
      BEGIN IMMEDIATE;
      PRAGMA application_id=0x4C554D41;
      CREATE TABLE IF NOT EXISTS heroes(
        id INTEGER PRIMARY KEY, owner TEXT NOT NULL UNIQUE CHECK(length(owner)=64),
        saved TEXT CHECK(json_valid(saved)), changed INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sessions(
        token_hash TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL,
        expires INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS nonces(nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL) STRICT;
      CREATE INDEX IF NOT EXISTS expirations ON sessions(expires);
      CREATE TABLE IF NOT EXISTS voyage_before_v2 (
        id INTEGER PRIMARY KEY, saved TEXT NOT NULL, changed INTEGER NOT NULL
      ) STRICT;
      INSERT OR IGNORE INTO voyage_before_v2
        SELECT id,saved,changed FROM heroes WHERE saved IS NOT NULL
        AND COALESCE(json_extract(saved,'$.saveVersion'),1)=1;
      PRAGMA user_version=1;
      COMMIT;
    `);
    const sql = q => db.prepare(q);
    const qs={
      save:sql('UPDATE heroes SET saved=?,changed=? WHERE id=?'),
      hero:sql('SELECT id,saved FROM heroes WHERE owner=?'),
      newHero:sql('INSERT INTO heroes(owner,saved,changed) VALUES(?,?,?) ON CONFLICT(owner) DO NOTHING'),
      session:sql('SELECT owner,expires FROM sessions WHERE token_hash=? AND kind=? AND expires>?'),
      create:sql('INSERT INTO sessions VALUES(?,?,?,?)'),
      extend:sql('UPDATE sessions SET expires=? WHERE token_hash=?'),
      expire:sql('DELETE FROM sessions WHERE expires<=?'),
      revoke:sql('DELETE FROM sessions WHERE token_hash=?'),
      use:sql('INSERT INTO nonces VALUES(?,?) ON CONFLICT(nonce) DO NOTHING'),
      clear:sql('DELETE FROM nonces WHERE expires<=?')
    };
    function atomic(f) {
      db.exec('BEGIN IMMEDIATE');
      try {const value=f(); db.exec('COMMIT'); return value;}
      catch(err) {db.exec('ROLLBACK'); throw err;}
    }
    return {
      atomic,
      duelBoard:()=>sql(`SELECT id, json_extract(saved,'$.name') AS name,
           json_extract(saved,'$.duelStats.sea') AS sea,
           json_extract(saved,'$.duelStats.land') AS land,
           json_extract(saved,'$.duelStats.sinks') AS sinks
         FROM heroes WHERE sea>0 OR land>0 OR sinks>0
         ORDER BY sea DESC,land DESC,sinks DESC,id LIMIT 10`).all(),
      session(token,kind) {
        return token && qs.session.get(digest(token),kind,Date.now());
      },
      createSession(kind,owner,seconds) {
        const token=randomBytes(32).toString('hex');
        qs.create.run(digest(token),owner || digest(randomBytes(32)),kind,Date.now()+1000*seconds);
        return token;
      },
      extend(token) {qs.extend.run(Date.now()+guestLifetime*1000,digest(token));},
      revoke(token) {if(token)qs.revoke.run(digest(token));},
      consumeNonce(issuer,jti,expires) {
        return qs.use.run(identity(issuer,jti),expires).changes===1;
      },
      reap() {qs.expire.run(Date.now()); qs.clear.run(Date.now());},
      read(owner) {
        const row=qs.hero.get(owner);
        if(!row?.saved)return null;
        return {id:row.id,saved:JSON.parse(row.saved)};
      },
      preview(owner) {
        const record=qs.hero.get(owner);
        if(!record?.saved)return null;
        const {name,job}=JSON.parse(record.saved);
        return {name,job};
      },
      hero(owner) {
        qs.newHero.run(owner,null,Date.now());
        const row=qs.hero.get(owner);
        return {id:row.id,saved:JSON.parse(row.saved)};
      },
      importNew(owner,state) {
        return qs.newHero.run(owner,JSON.stringify(state),Date.now()).changes===1;
      },
      save(id,state) {
        if(qs.save.run(JSON.stringify(state),Date.now(),id).changes!==1)throw Error('Missing hero');
      },
      close() {db.close(); lock.close();}
    };
  } catch(e) {
    db?.close(); lock.close(); throw e;
  }
}
