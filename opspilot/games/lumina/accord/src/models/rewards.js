// Boss rewards belong to a single traveler. Reuse the same five painted
// meshes for every raid. Light and rune work goes through the FX batches.
import {workspace} from './compiler.js'

const ink='#242241', lapis='#284575', teal='#2b8e8f', brass='#b86e37',
 gold='#ffbc48', pearl='#ffe9a1', sea=[.19,1.6,1.43], sun=[1.62,.85,.23]
const {PI,sin,cos,min,max}=Math, tau=2*PI
export const rewardColors={Common:0xf1e5cb,Uncommon:0x59ff9a,Rare:0x53baff,Epic:0xd68bff,Mythic:0xffab29}

function coffer(f){
  // Gilded corner bindings, inset navy panels and a sea-glass cabochon.
  f.box(0,.08,0,1.55,.57,.93,ink)
  f.box(0,.18,0,1.59,.36,.95,lapis)
  f.box(0,.56,0,1.63,.09,.985,gold)
  f.box(0,.08,0,1.65,.09,.995,brass)
  for(const d of [-1,1]){
    const side=f.rotate(d<0?PI:0)
    for(const x of [-.647,.647]){
      side.box(x,.02,.44,.21,.15,.18,brass)
      side.box(x,.13,.456,.135,.51,.1,gold)
      for(const y of [.24,.46])side.jewel(x,y,.509,.045,.083,pearl,5)
      side.rod([x,.17,.486],[x*.46,.53,.486],.031,brass)
    }
    side.ring(0,.465,.503,.208,.21,brass,8)
    side.ring(0,.465,.511,.164,.045,gold,8)
    side.jewel(0,.465,.522,.112,.26,sea,6)
  }
  f.box(0,.63,0,1.39,.024,.77,sun)
  for(let i=0;i<12;i++){
    const x=i%4, z=Math.floor(i/4)
    f.jewel((x-1.5)*.32,.638,(z-1)*.22,.137,.09+.1*sin(i*2)**2,i%4?gold:pearl,6)
  }
}

function canopy(f){
  // Pivot is at the hinge, behind the chest. The cover is hollow to
  // expose the polished inner brass when it swings up.
  const segment=(x,angle,r)=>[x,r*sin(angle),.475+r*cos(angle)]
  for(let i=0;i<8;i++){
    const a=PI*i/8,b=PI*(i+1)/8
    for(const [x,w,r,c] of [[-.795,1.59,.475,i%2?lapis:teal],[-.727,.16,.505,gold],[.567,.16,.505,gold]]){
      f.quad(segment(x,a,r),segment(x+w,a,r),segment(x+w,b,r),segment(x,b,r),c)
    }
    for(const d of [-1,1]){
      const x=d*.795
      f.tri([x,0,.475],segment(x,a,.475),segment(x,b,.475),brass)
      f.rod(segment(x,a,.469),segment(x,b,.469),.041,pearl)
    }
  }
  f.box(0,.005,.945,1.598,.076,.08,brass)
  f.box(0,.005,.005,1.598,.075,.08,brass)
  f.jewel(0,.476,.475,.157,.166,sea,8)
}

function pedestal(f,altar){
  const hue=altar?sun:sea
  f.spire(0,.024,0,1.004,.15,ink,.92,12)
  f.spire(0,.17,0,.92,.046,gold,.9,12)
  f.spire(0,.216,0,.89,.064,lapis,.79,12)
  f.spire(0,.28,0,.79,.01,teal,0,12)
  for(let j=0;j<12;j++)f.rotate(j*tau/12).box(0,.15,.88,.061,.104,.076,hue)
  if(altar){
    f.spire(0,.28,0,.642,.593,ink,.4,8)
    f.spire(0,.863,0,.407,.201,brass,.62,8)
    f.spire(0,1.06,0,.62,.069,gold,.62,8)
    f.spire(0,1.124,0,.6,.032,sun,0,8)
    for(let j=0;j<4;j++){
      const g=f.rotate(j*tau/4+PI/4)
      g.rod([0,.29,.65],[0,1.34,.491],.087,gold,.036)
      g.jewel(0,1.37,.48,.081,.15,sun)
    }
  }
}

function jewel(f){
  f.jewel(0,0,0,.318,.98,sun)
  for(let i=0;i<6;i++){
    const g=f.rotate(i*tau/6)
    g.rod([0,-.506,0],[0,0,.316],.028,gold)
    g.rod([0,0,.316],[0,.506,0],.021,pearl)
    g.jewel(0,0,.316,.04,.126,pearl)
  }
}

export class Rewards {
  constructor(parent){
    // Bake during world loading so the first boss kill never pays the
    // geometry compilation cost on its impact frame.
    const w=workspace('Relics of the Accord')
    this.chest=w.part('The captain’s coffer',0,0,coffer)
    this.lid=w.part('Coffer lid',0,0,canopy)
    this.chest.add(this.lid)
    this.lid.position.set(0,.652,-.475)
    this.portal=w.part('Return plinth',0,0,f=>pedestal(f,false))
    this.altar=w.part('Ascent altar',0,0,f=>pedestal(f,true))
    this.crystal=w.part('Guiding flame',0,0,jewel)
    this.altar.add(this.crystal)
    this.root=w.finalize()
    this.root.visible=false
    parent.add(this.root)
  }
  update(s,fx){
    const p=s?.self, reward=p?.reward
    if(!reward||reward.zone!==p.zone||!Number.isFinite(reward.x+reward.z)){
      this.clear()
      return
    }
    this.root.visible=true
    const {x,z,opened,portal,altar}=reward,t=fx.clock
    const age=opened?max(0,(s.time??0)-(reward.openedAt??-10)):0
    this.chest.position.set(x,.062,z)
    this.lid.rotation.x=-1.96*(1-(1-min(1,age/.48))**3)
    const color=opened?rewardColors[reward.rarity]||0xffc656:0xffc656
    fx.glyphs.put(x,.103,z,1.25,1.25,1,color,PI/2,0,0,6,0,opened?.44:.85,t)
    if(opened&&age<6){
      const intensity=min(1,age*6,(6-age)*.65)
      fx.lightSprites.put(x,3.13,z,1.08,2.5,1,color,0,0,0,4,age,intensity,t)
    }else if(!opened){
      fx.lightSprites.put(x,1.36+.065*sin(t*3),z,.27,.27,1,color,0,0,0,3,0,.95)
    }
    const motes=6+Math.floor(11*fx.quality)
    for(let i=0;i<motes;i++){
      const u=(t*.36+i*.618)%1,a=i*2.4+u*1.7,r=opened?.46:.9
      fx.lightSprites.put(x+r*cos(a),.3+u*(opened?2.9:1.38),z+r*sin(a),.057,.111,1,color,0,0,0,3,0,sin(PI*u))
    }
    this.portal.visible=!!portal&&Number.isFinite(portal.x+portal.z)
    if(this.portal.visible){
      const {x,z}=portal
      this.portal.position.set(x,.04,z)
      // A camera-facing aperture keeps the destination visible even when
      // circling the plinth or returning through the room from behind.
      fx.lightSprites.put(x,1.69,z,1.47,1.79,1,0x27e7dd,0,0,0,5,0,1,t)
      fx.glyphs.put(x,.113,z,1.39,1.39,1,0x47ffea,PI/2,0,0,6,0,.96,-t)
      for(let i=0;i<motes*2;i++){
        const u=(t*.33+i*.38197)%1,a=i*2.4+t*1.97,r=1.26*(1-u)
        fx.lightSprites.put(x+r*cos(a),.28+2.61*u,z+r*sin(a),.069,.099,1,0xa4fffa,0,0,0,3,0,sin(PI*u))
      }
    }
    this.altar.visible=!!altar&&Number.isFinite(altar.x+altar.z)
    if(this.altar.visible){
      const {x,z}=altar
      this.altar.position.set(x,.04,z)
      this.crystal.position.y=1.82+.082*sin(t*3)
      this.crystal.rotation.y=t*1.24
      fx.glyphs.put(x,.127,z,1.38,1.38,1,0xffbe55,PI/2,0,0,6,0,.97,t)
      fx.lightSprites.put(x,1.78,z,1.13,1.13,1,0xffb751,0,0,0,0,0,.63+.17*sin(t*2.5))
    }
    // Confirmation uses simulation time, including on delayed snapshots.
    const armed=p.confirm?.id==='portal'?portal:p.confirm?.id==='altar'?altar:null
    if(armed&&Number.isFinite(s.time-p.confirm.at)){
      const charge=min(1,max(0,(s.time-p.confirm.at)/.65))
      fx.glyphs.put(armed.x,.132,armed.z,1.67,1.67,1,charge<1?0xffdf96:0x96ffb5,PI/2,0,0,1,charge,.91,t)
    }
  }
  clear(){if(this.root)this.root.visible=false}
  dispose(){
    if(!this.root)return
    this.root.removeFromParent()
    this.root.traverse(o=>{if(o.isMesh)o.geometry.dispose()})
    this.chest.material.dispose()
    this.root=null
  }
}
