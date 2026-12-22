import * as THREE from 'three';
import {installHeroModel} from './hero-assets.js';
import {joint,lowDetail} from './kart-parts.js';
import {classic} from './kart-classic.js';
import {crossover} from './kart-pilots.js';
import {finishFor,garage,rollWheels} from './kart-garage.js';

function makeLabel(name){
  const c=document.createElement('canvas');c.width=256;c.height=60;const x=c.getContext('2d');
  x.fillStyle='#071529dd';x.beginPath();if(x.roundRect){x.roundRect(0,0,256,60,25);x.fill();}else{x.fillRect(0,0,256,60);}x.fillStyle='#ffffff';x.textAlign='center';x.textBaseline='middle';x.font='bold 31px system-ui';x.fillText(String(name||'Racer').slice(0,16),128,31,242);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
  const obj=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));obj.scale.set(6,1.4,1);obj.position.y=6.18;return obj;
}
const trailColors=[0x84faff,0xff76be,0xffda62,0x83ff9b];
const sharedItems={boost:0x75faff,shield:0x58fadd,oil:0xffcb41,pulse:0xc496ff,rocket:0xff6851,
  shockwave:0xff66bb,repair:0x6aff85,overdrive:0xffcb41,lightning:0xffef94,warp:0xae8dff};

export function createKartVisual(k,isSelf=false){
  const g=new THREE.Group(),root=joint(g,'Kart frame');
  const avatar=Number.isInteger(k.avatar)&&k.avatar>=0&&k.avatar<12?k.avatar:0;
  const finish=finishFor(k),kit=garage(root,finish);
  const pilot=joint(root,'Driver');
  const rider=avatar>=6?crossover(pilot,avatar):{classic:classic(pilot,k,finish.paint)};
  const shield=new THREE.Mesh(new THREE.SphereGeometry(3.25,lowDetail?13:21,lowDetail?9:15),
    new THREE.MeshBasicMaterial({color:0x7dfefa,transparent:true,opacity:.17,side:THREE.BackSide,depthWrite:false}));
  shield.position.y=2;shield.visible=false;root.add(shield);
  const shieldBand=new THREE.Mesh(new THREE.TorusGeometry(3.04,.075,5,lowDetail?23:35),
    new THREE.MeshBasicMaterial({color:0xb3faff,transparent:true,opacity:.76,depthWrite:false,blending:THREE.AdditiveBlending}));
  shieldBand.rotation.x=.4;shieldBand.position.y=2.1;shieldBand.visible=false;root.add(shieldBand);
  const flameMat=new THREE.MeshBasicMaterial({color:trailColors[finish.trail],transparent:true,opacity:.88,depthWrite:false});
  const flameGeo=new THREE.ConeGeometry(.214,1,8);
  const flames=[-.811,.811].map(x=>{
    const flame=new THREE.Mesh(flameGeo,flameMat);
    flame.rotation.x=-Math.PI/2;flame.position.set(x,.674,-2.44);flame.visible=false;root.add(flame);return flame;
  });
  const label=makeLabel(k.name);g.add(label);label.visible=!isSelf;
  g.userData={...kit,pilot,rider,avatar,shield,shieldBand,flames,root,label,
    customKart:avatar>=6||finish.body!==0||finish.wheels!==0,
    useSerial:k.useSerial??0,kick:0,disposed:false};
  installHeroModel(g,k);
  return g;
}

function animatePilot(data,k,steer,time,pace){
  const {rider,pilot,avatar}=data;
  const bounce=Math.sin(time*7.9+avatar)*.016*pace;
  pilot.position.y=bounce;
  if(data.hero){data.hero.position.y=bounce;return;}
  if(!rider.head){pilot.rotation.y=-steer*.081;return;}
  const {head,ears,blink,back}=rider;
  const rocking=.019*Math.cos(time*3.7+avatar);
  head.position.y=3.376+rocking+(k.boostTimer>0?.06:0);
  head.rotation.set(rocking+(k.spinTimer>0?-.12:.026*pace),-steer*.225+rocking,steer*.15+rocking);
  // One joined pair of eyes, scaled perpendicular to the face.
  const cycle=(time+avatar*.617+1.7)%4.68;
  blink.scale.y=cycle<.16?.063+.937*Math.abs(cycle-.08)/.08:1;
  const wind=pace*(.164+.092*Math.sin(time*13)),puppy=avatar===6||avatar===7;
  for(let i=0;i<2;i++){
    const side=i?1:-1;
    ears[i].rotation.x=puppy?wind:-wind*.39;
    ears[i].rotation.z=(puppy?1:-1)*side*(rocking+wind*(puppy?.406:.18));
  }
  back.rotation.x=avatar===11?0:Math.sin(time*12)*.069*pace+wind;
  back.rotation.y=steer*.21;
}
export function updateKartVisual(g,k,dt,time){
  const data=g.userData;
  if(data.disposed)return;
  const {shield,shieldBand,flames,root,steering,turret,axle,avatar}=data;
  const speed=k.speed||0,pace=Math.min(1,Math.abs(speed)/32),steer=k.steer||0;
  const ease=1-Math.exp(-10*Math.min(dt,.1));
  g.position.set(k.x,.049+Math.sin(time*18+avatar)*.012*pace,k.z);g.rotation.y=k.heading;
  root.rotation.z+=(steer*(k.drifting?.059:.027)-root.rotation.z)*ease;
  root.rotation.x+=(-pace*.037-root.rotation.x)*ease;
  root.rotation.y=k.spinTimer>0?Math.sin(time*12)*.6:0;
  steering.rotation.z=-steer*.66;
  if(data.hero){
    for(const w of data.heroWheels){
      w.rotation.x+=speed*dt/.67;
      w.rotation.y=w.position.z>0?-steer*.426:0;
    }
  }else rollWheels(axle,speed*dt,steer);
  animatePilot(data,k,steer,time,pace);
  if(k.useSerial!=null&&data.useSerial!==k.useSerial){
    data.kick=1;data.useSerial=k.useSerial;
  }
  data.kick=Math.max(0,data.kick-dt*4.5);
  turret.position.z=1.685-data.kick*.19;
  turret.rotation.y=-steer*.157;
  turret.rotation.x=-data.kick*.26;
  const charged=k.item||(data.kick>0&&k.usedItem);
  turret.material.emissive.setHex(Object.hasOwn(sharedItems,charged)?sharedItems[charged]:0x67efff);
  turret.material.emissiveIntensity=data.kick*.44+(k.item?.115+.068*Math.sin(time*6):0);
  shield.visible=k.shieldTimer>0;shieldBand.visible=shield.visible;
  if(shield.visible){
    shieldBand.rotation.y+=dt*2.8;shield.material.opacity=.10+.09*Math.sin(time*8)**2;
  }
  for(const f of flames){
    f.visible=k.boostTimer>0||k.overdriveTimer>0;
    if(!f.visible)continue;
    f.scale.y=(k.overdriveTimer>0?2.2:1.16)+Math.sin(time*41+f.position.x)*.26;
    f.position.z=-2.22-f.scale.y*.5;
  }
}

export function disposeKart(g){
  if(g.userData.disposed)return;
  g.userData.disposed=true;
  const freed=new Set();
  function release(resource){
    if(!resource||resource.userData?.voltShared||freed.has(resource))return;
    freed.add(resource);resource.dispose();
  }
  g.traverse(o=>{
    if(o.isInstancedMesh)o.dispose();
    // THREE.Sprite shares a module-level quad between all sprites.
    if(!o.isSprite)release(o.geometry);
    if(o.material)for(const mat of Array.isArray(o.material)?o.material:[o.material]){
      if(!mat.userData?.voltShared)release(mat.map);
      release(mat);
    }
  });
}
export {disposeKart as disposeKartVisual};
