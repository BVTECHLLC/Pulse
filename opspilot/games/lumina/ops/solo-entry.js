import {cosmetics,kinOf} from '../vale/kin.js'
import {CLASSES} from '../vale/classes.js'
// A throwaway local simulator for the standalone file. It deliberately has
// no persistence interface to the network realm, accounts or order book.
import {createRealm} from '../realm/rules.mjs'
export function startLocal(onMessage,profile={}) {
 let p={id:1,name:'Lark',palette:0,x:0,y:14,hp:CLASSES[profile.job??0].hp,level:1,xp:0,gold:0,quest:0,scale:0,
   fish:0,ore:0,pearl:0,mining:0,fishing:0,mineAt:0,fishAt:0,attackedAt:0,zone:'field',...profile,style:cosmetics(profile),tasks:{vivian:kinOf(profile)===1}}
 let bell={spawn:1,hp:105,respawnAt:0,lastHit:0,bell:0,encounters:{}},lastHit=0
 const receipts=new Set()
 const memory={
   offline:true,atomic:fn=>fn(),world:()=>bell,saveWorld:w=>{bell=w},
   player:()=>({...p}),save:({socket,expires,...row})=>{p={...row}},
   claim:(id,job,n)=>{
     const key=[id,job,n].join('.')
     if(receipts.has(key))throw Error('Duplicate claim')
     receipts.add(key)
   },
   hit:(id,at)=>{lastHit=at},clear:()=>{lastHit=0},
   contributors:since=>lastHit>=since?[{id:1}]:[]
 }
 const realm=createRealm(memory),wire={send:onMessage,close(){}}
 realm.join(1,wire,Number.MAX_SAFE_INTEGER)
 let mark=performance.now(),debt=0
 function advance(){
   const now=performance.now()
   debt+=Math.min(250,now-mark);mark=now
   if(document.hidden){debt=0;return}
   while(debt>=realm.frame){
     debt-=realm.frame
     realm.tick()
   }
 }
 setInterval(advance,25)
 return {send(msg){realm.message(1,wire,msg,Date.now())}}
}
