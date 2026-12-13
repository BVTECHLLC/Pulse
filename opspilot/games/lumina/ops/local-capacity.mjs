// Run with node ops/local-capacity.mjs. No URL, credentials, or external database.
// Measures movement and outbound JSON payloads on a single local Node server.
// Does not measure signup, rendering, TLS, WAN latency or long-running stability.
import {TITLE,HEROES} from '../vale/luminaConfig.js';
import {CLASSES} from '../vale/classes.js';
import {openStore} from '../realm/store.mjs';
import {createHash,randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync,readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {request} from 'node:http';
import {spawn} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

const count = 16, host = '127.0.0.1', inputPeriod = 50;
const probe = createServer().listen(0,host);
await once(probe,'listening');
const port = String(probe.address().port);
probe.close();
await once(probe,'close');
const origin = 'http://' + host + ':' + port;
const url = origin + '/arcade/lumina/ws';
const dir = mkdtempSync(join(tmpdir(),'lumina-measure-'));
const peers = [];
let child, timer, measuring = false, incomplete = false;

function identities() {
  // Seed synthetic sessions before startup so the login throttle stays intact.
  const store = openStore(dir);
  try {
    return Array.from({length:count+1},(_,i) => {
      const look = {hero:i%HEROES.length,hair:i%5,skin:(i+1)%4,job:(i+1)%CLASSES.length};
      const id = store.create('Sparrow'+(i+100),randomBytes(64),randomBytes(24),i%5,Date.now(),look);
      const token = randomBytes(32).toString('hex');
      store.issue(createHash('sha256').update(token).digest('hex'),id,Date.now()+120000);
      return {Origin:origin,Cookie:'vw_session='+token};
    });
  } finally { store.close(); }
}
async function connect(headers,i) {
  const socket = new WebSocket(url.replace('http:','ws:'),{headers});
  const peer = {socket,frames:0,bytes:0,total:0,gaps:[],last:0,ack:0,moved:false};
  peers.push(peer);
  socket.onmessage = event => {
    if (!measuring) return;
    const msg = JSON.parse(event.data);
    const size = Buffer.byteLength(event.data);
    peer.total += size;
    if (msg.type !== 'snapshot') return;
    if (msg.players.length !== count || msg.zone !== 'field' || msg.self.ack < peer.ack) incomplete = true;
    if (msg.self.hero !== i%HEROES.length || msg.self.skin !== (i+1)%4 || msg.self.hair !== i%5
        || msg.self.job !== (i+1)%CLASSES.length || msg.self.charge !== 0
        || msg.self.maxHp !== CLASSES[(i+1)%CLASSES.length].hp
        || !Array.isArray(msg.self.drops) || msg.self.keys !== 0 || !msg.self.nodes || !msg.self.tasks
        || msg.players.some(p=>!CLASSES[p.job] || 'drops' in p || 'nodes' in p || 'tasks' in p
          || 'inventory' in p || 'skillAAt' in p || 'skillBAt' in p || 'ultimateAt' in p || 'charge' in p)) incomplete = true;
    peer.ack = msg.self.ack;
    peer.moved ||= msg.self.state === 'walk';
    peer.frames++;
    peer.bytes += size;
    const now = performance.now();
    if (peer.last) peer.gaps.push(now - peer.last);
    peer.last = now;
  };
  await once(socket,'open',{signal:AbortSignal.timeout(5000)});
}
function checkLimit(headers) {
  return new Promise((resolve,reject) => {
    const req = request(url,{
      signal:AbortSignal.timeout(3000),
      headers:{...headers, Connection:'Upgrade', Upgrade:'websocket',
        'Sec-WebSocket-Version':'13','Sec-WebSocket-Key':randomBytes(16).toString('base64')}
    });
    req.on('response',res => { res.resume(); resolve(res.statusCode); });
    req.on('error',reject);
    req.on('upgrade',(_,socket) => { socket.destroy(); resolve(101); });
    req.end();
  });
}
// Count the bundled client files independently from gameplay bandwidth. This
// includes all game scripts, layouts, logos and fonts even if a particular
// browser would defer one. Uploaded sound packs are deliberately excluded.
async function clientTransfer() {
  const root=new URL('../vale/',import.meta.url);
  const files=readdirSync(root,{recursive:true})
    .map(file=>file.replaceAll('\\','/'))
    .filter(file=>/^(?:fonts\/)?[\w.-]+\.(?:html|js|css|svg|ttf|woff2?)$/.test(file));
  const summary={assets:files.length,rawBytes:0,transferBytes:0,unchanged:0};
  function load(file,tag) {
    return new Promise((resolve,reject)=>{
      const headers={'Accept-Encoding':'gzip',...(tag?{'If-None-Match':tag}:{})};
      const req=request(new URL(file,url),{headers,signal:AbortSignal.timeout(5000)},res=>{
        const chunks=[];
        res.on('data',chunk=>chunks.push(chunk));
        res.once('error',reject);
        res.once('end',()=>resolve({status:res.statusCode,headers:res.headers,bytes:Buffer.concat(chunks)}));
      });
      req.once('error',reject);
      req.end();
    });
  }
  for (const file of files) {
    const {status,headers,bytes}=await load(file);
    assert.equal(status,200);
    assert.ok(headers.etag);
    const plain=headers['content-encoding']==='gzip'?gunzipSync(bytes):bytes;
    assert.ok(plain.equals(readFileSync(new URL(file,root))));
    summary.rawBytes+=plain.length;
    summary.transferBytes+=bytes.length;
    const retry=await load(file,headers.etag);
    assert.equal(retry.status,304);
    assert.equal(retry.bytes.length,0);
    summary.unchanged++;
  }
  return summary;
}
try {
  const headers = identities();
  child = spawn(process.execPath,['realm/server.mjs'],{
    cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','ignore'],
    env:{HOST:host,PORT:port,DATA_DIR:dir,PUBLIC_ORIGIN:origin,NODE_ENV:'test',SystemRoot:process.env.SystemRoot}
  });
  const [data] = await once(child.stdout,'data',{signal:AbortSignal.timeout(5000)});
  const status = JSON.parse(data);
  assert.equal(status.event,'realm_ready');
  assert.equal(status.title,TITLE);
  assert.equal(status.limit,count);
  const download=await clientTransfer();
  await Promise.all(headers.slice(0,count).map(connect));
  const excessStatus = await checkLimit(headers[count]);
  assert.equal(excessStatus,503);
  await wait(500);
  let tick = 0;
  const start = performance.now();
  measuring = true;
  timer = setInterval(() => {
    tick++;
    peers.forEach(({socket},i) => {
      const angle = (i + tick*inputPeriod/2000)*Math.PI/8;
      if (socket.readyState !== WebSocket.OPEN) { incomplete = true; return; }
      socket.send(JSON.stringify({type:'input',dx:Math.cos(angle),dy:Math.sin(angle),seq:tick,sprint:i%2===0}));
      if (tick%(3800/inputPeriod) === 0) socket.send(JSON.stringify({type:'action',action:'wave'}));
    });
  },inputPeriod);
  await wait(15000);
  measuring = false;
  const seconds = (performance.now() - start)/1000;
  assert.ok(!incomplete && peers.every(p =>
    p.frames > 1 && p.moved && p.ack > 0 && p.socket.readyState === WebSocket.OPEN));
  const total = key => peers.reduce((sum,p) => sum+p[key],0);
  const gaps = peers.flatMap(p => p.gaps).sort((a,b) => a-b);
  const appRate = total('total')/seconds;
  console.log(JSON.stringify({
    title:TITLE,clients:count,seconds:+seconds.toFixed(2),excessStatus,download,
    inputsPerClient:tick,minLastAck:Math.min(...peers.map(p => p.ack)),
    minSnapshots:Math.min(...peers.map(p => p.frames)),
    maxSnapshots:Math.max(...peers.map(p => p.frames)),
    meanSnapshotsPerClientPerSecond:+(total('frames')/count/seconds).toFixed(2),
    meanSnapshotBytes:Math.round(total('bytes')/total('frames')),
    totalSnapshotPayloadBytesPerSecond:Math.round(total('bytes')/seconds),
    totalAppPayloadBytesPerSecond:Math.round(appRate),
    meanAppPayloadBytesPerClientPerSecond:Math.round(appRate/count),
    p95SnapshotGapMs:Math.round(gaps[Math.ceil(.95*gaps.length)-1]),
    maxSnapshotGapMs:Math.round(gaps.at(-1))
  },null,2));
} catch {
  console.error('Local capacity check failed. Confirm the Node version and loopback availability.');
  process.exitCode = 1;
} finally {
  clearInterval(timer);
  for (const p of peers) p.socket.close();
  if (child?.pid && child.exitCode === null && child.signalCode === null) {
    const done = once(child,'exit');
    child.kill('SIGTERM');
    await done;
  }
  // Only the new disposable fixture directory created by this invocation.
  rmSync(dir,{recursive:true,force:true,maxRetries:3});
}
