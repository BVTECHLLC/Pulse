// One-way, optional, operator-only migration from an offline copy of the
// Nine Shores v5 database. No credentials, sessions or raw subjects are read.
import {DatabaseSync} from 'node:sqlite';
import {realpathSync,existsSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {openStore,mailIssuer} from './store.mjs';
import {convert} from './convert.mjs';
export {convert};

export function migrate({source,directory,issuer=process.env.PORTAL_ISSUER||'bvtech-portal',slot=1,write=false}) {
  if(!source||typeof issuer!=='string'||!issuer||issuer===mailIssuer||!Number.isInteger(slot)||slot<1||slot>6)
    throw Error('Supply a backup path and a valid slot number from 1 to 6.');
  source=realpathSync(source);
  if(['-wal','-shm','-journal'].some(suffix=>existsSync(source+suffix)))
    throw Error('Use a self-contained, offline SQLite backup.');
  const old=new DatabaseSync(source,{readOnly:true,allowExtension:false});
  let next;
  try {
    old.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF');
    if(old.prepare('PRAGMA application_id').get().application_id!==0x56535052||
       old.prepare('PRAGMA user_version').get().user_version!==5)
      throw Error('Expected a Vesperwake schema v5 backup.');
    const link=slot===1?'JOIN players p ON p.id=i.player_id':
      'JOIN character_slots c ON c.owner_id=i.player_id AND c.slot=? JOIN players p ON p.id=c.character_id';
    const read=old.prepare(`SELECT i.subject_hash,p.id,p.username,p.job,p.level,p.xp,p.gear,p.gold,
      p.potion,p.fish,p.ore,p.pearl,p.scale,p.essence,p.shard,p.mission_state
      FROM portal_identities i ${link} WHERE i.issuer IN (?,?)`);
    const args=slot===1?[issuer,mailIssuer]:[slot,issuer,mailIssuer];
    const result={dryRun:!write,slot,eligible:0,imported:0,alreadyExists:0};
    if(write)next=openStore(directory);
    const processRows=()=>{
      for(const row of read.iterate(...args)){
        if(!/^[a-f0-9]{64}$/.test(row.subject_hash))throw Error('Invalid historical identity.');
        const save=convert(row);
        result.eligible++;
        if(next) {
          if(next.importNew(row.subject_hash,save))result.imported++;
          else result.alreadyExists++;
        }
      }
    };
    if(next)next.atomic(processRows);
    else processRows();
    return result;
  } finally {
    old.close(); next?.close();
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    write:{type:'boolean',default:false},slot:{type:'string',default:'1'}}});
  if(positionals.length!==1)throw Error('Usage: node backend/import-legacy.mjs BACKUP.sqlite [--slot 1] [--write]');
  console.log(JSON.stringify(migrate({source:positionals[0],write:values.write,slot:Number(values.slot)})));
}
