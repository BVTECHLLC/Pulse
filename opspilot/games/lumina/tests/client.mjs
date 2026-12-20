import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {walkable,heightAt} from '../vale/atlas.js'
import {extraLandscape} from '../vale/realms.js'
import {ZONES,types,spawns,HEROES} from '../vale/luminaConfig.js'
import {points} from '../vale/points.js'
import {builder} from '../vale/geometry.js'
import {landscape,mineLandscape} from '../vale/land.js'
import {village} from '../vale/village.js'
import {actor,npc} from '../vale/actors.js'
import {beast} from '../vale/beasts.js'

test('standalone build permits only the auto-attack preference and no network or sign-in',()=>{
 const dest=join(mkdtempSync(join(tmpdir(),'vesper-file-')),'Play.html')
 const build=()=>execFileSync(process.execPath,['ops/build-solo.mjs',dest],{cwd:new URL('..',import.meta.url),stdio:'pipe'})
 build()
 const doc=readFileSync(dest,'utf8')
 assert.match(doc,/connect-src 'none'/)
 assert.match(doc,/startLocal\(msg=>/)
 assert.match(doc,/function createRealm\(/)
 assert.match(doc,/KeyW/)
 assert.match(doc,/KeyE/)
 assert.match(doc,/Digit6/)
 assert.match(doc,/function route\(/)
 assert.match(doc,/classTab/)
 assert.match(doc,/Bastion/)
 assert.match(doc,/The Kittens/)
 assert.match(doc,/Become The Kittens/)
 const prefRead="localStorage.getItem('lumina.autoStrike')"
 const prefWrite="localStorage.setItem('lumina.autoStrike',enabled?'on':'off')"
 for(const op of [prefRead,prefWrite])assert.ok(doc.includes(op),op)
 const withoutPrefs=doc.replace(prefRead,'').replace(prefWrite,'')
 assert.doesNotMatch(withoutPrefs,/<link rel="stylesheet"|<form|<script[^>]+src=|<input[^>]+type="password"|\bfetch\(|\bWebSocket\b|\b(?:localStorage|sessionStorage)\b|\bindexedDB\b|\/api\/register/)
 assert.throws(build,/EEXIST/,'An existing file must never be replaced')
 assert.equal(readFileSync(dest,'utf8'),doc)
})
test('every quarter-metre walkable sample connects to spawn in its zone',()=>{
 for(const [zone,left,top,right,bottom,start] of Object.entries(ZONES).map(([id,z])=>[id,...z.bounds,['field','coast'].includes(id)?14:id==='arena'?10:8])){
   const w=4*(right-left)+1,h=4*(bottom-top)+1
   const cells=new Uint8Array(w*h)
   for(let i=0;i<cells.length;i++){
     const x=left+(i%w)*.25,y=top+Math.floor(i/w)*.25
     if(walkable(x,y,zone)){
       assert.ok(Number.isFinite(heightAt(x,y,zone)))
       cells[i]=1
     }
   }
   const from=4*(start-top)*w-4*left
   const q=[from];cells[from]=2
   function visit(i){if(cells[i]===1){cells[i]=2;q.push(i)}}
   for(let k=0;k<q.length;k++){
     const i=q[k]
     if(i%w)visit(i-1)
     if((i+1)%w)visit(i+1)
     visit(i-w);visit(i+w)
   }
   assert.equal(cells.includes(1),false,zone)
   const sites=spawns.map(([id,x,y,zone='field'])=>({id,x,y,zone}))
   for(const p of points.concat(sites).filter(p=>p.zone===zone)){
     assert.ok(walkable(p.x,p.y,p.zone),p.id)
     assert.equal(cells[Math.round(4*(p.y-top))*w+Math.round(4*(p.x-left))],2,p.id)
   }
 }
})
test('all zones, hero designs, NPCs and combat poses have finite renderable geometry',()=>{
 const verify=make=>{
   const b=builder();make(b)
   assert.equal(b.data.length%27,0)
   assert.ok(b.data.every(Number.isFinite))
 }
 for(const weapon of ['Reef knife','Gale bow','Eclipse glaive'])for(const rural of [true,false])verify(b=>actor(b,1,.7,'attack',false,2,0,1,2,rural,weapon,'Prism heart'))
 landscape(verify);village(verify);mineLandscape(verify)
 for(const zone of ['astral','heart','coast','arena','caldera'])extraLandscape(zone,verify)
 for(const k of ['shop','forge','bounty','tide','scout','sage'])verify(b=>npc(b,k,1))
 for(const m of Object.keys(types))for(const windup of [false,true])verify(b=>beast(b,m,.4,windup))
 for(const pose of ['attack','walk','idle','wave'])for(const hero of HEROES.keys())verify(b=>actor(b,0,1,pose,false,hero,hero,hero))
})
