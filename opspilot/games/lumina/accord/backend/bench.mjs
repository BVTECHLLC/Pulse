// Local, temporary 16-player Emberblast burst. The host, traffic generator
// and clients share this Node process. Metrics describe socket delivery only.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import WebSocket from 'ws';
import {start} from '../server.mjs';
import {openStore} from '../backend/store.mjs';
import {jobs} from '../src/sim.js';
const dir=mkdtempSync(join(tmpdir(),'lumina-burst-'));
let app;
try {
 const store=openStore(dir),cookies=[];
 for(let i=0;i<16;i++) {
   const token=store.createSession('guest',null,120);
   store.importNew(store.session(token,'guest').owner,{x:-2.5+(i%8)*.64,z:15.25+(i%2)*.5,zone:'ember',mode:'fight',name:'Test'+i,job:jobs[i%jobs.length]});
   cookies.push('lumina_accord='+token);
 }
 store.close();
 app=start({PORT:'0',LUMINA_DATA_DIR:dir});
 const {port}=await app.ready;
 const origin='http://127.0.0.1:'+port;
 const clients=await Promise.all(cookies.map(async (Cookie,i)=>{
   const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws',{origin,headers:{Cookie}});
   await once(ws,'open');
   const c={ws,count:0,history:[],blasts:0,size:0,start:0,last:0,max:0};
   ws.on('message',data=>{
      const {state,events}=JSON.parse(data);
      c.count++;c.size+=data.byteLength;
      if(!c.start)c.start=state.time;
      c.last=state.time;c.max=Math.max(c.max,state.online);
      c.blasts+=events.filter(e=>e.type==='explosion'||e.type==='shatter').length;
      c.history.push(performance.now());
   });
   ws.send(JSON.stringify({type:'join',job:jobs[i%jobs.length],name:'Test'+i}));
   return c;
 }));
 const startTime=performance.now();
 const cpu=process.cpuUsage();
 let frame=0;
 while(performance.now()-startTime<8000) {
   for(const c of clients) {
     const send=m=>c.ws.send(JSON.stringify(m));
     send({type:'move',dx:0,dz:frame<48?-1:0,yaw:Math.PI,sprint:false});
     if(frame===9||frame===90)send({type:'act',action:'bomb'});
     if(frame===22)send({type:'act',action:'skill'});
     if(frame===47)send({type:'act',action:'support'});
     if(frame%11===0)send({type:'act',action:'attack'});
   }
   frame++;await wait(35);
 }
 const elapsed=(performance.now()-startTime)/1000;
 const snapshotHz=clients.map(c=>c.count/elapsed);
 const receivedKiBPerSecond=clients.map(c=>c.ws._socket.bytesRead/elapsed/1024);
 const uncompressedKiBPerSecond=clients.map(c=>c.size/elapsed/1024);
 const intervals=clients.flatMap(c=>c.history.slice(1).map((t,i)=>t-c.history[i])).sort((a,b)=>a-b);
 const cpuTime=process.cpuUsage(cpu);
 console.log(JSON.stringify({elapsed,clients:clients.length,snapshotHz,receivedKiBPerSecond,uncompressedKiBPerSecond,maxPlayers:clients.map(c=>c.max),blasts:clients.map(c=>c.blasts),
   p95Gap:intervals[Math.floor(.95*intervals.length)],p99Gap:intervals[Math.floor(.99*intervals.length)],
   secondsSimulated:clients[0].last-clients[0].start,CPU_ms:(cpuTime.system+cpuTime.user)/1000},null,2));
 if(clients.some(c=>c.max!==16||!c.blasts||c.blasts!==clients[0].blasts))process.exitCode=1;
} finally {await app?.stop();rmSync(dir,{recursive:true});}
