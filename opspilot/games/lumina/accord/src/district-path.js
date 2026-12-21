// A full flood fill across the enlarged island could visit 100k cells per tap.
// A bounded, slightly weighted A* uses the same half-metre movement checks as
// the old village. Use the closest reachable point if a tap landed on a wall.
const adjacent=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
function heapPush(heap,node){
 let i=heap.length
 while(i>0){
  const parent=(i-1)>>1
  if(heap[parent].score<=node.score)break
  heap[i]=heap[parent]
  i=parent
 }
 heap[i]=node
}
function heapPop(heap){
 const first=heap[0],last=heap.pop()
 if(heap.length){
  let i=0
  while(i*2+1<heap.length){
   let j=i*2+1
   if(j+1<heap.length&&heap[j+1].score<heap[j].score)j++
   if(last.score<=heap[j].score)break
   heap[i]=heap[j];i=j
  }
  heap[i]=last
 }
 return first
}
export function streetPath(p,end,free){
 if(!Number.isFinite(end.x+end.z))return []
 const x=Math.round(p.x*2),z=Math.round(p.z*2)
 const key=(x,z)=>x*512+z
 const start={x,z,cost:0,score:0,id:key(x,z)}
 const tx=end.x*2,tz=end.z*2
 const frontier=[start],seen=new Set(),bestCost=new Map([[start.id,0]]),blocked=new Set()
 const goal=Math.max(.64,1.36*(end.range||0))
 let best=start,error=Math.hypot(x-tx,z-tz)
 for(let n=0;frontier.length&&n<6000;n++){
  const a=heapPop(frontier)
  if(seen.has(a.id))continue
  seen.add(a.id)
  const d=Math.hypot(a.x-tx,a.z-tz)
  if(d<error){best=a;error=d}
  if(d<goal)break
  for(const [u,v] of adjacent){
   const x=a.x+u,z=a.z+v,id=key(x,z)
   if(seen.has(id)||blocked.has(id))continue
   const cost=a.cost+(u&&v?Math.SQRT2:1)
   if(bestCost.get(id)<=cost)continue
   if(!free(x/2,z/2)){blocked.add(id);continue}
   if(u&&v&&(!free(x/2,a.z/2)||!free(a.x/2,z/2)))continue
   const dx=Math.abs(x-tx),dz=Math.abs(z-tz)
   const score=cost+1.14*(Math.max(dx,dz)+(Math.SQRT2-1)*Math.min(dx,dz))
   bestCost.set(id,cost)
   heapPush(frontier,{x,z,id,cost,score,prev:a})
  }
 }
 const steps=[]
 for(let a=best;a.prev;a=a.prev)steps.push({x:a.x/2,z:a.z/2})
 return steps.reverse()
}
