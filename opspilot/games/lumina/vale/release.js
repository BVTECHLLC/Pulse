// Keep this independent of the save format. Character slots and saves can
// survive many client releases without a schema change.
export const version='9.0.0'
export const edition='The Starforged Compass'
export const releaseTitle=edition+' · v'+version
export const changes=[
 ['Wayfinder','Tap your current mode or open Wayfinder to choose Explore, Gather, Fight or Hunt. Use Q to draw or stow your weapon. Safe islands offer a route to battle. The sea offers patrols and fishing.'],
 ['The forge','Press C in Grand Voyage to see 29 plans. Choose an ingredient to find its source or produce it in the workshop. Craft up to five batches of repeatable designs.'],
 ['Nine spell slots','Assign spells in Wayfinder. Use 1–9 on either number row or change pages with N. Try Rimepin for distance, Crosswind to interrupt a charge and Tide Mend when your crew is low. Competitive modes keep their own kits.'],
 ['Horizon','Open the camera controls or press O. Try first person at the bow, a level view on the streets or overhead in a maze. Dragging takes control. Select Follow to restore the traveling camera.'],
 ['Princess Iona','Free the royal clockmaker in the Midnight Belfry. She travels alongside your pet, fires Sunbolts and calls on Second Wind when you are hurt. Already freed her? Open the journal in Lumina Harbor to choose her stance.'],
 ['Court of Hours','Set the Lantern Crown beam and step through the east gate. Defeat the Collector and turn the twin dials with Iona. The throne holds a permanent upgrade.'],
 ['Iona’s Watch','Finish the Court of Hours and restore Sen’s beacon to earn a midnight blue sail with a golden clock. Fit it in the shipyard.'],
 ['A shorter way back','Fall in the castle and return to the landing on that floor. Once the beacon shines, the east gate in the Hall of Hours leads straight to Lantern Crown.'],
 ['Glass Lane','Ask Mira, Finch or Pearl about the flood. Your journal follows their three cases. Look for tide stations on the new headlands.'],
 ['Beyond the bells','Find the west stair in the Hall of Hours. Read the Drowned Registry, balance the Tide Engine and decide who gets the light at Lantern Crown.'],
 ['A wider ocean','Hold Shift while steering or push the stick to its rim to boost. Cruise to recharge. Nine Blackwake patrols now guard the shipping lanes.'],
 ['Familiar faces','Meet the new harbor cast up close. Walk while talking and the conversation ends when you get out of earshot.'],
 ['The Last Hour','At the ferry, choose Free Sail. Open the sea chart and sail north of Frostpine to Bellspire Castle. A clockmaker has stopped the year one minute before midnight.'],
 ['Blackwake corsairs','Red flags mark ambushes. Brace for their volley, aim a cannon or sail clear. Collect five floating caches for a salvage bonus.'],
 ['The beacon lenses','Explore Glassfin Cay and Wicklight Isle. Defeat the guardians and take both lenses to Sen after rescuing Iona.'],
 ['Shipyard','Choose a new hull, including an armored turtle shell. Six more species await in the northern shoals.'],
 ['New Year’s Eve','Look up over the harbor after dark. The winter lights and midnight fireworks are here.'],
 ['Starfall Harbor','A new view of the coast, from its sunlit roofs to the lights on the water. Visit the title screen to meet all four peoples.'],
 ['Travelers','Try a Vesperi hare or an antlered Hartkin in a new slot. Faces, markings and ears are cosmetic. Your existing travelers are still here.'],
 ['Sound','Sound starts with your first interaction. Use the speaker button on either shore to mute or restore it.'],
 ['Willowstead','Choose Free Sail to take your skiff out, or take the direct ferry to Lumina Harbor. Both are free.'],
 ['Harbor districts','Explore 14 districts. Deliver two orders in a district to unlock its beacon riddle and search for the cache.'],
 ['The Outer Isles','Visit every shop and watchtower in the five towns. Help a keeper, follow the clues and find the hidden reward.'],
 ['Trophy lodge','Display a guardian trophy at your island lodge. Open your gate to visitors in the same world.'],
 ['Trade and battle','Shop for ship armor, clothing, tools and gear. Arena duels use equalized stats.']
]

// Only make a read when the player returns from a backgrounded tab. A newly
// published world must never force a reload during play or discard input.
export function displayRelease(root,online,health){
 // A cached launcher can still carry an earlier chapter in its tab title.
 // Keep the title and the visible badges on the same running release.
 const game=root.getElementById('view')?'Realm of Lumina':'Lumina · Grand Voyage'
 const title=game+' · '+releaseTitle+' | BVTech Arcade'
 if(root.title!==title)root.title=title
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
