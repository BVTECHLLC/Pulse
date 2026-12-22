import * as THREE from 'three';

// All permanent scenery is authored in local coordinates and baked into a
// handful of shared instanced primitives. No per-tree objects to traverse.
const PI=Math.PI,TAU=2*PI;
export const rand=n=>{const f=Math.sin(n*174.39+13.7)*43758.5453;return f-Math.floor(f);};
export function sceneryBatch(root,high){
  const lit=new THREE.MeshLambertMaterial({flatShading:true});
  const light=new THREE.MeshBasicMaterial();
  const geometry={
    shade:()=>new THREE.CircleGeometry(.5,10).rotateX(-PI/2),
    box:()=>new THREE.BoxGeometry(),
    ball:()=>new THREE.SphereGeometry(.5,high?10:7,high?7:4),
    rock:()=>new THREE.DodecahedronGeometry(.5),
    gem:()=>new THREE.OctahedronGeometry(.5),
    pole:()=>new THREE.CylinderGeometry(.5,.5,1,high?10:7),
    cone:()=>new THREE.ConeGeometry(.5,1,high?9:6),
    cap:()=>new THREE.CylinderGeometry(.29,.5,1,high?10:7),
    ring:()=>new THREE.TorusGeometry(.38,.12,high?7:5,high?18:12)
  };
  const pools=new Map(),dummy=new THREE.Object3D(),tint=new THREE.Color();
  const place=(ox,oz,angle=0,k=1,oy=0)=>{
    const sn=Math.sin(angle),cs=Math.cos(angle);
    return (kind,color,x,y,z,w,h=w,d=w,yaw=0,roll=0,pitch=0)=>{
      let pool=pools.get(kind);
      if(!pool)pools.set(kind,pool=[]);
      dummy.position.set(ox+(cs*x+sn*z)*k,oy+y*k,oz+(cs*z-sn*x)*k);
      dummy.rotation.set(pitch,yaw+angle,roll,'YXZ');
      dummy.scale.set(k*w,k*h,k*d);dummy.updateMatrix();
      pool.push([dummy.matrix.clone(),color]);
    };
  };
  function finish(){
    for(const [kind,entries] of pools){
      const luminous=kind.startsWith('+'),shape=luminous?kind.slice(1):kind;
      // One cheap contact-shadow layer grounds landmarks on phones where
      // real-time shadow maps are disabled. No extra texture fetches.
      const surface=shape==='shade'?new THREE.MeshBasicMaterial({transparent:true,opacity:.23,depthWrite:false}):luminous?light:lit;
      const mesh=new THREE.InstancedMesh(geometry[shape](),surface,entries.length);
      mesh.name='Scenery '+kind;
      entries.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint.set(color));});
      mesh.castShadow=high&&!luminous&&shape!=='gem'&&shape!=='shade';
      mesh.receiveShadow=high&&!luminous;
      mesh.computeBoundingSphere();mesh.matrixAutoUpdate=false;root.add(mesh);
    }
    pools.clear();
  }
  return {place,finish};
}

const schemes={
  bitopia:[0x147ac1,0xfffbcc,0xfff1cb,0xc9f7ff,0x66a6cb],
  lumina:[0x151c4d,0xfca7b3,0xffc48d,0xcddeff,0x8754af],
  grove:[0xf99c58,0xfff4af,0xffda88,0xffefda,0x65875c],
  coast:[0x238bdd,0xffe3ba,0xffdeb1,0xebfbff,0x918d78],
  forest:[0x1faabf,0xd4ffe3,0xfff2cd,0xd4ffeb,0x5a7e5f],
  neon:[0x0c0933,0xde69cc,0xadc9ff,0xffd5ff,0x744bbe],
  speedway:[0x081633,0x4478c7,0xd4f6ff,0xdcfaff,0x37528b],
  dunes:[0xf77662,0xffeaae,0xffcc83,0xffedda,0xe5a26d],
  moon:[0x030923,0x6a64aa,0xcde9ff,0xdffaff,0x615192],
  glacier:[0x4787e0,0xc0fbff,0xc7f6ff,0xe2fcff,0x73b8e8],
  candy:[0xbb73db,0xffe6ec,0xffdfd9,0xffefff,0xbb9deb],
  volcano:[0xc94762,0xffd59c,0xffbb83,0xffe9d4,0xab5f75]
};
export function atmosphere(root,track,high,place){
  const id=track.id,night=['neon','speedway','moon','lumina'].includes(id);
  const [zenith,horizon,key,sky,bounce]=schemes[id]||schemes.coast;
  const dome=new THREE.SphereGeometry(1080,32,24),colors=[];
  const a=new THREE.Color(horizon),b=new THREE.Color(zenith),v=new THREE.Color();
  for(let i=0;i<dome.attributes.position.count;i++){
    const y=dome.attributes.position.getY(i)/1080;
    v.lerpColors(a,b,Math.min(1,Math.max(0,y)*2.9)**.68);colors.push(v.r,v.g,v.b);
  }
  dome.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const skyMesh=new THREE.Mesh(dome,new THREE.MeshBasicMaterial({side:THREE.BackSide,vertexColors:true,depthWrite:false,fog:false,toneMapped:false}));
  skyMesh.name='Horizon';skyMesh.renderOrder=-1;skyMesh.position.set(50,0,45);root.add(skyMesh);
  const sun=new THREE.DirectionalLight(key,night?1.6:1.9);
  sun.position.set(-50,150,116);
  sun.castShadow=high;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-245,right:245,top:245,bottom:-245,near:.1,far:530});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.0004;sun.shadow.normalBias=.08;
  root.add(sun,new THREE.HemisphereLight(sky,bounce,night?1.52:1.32));
  const disk=new THREE.Mesh(new THREE.SphereGeometry(id==='moon'?57:35,20,14),
    new THREE.MeshBasicMaterial({color:night?0xfff1d5:0xffffdd,fog:false,toneMapped:false}));
  disk.position.set(488,night?161:137,-139);root.add(disk);
  if(id==='moon'){
    const belt=new THREE.Mesh(new THREE.RingGeometry(75,100,42),new THREE.MeshBasicMaterial({color:0x87fafa,side:THREE.DoubleSide,fog:false}));
    belt.rotation.set(.8,.4,.3);disk.add(belt);
  }
  const all=place(0,0);
  for(let i=0;i<27;i++){
    const theta=i*TAU/27,rad=327+rand(i+620)*100;
    const x=60+Math.sin(theta)*rad,z=65+Math.cos(theta)*rad;
    const h=(50+rand(i+74)*90)*(id==='bitopia'||id==='coast'?.38:1);
    const width=95+68*rand(i);
    const color=({bitopia:0x3b9c9a,coast:0x557f9a,forest:0x408675,dunes:0xb96047,glacier:0x6190cb,volcano:0x6b3548,candy:0xc288ce,grove:0x6d9063})[id]||0x494f88;
    all(id==='dunes'?'cap':id==='candy'?'ball':'cone',color,x,h*.48-3,z,width,h,width,theta);
    if(['glacier','forest','lumina','volcano'].includes(id))
      all('cone',id==='volcano'?0xf87a4d:0xeaf8ff,x,h*.855-3,z,width*.27,h*.27,width*.27,theta);
    if(!night&&i%2===0)for(let j=-1;j<=1;j++)
      all('+ball',id==='volcano'?0xffad80:0xfffaff,x+j*25,106+rand(75+i)*33,z,57,j?16:29,43);
  }
  const specks=[],hues=[];
  if(night)for(let i=0;i<(high?510:170);i++){
    specks.push(rand(400+i)*1330-595,40+rand(670+i)*450,rand(i)*1310-600);
    hues.push(.83,.95,1);
  }
  const magic=['grove','lumina','volcano'].includes(id);
  if(magic)for(let i=0;i<(high?950:360);i++){
    const q=track.sample(rand(187+i)*track.length),off=(i%2?1:-1)*(track.width*.66+rand(i)*22);
    specks.push(q.x+q.nx*off,rand(353+i)**2*14+.45,q.z+q.nz*off);
    hues.push(...(id==='volcano'?[1,.29,.04]:i%3?[1,.96,.24]:[.16,1,.78]));
  }
  if(!specks.length)return ()=>{};
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(specks,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(hues,3));
  const material=new THREE.ShaderMaterial({
    uniforms:{time:{value:0}},transparent:true,depthWrite:false,vertexColors:true,blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float time; varying vec3 tint;
      void main(){
        float phase=position.x*2.1+position.z;
        float t=phase+time;
        vec3 p=position;
        bool nearLight=p.y<20.;
        if(nearLight)p+=vec3(sin(t*.6),sin(t)*.36,cos(t*.5));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=nearLight?clamp(290./max(-mv.z,1.),1.,15.):3.0;
        tint=color*(.62+.38*sin(t*1.65));
      }`,
    fragmentShader:`
      varying vec3 tint;
      void main(){
        float a=1.-smoothstep(0.,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(tint,a);
      }`
  });
  const points=new THREE.Points(geo,material);points.name='Living lights';root.add(points);
  return t=>{material.uniforms.time.value=t;};
}

function pine(p,h){
  p('pole',0x604038,0,h*.26,0,.78,h*.67,.78);
  for(let i=0;i<3;i++)p('cone',[0x185f56,0x1e8960,0x5dbd72][i],0,h*(.48+i*.235),0,h*(.9-i*.15),h*.7,h*(.9-i*.15));
}
function palm(p,h){
  p('cap',0x935532,0,h*.5,0,.85,h+.8,.85,0,-.1);
  for(let i=0;i<7;i++){
    const a=TAU*i/7;
    p('gem',i%2?0x378a4e:0x71c452,.5+Math.sin(a)*2,h+.54,Math.cos(a)*2,2.2,1.3,6,a,0,.25);
  }
  for(let i=0;i<3;i++)p('ball',0x805339,.46+(i-1)*.43,h-.28,.29*i,.76);
}
function crystal(p,h,palette){
  for(let i=-1;i<=1;i++){
    const scale=h*(i?.59:1),color=palette[i+1];
    p('gem',color,i*h*.2,scale*.36,0,h*.25,scale*1.25,h*.27,0,-i*.27);
    p('+gem',color,i*h*.27,scale*1.04,0,.52,1.2,.52);
  }
}
function pet(p,cat,fur){
  // A pair of oversized park mascots facing the apex of the corner.
  const dark=0x281d3c;
  p('ball',fur,0,2,0,4.4,4.5,3.9);
  p('ball',0xfff3d5,0,2,1.1,3.4,3.8,2.5);
  p('ball',fur,0,5.4,.4,6.3,5.7,5.2);
  for(const d of [-1,1]){
    if(cat){
      p('cone',fur,1.92*d,7.64,.35,2.3,3.4,2.3,0,-d*.27);
      p('cone',0xfa999a,1.92*d,7.72,1,1.25,2.22,1.44,0,-d*.27);
    }else p('ball',0xa55838,2.7*d,5.35,.25,1.9,4.4,2.5,0,-d*.23);
    p('ball',dark,d*1.17,5.68,2.76,.63,.85,.52);
    p('+ball',0xfffcff,d*1.17-.08,5.85,3,.18);
    p('ball',0xfff4da,d*.46,4.77,2.75,1.33,1.19,1.03);
    p('ball',fur,d*1.58,.57,1.1,1.86,1.57,2.2);
  }
  p('ball',dark,0,5.06,3.19,.84,.57,.53);
  p('ball',0xff808d,0,4.29,3,.76,.96,.42);
  p('pole',0x1b8a99,0,3.35,.22,4.12,.57,4.12);
  p('+gem',0xffdf5f,0,3.16,2.33,.84,1.1,.59);
}
function lighthouse(p){
  p('pole',0xd5ab75,0,.12,0,16,2,16);
  for(let i=0;i<4;i++){
    const w=9.2-i*1.08;
    p('pole',i%2?0xf46655:0xfff8df,0,3.5+i*4.75,0,w,4.8,w);
    for(let j=0;j<4;j++){
      const a=j*PI/2;p('box',0x174259,Math.sin(a)*w/2,3.65+i*4.75,Math.cos(a)*w/2,1.35,2.6,.22,a);
    }
  }
  p('pole',0x274366,0,20.45,0,8.7,.8,8.7);
  p('+pole',0xffed94,0,22.8,0,5,4.15,5);
  for(let i=0;i<8;i++)p('pole',0x233653,Math.sin(i*PI/4)*2.55,22.8,Math.cos(i*PI/4)*2.55,.27,4.2,.27);
  p('cone',0xde4b56,0,26,0,8,3.6,8);
  p('pole',0x254667,0,28,0,.28,3.4,.28);
  p('+box',0xff6061,1.3,29,0,2.6,1.27,.15);
}
function house(p,i){
  const roof=[0x5262ae,0xa3569c,0x298d95][i%3];
  p('pole',0xe7b2ae,0,3.55,0,8,8.6,8);
  p('cone',roof,0,11,0,10.5,7.5,10.5);
  for(const d of [-1,1]){
    p('cone',roof,3*d,11.8,0,2.45,4.9,3,0,-.24*d);
    p('+cone',0xffa1b8,d*3,11.61,.76,1.35,2.8,1.65,0,-.24*d);
    p('+ball',0xffdb75,d*1.95,5.27,3.42,1.45,1.65,.81);
  }
  p('box',0x433566,0,1.87,3.95,2.45,3.7,.3);
  p('ball',0x433566,0,3.54,3.95,2.46,2.43,.3);
  p('+gem',0x64efff,0,15,0,1.2,2.57,1.21);
}
function grove(p,h,i){
  const gold=[0xf8a638,0xf9cf52,0xffe676,0xe87841];
  p('cap',0x604335,0,h*.37,0,2,h*.89,2);
  for(let n=0;n<4;n++){
    const a=n*2.3;
    p('rock',gold[(i+n)%4],Math.sin(a)*2.8,h*.82+n*.96,Math.cos(a)*2.8,9.7,7.7,9.7,a);
  }
  p('rock',0x247652,0,.12,0,9,2.35,8);
  for(let n=0;n<6;n++){
    const a=TAU*n/6,x=Math.sin(a)*3.25,z=Math.cos(a)*3.25;
    p('+rock',n%2?0x6afbc5:0xc6fc78,x,.86,z,1.48,.73,1.26,a);
    if(n%2)continue;
    p('pole',0xffefd6,x,1.37,z,.42,1.75,.42);
    p('ball',0xff6972,x,2.27,z,2.07,1.52,2.07);p('+ball',0xfff1c9,x,2.94,z,.59,.22,.59);
  }
}

function city(p,i,h,high){
  const tint=[0x67f6ff,0xff69ee,0xffdb66,0x99b5ff][i%4];
  p('box',[0x142748,0x302d6c,0x294077][i%3],0,h*.48,0,11,h,10);
  p('box',0x26244c,0,h,0,7,5,7);
  p('+box',tint,0,h*.965,0,11.1,.61,10.1);
  for(let j=2;j<h*.91;j+=high?3:6){
    if((j+i)%4===1)continue;
    p('+box',tint,0,j,0,11.04,.34,10.04);
  }
  for(const d of [-1,1])p('+box',tint,d*5.2,h*.5,5,.32,h*.9,.23);
  if(i%2===0){
    p('pole',0x8396ba,0,h+4,0,.36,6,.36);
    p('+ball',0xff5080,0,h+7,0,1.07);
  }
}
function landmark(p,id,i,high){
  const k=rand(i+278),h=7+k*6;
  switch(id){
    case 'bitopia':
      p('pole',0xeec988,0,-.38,0,18,1.22,18);p('pole',0x74ca71,0,.06,0,15,.81,15);
      if(i%4===0)pet(p,i%8===0,i%8===0?0xe9a055:0xf6cd82);
      else if(i%4===1)lighthouse(p);
      else if(i%4===2){
        p('box',0xfff0ca,0,2.1,0,5,4.6,5);
        for(const d of [-1,1])p('box',0xd45162,1.6*d,5,0,4.2,.45,6.2,0,-d*.57);
        p('box',0x402c42,0,1.65,2.56,2.5,3.45,.3);
        p('ball',0xffeda8,0,4.44,2.7,1.08);
      }else palm(p,h);
      break;
    case 'lumina':
      if(i%6===0)pet(p,true,i%12?0xffb882:0xd9ceff);
      else if(i%3===1)crystal(p,h,[0x5dfaff,0xb991ff,0x68ebff]);
      else house(p,i);
      break;
    case 'grove':grove(p,h+3,i);break;
    case 'neon':city(p,i,16+rand(831+i)*51,high);break;
    case 'speedway':
      if(i%3===0)city(p,i,h*3.5,high);
      else{
        p('box',0x283458,0,4,0,12,10,8);
        p('box',0x385473,0,10,0,11,3.45,7);
        for(let j=0;j<4;j++)p('+box',j===3?0xff69aa:0x33dbff,0,1.5+3*j,0,12.1,.67,8.1);
        p('pole',0xf1f2e6,0,16,0,.48,10,.48);
        p('+box',0xffffff,0,21,0,6,2.55,.52);
      }break;
    case 'forest':
      if(i%5===1){
        p('box',0x9f6654,0,3,0,8,6.8,7);
        for(const d of [-1,1]){
          p('box',0x594351,2.23*d,7,0,5.77,.65,8.75,0,-d*.58);
          p('+box',0xffc06a,2.4*d,3.7,3.56,1.58,2,.2);
        }
        p('box',0x3f3343,0,1.88,3.59,1.8,3.85,.2);
      }else pine(p,h);break;
    case 'glacier':
      if(i%3===0)pine(p,h);
      else crystal(p,h*1.5,[0xb5e5ff,0x368bee,0x70cbff]);
      p('rock',0xe9f8ff,0,.37,0,10,3,8);break;
    case 'coast':
      if(i%5===1){
        p('pole',0xfcebc8,0,3,0,.38,7,.38);
        p('cone',0xff5f79,0,7,0,9,2.8,9);p('cone',0xfff4cf,0,7.55,0,5.72,1.84,5.72);
        p('box',0x4acad6,0,.18,2,3,.3,5);
      }else if(i%5===2)lighthouse(p);else palm(p,h);
      break;
    case 'dunes':
      if(i%3===0){
        p('cap',0xb25c3d,0,h*.54,0,12,h*1.3,10);
        p('cap',0xf3aa63,0,h*1.27,0,8,h*.27,7);
      }else{
        const green=0x328665;
        p('pole',green,0,h*.5,0,1.78,h+1,1.78);p('ball',green,0,h+.45,0,1.78);
        for(const d of [-1,1]){
          const y=h*(d===1?.31:.56);
          p('box',green,d*1.18,y,0,2.6,1.2,1.19);
          p('pole',green,d*2.4,y+1.37,0,1.29,3.8,1.29);p('ball',green,d*2.4,y+3.28,0,1.31);
          p('ball',0xff4977,d*2.4,y+3.98,0,.72);
        }
      }
      break;
    case 'moon':
      if(i%3===0)crystal(p,h,[0x88fcde,0xb687ff,0x7bb7ff]);
      else if(i%3===1){
        p('pole',0x91bbdb,0,1,0,11,3.5,11);p('ball',0x77b8ed,0,2.2,0,10,8.66,10);
        p('+pole',0x80fff0,0,2.72,0,11.4,.35,11.4);
        p('pole',0x7084ac,0,8,0,.29,6,.29);p('+ball',0xff6899,0,11,0,.95);
      }else{
        p('pole',0xacbada,0,h*.37,0,.93,h,.93);
        p('cone',0xdee9ff,0,h,0,h*.85,h*.42,h*.85,0,PI-.36);
        p('+ball',0xffdc75,0,h+.96,0,1.2);
      }break;
    case 'candy':{
      const candies=[0xff62ac,0x8fe1fc,0xffd858,0xa783fa,0x68efb5];
      if(i%3===0){
        p('pole',0xfff9eb,0,4,0,.7,9,.7);p('ring',candies[i%5],0,10,0,8,8,8);
        p('ball',candies[(i+2)%5],0,10,0,3.75);
      }else{
        p('cone',0xe6a369,0,3,0,5.8,8,5.8,0,PI);
        p('ball',candies[i%5],0,7,0,7.5);p('ball',candies[(i+2)%5],0,10,0,5.9);
        p('ball',0xef355f,0,13,0,2.48);
      }break;
    }
    case 'volcano':
      p('cap',0x633848,0,h*.33,0,12,h*.92,12);
      p('+pole',0xff7135,0,h*.79,0,7,.4,7);
      for(let j=-1;j<=1;j++)p('+gem',j?0xff7434:0xffd56a,j*2,h*.92,0,2,j?5:8,2,0,-j*.35);
      p('rock',0x9c5f56,3,.12,2,6,4,6);
      break;
  }
}

export function populate(root,track,high,place){
  const {id,width,length}=track,period=high?21:33;
  const count=Math.floor(length/period);
  const used=[],free=(x,z,r)=>track.nearest(x,z).distance>width*.74+r&&used.every(([u,v,t])=>(x-u)**2+(z-v)**2>(t+r)**2);
  const add=(p,side,dist,i,r=8)=>{
    const x=p.x+p.nx*side*dist,z=p.z+p.nz*side*dist;
    if(!free(x,z,r))return false;
    const yaw=Math.atan2(-side*p.nx,-side*p.nz)-side*.42;
    const draw=place(x,z,yaw,.85+rand(463+i)*.25);
    const span=['neon','speedway','bitopia'].includes(id)?18:id==='grove'?15:11;
    place(x,z,yaw)('shade',0x091929,1,-.58,0,span,1,span*.82);
    landmark(draw,id,i,high);used.push([x,z,r]);
    return true;
  };
  for(let j=0;j<count;j++){
    const q=track.sample(length*(j+.5)/count);
    for(const side of [-1,1]){
      const i=j*2+(side===1?1:0);
      if(side===1&&[.08,.32,.56,.8].some(s=>Math.abs(s*length-q.s)<19))continue;
      if(!high&&i%5===4)continue;
      add(q,side,width*.75+9.5+rand(i)*9.2,i);
    }
  }
  // Fill distant silhouettes beyond the first ring. Maintain clearance even
  // where a hairpin folds back on a neighboring segment.
  const scatter=place(0,0);
  // Groups of firs between the circuit and the alpine horizon.
  if(id==='forest'||id==='grove'||id==='glacier'){
    const count=high?72:47;
    for(let i=0;i<count;i++){
      const a=TAU*i/count,r=178+rand(i+82)*89;
      const x=55+Math.sin(a)*r,z=62+Math.cos(a)*r;
      if(!free(x,z,13))continue;
      const h=20+rand(i+823)*31;
      for(let j=-1;j<=1;j++){
        const ht=h*(j?.64:1);
        scatter('cone',id==='grove'?(j?0xcc853f:0xefad43):(j?0x33816e:0x27675b),x+j*11,ht*.45,z+j*9,ht*.74,ht,ht*.74);
      }
    }
  }
  for(let i=0;i<(high?150:65);i++){
    const p=track.sample(length*rand(991+i)),side=i%2?-1:1;
    const margin=42+rand(i+761)*87;
    if(['forest','neon','lumina','grove','speedway','glacier'].includes(id)){
      if(id==='grove'&&i%3!==0){
        const x=p.x+p.nx*side*margin,z=p.z+p.nz*side*margin;
        if(free(x,z,7))pine(place(x,z),11+rand(180+i)*16);
      }else add(p,side,margin,i+182);
    }else{
      const x=p.x+p.nx*side*margin,z=p.z+p.nz*side*margin;
      if(!free(x,z,9))continue;
      if(id==='bitopia'){
        scatter('+box',0x82f9ff,x,-.56,z,2+rand(i)*14,.035,.36,.16);
      }else scatter('rock',track.ground,x,.15,z,5+rand(i)*8,3+rand(i)*5,8);
    }
  }
  for(let s=9,lamp=0;s<length;s+=high?10:15,lamp++){
    const q=track.sample(s),a=Math.atan2(q.tx,q.tz);
    for(const sign of [-1,1]){
      const x=q.x+q.nx*sign*width*.79,z=q.z+q.nz*sign*width*.79;
      if(track.nearest(x,z).distance<width*.72)continue;
      const obj=place(x,z,a);
      if(id==='lumina'){
        obj('pole',0x382752,0,2.58,0,.32,6.7,.32);
        obj('+ball',lamp%2?0xffc160:0xff8dad,0,6.25,0,1.6,2.24,1.6);
        obj('+gem',0xfff2bb,0,8.48,0,.48,.91,.48);
        obj('cone',0x592d5d,0,7.64,0,2.1,1.16,2.1);
      }else if(id==='grove'||id==='forest'){
        obj('rock',0x328857,0,.15,0,2.7,2,4.3);
        obj('+gem',s%2?0xcafd75:0xffeb90,0,1.33,0,.93,1.06,.85);
      }else if(id==='bitopia'||id==='coast'){
        obj('pole',0xa76a41,0,.76,0,.94,3.1,.94);
        obj('+pole',0xfff7bc,0,2.1,0,1,.37,1);
      }
    }
  }
}
