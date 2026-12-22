import * as THREE from 'three';
import {KART_COLORS} from '../shared/sim.js';
import {Parts,lowDetail} from './kart-parts.js';

const sides=[-1,1],half=Math.PI/2,navy=0x122039,trimDark=0x27395d,steel=0x8495b3,
  bright=0xe9faff,black=0x101526,light=0x8effff,gold=0xffbb41,red=0xff2054;
const pick=(v,n=3)=>Number.isInteger(v)&&v>=0&&v<=n?v:0;
export function finishFor(k){
  const kit=k.kit||{};
  return {body:pick(kit.body),wheels:pick(kit.wheels),turret:pick(kit.turret),trail:pick(kit.trail),
    trim:KART_COLORS[pick(kit.trim,5)],paint:KART_COLORS[pick(k.color,5)]};
}
function chassis(parent,{paint,trim,body}){
  const p=new Parts(),low=body===2;
  p.soft(navy,0,.535,0,2.56,.39,3.83);
  p.soft(paint,0,.93,-.22,2.437,.712,3.472);
  p.soft(trimDark,0,1.243,-.328,1.866,.346,2.127);
  p.soft(black,0,1.454,-.56,1.386,.436,1.334);
  p.soft(navy,0,1.83,-1.003,1.354,.817,.364,.167);
  // Cockpit coaming and smooth tapered nose.
  p.soft(paint,0,1.082,1.428,low?1.52:2.206,.597,1.799,.118);
  p.soft(trim,0,1.265,1.586,.474,.204,1.485,.137);
  p.soft(navy,0,.72,2.079,2.434,.281,.57);
  p.soft(trim,0,.532,2.309,2.697,.143,.382);
  p.soft(black,0,.937,2.348,1.147,.315,.102);
  for(let j=-2;j<=2;j++)p.box(steel,j*.188,.928,2.403,.046,.211,.047,.0,.28);
  for(const s of sides){
    p.soft(paint,s*1.168,.977,-.292,.468,.736,1.504);
    p.box(trim,s*1.399,.934,-.286,.041,.152,1.492);
    p.soft(navy,s*.84,1.074,2.235,.498,.304,.234);
    p.soft(bright,s*.84,1.104,2.357,.393,.142,.042);
    p.soft(light,s*.84,.974,2.365,.264,.035,.032);
    p.soft(trim,s*1.282,.698,2.258,.173,.353,.615,.16);
    p.soft(navy,s*.841,.96,-1.966,.669,.451,.147);
    p.box(red,s*.841,1.046,-2.042,.564,.169,.069);
    p.box(0xffbdc2,s*.841,1.073,-2.079,.443,.044,.02);
    if(body===0){
      p.soft(trim,s*1.183,1.322,-.252,.232,.162,1.828);
      p.box(bright,s*.554,1.287,1.759,.065,.099,1.015,.155);
    }else if(body===1){
      // Wide rally flares, bumper hoop and paired driving lights.
      for(const end of [-1,1])p.soft(paint,s*1.37,1.432,end*1.364,.88,.21,1.303,end*.046);
      p.bar(steel,.081,[s*.843,.681,2.46],[s*.643,1.334,2.446]);
      p.cylinder(navy,s*.526,1.394,2.248,.249,.352,half);
      p.cylinder(gold,s*.526,1.394,2.435,.177,.057,half);
      for(let j=-1;j<=1;j++)p.box(navy,s*1.424,1.103,-.266+j*.279,.052,.354,.092,.4);
    }else if(body===2){
      // Tapered catamaran pods and stabilizers.
      p.cone(paint,s*.976,1.204,1.273,.375,2.73,.321,half,0,s*.12);
      p.cone(trim,s*1.157,1.467,-.923,.318,2.851,.216,half,0,s*-.023);
      p.soft(navy,s*1.388,1.347,-1.096,.142,.179,1.938,-.127);
      p.cone(trim,s*1.492,1.689,-1.686,.129,1.1,.561,-.48,0,-s*.15);
    }else{
      // Open-frame buggy with exposed struts.
      p.bar(trim,.094,[s*1.229,1.049,.867],[s*.944,2.314,-1.085]);
      p.bar(trim,.094,[s*.944,2.314,-1.085],[s*1.194,.904,-1.722]);
      p.bar(steel,.094,[s*1.472,.696,-.667],[s*1.472,.696,.592]);
      p.cylinder(trimDark,s*.773,1.573,-1.564,.22,.988);
      p.cylinder(trim,s*.773,2.102,-1.564,.224,.137);
      p.cylinder(black,s*.773,2.176,-1.564,.154,.044);
    }
  }
  if(body===1)p.bar(steel,.068,[-.643,1.334,2.446],[.643,1.334,2.446]);
  if(body===3)p.bar(trim,.091,[-.944,2.31,-1.085],[.944,2.31,-1.085]);
  return p.mesh(parent,'Chassis',.3,.28);
}
function wing(parent,{body,paint,trim}){
  const p=new Parts(),h=[1.808,1.98,1.89,1.737][body],w=[1.368,1.563,1.453,1.285][body];
  p.soft(paint,0,h,-1.902,w*2,.164,.533,-.144);
  p.box(trim,0,h-.015,-2.153,w*2,.11,.066,-.144);
  p.box(navy,0,.887,-1.994,.806,.344,.158);
  for(let i=-1;i<=1;i++)p.box(light,i*.207,.885,-2.09,.118,.197,.041,0,0,-.31);
  for(const s of sides){
    p.bar(trimDark,.105,[s*.813,1.108,-1.552],[s*.969,h,-1.928]);
    p.soft(trim,s*w,h,-1.926,.129,.356,.663,-.18,0,s*-.09);
    p.cylinder(steel,s*.811,.674,-1.918,.256,.598,half);
    p.cylinder(navy,s*.811,.674,-2.219,.204,.071,half);
    p.cylinder(light,s*.811,.674,-2.261,.116,.035,half);
  }
  return p.mesh(parent,'Spoiler and exhaust',.39,.32);
}
function wheels(parent,{body,wheels:style,trim}){
  const p=new Parts(),t=style===1||body===3?.299:.251,r=[.637,.665,.631,.641][style];
  p.cylinder(black,0,0,0,r,2*t,0,0,half);
  p.cylinder(navy,t,0,0,r*.807,.045,0,0,half);
  p.cylinder(style===2?bright:steel,t+.02,0,0,r*.725,.063,0,0,half);
  p.cylinder(trimDark,t+.062,0,0,r*.612,.035,0,0,half);
  const count=[5,7,6,3][style],col=[trim,red,light,0x66f9ce][style];
  for(let i=0;i<count;i++){
    const a=2*Math.PI*i/count;
    p.box(col,t+.09,Math.sin(a)*.243,Math.cos(a)*.243,.076,style===3?.169:.089,.351,-a+.12*style);
  }
  if(style===2||style===3)p.ring(col,t+.101,0,0,r*.733,.043,0,half);
  if(style===1||body===3){
    const n=lowDetail?9:14;
    for(let j=0;j<n;j++){
      const a=2*Math.PI*j/n;
      p.box(0x2e3444,0,Math.sin(a)*r,Math.cos(a)*r,t*1.72,.13,.03,-a,0,.24);
    }
  }
  p.cylinder(black,t+.118,0,0,.171,.09,0,0,half);
  p.cylinder(col,t+.158,0,0,.106,.077,0,0,half);
  // The axial roll and front steering are composed before each upload.
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.14,roughness:.58});
  const inst=new THREE.InstancedMesh(p.geometry(),mat,4);
  inst.name='Steerable wheels';inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  inst.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.64,0),3.1);
  parent.add(inst);
  const axle={inst,spin:0,radius:r,spread:body===1?1.54:1.49};
  rollWheels(axle,0,0);return axle;
}
const unit=new THREE.Vector3(1,1,1),offset=new THREE.Vector3(),axis=new THREE.Quaternion(),turn=new THREE.Euler(),local=new THREE.Matrix4();
export function rollWheels(axle,travel,steer){
  const {inst,radius,spread}=axle;
  axle.spin=(axle.spin+travel/radius)%(2*Math.PI);
  for(let i=0;i<4;i++){
    const front=i%2===1,side=i<2?-1:1;
    offset.set(side*spread,radius,front?1.293:-1.347);
    axis.setFromEuler(turn.set(axle.spin*side,(side<0?Math.PI:0)-(front?steer*.426:0),0,'YXZ'));
    inst.setMatrixAt(i,local.compose(offset,axis,unit));
  }
  inst.instanceMatrix.needsUpdate=true;
}
function launcher(parent,{turret,trim}){
  const p=new Parts();
  p.cylinder(navy,0,-.205,0,.321,.21);
  p.cylinder(trim,0,-.094,0,.295,.075);
  const twin=turret===1,ion=turret===2,star=turret===3,r=twin?.154:.238;
  for(const s of twin?sides:[0]){
    const x=s*.198;
    p.cylinder(navy,x,.035,.127,r,ion?.655:.58,half);
    p.cylinder(trim,x,.035,.24,r*1.052,.19,half);
    p.cylinder(steel,x,.035,.402,r*1.106,.114,half);
    p.cylinder(black,x,.035,.471,r*.843,.027,half);
    p.cylinder(star?gold:light,x,.035,.49,r*.473,.022,half);
  }
  if(ion){
    for(let i=0;i<3;i++)p.ring(light,0,.035,.126+i*.139,.327,.029);
  }else if(star){
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5;
      p.crystal(gold,Math.sin(a)*.285,.035+Math.cos(a)*.285,.36,.135,.179,.08,0,0,-a);
    }
  }
  const mount=p.mesh(parent,'Item launcher',.34,.34);mount.position.set(0,1.595,1.685);
  return mount;
}
export function garage(parent,finish){
  const body=chassis(parent,finish),spoiler=wing(parent,finish),axle=wheels(parent,finish),turret=launcher(parent,finish);
  const p=new Parts();
  p.ring(navy,0,0,0,.55,.081);
  p.cylinder(steel,0,0,0,.17,.108,half);
  for(const a of [0,Math.PI,Math.PI*1.5])p.bar(steel,.041,[0,0,0],[.548*Math.cos(a),.548*Math.sin(a),0]);
  const steering=p.mesh(parent,'Steering wheel');steering.position.set(0,2,.654);steering.rotation.x=.71;
  return {body,spoiler,axle,turret,steering};
}
