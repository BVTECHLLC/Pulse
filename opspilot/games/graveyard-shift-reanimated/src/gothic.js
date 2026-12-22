// Eclipse scenery is scoped to one run. The original world still owns collisions,
// elevations, enemy transforms, the player's rig and equipped weapon.
import * as T from 'three';

const TAU=Math.PI*2;
const noise=n=>Math.abs(Math.sin(n*134.313+73.12)*2749.55%1);
function paint(size,fn){
  const c=document.createElement('canvas');
  c.width=c.height=size;fn(c.getContext('2d'),size);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  return tex;
}
function pavement(c,s){
  c.fillStyle='#171f28';c.fillRect(0,0,s,s);
  const w=s/26,h=s/39;
  for(let j=0;j<39;j++)for(let i=-1;i<26;i++){
    const k=(i+26)%26+j*26,x=(i+.5*(j%2))*w,y=j*h;
    const inset=1+noise(k)*1.6,v=27+Math.floor(noise(k*77)*14);
    c.beginPath();c.roundRect(x+inset,y+inset,w-inset*2,h-inset*2,3+noise(k+12)*4);
    c.fillStyle='hsl(217 13% '+v+'%)';c.fill();
    c.strokeStyle='#111b27';c.lineWidth=2.5;c.stroke();
    c.beginPath();c.moveTo(x+7,y+5);c.lineTo(x+w-9,y+4);c.strokeStyle='#a4b5cd52';c.lineWidth=2;c.stroke();
    for(let q=0;q<13;q++){
      const t=k*37+q;
      c.fillStyle=q%3?'#14162236':'#d8b89c36';
      c.fillRect(x+5+noise(t)*.78*w,y+5+noise(t+136)*.7*h,1+noise(t+8)*5,1+noise(t+9)*2.5);
    }
    if(k%7===0){
      c.strokeStyle='#18212f99';c.beginPath();c.moveTo(x+w*.31,y);
      c.lineTo(x+w*.44,y+h*.28);c.lineTo(x+w*.38,y+h*.45);c.lineTo(x+w*.73,y+h);c.stroke();
    }
  }
  for(let i=0;i<120;i++){
    let x=noise(i)*s,y=noise(i+25)*s,r=26+noise(i+231)*140;
    const moss=c.createRadialGradient(x,y,3,x,y,r);
    moss.addColorStop(0,i%3?'#07162982':'#30452dad');moss.addColorStop(1,'#10183200');
    c.fillStyle=moss;c.fillRect(x-r,y-r,2*r,2*r);
  }
}
function rose(c,s){
  c.translate(s/2,s/2);
  const circle=(r,ink,width)=>{
    c.strokeStyle=ink;c.lineWidth=width;
    c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
  };
  for(let r of [323,417,448])circle(r,'#192534c4',19);
  for(let r of [318,327,412,422,442,456])circle(r,'#ad925fba',3);
  for(let i=0;i<64;i++){
    c.rotate(TAU/64);
    c.fillStyle=i%4?'#e8cea16e':'#d3b072d0';
    c.fillRect(-2,425,4,i%4?9:18);
    if(i%4===0){
      c.beginPath();c.moveTo(0,332);c.lineTo(45,360);c.lineTo(0,408);c.lineTo(-45,360);c.closePath();
      c.strokeStyle='#f6c7838a';c.lineWidth=5;c.stroke();
      c.beginPath();c.moveTo(0,172);c.lineTo(21,290);c.lineTo(0,311);c.lineTo(-21,290);c.closePath();
      c.lineWidth=4;c.strokeStyle='#d3b58082';c.stroke();
    }
  }
}
// Batch the stonework to one opaque draw per removable section.
function carving(parent){
  const points=[],colors=[];
  function add(geo,ink,x,y,z,rx=0,ry=0,rz=0){
    const shape=geo.index?geo.toNonIndexed():geo;
    shape.rotateX(rx);shape.rotateZ(rz);shape.rotateY(ry);shape.translate(x,y,z);
    const color=new T.Color(ink),xyz=shape.attributes.position.array;
    for(let k=0;k<xyz.length;k+=3){
      points.push(xyz[k],xyz[k+1],xyz[k+2]);colors.push(color.r,color.g,color.b);
    }
    shape.dispose();if(shape!==geo)geo.dispose();
  }
  function box(ink,x,y,z,w,h,d,ry=0,rz=0){add(new T.BoxGeometry(w,h,d),ink,x,y,z,0,ry,rz);}
  function drum(ink,x,y,z,r,h,t=r,n=8){add(new T.CylinderGeometry(t,r,h,n),ink,x,y,z);}
  function finish(){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,flatShading:true}));
    parent.add(mesh);return mesh;
  }
  return {add,box,drum,finish};
}
const basalt=0x384254,trim=0x8491a0,bronze=0xb28246,iron=0x282739;
function monument(parent,x,z){
  const {add,box,drum,finish}=carving(parent);
  for(let j=0;j<3;j++)drum(j===1?trim:basalt,0,.11+j*.19,0,1.01-j*.095,.22,.96-j*.095);
  drum(bronze,0,.67,0,.753,.091);
  for(let i=0;i<8;i++){
    const a=i*TAU/8,u=Math.cos(a),v=Math.sin(a);
    drum(i%2?basalt:trim,.714*u,2.26,.714*v,.134,3.21,.101);
    if(i%2===0){
      box(bronze,.786*u,3.59,.786*v,.22,.37,.22,-a,Math.PI/4);
      drum(trim,.77*u,4.53,.77*v,.146,.82,.011);
    }
  }
  for(let j=0;j<5;j++)drum(j%2?basalt:iron,0,1.02+j*.61,0,.719,.602,.717);
  drum(bronze,0,3.55,0,.878,.11);
  drum(basalt,0,3.91,0,.772,.466,1.025);
  drum(trim,0,4.16,0,1.04,.145);
  drum(bronze,0,4.35,0,.799,.171,.634);
  drum(iron,0,4.72,0,.558,.676,.219);
  add(new T.OctahedronGeometry(.323),0xedb568,0,5.186,0);
  // Broken pointed arches spring from the original four solid supports.
  const h=-Math.sign(x);
  for(let i=0;i<7;i++){
    const a=.13+i*.165;
    box(i%2?0x596378:0x707e8a,h*(.77+2.93*(1-Math.cos(a))),2.98+2.56*Math.sin(a),0,
      .52,.438,.63,0,-h*a);
    box(bronze,h*(.77+2.65*(1-Math.cos(a))),2.98+2.33*Math.sin(a),0,.073,.409,.663,0,-h*a);
  }
  const m=finish();m.position.set(x,0,z);return m;
}
function regalia(g){
  const hero=g.hero,root=new T.Group();hero.add(root);
  hero.scale.multiplyScalar(1.25);
  const {drum,box,add,finish}=carving(root);
  for(let h of [-1,1]){
    drum(0x24364f,h*.389,1.241,0,.237,.233,.205);
    drum(bronze,h*.389,1.37,0,.234,.062,.214);
    add(new T.OctahedronGeometry(.097),0x80f0ff,h*.389,1.47,0);
    box(bronze,h*.267,1.379,-.17,.087,.118,.174,h*.37);
  }
  finish();
  const blade=new T.Group();root.add(blade);blade.position.set(.5,.87,.17);
  const hilt=carving(blade);
  hilt.drum(iron,0,-.088,0,.067,.512);
  hilt.box(0xf8b446,0,.1,0,.648,.095,.117);
  hilt.add(new T.OctahedronGeometry(.132),bronze,0,-.34,0);
  hilt.finish();
  const edge=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0x64faff,toneMapped:false}));
  edge.scale.set(.134,.92,.086);edge.position.y=.96;blade.add(edge);
  const cape=new T.PlaneGeometry(1,1,6,8),pos=cape.attributes.position;
  const cloth=new T.Mesh(cape,new T.MeshStandardMaterial({color:0xbc1737,emissive:0x390819,side:T.DoubleSide,roughness:.73}));
  root.add(cloth);cloth.frustumCulled=false;
  function wave(t){
    blade.rotation.set(.45,0,-.72-.16*Math.sin(t*3.4));
    for(let j=0;j<9;j++)for(let i=0;i<7;i++){
      const u=j/8,v=i/6-.5;
      pos.setXYZ(j*7+i,v*(.75+.65*u)+.11*Math.sin(t*5+u*4)*u,
        1.396-1.167*u+.16*Math.abs(v)+.057*Math.sin(t*6+i)*u,
        -.232-.814*u+Math.cos(i*2.15)*.089+.122*u*Math.sin(u*5+t*6));
    }
    pos.needsUpdate=true;cape.computeVertexNormals();
  }
  wave(0);return {root,wave};
}
export function gothicCourt(g){
  const root=new T.Group();g.world.add(root);
  const old={fov:g.camera.fov,exposure:g.renderer.toneMappingExposure,glow:g.glow.intensity};
  g.renderer.toneMappingExposure=1.19;g.glow.intensity=1.43;
  if(g.v3Crystal)g.v3Crystal.visible=false;
  const floor=paint(1024,pavement);
  floor.wrapS=floor.wrapT=T.RepeatWrapping;floor.repeat.set(5,5);floor.anisotropy=4;
  g.floorTexture.dispose();g.floorTexture=floor;g.floorMesh.material.map=floor;
  const seal=paint(1024,rose);
  const plaza=new T.Mesh(new T.PlaneGeometry(20,20),new T.MeshBasicMaterial({
    map:seal,transparent:true,depthWrite:false,opacity:.86}));
  plaza.rotation.x=-Math.PI/2;plaza.position.y=.013;root.add(plaza);
  const contact=paint(128,(c,s)=>{
    let grad=c.createRadialGradient(64,64,1,64,64,63);
    grad.addColorStop(0,'#080a15ed');grad.addColorStop(.49,'#090b1685');grad.addColorStop(1,'#090b1600');
    c.fillStyle=grad;c.fillRect(0,0,s,s);
  });
  const fissures=paint(256,(c,s)=>{
    c.fillStyle='#414141';c.fillRect(0,0,s,s);
    for(let j=0;j<137;j++){
      c.beginPath();c.strokeStyle=j%2?'#eee':'#979797';c.lineWidth=.5+noise(j+11)*2;
      c.arc(s*noise(j),s*noise(j+234),2+noise(j+77)*12,0,TAU);c.stroke();
    }
    c.strokeStyle='white';c.lineWidth=7;c.beginPath();c.arc(128,128,119,0,TAU);c.stroke();
  });
  for(const h of g.hazards){
    const m=h.mesh.material;m.map=fissures;m.emissiveMap=fissures;m.needsUpdate=true;
  }
  const columns=[],blocked=[],floorCaps=[];
  // Jack-o'-lanterns remain emissive. Their fifteen independent point lights
  // otherwise run the same costly lighting loop on every stone in the court.
  for(const {light} of g.pumpkins||[])light.visible=false;
  // Hide only the simple shapes replaced below. Keep all terrain footprints.
  for(const m of g.world.children){
    const p=m.position,b=m.geometry?.parameters;
    if(!b)continue;
    if(Math.abs(p.x)===8&&Math.abs(p.z)===8&&(b.height===4.4||b.radius===.8)){
      m.visible=false;continue;
    }
    if(b.width===22&&b.depth===22&&p.y>5)blocked.push(m);
    if(b.radius===5.5&&p.y===.004)m.visible=false;
    if(b.width>=6&&b.depth>=6&&b.height<.25){
      const mat=m.material.clone();mat.map=floor;mat.color.set(0xd6d0ca);m.material=mat;floorCaps.push(mat);
    }
  }
  for(const x of [-8,8])for(const z of [-8,8])columns.push(monument(root,x,z));
  const masonry=carving(root);
  // Keep the collidable footprint legible when the tall stonework is cut away.
  for(const m of columns){
    const {x,z}=m.position;
    masonry.drum(basalt,x,.092,z,1.041,.198,1.029);
    masonry.drum(bronze,x,.201,z,.944,.027);
    masonry.drum(iron,x,.231,z,.887,.049);
  }
  for(let i=-7;i<=7;i++){
    for(let h of [-1,1]){
      masonry.box(i%2?basalt:trim,i*1.05,3.14,-31+h*8.35,1.03,.25,.31);
      if(i%2&&Math.abs(i)>1)masonry.box(basalt,i*1.05,3.56,-31+h*8.35,.741,.61,.37);
    }
  }
  masonry.finish();
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1),
    new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false}),g.budget.enemies+300);
  shadows.frustumCulled=false;shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(shadows);
  const d=new T.Object3D();d.rotation.x=-Math.PI/2;
  let n=0;
  function shadow(x,y,z,r,w=r){
    if(n>=shadows.instanceMatrix.count)return;
    d.position.set(x,y+.024,z);d.scale.set(r,w,1);d.updateMatrix();shadows.setMatrixAt(n++,d.matrix);
  }
  for(const m of columns)shadow(m.position.x,0,m.position.z,4.9);
  for(const s of g.terrain.solids)if(s.shape==='box')shadow(s.x,0,s.z,s.halfX*3.29+.91,s.halfZ*3.09+.73);
  const permanent=n,gear=regalia(g);
  function update(){
    const p=g.player.pos;
    const fov=g.camera.aspect<.85?54:43;
    if(g.camera.fov!==fov){g.camera.fov=fov;g.camera.updateProjectionMatrix();}
    n=permanent;gear.wave(g.elapsed);
    shadow(p.x,g.terrain.groundHeight(p.x,p.z,g.player.y),p.z,2.4,1.85);
    for(const e of g.enemies){
      if(e.dead)continue;
      const v=e.mesh.position;shadow(v.x,v.y,v.z,e.boss?3.4:1.47);
    }
    shadows.count=n;shadows.instanceMatrix.needsUpdate=true;
    for(const m of columns){
      const x=m.position.x-p.x,z=m.position.z-p.z;
      m.visible=!(x>-2&&z>-1&&z<6&&Math.abs(x*.805-z*.595)<2.9);
    }
    for(const m of blocked)m.visible=Math.abs(m.position.x-p.x)>15||Math.abs(m.position.z-p.z)>15;
  }
  update();
  return {update,dispose(){
    g.camera.fov=old.fov;g.camera.updateProjectionMatrix();
    g.renderer.toneMappingExposure=old.exposure;g.glow.intensity=old.glow;
    g.disposeGenerated(root);g.disposeGenerated(gear.root);gear.root.removeFromParent();root.removeFromParent();
    for(const mat of floorCaps)mat.dispose();
    contact.dispose();seal.dispose();fissures.dispose();shadows.dispose();
  }};
}
