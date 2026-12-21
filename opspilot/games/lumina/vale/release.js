// Keep this independent of the save format. Character slots and saves can
// survive many client releases without a schema change.
export const version='4.0.0'
export const edition='The Lantern Coast'
export const releaseTitle=edition+' · v'+version
export const changes=[
 ['Willowstead','Choose Free Sail to take your skiff out, or take the direct ferry to Lumina Harbor. Both are free.'],
 ['Harbor districts','Explore 14 districts. Deliver two orders in a district to unlock its beacon riddle and search for the cache.'],
 ['The Outer Isles','Visit every shop and watchtower in the five towns. Help a keeper, follow the clues and find the hidden reward.'],
 ['Trophy lodge','Display a guardian trophy at your island lodge. Open your gate to visitors in the same world.'],
 ['Trade and battle','Shop for ship armor, clothing, tools and gear. Arena duels use equalized stats.']
]

// Only make a read when the player returns from a backgrounded tab. A newly
// published world must never force a reload during play or discard input.
export function displayRelease(root,online,health){
 for(const label of root.querySelectorAll('.version-label'))label.textContent='v'+version
 /* @network */
 if(!online||!health)return
 let next=0
 const check=async()=>{
  if(root.hidden||Date.now()<next)return
  next=Date.now()+120000
  try{
   const response=await fetch(health,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(6000)})
   if(!response.ok)return
   const result=await response.json()
   if(!result.ok||!/^\d+\.\d+\.\d+$/.test(result.gameVersion)||result.gameVersion===version)return
   const current=version.split('.').map(Number),live=result.gameVersion.split('.').map(Number)
   const i=live.findIndex((v,k)=>v!==current[k])
   if(i<0||live[i]<=current[i])return
   const msg='Lumina v'+result.gameVersion+' is available. Finish your action, then reload to update.'
   const notice=root.getElementById('releaseNotice')
   if(notice){notice.hidden=false;notice.textContent=msg;notice.onclick=()=>{notice.hidden=true}}
   for(const badge of root.querySelectorAll('.version-label'))badge.title=msg
  }catch{} // Offline or temporarily unavailable. Keep the current world running.
 }
 root.addEventListener('visibilitychange',check)
 /* @end */
}
