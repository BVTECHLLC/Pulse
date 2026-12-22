import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// These small CPU-only templates never become scene objects or GPU buffers.
// Each articulated part gets one indexed vertex-color mesh regardless of detail.
export const lowDetail=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches||
  typeof navigator!=='undefined'&&navigator.deviceMemory>0&&navigator.deviceMemory<=4;
const orb=new THREE.SphereGeometry(1,lowDetail?9:14,lowDetail?6:10);
const bead=new THREE.SphereGeometry(1,lowDetail?6:9,lowDetail?4:6);
const cube=new THREE.BoxGeometry(),soft=new RoundedBoxGeometry(1,1,1,1,.17);
const pipe=new THREE.CylinderGeometry(1,1,1,lowDetail?12:18);
const point=new THREE.ConeGeometry(1,1,lowDetail?7:12);
const gem=new THREE.OctahedronGeometry(1);
const T=new THREE.Matrix4(),N=new THREE.Matrix3(),V=new THREE.Vector3(),C=new THREE.Color();
const E=new THREE.Euler(),Q=new THREE.Quaternion(),D=new THREE.Vector3();
const Y=new THREE.Vector3(0,1,0),U=new THREE.Vector3();

export class Parts{
  vertices=[];normals=[];colors=[];indices=[];
  add(geometry,color,matrix){
    const pos=geometry.attributes.position,norm=geometry.attributes.normal,indices=geometry.index?.array;
    const base=this.vertices.length/3;
    C.set(color);N.getNormalMatrix(matrix);
    for(let i=0;i<pos.count;i++){
      V.fromBufferAttribute(pos,i).applyMatrix4(matrix);
      this.vertices.push(V.x,V.y,V.z);
      if(norm)V.fromBufferAttribute(norm,i).applyNormalMatrix(N);else V.set(0,1,0);
      this.normals.push(V.x,V.y,V.z);
      this.colors.push(C.r,C.g,C.b);
    }
    if(indices)for(const i of indices)this.indices.push(base+i);
    else for(let i=0;i<pos.count;i++)this.indices.push(base+i);
  }
  shape(geo,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    T.compose(V.set(x,y,z),Q.setFromEuler(E.set(rx,ry,rz)),D.set(w,h,d));this.add(geo,c,T);
  }
  oval(c,x,y,z,a,b=a,d=a,...rotation){
    this.shape(Math.max(a,b,d)>.3?orb:bead,c,x,y,z,a,b,d,...rotation);
  }
  box(...a){this.shape(cube,...a);}
  soft(...a){this.shape(soft,...a);}
  crystal(...a){this.shape(gem,...a);}
  cone(c,x,y,z,r,h,d=r,...rotation){this.shape(point,c,x,y,z,r,h,d,...rotation);}
  cylinder(c,x,y,z,r,h,...rotation){this.shape(pipe,c,x,y,z,r,h,r,...rotation);}
  bar(c,rad,a,b){
    V.fromArray(a);U.fromArray(b).sub(V);const length=U.length();
    V.addScaledVector(U,.5);
    T.compose(V,Q.setFromUnitVectors(Y,U.normalize()),D.set(rad,length,rad));
    this.add(pipe,c,T);
  }
  ring(c,x,y,z,r,t,rx=0,ry=0,rz=0,arc=Math.PI*2){
    const torus=new THREE.TorusGeometry(r,t,lowDetail?4:6,lowDetail?14:20,arc);
    this.shape(torus,c,x,y,z,1,1,1,rx,ry,rz);
  }
  geometry(){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.vertices,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(this.normals,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
  mesh(parent,name,metalness=.06,roughness=.58){
    const mat=new THREE.MeshStandardMaterial({vertexColors:true,metalness,roughness});
    const obj=new THREE.Mesh(this.geometry(),mat);obj.name=name;parent.add(obj);return obj;
  }
}
export function joint(parent,name,x=0,y=0,z=0){
  const group=new THREE.Group();group.name=name;group.position.set(x,y,z);parent.add(group);return group;
}
