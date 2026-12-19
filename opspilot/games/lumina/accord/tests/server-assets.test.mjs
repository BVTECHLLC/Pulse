import {test} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {mkdtempSync,cpSync,rmSync,mkdirSync,writeFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Exercise the actual handler in a disposable static root without changing
// the user's build output or requiring a completed client build.
test('Static assets respect the app prefix, CSP, MIME and gzip negotiation',async t=>{
  const tmp=mkdtempSync(join(tmpdir(),'lumina-static-'));
  cpSync(new URL('../backend/',import.meta.url),join(tmp,'backend'),{recursive:true});
  const dist=join(tmp,'dist');
  mkdirSync(join(dist,'assets'),{recursive:true});
  writeFileSync(join(dist,'index.html'),'<!DOCTYPE html><title>Fixture</title>');
  const script='/* a cacheable script */\n'.repeat(150);
  writeFileSync(join(dist,'main.js'),script);
  const files={'scene.glb':'model/gltf-binary','bells.mp3':'audio/mpeg','light.webp':'image/webp','type.woff2':'font/woff2'};
  for(const name of Object.keys(files))writeFileSync(join(dist,'assets',name),'data');
  if(process.platform!=='win32')symlinkSync(join(tmp,'backend','web.mjs'),join(dist,'outside.js'));
  const {webConfig,routes}=await import(pathToFileURL(join(tmp,'backend','web.mjs')));
  const {openStore}=await import(pathToFileURL(join(tmp,'backend','store.mjs')));
  const db=openStore(join(tmp,'db'));
  const web=routes(webConfig({BASE_PATH:'/arcade/lumina/'}),db,()=>{},()=>0,()=>null);
  const host=http.createServer(web.handle);
  t.after(async()=>{
    host.closeAllConnections();await new Promise(resolve=>host.close(resolve));db.close();
    rmSync(tmp,{recursive:true,force:true});
  });
  host.listen(0,'127.0.0.1');await once(host,'listening');
  const origin='http://127.0.0.1:'+host.address().port;
  const base=origin+'/arcade/lumina/';
  const res=await fetch(origin);
  assert.equal(res.url,base);
  assert.equal(res.status,200);
  assert.match(res.headers.get('set-cookie'),/Path=\/arcade\/lumina\/; HttpOnly; SameSite=Strict/);
  assert.match(res.headers.get('content-security-policy'),/'wasm-unsafe-eval'/);
  for(const [file,type] of Object.entries(files)) {
    const result=await fetch(base+'assets/'+file);
    assert.equal(result.headers.get('Content-Type'),type);
    assert.equal(await result.text(),'data');
  }
  if(process.platform!=='win32')assert.equal((await fetch(base+'outside.js')).status,404);
  const text=await fetch(base+'main.js',{headers:{'Accept-Encoding':'gzip;q=0'}});
  assert.equal(text.headers.get('content-encoding'),null);
  assert.equal(await text.text(),script);
  const packed=await fetch(base+'main.js',{headers:{'Accept-Encoding':'gzip'}});
  assert.equal(packed.headers.get('content-encoding'),'gzip');
  assert.equal(await packed.text(),script);
  assert.notEqual(packed.headers.get('etag'),text.headers.get('etag'));
  const cached=await fetch(base+'main.js',{headers:{'Accept-Encoding':'gzip','If-None-Match':packed.headers.get('etag')}});
  assert.equal(cached.status,304);
});
