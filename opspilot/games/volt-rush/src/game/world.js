import * as THREE from 'three';
import {ITEM_GATES} from '../shared/sim.js';
import {atmosphere,populate,sceneryBatch} from './environment.js';

// Wrap the seam using the same centered tangent at both copies of the first
// sample. The running UV ends on a whole repeat, even on long circuits.
function strip(track,a,b,y,material,group){
  const pts=track.samples,n=pts.length-1,verts=[],normals=[],uv=[],indices=[];
  const repeats=Math.round(track.length/8);
  for(let i=0;i<=n;i++){
    const p=pts[i],last=pts[(i+n-1)%n],next=pts[(i+1)%n];
    const dx=next.x-last.x,dz=next.z-last.z,length=Math.hypot(dx,dz)||1;
    for(const offset of [a,b]){
      verts.push(p.x+dz/length*offset,y,p.z-dx/length*offset);
      normals.push(0,1,0);uv.push(offset*.12,p.s/track.length*repeats);
    }
    const j=i*2;
    if(i<n)indices.push(j,j+2,j+1,j+1,j+2,j+3);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const band=new THREE.Mesh(geometry,material);band.receiveShadow=true;group.add(band);
}
function asphalt(group,track,high){
  const wood=track.id==='bitopia',w=track.width;
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(2400,2400),new THREE.MeshLambertMaterial({color:track.ground}));
  ground.rotation.x=-Math.PI/2;ground.position.y=-.65;ground.receiveShadow=true;group.add(ground);
  const outer=new THREE.MeshLambertMaterial({color:wood?0xdfa969:track.id==='grove'?0xcdad7a:track.environment==='neon'||track.id==='lumina'?0x453761:0xb3b7b6});
  const road=new THREE.MeshStandardMaterial({color:track.surface,roughness:.92,metalness:.04});
  const mark=new THREE.MeshBasicMaterial({color:track.accent});
  if(typeof document!=='undefined'){
    const tier=high?'desktop':'mobile',base=import.meta.env?.BASE_URL||'/';
    const kind=track.roadTexture||track.environment;
    // Retain a plain asphalt fallback while the single surface texture loads.
    const texture=new THREE.TextureLoader().load(base+'art/textures/'+kind+'-road-'+tier+'.webp',()=>{
      road.color.set(wood?0xffe7ce:track.id==='grove'?0xffebd7:0xffffff);
      road.map=texture;road.needsUpdate=true;
    });
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=high?4:2;
    group.userData.roadTexture=texture;
  }
  strip(track,-w*.73,w*.73,-.05,outer,group);
  strip(track,-w*.5,w*.5,.015,road,group);
  strip(track,-w*.495,-w*.479,.032,mark,group);
  strip(track,w*.479,w*.495,.032,mark,group);
}
function roadFurniture(track,place,high){
  const board=track.id==='bitopia',night=['lumina','neon','moon'].includes(track.environment);
  const w=track.width,global=place(0,0),rails=board?0x98633a:night?0x443a70:0xb4c4cf;
  for(const side of [-1,1]){
    // Join each offset edge point to the next, instead of scaling a straight
    // fence section through a bend. Rail-to-curb spacing stays readable.
    for(let i=0;i<track.samples.length-1;i+=4){
      const a=track.sample(track.samples[i].s),b=track.sample(track.samples[i+4].s);
      const segment=(offset,y,width,height,color,lit=false)=>{
        const x=a.x+a.nx*w*offset*side,z=a.z+a.nz*w*offset*side;
        const u=b.x+b.nx*w*offset*side,v=b.z+b.nz*w*offset*side;
        global(lit?'+box':'box',color,(x+u)*.5,y,(z+v)*.5,width,height,Math.hypot(u-x,v-z)+.075,Math.atan2(u-x,v-z));
      };
      segment(.72,.68,.38,.76,rails);
      segment(.72,1.12,.4,.14,track.accent,true);
      segment(.526,.041,w*.055,.073,i%8?0xfff6df:track.accent);
      if(i%8===0){
        const x=a.x+a.nx*w*.72*side,z=a.z+a.nz*w*.72*side;
        global('box',rails,x,.25,z,.5,1.65,.5);
        global('+box',0xfff7ac,x,1.26,z,.56,.26,.56);
      }
    }
  }
  for(let s=5;s<track.length-4;s+=10){
    const p=track.sample(s),a=Math.atan2(p.tx,p.tz),at=place(p.x,p.z,a);
    at('box',0xf7f7ea,0,.044,0,.16,.025,3.2);
    if(board){
      for(const d of [-1,1])for(let j=-2;j<=2;j++)at('box',0x955e37,d*w*.624,-.034,j*2,w*.158,.025,.105);
    }
  }
  for(let j=0;j<2;j++){
    const p=track.sample(track.length-1+j*1.4),span=w*.95;
    const at=place(p.x,p.z,Math.atan2(p.tx,p.tz));
    for(let i=0;i<16;i++)at('box',(i+j)%2?0xf6f7f4:0x182236,(i+.5)/16*span-span/2,.071,0,span/16,.028,1.4);
  }
  // Chevron clusters face the oncoming driver and point into the bend.
  let prev=-42;
  for(let s=18;s<track.length-16;s+=6){
    const p=track.sample(s),q=track.sample(s+17),turn=p.tx*q.tz-p.tz*q.tx;
    if(Math.abs(turn)<.3||s-prev<31)continue;
    const side=Math.sign(turn),x=p.x+p.nx*w*.8*side,z=p.z+p.nz*w*.8*side;
    if(track.nearest(x,z).distance<w*.71)continue;
    const mark=place(x,z,Math.atan2(-p.tx,-p.tz)+side*.37);
    mark('box',0x16324c,0,2.62,0,5.9,2.14,.32);
    for(const d of [-1,1]){
      mark('box',rails,d*2.25,1,0,.16,2.62,.18);
      for(let j=-1;j<=1;j++)mark('+box',0xffe697,j*1.67,2.63+d*.36,.21,1.16,.34,.12,0,-d*side*.73);
    }
    prev=s;
  }
  const flags=[0xff6492,0xffdc65,0x5eeafb,0x71ffbd,0xa595ff];
  for(let j=0;j<4;j++){
    const p=track.sample(track.length*(.08+j*.24)),x=p.x+p.nx*w*1.03,z=p.z+p.nz*w*1.03;
    if(track.nearest(x,z).distance<w*.74+4)continue;
    const at=place(x,z,Math.atan2(-p.nx,-p.nz));
    for(let row=0;row<3;row++){
      at('box',0x334864,0,.54+row*.45,1.4-row*1.55,16,1.8+row*.9,1.65);
      for(let k=0;k<(high?17:8);k++){
        const x=(k-(high?8:3.5))*(high?.895:1.83),y=2+row*.91,z=1.43-row*1.55;
        at('cap',flags[(k+j+row)%5],x,y,z,.74,1.06,.77);
        at('ball',(k+j)%2?0xffd4a5:0xbc7964,x,y+.69,z,.63);
      }
    }
    for(let k=-2;k<=2;k++){
      at('pole',0x23415a,k*3.6,3,-2.55,.18,7,.18);
      at('+box',flags[k+2],k*3.6+.93,6.03,-2.55,1.9,1.02,.13);
    }
  }
}
function finishArch(group,track,place){
  const p=track.sample(track.length-3),angle=Math.atan2(p.tx,p.tz),w=track.width;
  const at=place(p.x,p.z,angle),steel=0x132f50;
  for(const d of [-1,1]){
    at('box',steel,d*w*.64,4.75,0,1.1,9.7,1.45);
    at('+box',track.accent,d*w*.64,4.5,-.76,.5,8.9,.13);
    at('box',steel,d*w*.56,6.6,0,.46,6.7,.75,0,d*.69);
    at('box',steel,d*w*.64,.81,0,2.12,2.32,2.34);
  }
  at('box',steel,0,9.68,0,w*1.33,1.02,1.73);
  at('box',steel,0,8.5,0,w*1.19,3.45,1.7);
  for(let i=-7;i<=7;i++)at('+box',i%2?0xffffff:track.accent,i*w*.079,10.17,-.91,1.25,.28,.3);
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=128;
  const g=canvas.getContext('2d');
  g.fillStyle='#10223e';g.fillRect(0,0,1024,128);
  const accent='#'+new THREE.Color(track.accent).getHexString();
  g.fillStyle=accent;g.fillRect(0,120,1024,8);
  for(let i=0;i<5;i++)for(let j=0;j<4;j++)if((i+j)%2){
    g.fillStyle=j%2?accent:'#ffffff';g.fillRect(8+i*27,7+j*27,27,27);g.fillRect(881+i*27,7+j*27,27,27);
  }
  g.fillStyle='#fff';g.textBaseline='middle';g.font='italic 950 67px system-ui,sans-serif';
  g.fillText('VOLT RUSH',162,58,367);
  g.fillStyle=accent;g.font='800 36px system-ui,sans-serif';g.textAlign='right';
  g.fillText(track.name.toUpperCase(),853,61,310);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
  const banner=new THREE.Mesh(new THREE.PlaneGeometry(w*1.17,3.34),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));
  banner.position.set(p.x-p.tx*.9,8.49,p.z-p.tz*.9);banner.rotation.y=angle+Math.PI;group.add(banner);
}

// Keep each pickup's original transform handles for the scene API. Rendering
// uses only three dynamic instance buffers for all fifteen animated pickups.
function itemGates(group,track,high){
  const colors=[0x36ecff,0xffd74d,0xf579ff,0x8bff97,0xff7664],pickups=[];
  const count=ITEM_GATES.length*3;
  const buffers=[
    ['core',new THREE.IcosahedronGeometry(1.18,0),new THREE.MeshBasicMaterial({toneMapped:false})],
    ['halo',new THREE.IcosahedronGeometry(1.62,0),new THREE.MeshBasicMaterial({transparent:true,opacity:.26,depthWrite:false,blending:THREE.AdditiveBlending})],
    ['hoop',new THREE.TorusGeometry(1.73,.14,high?6:4,high?18:11),new THREE.MeshBasicMaterial({transparent:true,opacity:.85,depthWrite:false,blending:THREE.AdditiveBlending})]
  ].map(([key,geom,mat])=>{
    const mesh=new THREE.InstancedMesh(geom,mat,count);
    mesh.name='Item gates '+key;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(mesh);
    return {key,mesh};
  });
  for(const [gi,fraction] of ITEM_GATES.entries()){
    const p=track.sample(track.length*fraction);
    for(let lane=-1;lane<=1;lane++){
      const g=new THREE.Group(),core=new THREE.Object3D(),halo=new THREE.Object3D(),hoop=new THREE.Object3D();
      g.position.set(p.x+p.nx*track.width*.32*lane,2.65,p.z+p.nz*track.width*.32*lane);
      g.add(core,halo,hoop);
      const index=pickups.length+1,color=new THREE.Color(colors[(gi+lane+5)%5]);
      for(const {mesh} of buffers)mesh.setColorAt(index-1,color);
      pickups.push({group:g,core,halo,hoop,index});
    }
  }
  const hidden=new THREE.Matrix4().makeScale(0,0,0);
  function update(seconds,gates){
    for(const p of pickups){
      const i=p.index-1,gone=gates?.[Math.floor(i/3)]>.05;
      p.group.visible=!gone;
      if(!gone){
        p.group.rotation.y=seconds*.8+p.index*.7;
        p.group.rotation.z=.19+Math.sin(seconds*.9+p.index)*.15;
        p.group.position.y=3+Math.sin(seconds*2.5+p.index)*.5;
        p.hoop.rotation.z=seconds*1.8;p.halo.scale.setScalar(1+Math.sin(seconds*4+p.index)*.075);
        p.group.updateMatrixWorld(true);
      }
      for(const {key,mesh} of buffers)mesh.setMatrixAt(i,gone?hidden:p[key].matrixWorld);
    }
    for(const {mesh} of buffers)mesh.instanceMatrix.needsUpdate=true;
  }
  update(0);
  return {pickups,update};
}

export function buildWorld(scene,track,quality='high'){
  const group=new THREE.Group(),high=quality==='high';
  const reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  group.name=track.name;scene.add(group);
  scene.background=new THREE.Color(track.sky);
  scene.fog=new THREE.FogExp2(track.fog,track.environment==='neon'?.004:track.id==='grove'?.0037:.0029);
  const batch=sceneryBatch(group,high);
  const animate=atmosphere(group,track,high,batch.place);
  asphalt(group,track,high);
  roadFurniture(track,batch.place,high);
  finishArch(group,track,batch.place);
  populate(group,track,high,batch.place);
  batch.finish();
  const gates=itemGates(group,track,high);
  return {group,pickups:gates.pickups,
    update(seconds,timers){gates.update(seconds,timers);if(!reduce)animate(seconds);},
    dispose(){
      scene.remove(group);
      const textures=new Set([group.userData.roadTexture]),materials=new Set(),geometry=new Set();
      group.traverse(o=>{
        if(o.isInstancedMesh)o.dispose();
        if(o.isLight)o.dispose?.();
        if(o.geometry)geometry.add(o.geometry);
        if(o.material)materials.add(o.material);
      });
      for(const g of geometry)g.dispose();
      for(const m of materials){if(m.map)textures.add(m.map);m.dispose();}
      for(const t of textures)t?.dispose();
    }
  };
}
