import {safeUsername} from './moderation.mjs';

import {jobs} from '../src/sim.js';
import {bounds} from '../src/sea.js';
export function entrant(msg,id) {
  const name=typeof msg.name==='string'?msg.name.normalize('NFKC').trim().slice(0,18):'';
  return {
    name:/^[A-Za-z0-9][A-Za-z0-9 _-]*$/.test(name)&&safeUsername(name)?name:'Traveler '+id,
    job:jobs.includes(msg.job)?msg.job:'Knight'
  };
}

const onChart=m=>Number.isFinite(m.x)&&Number.isFinite(m.z)&&m.x>=bounds.left&&m.x<=bounds.right&&m.z>=bounds.top&&m.z<=bounds.bottom;
const bound=(v,min,max)=>Math.min(max,Math.max(min,v));
function key(v) {
  return typeof v==='string' && v.length>0 && v.length<=64 && !/[\x00-\x1f<>]/.test(v)
    && !Object.hasOwn(Object.prototype,v) && v!=='prototype';
}
export function intent(m) {
  if(!m || typeof m!=='object' || Array.isArray(m))return;
  if(m.type==='walk'&&Number.isFinite(m.range)&&onChart(m))
    return {type:'walk',x:m.x,z:m.z,range:bound(m.range,.3,2)}
  if(m.type==='move') {
    const {dx,dz,yaw=0}=m;
    if(![dx,dz,yaw].every(Number.isFinite))return;
    const len=Math.max(1,Math.hypot(dx,dz));
    return {type:'move',dx:dx/len,dz:dz/len,...(m.yaw!==undefined?{yaw:bound(yaw,-1e6,1e6)}:{}),sprint:m.sprint===true};
  }
  if(m.type==='act' && key(m.action)) {
    const clean={type:'act',action:m.action};
    if(m.id!=null) {
      if(!key(m.id) && !(Number.isSafeInteger(m.id)&&m.id>=0&&m.id<=2147483647))return;
      clean.id=m.id;
    }
    if(m.item==='')clean.item='';
    else if(m.item!=null){
      if(!key(m.item))return;
      clean.item=m.item;
    }
    if((m.action==='duel'||m.action==='fish')&&('x' in m||'z' in m)) {
      if(!onChart(m))return;
      clean.x=m.x;clean.z=m.z;
    }
    return clean;
  }
}

// Preserve the simulation's event order. Never fan private events to peers.
export function inView(e,p) {
  return (!e.to || e.to===p.id) && (!e.zone || e.zone===p.zone);
}
