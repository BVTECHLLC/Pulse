import {safeUsername} from '../moderation.mjs';
import {privateName} from './private-player.mjs';

// Use the owner for authentication, and the active character for play.
export const activeId = current => current.character_id ?? current.player_id;

export function closeRoster(store,realm,owner,replaceController) {
  for (const id of store.characterIds(owner)) {
    const old=realm.controller(id);
    if (old) replaceController(old);
  }
}

const failure=(status,error)=>({status,data:{error}});
function preview(p) {
  const {id,name,level,zone,region,hp,maxHp,keys,prime,job,hero,hair,skin,palette,
    build=0,cut=0,iris=0,adorn=0,mark=0,kit=0,cat=false,race=+cat,face=0,pattern=0}=p;
  return {id,name,level,coast:p.coast,zone,region,hp,maxHp,keys,prime,job,hero,hair,skin,palette,
    build,cut,iris,adorn,mark,kit,cat:+cat,race,face,pattern};
}

// Called synchronously with the freshly verified session for this request.
// Never infer ownership from a character name or client-supplied owner ID.
export function roster(store,realm,current,body,characterLook,replaceController) {
  if (!current || current.expires_at<=Date.now()) return failure(401,'Sign in to choose your travelers.');
  const owner=current.player_id, ids=store.characterIds(owner);
  const {roster:op,id,username,...fields}=body;
  let selected=activeId(current);
  if (!ids.includes(selected)) return failure(401,'Sign in to choose your travelers.');
  if (!['list','create','select','style'].includes(op)) return failure(400,'Unknown character request.');
  const choosing=op==='select'||op==='style';
  if (choosing && !ids.includes(id)) return failure(404,'That traveler is unavailable.');
  if ((!choosing && id!==undefined) || (op!=='create' && username!==undefined) ||
      ((op==='list'||op==='select') && Object.keys(fields).length))
    return failure(400,'Invalid character request.');

  if (op==='create'||op==='style') {
    const look=characterLook(fields);
    if (!look) return failure(400,'Invalid character choices.');
    if (op==='create') {
      if (ids.length>=6) return failure(409,'All six traveler slots are in use.');
      const name=typeof username==='string'?username.trim():'';
      if (!/^[a-zA-Z0-9_]{3,16}$/.test(name)||!safeUsername(name)||name.toLowerCase()===privateName.toLowerCase())
        return failure(400,'Choose another name with 3–16 letters, digits or underscores.');
      const fresh=store.atomic(()=>{
        const added=store.addCharacter(owner,name,look);
        if (added) store.chooseCharacter(owner,added);
        return added;
      });
      if (!fresh) return failure(409,'That name is already taken.');
      ids.push(fresh);
      selected=fresh;
      closeRoster(store,realm,owner,replaceController);
    } else {
      // Drain dirty player writes before applying the appearance-only patch.
      closeRoster(store,realm,owner,replaceController);
      const old=preview(realm.me(id));
      for (const key of Object.keys(look)) if (!Object.hasOwn(fields,key)) look[key]=old[key];
      // Legacy editors send only cat. A false flag from such a client must
      // not silently turn a Vesperi or Hartkin back into a human.
      if (!Object.hasOwn(fields,'race')&&Object.hasOwn(fields,'cat'))
        look.race=fields.cat?1:old.race===1?0:old.race;
      look.cat=+(look.race===1);
      store.atomic(()=>{
        store.styleCharacter(id,look);
        store.chooseCharacter(owner,id);
      });
      selected=id;
    }
  } else if (op==='select' && selected!==id) {
    store.chooseCharacter(owner,id);
    closeRoster(store,realm,owner,replaceController);
    selected=id;
  }
  const characters=ids.map(i=>preview(realm.me(i)));
  const player=characters.find(p=>p.id===selected);
  return {status:200,data:{ok:true,player,characters}};
}
