// The browser and the multiplayer host share one simulation. Only the host
// resolves online actions and writes saves. No balances come from clients.
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {createHost} from './backend/host.mjs';
import {openStore} from './backend/store.mjs';
import {webConfig} from './backend/web.mjs';

export function start(env=process.env) {
  const config=webConfig(env);
  const host=createHost(config,openStore(env.LUMINA_DATA_DIR));
  const server=http.createServer({requestTimeout:10000,headersTimeout:10000},host.handle);
  server.on('upgrade',host.upgrade);
  let stopping=false;
  const ready=new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(config.port,config.host,()=>resolve(server.address()));
  });
  function stop() {
    if(stopping)return;
    stopping=true;
    host.stop();
    server.closeAllConnections();
    return new Promise(resolve=>server.close(resolve));
  }
  return {ready,stop};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  process.umask(0o077);
  const {origin,host,base}=webConfig(process.env);
  const instance=start();
  const address=await instance.ready;
  console.log('Realm of Lumina • '+(origin||'http://'+(host==='::1'?'[::1]':host)+':'+address.port)+base);
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>instance.stop());
}
