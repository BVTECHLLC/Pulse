import {version as gameVersion} from '../vale/release.js';
import {confluence} from './confluence.mjs';
import {roster, activeId, closeRoster} from './roster.mjs';
import {enroll,verifyWinter} from './enroll.mjs'
// Realm of Lumina sidecar. Direct adaptation of Signal 199X's Node HTTP, scrypt,
// cookie-session and WebSocket flow. Never opens the original Signal database.
import http from 'node:http';
import crypto from 'node:crypto';
import {promisify} from 'node:util';
import {readFile,stat} from 'node:fs/promises';
import {gzip} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {privateName,privateIssuer,privateMode,cost} from './private-player.mjs';
import {safeUsername} from '../moderation.mjs';
import {TITLE,HEROES} from '../vale/luminaConfig.js';
import {detailLimits,kinOf} from '../vale/kin.js';
import {CLASSES} from '../vale/classes.js';
import {openStore} from './store.mjs';
import {createRealm} from './rules.mjs';
import {handshakeOK,openSocket,reject} from './wire.mjs';
import {portalVerifier} from './portal.mjs';

process.umask(0o077);
const log = (event,fields={}) => console.log(JSON.stringify({time:new Date().toISOString(),event,...fields}));
// A failed game write cannot be acknowledged or allowed to live on in memory.
// Stop immediately and reload only committed SQLite state on next start.
function fatal(error) {
  const code = ['ERR_SQLITE_ERROR','EADDRINUSE','EACCES','ENOSPC'].includes(error?.code) ? error.code : 'internal';
  log('realm_stopped_unexpectedly',{code});
  process.exit(1);
}
process.on('uncaughtException',fatal);
process.on('unhandledRejection',fatal);

const env = process.env;
const host = env.HOST || '127.0.0.1';
const port = Number(env.PORT || 3210);
const base = env.BASE_PATH || '/arcade/lumina/';
const origin = env.PUBLIC_ORIGIN || '';
const production = env.NODE_ENV === 'production';
const proxy = env.TRUST_PROXY === 'true';
const secure = origin.startsWith('https://');
const staticRoot = fileURLToPath(new URL('../vale/',import.meta.url));
const dataPath = env.DATA_DIR || fileURLToPath(new URL('../vesper-data/',import.meta.url));
if (!Number.isInteger(port) || port<1 || port>65535 || !/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base)
    || (origin && (!/^https?:\/\//.test(origin) || new URL(origin).origin !== origin))
    || ((production || !['localhost','::1','127.0.0.1'].includes(host)) && !secure)) {
  log('check_port_base_path_and_public_origin');
  process.exit(1);
}
const localOrigins = ['http://localhost:'+port,'http://127.0.0.1:'+port,'http://[::1]:'+port];
const trusted = req => {
  const expected = origin || 'http://' + req.headers.host;
  return (origin || localOrigins.includes(expected)) && req.headers.origin === expected;
};

let portal;
try { portal = portalVerifier(env); }
catch { log('invalid_auth_configuration'); process.exit(1); }
const mode = portal?.mode || 'local';
const cookieName = portal ? 'vw_portal' : 'vw_session';
const lifetime = portal ? 8*3600 : 7*86400;
const store = openStore(dataPath);
const mailIssuer='urn:lumina:mail:v1',mailMode='portal:'+mailIssuer;
if(portal?.issuer===privateIssuer || portal?.issuer===mailIssuer)throw Error('Reserved issuer');
// A verified inbox without a character can finish signup for ten minutes.
// These tickets cannot play, use a roster, or outlive the realm process.
const pendingMail=new Map(), signupLifetime=600;
function pendingSubject(token) {
  if (!portal || !token) return null;
  const entry=pendingMail.get(tokenHash(token));
  return entry && entry.until>Date.now() ? entry.subject : null;
}
function mailSession(token,legacy=false) {
  return portal && token && findSession(token,mailMode,legacy);
}
let verification,firstSignIn
if(portal&&production&&origin==='https://portal.bvtech.org'&&!store.portalId(privateIssuer,privateName)){
  try{firstSignIn=enroll(dataPath,store)}catch{log('winter_setup_unavailable')}
}
const privateId=portal&&secure&&store.portalId(privateIssuer,privateName);
const credential=privateId&&store.privateCredential(privateId);
const enabled=credential&&credential.password_hash.some(byte=>byte!==0);
const privateSession=(token,legacy=false)=>{
  if(!enabled||!token)return null;
  const current=findSession(token,privateMode,legacy);
  return current?.player_id===privateId?current:null;
};
let accord,unified;
const realm = createRealm(store,()=>accord?.size()||0);
const recent = new Map();
let stopping = false, hashing = 0;
function allow(req,category,limit,span=60000,globalLimit=false) {
  // Enable TRUST_PROXY only behind a network-isolated proxy that REPLACES X-Forwarded-For.
  const ip = globalLimit ? 'realm' : (proxy && req.headers['x-forwarded-for']?.split(',')[0].trim().slice(0,64))
    || req.socket.remoteAddress;
  const key = category+'|'+ip, now = Date.now();
  let r = recent.get(key);
  if (!r || r.until <= now) {
    if (!r && recent.size >= 4096) return false;
    r = {count:0,until:now+span};
    recent.set(key,r);
  }
  if (++r.count === limit+1) log('rate_limited',{category});
  return r.count <= limit;
}
const oldHash = token => crypto.createHash('sha256').update(token).digest('hex');
const tokenHash = token => oldHash('lumina:18+:'+token);
function findSession(token,auth,legacy) {
  const current=store.session(tokenHash(token),auth);
  if(current||!legacy)return current;
  const previous=store.session(oldHash(token),auth);
  return previous&&{...previous,needsAge:true};
}
const cookie = req => {
  const matches = (req.headers.cookie || '').split(';').map(part=>part.trim())
    .filter(part=>part.startsWith(cookieName+'='));
  if (matches.length!==1) return;
  const token = matches[0].slice(cookieName.length+1);
  if (/^[0-9a-f]{64}$/.test(token)) return token;
};
const session = (req,legacy=false) => {
  const token=cookie(req);
  const player=privateSession(token,legacy) || mailSession(token,legacy);
  if(player)return player;
  const subject = portal?.subject(req,store);
  if (portal && (!subject || subject.startsWith('mail:'))) return null;
  const current = token && findSession(token,mode,legacy);
  if (current && portal && store.portalId(portal.issuer,subject)!==current.player_id) return null;
  return current;
};
// One save authority, one controller per account and one shared population.
// Complete reconciliation before advertising readiness or allowing writes.
const accordBase=base+'accord/';
try{
  const api=await import('../accord/mount.mjs');
  unified=await confluence({dir:dataPath,store,api,snapshot:production||env.LUMINA_SNAPSHOT==='1'});
  accord=api.mountAccord({
    base:accordBase,dist:fileURLToPath(new URL('../accord/dist/',import.meta.url)),
    origin:secure?origin:'',dataDir:path.resolve(dataPath,'accord'),unified,away:realm.size,
    authenticate(req){
      const current=session(req);
      if(!current)return null;
      const id=activeId(current),accountId=current.player_id;
      const token=cookie(req);
      const auth=privateSession(token)?privateMode:mailSession(token)?mailMode:mode;
      return {accountId,id,expires:current.expires_at,mode:auth===mailMode?'mail':'portal',
        valid(){
          const live=store.session(tokenHash(token),auth);
          return live?.player_id===accountId&&activeId(live)===id;
        }};
    },
    characterIds:owner=>store.characterIds(owner),
    flushCharacter(owner){
      const transferring=store.characterIds(owner).some(id=>realm.controller(id));
      if(!transferring&&!accord.has(owner)&&realm.size()+accord.size()>=16)return false;
      closeRoster(store,realm,owner,replaceController);
      return true;
    },
    loadCharacter:id=>store.player(id)
  });
}catch(error){
  log('unification_paused',{code:error.code||error.name});
  store.close();
  process.exit(1);
}
function setCookie(res,value,maxAge=lifetime) {
  res.setHeader('Set-Cookie',cookieName+'='+value+'; Path='+base+
    '; HttpOnly; SameSite=Strict; Max-Age='+(value ? maxAge : 0)+(secure ? '; Secure' : ''));
}
function json(res,status,data) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(data));
}
function fail(res,status,error) { json(res,status,{error}); }

async function readBody(req) {
  if (Number(req.headers['content-length'])>4096) return;
  const chunks = [];
  let n = 0;
  try {
    for await (const bytes of req) {
      if ((n += bytes.length) > 4096) return;
      chunks.push(bytes);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
    if (body && !Array.isArray(body) && typeof body === 'object') return body;
  } catch { /* Invalid JSON or interrupted request. */ }
}
const scrypt = promisify(crypto.scrypt);
const dummySalt = crypto.randomBytes(24);
// Both sign-in modes accept the same bounded character choices. Gameplay
// fields, balances, portal subjects and entitlement claims never come from JSON.
// Keep the schema's index limits even while testing new character assets.
const lookMax={...detailLimits,build:3,cut:5,iris:6,adorn:5,mark:5,kit:5,cat:1,palette:4,hero:Math.min(3,HEROES.length-1),hair:4,skin:3,job:Math.min(3,CLASSES.length-1)};
const accepted=['username','age18',...Object.keys(lookMax)];
function characterLook(body,local=false) {
  if (!Object.keys(body).every(k=>accepted.includes(k)||(local&&k==='password'))) return null;
  const choices={};
  for (const [key,max] of Object.entries(lookMax)) {
    const v=Object.hasOwn(body,key)?body[key]:0;
    if (!Number.isInteger(v)||v<0||v>max) return null;
    choices[key]=v;
  }
  // Omitted race means a legacy request. Never store contradictory flags.
  choices.race=kinOf(body);
  choices.cat=+(choices.race===1);
  return choices;
}
// Only a verified account can request its own preview. Never echo choices
// from a login request or expose stored credentials and portal identifiers.
function gallery(id){
  return roster(store,realm,{player_id:id,expires_at:Date.now()+10000},{roster:'list'},characterLook,replaceController).data.characters;
}
function signedIn(res,token,id) {
  const {name,hero,hair,skin,palette,job,level,zone,region,hp,maxHp,keys,prime,coast}=realm.me(id);
  setCookie(res,token);
  json(res,200,{ok:true,characters:gallery(id),player:{id,name,hero,hair,skin,palette,job,level,zone,region,hp,maxHp,keys,prime,coast}});
}
// The Portal proxy can normalize an upstream close code. Tell the old
// controller to stop reconnecting before a new screen takes over.
function replaceController(previous) {
  if (!previous) return;
  if (portal) previous.send({type:'replaced'});
  previous.close(4001);
}
function enterPortal(req,res,body) {
  const previous=cookie(req);
  const pending=pendingSubject(previous);
  const current=mailSession(previous);
  const finishing=body.email===true;
  let subject = portal.subject(req,store);
  const verified=subject?.startsWith('mail:');
  // A Portal session may also be open in this browser. Never switch
  // principals when a signup ticket expires or the page is refreshed.
  if (verified && Object.keys(body).length) return fail(res,400,'Expected an empty sign-in request.');
  if (finishing) {
    if (!pending) return fail(res,401,'Verify your email again to create a character.');
    subject=pending;
    delete body.email;
  } else if (!verified && pending) {
    return json(res,200,{needsCharacter:true,email:true});
  } else if (!verified && current) {
    const result=roster(store,realm,current,{roster:'list'},characterLook,replaceController);
    return json(res,result.status,result.data);
  }
  if (!subject) return json(res,401,{portal:true,error:'Sign in to the BVTech portal. The trusted gateway must confirm your session.'});
  const look=characterLook(body);
  if (!look) return fail(res,400,'Invalid character choices.');
  const issuer=verified || finishing ? mailIssuer : portal.issuer;
  let id = store.portalId(issuer,subject);
  if (verified && !id) {
    const now=Date.now();
    for (const [key,entry] of pendingMail) {
      if (now>=entry.until || entry.subject===subject) pendingMail.delete(key);
    }
    if (pendingMail.size>=4096) return fail(res,503,'Please try again later.');
    const ticket=crypto.randomBytes(32).toString('hex');
    pendingMail.set(tokenHash(ticket),{subject,until:now+signupLifetime*1000});
    setCookie(res,ticket,signupLifetime);
    return json(res,200,{needsCharacter:true,email:true});
  }
  if (finishing && id) return fail(res,401,'Verify your email again to sign in.');
  if (!id) {
    if (!Object.keys(body).some(key=>key!=='age18')) return json(res,200,{needsCharacter:true,...(finishing?{email:true}:{})});
    const name = typeof body.username==='string' ? body.username.trim() : '';
    if (!/^[a-zA-Z0-9_]{3,16}$/.test(name) || !safeUsername(name))
      return fail(res,400,'Choose another name with 3–16 letters, digits or underscores.');
    if (body.age18!==true) return fail(res,400,'Lumina is for adults aged 18 and older.');
    if (!allow(req,'register',10,3600000)) return fail(res,429,'Too many attempts. Try again later.');
    // A portal character has no usable local password. The lookup is by subject only.
    id = store.linkPortal(issuer,subject,name,crypto.randomBytes(64),crypto.randomBytes(24),look.palette,Date.now(),look);
    if (!id) return fail(res,409,'That name is already taken.');
  }
  // A mail assertion can only be minted after both gateway confirmations.
  if (!verified && body.age18!==true) return fail(res,400,'Confirm that you are 18 or older.');
  const token = crypto.randomBytes(32).toString('hex');
  store.issue(tokenHash(token),id,Date.now()+lifetime*1000,'portal:'+issuer);
  if (previous) pendingMail.delete(tokenHash(previous));
  accord?.disconnect(id);
  closeRoster(store,realm,id,replaceController);
  signedIn(res,token,id);
}
async function authorize(req,res,route) {
  if (!trusted(req)) return fail(res,403,'Invalid request origin.');
  if (!allow(req,'post',90)) return fail(res,429,'Please slow down.');
  if (route === 'api/logout') {
    // Permit revocation even if the upstream sign-in has already expired.
    const token=cookie(req), guest=privateSession(token), mail=mailSession(token);
    const current=guest||mail||(token&&store.session(tokenHash(token),mode));
    if(token){
      pendingMail.delete(tokenHash(token));
      store.revoke(tokenHash(token),guest?privateMode:mail?mailMode:mode);
    }
    if (current) {accord?.disconnect(current.player_id); realm.controller(activeId(current))?.close(4003);}
    setCookie(res,'');
    return json(res,200,{ok:true});
  }
  const signup = route === 'api/register';
  const privateLogin=enabled&&route==='api/traveler';
  if (portal && !privateLogin && route!=='api/portal') return fail(res,403,'Portal sign-in required.');
  if (!portal && !signup && route !== 'api/portal' && route !== 'api/login') return fail(res,404,'Unknown route.');
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json')
    return fail(res,415,'Expected JSON.');
  const body = await readBody(req);
  if (!body) return fail(res,400,'Invalid request.');
  if(route==='api/portal' && body.confirmSession===true){
    if(body.age18!==true||Object.keys(body).length!==2)return fail(res,400,'Confirm that you are 18 or older.');
    const current=session(req,true);
    if(!current)return fail(res,401,'Sign in again to play.');
    const token=cookie(req);
    if(current.needsAge&&!store.confirmAdult(oldHash(token),tokenHash(token)))return fail(res,401,'Sign in again to play.');
    return json(res,200,{ok:true});
  }
  if(route==='api/portal' && Object.hasOwn(body,'roster')){
    const current=session(req);
    const result=roster(store,realm,current,body,characterLook,replaceController);
    if(current&&result.status===200&&body.roster!=='list')accord?.disconnect(current.player_id);
    return json(res,result.status,result.data);
  }
  if(!portal&&route==='api/portal')return fail(res,404,'Unknown route.');
  if (!allow(req,signup?'register':'login',signup?10:20,signup?3600000:60000))
    return fail(res,429,'Too many attempts. Try again later.');
  if(privateLogin){
    if(!allow(req,'traveler',5,300000)||!allow(req,'private-total',25,300000,true)||hashing>=2)return fail(res,429,'Please try later.');
    const denied=()=>fail(res,401,'Check your game sign-in.');
    if(body.username!==privateName||typeof body.password!=='string'||body.password.length<12||
       body.password.length>128||body.age18!==true||Object.keys(body).length!==3)return denied();
    hashing++;
    let check;
    try{check=await scrypt(body.password,credential.salt,64,cost)}finally{hashing--}
    if(stopping||res.destroyed)return res.end();
    if(!crypto.timingSafeEqual(check,credential.password_hash))return denied();
    const token=crypto.randomBytes(32).toString('hex');
    store.issue(tokenHash(token),privateId,Date.now()+lifetime*1000,privateMode);
    accord?.disconnect(privateId);
    closeRoster(store,realm,privateId,replaceController);
    return signedIn(res,token,privateId);
  }
  if (portal) return enterPortal(req,res,body);
  const name = typeof body.username === 'string' ? body.username.trim() : '';
  const pass = body.password;
  const look = signup && characterLook(body,true);
  const invalid = () => fail(res,401,'Wrong traveler name or password.');
  if (!/^[a-zA-Z0-9_]{3,16}$/.test(name) || (signup && !safeUsername(name))) {
    return signup ? fail(res,400,'Choose another name with 3–16 letters, digits or underscores.') : invalid();
  }
  if (typeof pass !== 'string' || pass.length < 12 || pass.length > 128)
    return signup ? fail(res,400,'Use a password with 12–128 characters.') : invalid();
  if (body.age18 !== true) return fail(res,400,'Lumina is for adults aged 18 and older.');
  if (signup && !look) return fail(res,400,'Invalid character choices.');
  if (hashing >= 2) return fail(res,503,'The gate is busy. Try again shortly.');
  const account = signup ? null : store.account(name);
  const salt = signup ? crypto.randomBytes(24) : account?.salt || dummySalt;
  let hash;
  hashing++;
  try { hash = await scrypt(pass,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024}); }
  finally { hashing--; }
  if (stopping || res.destroyed) return res.end();
  if (!signup && (!account || !crypto.timingSafeEqual(hash,account.password_hash))) return invalid();
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const id = store.atomic(() => {
    const uid = signup ? store.create(name,hash,salt,look.palette,now,look) : account.id;
    if (uid) store.issue(tokenHash(token),uid,now+604800000);
    return uid;
  });
  if (!id) return fail(res,409,'That name is already taken.');
  accord?.disconnect(id);
  closeRoster(store,realm,id,replaceController);
  signedIn(res,token,id);
}
const mime = new Map(Object.entries({
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png',
  '.webp':'image/webp','.jpg':'image/jpeg','.ico':'image/x-icon','.json':'application/json',
  '.wav':'audio/wav','.ogg':'audio/ogg','.mp3':'audio/mpeg','.woff2':'font/woff2','.ttf':'font/ttf'
}));
// Only authored static content enters this cache. A request still revalidates
// against current file metadata. Deduplicate concurrent compression jobs and
// keep at most 4 MiB of source bytes plus one gzip variant per cached file.
const compress = promisify(gzip);
const assets = new Map();
let retained = 0;
function acceptsGzip(value='') {
  let fallback=false;
  for (const candidate of value.toLowerCase().split(',')) {
    const [coding,...params]=candidate.trim().split(/\s*;\s*/);
    if (coding!=='gzip' && coding!=='*') continue;
    const enabled=!params.length || (params.length===1 &&
      /^q=(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(params[0]) && Number(params[0].slice(2))>0);
    if (coding==='gzip') return enabled;
    fallback=enabled;
  }
  return fallback;
}
function representation(bytes,encoding) {
  const tag='"'+crypto.createHash('sha256').update(bytes).digest('base64url')+'"';
  return {bytes,tag,encoding};
}
async function asset(file,packed) {
  const location=path.join(staticRoot,file);
  const info=await stat(location);
  if (!info.isFile()) throw Error('Not a static file');
  if (info.size>1024*1024 || !/\.(?:html|js|css|svg|json|ttf)$/.test(file))
    return representation(await readFile(location));
  const stamp=[info.ino,info.size,info.mtimeMs,info.ctimeMs].join('/');
  let item=assets.get(file);
  if (item?.stamp!==stamp) {
    if (item) { retained-=item.size;assets.delete(file); }
    while (retained+info.size>4*1024*1024 || assets.size>=64) {
      const first=assets.keys().next().value;
      retained-=assets.get(first).size;
      assets.delete(first);
    }
    item={stamp,size:info.size,plain:readFile(location).then(bytes=>representation(bytes))};
    assets.set(file,item);
    retained+=item.size;
    item.plain.catch(()=>{
      if (assets.get(file)===item) { retained-=item.size;assets.delete(file); }
    });
  }
  if (!packed || info.size<512) return item.plain;
  item.gzip ??= item.plain.then(async plain=>{
    const bytes=await compress(plain.bytes,{level:4});
    return bytes.length<plain.bytes.length?representation(bytes,'gzip'):plain;
  }).catch(()=>item.plain);
  return item.gzip;
}

async function handler(req,res) {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Cache-Control','no-store');
  const pageOrigin = origin || 'http://' + req.headers.host;
  if (!origin && !localOrigins.includes(pageOrigin)) return fail(res,403,'Invalid host.');
  const wsOrigin = pageOrigin.replace(/^http/,'ws');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; "+
    "connect-src 'self' "+wsOrigin+"; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'");
  if (stopping) return fail(res,503,'Restarting.');
  const url = req.url.split('?')[0];
  if (req.method === 'GET' && base !== '/' && (url === '/' || url === base.slice(0,-1))) {
    res.writeHead(302,{Location:base});
    return res.end();
  }
  if (!url.startsWith(base)) return fail(res,404,'Not found.');
  if(url.startsWith(accordBase)||url===accordBase.slice(0,-1)){
    if(!accord.healthy())return fail(res,503,'Lumina is restarting.');
    if(url===accordBase+'health' && req.method==='GET')return json(res,200,{
      ok:true,gameVersion,edition:'confluence-1',sharedProgress:store.united(),release:'grand-voyage',
      saveVersion:2,preLaunchSnapshot:store.voyageArchived(),expansion:'lantern-coast-1',islandSnapshot:unified.islandSnapshot,coastSnapshot:unified.coastSnapshot,
      starfallSnapshot:unified.starfallSnapshot
    });
    return accord.handle(req,res);
  }
  const route = url.slice(base.length);
  if (req.method === 'POST' && route.startsWith('api/')) return authorize(req,res,route);
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res,405,'Method not allowed.');
  if(route==='api/winter-check' && verification)return json(res,200,verification);
  if (route === 'health') return json(res,200,{ok:true,gameVersion});
  if (route === 'api/me') {
    if (!allow(req,'me',180)) return fail(res,429,'Please slow down.');
    if (pendingSubject(cookie(req))) return json(res,200,{player:null,portal:true,email:true,needsCharacter:true,...(enabled?{traveler:true}:{})});
    const current = session(req,true);
    if(current?.needsAge)return json(res,200,{player:null,needsAge:true,...(portal?{portal:true}:{})});
    return json(res,200,{player:current ? realm.me(activeId(current)) : null,...(current?{characters:gallery(current.player_id)}:{}),...(portal?{portal:true}:{}),...(enabled?{traveler:true}:{})});
  }
  const file = route || 'index.html';
  const type = mime.get(path.extname(file));
  if (!type || !/^(?:[\w-]+\/)*[\w-][\w.-]*$/.test(file)) return fail(res,404,'Not found.');
  try {
    const {bytes,tag,encoding}=await asset(file,acceptsGzip(req.headers['accept-encoding']));
    res.setHeader('Cache-Control','no-cache');
    res.setHeader('Vary','Accept-Encoding');
    res.setHeader('ETag',tag);
    const tags=(req.headers['if-none-match']||'').split(',').map(s=>s.trim());
    if (tags.some(t=>t==='*' || t===tag || t==='W/'+tag)) {
      res.writeHead(304);
      return res.end();
    }
    if (encoding) res.setHeader('Content-Encoding',encoding);
    res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length});
    res.end(req.method==='HEAD'?undefined:bytes);
  } catch { fail(res,404,'Not found.'); }
}

const server = http.createServer({requestTimeout:10000,headersTimeout:10000},(req,res) => {
  handler(req,res).catch(fatal);
});
server.on('upgrade',(req,socket,head) => {
  socket.on('error',() => socket.destroy());
  if(req.url===accordBase+'ws'){
    if(!accord||stopping||!trusted(req)||!handshakeOK(req)||!allow(req,'connect',80))return reject(socket);
    return accord.upgrade(req,socket,head);
  }
  if (stopping || req.url !== base+'ws' || !trusted(req) || !handshakeOK(req)) return reject(socket);
  if (!allow(req,'connect',80)) return reject(socket,'429 Too Many Requests');
  const current = session(req);
  if (!current) return reject(socket,'401 Unauthorized');
  const id = activeId(current);
  const old = realm.controller(id);
  if (!accord.healthy() || (!old&&!accord.has(current.player_id)&&realm.size()+accord.size()>=16))
    return reject(socket,'503 Service Unavailable');
  accord.disconnect(current.player_id);
  if(!accord.healthy())return reject(socket,'503 Service Unavailable');
  replaceController(old);
  const arriving=unified.enterNine(id);
  let lease;
  const wire = openSocket(req,socket,(msg,now) => realm.message(id,wire,msg,now),() => {
    clearTimeout(lease);
    realm.leave(id,wire);
    log('left',{online:realm.size()});
  });
  // Force a new gateway check even on an otherwise long-lived socket.
  if (portal) lease = setTimeout(()=>wire.close(4010),15*60*1000).unref();
  realm.join(id,wire,current.expires_at,arriving);
  log('joined',{online:realm.size()});
  if (head?.length) wire.receive(head);
});
const timers = [
  setInterval(realm.tick,realm.frame),
  setInterval(realm.ping,10000),
  setInterval(() => {
    store.reap();
    for (const [key,entry] of pendingMail) if (Date.now()>=entry.until) pendingMail.delete(key);
    for (const [key,r] of recent) if (Date.now() >= r.until) recent.delete(key);
  },60000)
];
function stop() {
  if (stopping) return;
  stopping = true;
  timers.forEach(clearInterval);
  try{accord?.stop();}catch{log('accord_checkpoint_error');}
  realm.stop();
  server.close(() => { store.close(); log('realm_stopped'); process.exit(0); });
  setTimeout(() => process.exit(0),3000).unref();
}
for (const sig of ['SIGINT','SIGTERM']) process.on(sig,stop);
server.listen(port,host,()=>{
  log('realm_ready',{title:TITLE,port,base,limit:16,accord:!!accord});
  if(firstSignIn&&enabled){
    const run=async()=>{
      const results=[]
      for(const endpoint of [origin+base,'http://127.0.0.1:'+port+base]){
        if(stopping)break
        if(await verifyWinter(endpoint,origin,firstSignIn,store,privateId,tokenHash,result=>{
          results.push(result)
          verification={results}
        }))break
      }
    }
    setTimeout(()=>run().catch(()=>log('winter_check_failed')).finally(()=>{firstSignIn=undefined}),12000).unref()
  }
});
