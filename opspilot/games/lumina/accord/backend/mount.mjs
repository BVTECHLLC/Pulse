// Embedded in the existing Lumina HTTP server. This entry opens no listener,
// creates no sessions, and delegates persistence to the parent when embedded.
export {toHarbor,toShores} from './garden.mjs';
export {convert} from './convert.mjs';
export {outerPorts} from '../src/passages.js';
import {realpathSync,mkdirSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {createHost} from './host.mjs';
import {openStore,identity} from './store.mjs';
import {convert,profileOf} from './convert.mjs';

const positive=n=>Number.isSafeInteger(n)&&n>0;
const signedOut={portal:true,signedIn:false,mode:'required',slot:null,slots:Array(6).fill(null),hero:null};
const saveKey=(owner,id)=>identity('lumina:accord:legacy-slot:v1',owner+'/'+id);

// Public continuity hint only. Session proof and roster ownership remain
// mandatory, including when a browser reconnects after a gateway lease ends.
const binding=key=>identity('lumina:accord:preview:v1',key).slice(0,32);

export function mountAccord({
  base='/arcade/lumina/accord/',dist,dataDir,origin=process.env.PUBLIC_ORIGIN||'',
  authenticate,characterIds,loadCharacter,readLots=()=>[],flushCharacter,unified,away
}) {
  if(!dist || !dataDir || !/^\/(?:[\w-]+\/)+$/.test(base) ||
    ![authenticate,characterIds,loadCharacter,readLots].every(fn=>typeof fn==='function'))
    throw Error('Missing Accord mount configuration.');
  if(origin&&(!origin.startsWith('https://')||new URL(origin).origin!==origin))
    throw Error('Invalid public origin.');
  dist=realpathSync(dist);
  const inside=dir=>dir===dist||dir.startsWith(dist+sep);
  if(inside(resolve(dataDir)))throw Error('Accord data belongs outside public files.');
  mkdirSync(dataDir,{recursive:true,mode:0o700});
  dataDir=realpathSync(dataDir);
  if(inside(dataDir))throw Error('Accord data belongs outside public files.');

  // Legacy slot 1 is the owner row. Secondary rows have no sign-in rights.
  // Always re-read membership on join. Client messages carry slot numbers,
  // never identities, imported fields, or authorization.
  function roster(owner) {
    const ids=characterIds(owner);
    if(!Array.isArray(ids)||ids.length<1||ids.length>6||ids[0]!==owner||
       !ids.every(positive)||new Set(ids).size!==ids.length)throw Error('Invalid roster');
    return ids;
  }
  function session(req) {
    const current=authenticate(req);
    if(!current || !positive(current.accountId)|| !positive(current.id) ||
       !Number.isSafeInteger(current.expires)||current.expires<=Date.now())return null;
    return {owner:current.accountId,active:current.id,valid:current.valid,mode:current.mode==='mail'?'mail':'portal',
      expires:Math.min(current.expires,Date.now()+15*60*1000)};
  }
  function read(id) {
    const row=loadCharacter(id);
    if(!row||row.id!==id)throw Error('Missing character');
    return row;
  }
  const bridge={
    authenticate:session,
    status(req,preview) {
      const current=session(req);
      if(!current)return signedOut;
      const {owner,active,mode}=current;
      const ids=roster(owner),slot=ids.indexOf(active)+1;
      if(!slot)return signedOut;
      const slots=Array(6).fill(null);
      for(const [i,id] of ids.entries()) {
        const key=saveKey(owner,id);
        const profile=preview(owner,unified?id:key)??profileOf(read(id));
        slots[i]={...profile,binding:binding(key)};
      }
      return {portal:true,signedIn:true,mode,slot,slots,hero:slots[slot-1]};
    },
    select({owner,active,valid},msg) {
      const ids=roster(owner);
      if(!ids.includes(active))return;
      const slot=Object.hasOwn(msg,'slot')?msg.slot:ids.indexOf(active)+1;
      if(!Number.isInteger(slot)||slot<1||slot>ids.length)return;
      const id=ids[slot-1],key=saveKey(owner,id);
      if(Object.hasOwn(msg,'binding')&&msg.binding!==binding(key))return;
      if(unified){
        // Late join frames cannot revive a previous selection or signed-out session.
        if(active!==id||!valid?.())return;
        return {key:id,claim:()=>flushCharacter(owner),
          siblings:()=>roster(owner).filter(other=>other!==id).map(other=>read(other).atlas?.harbor).filter(Boolean)};
      }
      return {key,load(){
        flushCharacter?.(id);
        const row=read(id);
        const lots=readLots(id);
        if(!Array.isArray(lots))throw Error('Incomplete district data');
        return convert(row,lots.filter(q=>q?.owner===id));
      }};
    }
  };
  const db=unified||openStore(dataDir);
  try {return createHost({base,dist,origin,bridge,away},db);}
  catch(err){db.close();throw err;}
}
