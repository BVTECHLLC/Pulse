// One character, one SQLite commit. The Harbor renderer and the Nine Shores
// renderer consume different wire shapes. Only the realm may translate them.
import {DatabaseSync,backup} from 'node:sqlite';
import {existsSync,mkdtempSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createFarm} from '../vale/hearth.js';
import {projectHunts} from '../vale/shoreBook.js';
import {wornLook} from '../vale/kin.js';
import {CLASSES} from '../vale/classes.js';

const jobs=['Mage','Knight','Rogue','Ranger'];
const index=job=>job==='Rogue_Hooded'?2:job==='Barbarian'?1:jobs.indexOf(job);
const core=['potion','ore','fish','pearl','scale','essence','shard'];
const int=n=>{
  if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid character total');
  return n;
};
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const oldKey=(owner,id)=>createHash('sha256').update('lumina:accord:legacy-slot:v1\0'+owner+'/'+id).digest('hex');
const verify=db=>{
  if(db.prepare('PRAGMA application_id').get().application_id!==0x4C554D41||
     db.prepare('PRAGMA user_version').get().user_version!==1||
     db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')
    throw Error('Unrecognized or damaged Harbor archive');
};

// Take a new, consistent snapshot pair before the first merge. An interrupted
// copy never becomes the recovery directory. A retry verifies the manifest.
async function archive(dir,legacy) {
  const out=join(dir,'snapshot-before-union-v1');
  if(!existsSync(out)){
    const tmp=mkdtempSync(join(dir,'.union-'));
    const dest=join(tmp,'backup');
    execFileSync(process.execPath,[fileURLToPath(new URL('../ops/backup.mjs',import.meta.url)),
      'backup',dir,dest],{stdio:'pipe',timeout:90000});
    const files={'vesper.sqlite':hash(join(dest,'vesper.sqlite'))};
    if(legacy){
      const target=join(dest,'accord.sqlite');
      await backup(legacy,target);
      const copy=new DatabaseSync(target);
      try{copy.exec('PRAGMA journal_mode=DELETE');verify(copy);}finally{copy.close();}
      files['accord.sqlite']=hash(target);
    }
    writeFileSync(join(dest,'union.json'),JSON.stringify({version:1,files}),{flag:'wx',mode:0o600});
    renameSync(dest,out);
  }
  const manifest=JSON.parse(readFileSync(join(out,'union.json'),'utf8'));
  if(manifest.version!==1||!!legacy!==!!manifest.files['accord.sqlite'])throw Error('Incomplete backup pair');
  for(const file of legacy?['vesper.sqlite','accord.sqlite']:['vesper.sqlite'])
    if(hash(join(out,file))!==manifest.files[file])throw Error('Backup mismatch');
}

function share(p,row){
  p.name=row.name;
  p.look={...wornLook(row),hero:row.hero,palette:row.palette,skin:row.skin,hair:row.hair,
    job:row.job,weapon:row.tasks.tides?.weapon,gem:row.tasks.tides?.gem};
  p.level=row.level;
  p.xp=row.xp;
  p.gear=row.gear;
  if(index(p.job)!==row.job)p.job=jobs[row.job];
  p.inv.crystal=row.gold;
  for(const k of core)p.inv[k]=row[k];
  projectHunts(p,row);
  p.shores={quest:row.quest,kills:row.kills,keys:row.keys,prime:!!row.prime,zone:row.zone};
  const max=(p.job==='Knight'?140:100)+6*(p.level-1);
  p.hp=Math.max(1,Math.min(max,Math.round(max*row.hp/(CLASSES[row.job].hp+8*(row.level-1)))));
  p.maxHp=max;
}
// Keep only Harbor-specific state and the garden's sub-day clock. Spendable
// totals and class/level always come from the authoritative row on arrival.
function region(p) {
  const copy=structuredClone(p);
  for(const key of ['id','level','name','look','xp','gear','shores','hp','maxHp'])delete copy[key];
  for(const key of [...core,'crystal'])delete copy.inv[key];
  return copy;
}

export async function confluence({dir,store,api,snapshot=true}) {
  const {convert,toHarbor,toShores}=api;
  if(![convert,toHarbor,toShores].every(f=>typeof f==='function'))throw Error('Missing transport');
  function seed(row,prior,latest){
    if(row.atlas)return;
    const hadFarm=!!row.farm;
    row.farm??=createFarm();
    if(prior&&!hadFarm)row.farm.bag={};
    const wallet=int(row.gold+((hadFarm||!prior)?row.farm.coins:0));
    const projection=convert(row);
    const p=prior||projection;
    if(!p.inv||!p.level||index(p.job)<0)throw Error('Unreadable split traveler');
    if(prior){
      // Tidebound did not retain its baseline. Keep the greater overlapping
      // value once. Never credit a second copy of named fish, gems or ores
      // that were already converted into anonymous materials at first import.
      row.gold=Math.max(wallet,int(p.inv.crystal??0));
      for(const k of core){
        const alias=Math.max(0,(projection.inv[k]??0)-row[k]);
        row[k]=Math.max(row[k],int(p.inv[k]??0)-alias);
      }
      if(int(p.level)>row.level||p.level===row.level&&int(p.xp)>row.xp){
        row.level=p.level;row.xp=int(p.xp);
      }
      row.gear=Math.max(row.gear,int(p.gear??0));
      if(latest)row.job=index(p.job);
      else if(index(p.job)!==row.job)p.job=jobs[row.job];
      if(latest&&p.hp>0&&p.maxHp>0)
        row.hp=Math.round((CLASSES[row.job].hp+8*(row.level-1))*p.hp/p.maxHp);
    }else{
      row.gold=wallet;
      p.inv.bomb=2; // District ammunition is still usable in the districts.
    }
    row.hp=Math.max(1,Math.min(row.hp,CLASSES[row.job].hp+8*(row.level-1)));
    row.farm.coins=row.gold;
    share(p,row);
    toHarbor(row,p,!!prior);
    row.coast=prior&&!latest?'nine':'harbor';
    row.atlas={v:1,coast:row.coast,harbor:region(p)};
    store.save(row);
  }

  // The v1 file is a read-only import source. A completed merge, including
  // the migration marker, lives entirely in vesper.sqlite and its backups.
  if(!store.united()){
    const file=join(dir,'accord','accord.sqlite');
    const old=existsSync(file)?new DatabaseSync(file,{readOnly:true}):null;
    try {
      if(old)verify(old);
      if(snapshot||old)await archive(dir,old);
      const heroes=old?.prepare('SELECT saved,changed FROM heroes WHERE owner=?');
      store.atomic(()=>{
        let matched=0;
        for(const {id,owner,updated} of store.travelers()){
          const previous=heroes?.get(oldKey(owner,id));
          if(previous&&!previous.saved)throw Error('Incomplete Harbor traveler');
          const prior=previous?JSON.parse(previous.saved):null;
          if(previous&&!prior)throw Error('Empty Harbor traveler');
          if(prior)matched++;
          seed(store.player(id),prior,!prior||previous.changed>=updated);
        }
        if(old&&matched!==old.prepare('SELECT count(*) n FROM heroes').get().n)
          throw Error('Unmatched historical traveler');
        store.markUnited();
      });
    }finally{old?.close();}
  }

  // The old union archive predates later wallet, roster and progression changes.
  // Hold the realm writer lock until the entire current DB has a verified copy.
  // A crash before the marker commits will take another copy on the next boot.
  function checkpoint(prefix){
    const folder=mkdtempSync(join(dir,prefix));
    const dest=join(folder,'backup');
    execFileSync(process.execPath,[fileURLToPath(new URL('../ops/backup.mjs',import.meta.url)),
      'backup',dir,dest],{stdio:'pipe',timeout:90000});
    const manifest=JSON.parse(readFileSync(join(dest,'snapshot.json'),'utf8'));
    if(manifest.format!==1||manifest.schema!==5||manifest.sha256!==hash(join(dest,'vesper.sqlite')))
      throw Error('Lumina backup mismatch');
    return {folder,manifest};
  }
  if(snapshot&&!store.voyageArchived()){
    const {manifest}=checkpoint('snapshot-before-voyage-v2-');
    store.markVoyageArchived(manifest.sha256);
  }
  // On an existing realm the Voyage backup predates the shipyard, fishing and
  // duels. Publish this new recovery point only after verifying the whole copy.
  const islands=join(dir,'snapshot-before-outer-isles-v1');
  if(snapshot&&!existsSync(islands)){
    const {folder}=checkpoint('.outer-isles-');
    renameSync(folder,islands);
  }
  const islandSnapshot=existsSync(join(islands,'backup','snapshot.json'))&&
    existsSync(join(islands,'backup','vesper.sqlite'));
  if(snapshot&&!islandSnapshot)throw Error('Missing Outer Isles recovery point');

  // Keep the post-Outer Isles roster, all slots, purchases and claims together.
  // A failed or truncated archive must never be reported as a recovery point.
  function releaseSnapshot(key,label){
    if(!snapshot)return false;
    const path=join(dir,'snapshot-before-'+key+'-v1');
    if(!existsSync(path)){
      const {folder}=checkpoint('.'+key+'-');
      renameSync(folder,path);
    }
    const manifest=join(path,'backup','snapshot.json');
    const db=join(path,'backup','vesper.sqlite');
    if(existsSync(manifest)&&existsSync(db)){
      const m=JSON.parse(readFileSync(manifest,'utf8'));
      if(m.format===1&&m.schema===5&&m.sha256===hash(db))return true;
    }
    throw Error('Missing or damaged '+label+' recovery point');
  }
  const coastSnapshot=releaseSnapshot('lantern-coast','Lantern Coast');
  // Starfall adds appearance fields to existing slots. Keep an independent,
  // verified copy of every pre-remaster account before accepting players.
  const starfallSnapshot=releaseSnapshot('starfall-harbor','Starfall Harbor');

  const visited=new Map();
  function get(id) {
    const row=store.player(id);
    if(!row)throw Error('Missing traveler');
    if(!row.atlas)seed(row,null,true);
    if(row.atlas.v!==1)throw Error('Unknown traveler version');
    return row;
  }
  function harbor(row){
    const p=structuredClone(row.atlas.harbor);
    share(p,row);
    toHarbor(row,p,false);
    return p;
  }
  function observe(row){
    return {gold:row.gold,level:row.level,xp:row.xp,...Object.fromEntries(core.map(k=>[k,row[k]]))};
  }
  // An escrow sale or previous hit can settle in the other region after
  // departure. Apply the committed delta to the current, potentially dirty,
  // in-memory hero before every checkpoint, including disconnect.
  function catchUp(row,p){
    const base=visited.get(row.id);
    if(!base)return;
    p.inv.crystal=int((p.inv.crystal||0)+(row.gold-base.gold));
    for(const k of core)p.inv[k]=int((p.inv[k]||0)+(row[k]-base[k]));
    const lifetime=q=>(q.level-1)*(100+20*(q.level-2))+q.xp;
    p.xp+=Math.max(0,lifetime(row)-lifetime(base));
    p.gear=Math.max(p.gear,row.gear);
    projectHunts(p,row);
    p.shores={quest:row.quest,kills:row.kills,keys:row.keys,prime:!!row.prime,zone:row.zone};
    visited.set(row.id,observe(row));
  }
  return {
    islandSnapshot,coastSnapshot,starfallSnapshot,
    enterNine(id){
      return store.atomic(()=>{
        const row=get(id);
        const h=row.atlas.harbor;
        // Navigation parameters can request a landing, never authorize it.
        // Check the final committed skiff position and consume the departure.
        const port=row.coast==='harbor'&&h.zone==='sea'
          ?api.outerPorts?.find(q=>Math.hypot(h.x-q.x,h.z-q.z)<=q.range+0.6)?.id:undefined;
        row.coast='nine';
        store.save(row);
        return port;
      });
    },
    read(id){
      const row=store.player(id);
      if(!row?.atlas)return null;
      return {id,saved:harbor(row)};
    },
    hero(id) {
      const row=get(id);
      visited.set(id,observe(row));
      const saved=harbor(row);
      if(row.coast==='nine')Object.assign(saved,{savedAt:0,zone:'harbor',x:0,z:20,mode:'farm',mount:''});
      return {id,saved};
    },
    save(id,p) {
      const row=get(id);
      catchUp(row,p);
      row.gold=int(p.inv.crystal??0);
      for(const key of core)row[key]=int(p.inv[key]??0);
      row.level=int(p.level);row.xp=int(p.xp);row.gear=int(p.gear);
      row.job=index(p.job);
      const max=CLASSES[row.job].hp+8*(row.level-1);
      row.hp=Math.max(1,Math.min(max,Math.round(max*p.hp/p.maxHp)));
      row.farm.coins=row.gold;
      toShores(row,p);
      row.coast='harbor';
      row.atlas.harbor=region(p);
      store.save(row);
      visited.set(id,observe(row));
    },
    sync(p){catchUp(get(p.id),p);},
    release(id){visited.delete(id);},
    duelBoard:store.duelBoard,
    atomic:store.atomic,
    reap(){},
    close(){visited.clear();}
  };
}
