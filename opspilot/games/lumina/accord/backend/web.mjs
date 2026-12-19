// Portal mode uses the existing signed relay. Guest cookies and Portal
// identities are separate namespaces. The HTML and all assets are public.
import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream';
import {createGzip} from 'node:zlib';
import {realpath,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {portalVerifier} from './portal.mjs';
import {identity,mailIssuer,guestLifetime,mailLifetime} from './store.mjs';

const defaultDist=fileURLToPath(new URL('../dist/',import.meta.url));
const mime={
  html:'text/html; charset=utf-8', css:'text/css; charset=utf-8', js:'text/javascript; charset=utf-8',
  mjs:'text/javascript; charset=utf-8', json:'application/json', svg:'image/svg+xml',
  glb:'model/gltf-binary', gltf:'model/gltf+json', webp:'image/webp', avif:'image/avif',
  bin:'application/octet-stream', hdr:'image/vnd.radiance', png:'image/png',jpg:'image/jpeg',
  jpeg:'image/jpeg', ogg:'audio/ogg', wav:'audio/wav', mp3:'audio/mpeg', m4a:'audio/mp4',
  woff2:'font/woff2', woff:'font/woff', ttf:'font/ttf', wasm:'application/wasm',
  ico:'image/x-icon', ktx2:'image/ktx2', webmanifest:'application/manifest+json'
};
// Preserve the gateway's no-encoding path. Compress text only for clients
// that explicitly negotiate it, with distinct validators for both variants.
function acceptsGzip(value='') {
  for(const candidate of value.toLowerCase().split(',')) {
    const [coding,...params]=candidate.trim().split(/\s*;\s*/);
    if(coding!=='gzip')continue;
    return !params.length || (params.length===1 &&
      /^q=(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(params[0]) && Number(params[0].slice(2))>0);
  }
  return false;
}
function response(res,status,value) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
  res.end(JSON.stringify(value));
}
function cookie(req,name) {
  const found=(req.headers.cookie||'').split(';').map(c=>c.trim()).filter(c=>c.startsWith(name+'='));
  if(found.length!==1)return;
  const value=found[0].slice(name.length+1);
  if(/^[0-9a-f]{64}$/.test(value))return value;
}
export function webConfig(env) {
  const portal=portalVerifier(env);
  const base=env.BASE_PATH || (portal?'/arcade/lumina/':'/');
  const host=env.HOST||'127.0.0.1',port=Number(env.PORT||8787);
  const origin=env.PUBLIC_ORIGIN || '';
  if(!Number.isInteger(port)||port<0||port>65535||!/^\/(?:[\w-]+\/)*$/.test(base))
    throw Error('Invalid PORT or BASE_PATH.');
  if(origin && (!origin.startsWith('https://') || new URL(origin).origin!==origin))
    throw Error('Use an HTTPS PUBLIC_ORIGIN without a trailing slash.');
  if(!origin && (!['localhost','127.0.0.1','::1'].includes(host)||env.NODE_ENV==='production'))
    throw Error('Use a TLS reverse proxy and set PUBLIC_ORIGIN for non-loopback hosting.');
  if(portal && portal.issuer===mailIssuer)throw Error('Reserved mail issuer.');
  return {portal,host,port,base,origin};
}

export function routes(config,store,disconnect,size,preview) {
  const {portal,origin,base,bridge,dist=defaultDist}=config;
  const name=portal?'vw_portal':'lumina_accord';
  const kind=portal?'mail':'guest';
  const limits=new Map();
  function allow(req) {
    const key=req.socket.remoteAddress;
    const now=Date.now(), entry=limits.get(key);
    if(entry&&entry.until>now)return ++entry.count<=240;
    if(limits.size>=4096) {
      for(const [k,v] of limits)if(v.until<=now)limits.delete(k);
      if(limits.size>=4096)return false;
    }
    limits.set(key,{until:now+60000,count:1});return true;
  }
  function pageOrigin(req) {
    if(origin)return origin;
    const allowed=['localhost','127.0.0.1','[::1]'].map(h=>h+':'+req.socket.localPort);
    return allowed.includes(req.headers.host)?'http://'+req.headers.host:null;
  }
  function trusted(req) {
    const expected=pageOrigin(req);
    return expected && req.headers.origin===expected;
  }
  function setCookie(res,token,seconds) {
    res.setHeader('Set-Cookie',name+'='+token+'; Max-Age='+seconds+'; Path='+base+
      '; HttpOnly; SameSite=Strict'+(origin?'; Secure':''));
  }
  function guest(req,res) {
    let token=cookie(req,name);
    if(!store.session(token,kind))token=store.createSession(kind,null,guestLifetime);
    else store.extend(token);
    setCookie(res,token,guestLifetime);
  }
  function user(req) {
    if(portal && req.headersDistinct['x-vesper-assertion']) {
      const sub=portal.subject(req,store);
      if(!sub || sub.startsWith('mail:'))return null;
      return {owner:identity(portal.issuer,sub),expires:Date.now()+15*60*1000,mode:'portal'};
    }
    const session=store.session(cookie(req,name),kind);
    return session?{...session,mode:kind}:null;
  }
  function authenticate(req) {
    if(req.url!==base+'ws'|| !trusted(req)|| !allow(req))return;
    return bridge?bridge.authenticate(req):user(req);
  }
  async function handle(req,res) {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Frame-Options','SAMEORIGIN');
    const page=pageOrigin(req);
    if(!page)return response(res,403,{error:'Unrecognized host'});
    res.setHeader('Content-Security-Policy',[
      "default-src 'self'", "base-uri 'none'", "object-src 'none'", "frame-ancestors 'self'",
      "script-src 'self' 'wasm-unsafe-eval'", "img-src 'self' blob: data:", "media-src 'self' blob: data:", "font-src 'self' data:",
      "style-src 'self' 'unsafe-inline'", "worker-src 'self' blob:",
      "connect-src 'self' data: blob: "+page.replace(/^http/,'ws')
    ].join('; '));
    const path=req.url.split('?')[0];
    if(req.method==='GET'&&base!=='/'&&(path==='/'||path===base.slice(0,-1))) {
      res.writeHead(302,{Location:base});return res.end();
    }
    if(!path.startsWith(base))return response(res,404,{error:'Unknown path'});
    const route=path.slice(base.length);
    if(req.method==='POST'&&!bridge) {
      if(!trusted(req)||!allow(req))return response(res,403,{error:'Request denied'});
      req.resume();
      if(route==='api/logout') {
        const token=cookie(req,name),current=store.session(token,kind);
        if(current) {
          store.revoke(token);
          disconnect(current.owner);
        }
        setCookie(res,'',0);
        return response(res,200,{ok:true});
      }
      if(portal&&route==='api/portal') {
        const sub=portal.subject(req,store);
        if(!sub)return response(res,401,{error:'A verified Portal identity is required'});
        if(sub.startsWith('mail:')) {
          const owner=identity(mailIssuer,sub);
          setCookie(res,store.createSession(kind,owner,mailLifetime),mailLifetime);
        }
        return response(res,200,{ok:true,portal:true});
      }
      return response(res,404,{error:'Unknown path'});
    }
    if(!['GET','HEAD'].includes(req.method))return response(res,405,{error:'Method not allowed'});
    if(!bridge&&route==='health')return response(res,200,{ok:true,players:size(),capacity:16});
    if(route==='api/me') {
      if(!allow(req))return response(res,429,{error:'Too many sessions'});
      if(bridge){
        if(req.method!=='GET'||req.url!==base+'api/me')return response(res,400,{error:'Invalid status request'});
        return response(res,200,bridge.status(req,preview));
      }
      if(!portal&&req.method==='GET')guest(req,res);
      const current=user(req);
      return response(res,200,{portal:!!portal,signedIn:!!portal&&!!current,
        mode:current?.mode||(portal?'required':'guest'),
        hero:current?preview(current.owner):null});
    }
    let file;
    try { file=decodeURIComponent(route||'index.html'); }
    catch {return response(res,400,{error:'Invalid encoding'});}
    const ext=extname(file).slice(1).toLowerCase();
    if(!Object.hasOwn(mime,ext)||file.includes('\\')||/[\x00-\x1f]/.test(file)||
       file.split('/').some(s=>!s||s.startsWith('.')))return response(res,404,{error:'Unknown asset'});
    let location,info;
    try {
      location=await realpath(resolve(dist,file));
      if(!location.startsWith(resolve(dist)+sep))throw Error('Outside asset root');
      info=await stat(location);
      if(!info.isFile())throw Error('Not a regular file');
    } catch {
      return response(res,404,{error:file==='index.html'?'Build the client first with npm run build':'Unknown asset'});
    }
    const text=info.size>=1024&&['js','mjs','json','css','html','svg'].includes(ext);
    const gzip=text&&acceptsGzip(req.headers['accept-encoding']);
    if(text)res.setHeader('Vary','Accept-Encoding');
    if(file==='index.html'&&req.method==='GET'&&!portal&&!bridge) {
      if(!allow(req))return response(res,429,{error:'Too many sessions'});
      guest(req,res);
    } else if(ext!=='html') {
      const tag='"'+info.size+'-'+Math.floor(info.mtimeMs)+(gzip?'-gzip':'')+'"';
      res.setHeader('ETag',tag);
      res.setHeader('Cache-Control','no-cache');
      if(req.headers['if-none-match']===tag){res.writeHead(304); return res.end();}
    }
    if(gzip)res.setHeader('Content-Encoding','gzip');
    else res.setHeader('Content-Length',info.size);
    res.writeHead(200,{'Content-Type':mime[ext]});
    if(req.method==='HEAD')return res.end();
    const source=createReadStream(location);
    const done=err=>{if(err)res.destroy();};
    if(gzip)pipeline(source,createGzip({level:4}),res,done);
    else pipeline(source,res,done);
  }
  return {handle,authenticate};
}
