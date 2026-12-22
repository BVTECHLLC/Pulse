import {gothicCourt} from './gothic.js';
// Blood Moon is a mobile capture-and-defend run. The altar only takes charge
// while a player is inside the circle. Nearby kills speed up the channel.
import * as T from 'three';
const TAU=Math.PI*2;
export const sealTime=12;
export function channel(charge,inside,dt,defeats) {
  return Math.min(sealTime,charge+(inside?dt+Math.min(4,defeats)*.48:0));
}
export function warningHits(age,distance) {
  return age>=1.65 && distance<=2.65;
}
function band(radius,width,color,alpha=1){
  const mesh=new T.Mesh(new T.RingGeometry(radius-width,radius,72),
    new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:alpha,depthWrite:false}));
  mesh.rotation.x=-Math.PI/2;
  return mesh;
}
function jewel(sz,color){
  return new T.Mesh(new T.OctahedronGeometry(sz),new T.MeshStandardMaterial({
    color,emissive:color,emissiveIntensity:.6,metalness:.65,roughness:.21}));
}
export class Eclipse {
  constructor(engine){
    this.game=engine;this.done=0;this.charge=0;this.lastKills=0;
    this.delay=0;this.volley=6;this.strikes=[];this.engaged=false;
    const altar=this.altar=new T.Group();
    this.ring=band(4.6,.16,0x51f5f2);
    altar.add(this.ring,band(4.24,.045,0xaffffa),band(4.45,4.44,0x32ddff,.095));
    this.core=jewel(.5,0x75e7ff);altar.add(this.core);
    this.pips=Array.from({length:12},(_,i)=>{
      const n=jewel(.21,0x566687),a=TAU*i/12;
      n.position.set(Math.cos(a)*4.3,.36,Math.sin(a)*4.3);altar.add(n);return n;
    });
    engine.world.add(altar);
    this.next();
    // A short-range escort and close initial wave put every class into combat immediately.
    if(!engine.weapons.drone)engine.weapons.drone={level:1,next:0,evolved:false};
    else engine.weapons.drone.level++;
    for(let i=0;i<10;i++)engine.spawnEnemy(false,8+i%3);
    engine.scene.fog.color.set(0x172644);engine.scene.background.set(0x111925);
    this.court=gothicCourt(engine);
  }
  next(){
    const g=this.game,p=g.player.pos;
    let target;
    for(let i=0;i<12;i++){
      const angle=(this.done*2.4+i*.52)+.7,r=this.done?16:3;
      const x=p.x+r*Math.cos(angle),z=p.z+r*Math.sin(angle);
      if(!g.terrain.blocked(x,z,0,1.3)&&!g.hazards.some(h=>Math.hypot(x-h.x,z-h.z)<h.r+1)){
        target={x,z};break;
      }
    }
    target??=g.terrain.findFree(p.x+5,p.z-4,0,1.1);
    this.altar.position.set(target.x,.17,target.z);
    this.altar.visible=true;this.charge=0;this.engaged=false;
  }
  warn(x,z){
    const mark=new T.Group(),edge=band(2.7,.115,0xff3563),fill=band(2.66,2.65,0xff2544,.33);
    mark.add(edge,fill);mark.position.set(x,.24,z);this.game.world.add(mark);
    this.strikes.push({mark,fill,age:0});
  }
  update(dt){
    this.court.update();
    const g=this.game,p=g.player,pos=p.pos;
    const kills=g.kills-this.lastKills;this.lastKills=g.kills;
    if(this.delay>0){
      this.delay-=dt;
      if(this.delay<=0)this.next();
    }else if(this.done<3){
      const at=this.altar.position,d=Math.hypot(at.x-pos.x,at.z-pos.z);
      this.engaged=d<=4.6;
      this.charge=channel(this.charge,this.engaged,dt,kills);
      this.core.rotation.y+=dt*2.4;this.core.position.y=1.6+Math.sin(g.elapsed*3)*.32;
      this.ring.material.color.set(this.engaged?0x51ffd5:0xffdf98);
      for(const [i,gem] of this.pips.entries()){
        gem.rotation.y+=dt*3;
        gem.material.emissive.set(i<this.charge?0x53f9ff:0x151931);
        gem.scale.setScalar(i<this.charge?1.6:1);
      }
      if(this.charge>=sealTime){
        this.done++;this.altar.visible=false;
        g.coins+=60;g.souls+=20;g.player.hp=Math.min(p.maxHp,p.hp+28);
        p.frenzy=8;p.dashCooldown=0;g.pulse(9,90,0x7cffe2,{knock:1});
        g.spawnChest(true);g.events.altar?.();
        if(this.done===3){
          g.spawnFinalBoss();
          this.volley=3;
        }else{
          this.delay=6;g.events.toast?.('SEAL '+this.done+' CLOSED · FRENZY +8s · LOOT THE CHEST');
        }
      }
    }
    if(this.done>0&&!g.portal){
      this.volley-=dt;
      if(this.volley<=0){
        this.volley=this.done===3?4:7;
        this.warn(pos.x,pos.z);
        if(this.done>=2)this.warn(pos.x+p.face.x*5,pos.z+p.face.z*5);
        if(this.done===3)this.warn(pos.x-p.face.x*5,pos.z-p.face.z*5);
      }
    }
    for(let i=this.strikes.length-1;i>=0;i--){
      const s=this.strikes[i],v=s.mark.position;s.age+=dt;
      s.fill.scale.setScalar(Math.min(1,s.age/1.65));
      if(s.age<1.65)continue;
      if(!g.portal&&p.invuln<=0&&p.y<.9&&warningHits(s.age,Math.hypot(pos.x-v.x,pos.z-v.z))){
        const amount=Math.max(6,16-p.armor);p.hp-=amount;p.invuln=.5;g.events.damage?.(amount);
        if(p.hp<=0)g.finish(false,'eclipse');
      }
      g.world.remove(s.mark);g.disposeGenerated(s.mark);this.strikes.splice(i,1);
    }
  }
  snapshot(){
    const p=this.game.player.pos,v=this.altar.position;
    return {done:this.done,progress:Math.min(100,Math.floor(this.charge*100/sealTime)),inside:this.engaged,
      target:this.altar.visible?[v.x-p.x,v.z-p.z]:null,delay:Math.ceil(this.delay)};
  }
  dispose(){
    this.court.dispose();
    for(const s of this.strikes)this.game.disposeGenerated(s.mark);
    this.game.disposeGenerated(this.altar);
  }
}
