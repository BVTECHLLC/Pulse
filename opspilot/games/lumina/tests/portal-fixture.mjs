// End-to-end handoff in a disposable realm. Local Node plays the gateway.
// No production data, external identities, real mailbox or signing key are used.
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const base='/arcade/lumina/', origin='https://lumina.test', host='127.0.0.1';
const issuer='accord-fixture',audience='accord-test';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const encoded=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const signal=()=>AbortSignal.timeout(6000);

function proof(route,sub) {
  const iat=Math.floor(Date.now()/1000);
  const claims={iss:issuer,aud:audience,sub,path:base+route,iat,exp:iat+25,
    method:route==='api/portal'?'POST':'GET',jti:randomBytes(18).toString('base64url')};
  if(sub.startsWith('mail:'))claims.scope='lumina-mail';
  const unsigned=encoded({alg:'EdDSA',typ:'vw-portal+jwt'})+'.'+encoded(claims);
  return unsigned+'.'+sign(null,Buffer.from(unsigned),privateKey).toString('base64url');
}

async function fixture(t) {
  const data=mkdtempSync(join(tmpdir(),'lumina-handoff-'));
  const probe=createServer().listen(0,host);
  await once(probe,'listening');
  const port=String(probe.address().port);
  const url='http://'+host+':'+port+base;
  probe.close();await once(probe,'close');
  let child;
  async function stop(){
    if(child?.pid&&child.exitCode===null&&child.signalCode===null){
      const done=once(child,'exit',{signal:signal()});
      child.kill('SIGTERM');await done;
    }
  }
  t.after(async()=>{await stop();rmSync(data,{recursive:true,force:true,maxRetries:3});});
  async function start(){
    child=spawn(process.execPath,['realm/server.mjs'],{
      cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','ignore'],
      env:{HOST:host,PORT:port,DATA_DIR:data,BASE_PATH:base,SystemRoot:process.env.SystemRoot,LUMINA_SNAPSHOT:'1',
        AUTH_MODE:'portal',PUBLIC_ORIGIN:origin,PORTAL_ISSUER:issuer,PORTAL_AUDIENCE:audience,
        PORTAL_PUBLIC_KEY:publicKey.export({type:'spki',format:'pem'})}
    });
    let logs='';
    const timeout=signal();
    while(!logs.includes('realm_ready')){
      const [part]=await once(child.stdout,'data',{signal:timeout});
      logs+=part.toString();
      assert.ok(!logs.includes('accord_unavailable'),'The mounted campaign did not start');
    }
    const health=await fetch(url+'health',{signal:signal()});
    assert.equal(health.status,200);
  }
  const headers=(route,sub,cookie='')=>({Origin:origin,Cookie:cookie,
    ...(sub?{'X-Vesper-Assertion':proof(route,sub)}:{})});
  async function request(route,sub,cookie,body){
    const res=await fetch(url+route,{method:body?'POST':'GET',signal:signal(),
      headers:{...headers(route,sub,cookie),'Content-Type':'application/json'},
      body:body&&JSON.stringify(body)});
    assert.equal(res.status,200,route+' should be reachable');
    return {data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
  }
  function socket(route,sub,cookie) {
    return new WebSocket(url.replace('http:','ws:')+route,{headers:headers(route,sub,cookie)});
  }
  async function accord(sub,cookie,slot) {
    const ws=socket('accord/ws',sub,cookie);
    await once(ws,'open',{signal:signal()});
    ws.send(JSON.stringify({type:'join',slot,job:'Knight',name:'Ignored',inv:{crystal:1e6}}));
    return ws;
  }
  return {data,start,stop,request,url,socket,accord};
}
async function event(ws){
  const [frame]=await once(ws,'message',{signal:signal()});
  return JSON.parse(frame.data);
}
async function until(ws,predicate) {
  for(let i=0;i<25;i++) {
    const value=await event(ws);
    if(predicate(value))return value;
  }
  assert.fail('Timed out waiting for a matching simulation packet');
}

export {fixture,issuer,signal,event,until};
