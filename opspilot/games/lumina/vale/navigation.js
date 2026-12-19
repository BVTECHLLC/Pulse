// Pointer paths are a client convenience. They feed only normalized movement
// into the same controller as WASD. The realm still sweeps every movement step.
import {walkable} from './atlas.js'
import {worldMaps as islands,islandWalk} from './archipelago.js'
import {passGate,ZONES} from './luminaConfig.js'
// A delayed frame can put the camera several metres behind a walking hero.
// Only a discontinuity between authoritative positions cancels navigation.
export function motionChange(previous,current,focus){
 if(!previous||previous.zone!==current.zone||!focus||
    Math.hypot(current.x-previous.x,current.y-previous.y)>3.2)return 'warp'
 return Math.hypot(current.x-focus.x,current.y-focus.y)>3.2?'catchup':'walk'
}
export function route(player,goal){
 const {zone,keys}=player
 if(!goal||!ZONES[zone]||![player.x,player.y,goal.x,goal.y].every(Number.isFinite))return null
 const [left,top,right,bottom]=ZONES[zone].bounds
 // The controller turns within .39 m of a waypoint. Leave half a metre
 // around the pier entrance and buildings to avoid clipping their corners.
 // Keep exact clicks next to walls legal, including players already there.
 const padded=Object.hasOwn(islands,zone)&&islandWalk(player.x,player.y,zone,.5)&&islandWalk(goal.x,goal.y,zone,.5)
 const valid=(x,y)=>(padded?islandWalk(x,y,zone,.5):walkable(x,y,zone))&&passGate(x,y,zone,keys)
 if(goal.zone&&goal.zone!==zone)return null
 const reach=goal.range?Math.min(1.65,goal.range-.5):.42
 const within=(x,y)=>Math.hypot(x-goal.x,y-goal.y)<=reach
 const clear=(a,b)=>{
   const dist=Math.hypot(b.x-a.x,b.y-a.y),steps=Math.ceil(dist*6)
   for(let i=1;i<=steps;i++)if(!valid(a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps))return false
   return true
 }
 if(!goal.range&&!valid(goal.x,goal.y))return null
 if(within(player.x,player.y))return []
 if(valid(goal.x,goal.y)&&clear(player,goal))return [{x:goal.x,y:goal.y}]
 // A bounded half-metre flood fill also handles a locked gate approached
 // for its interaction prompt. Visit only the current zone's static grid.
 const w=2*(right-left)+1,h=2*(bottom-top)+1
 const path=new Int32Array(w*h),queue=new Int32Array(w*h)
 const pos=k=>({x:left+(k%w)*.5,y:top+Math.floor(k/w)*.5})
 let head=0,tail=0,end=-1
 const x0=Math.round(2*(player.x-left)),y0=Math.round(2*(player.y-top))
 for(let y=y0-1;y<=y0+1;y++)for(let x=x0-1;x<=x0+1;x++){
   const k=y*w+x
   if(x<0||x>=w||y<0||y>=h||!clear(player,pos(k)))continue
   path[k]=-1;queue[tail++]=k
 }
 const moves=[1,-1,w,-w]
 while(head<tail){
   const k=queue[head++],a=pos(k)
   if(within(a.x,a.y)){end=k;break}
   for(const d of moves){
     const j=k+d
     if(j<0||j>=path.length||path[j]||(d===1&&k%w===w-1)||(d===-1&&k%w===0))continue
     const b=pos(j)
     if(!valid(b.x,b.y)||!valid((a.x+b.x)*.5,(a.y+b.y)*.5)){path[j]=-2;continue}
     path[j]=k+1;queue[tail++]=j
   }
 }
 if(end<0)return null
 const raw=[]
 for(let k=end;k>=0;k=path[k]-1)raw.push(pos(k))
 raw.reverse()
 if(!goal.range&&clear(raw.at(-1),goal))raw.push(goal)
 const out=[]
 let a=player
 for(let i=0;i<raw.length;){
   let j=i
   while(j+1<raw.length&&clear(a,raw[j+1]))j++
   out.push(a=raw[j]);i=j+1
 }
 return out
}
