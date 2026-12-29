import {surfacePaint,glowGlass} from './pigment.js'
import * as T from 'three'
import {builder,random} from './honeybell/geometry.js'
import {frame} from './honeybell/village.js'
import {prop} from './assets.js'

// The Pulse geometry stream uses sRGB triples for painted surfaces and values
// above one for lamp filaments. Retain that distinction in a single batch.
const colors=Uint8Array.from({length:256},(_,i)=>{
  const x=i/255
  return Math.round(255*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4))
})
function canopyMask(b){
  const mask=new Uint8Array(b.data.length/27)
  if(b.foliage)for(const [a,z] of b.foliage)mask.fill(255,a,z)
  return mask
}
function buffer(b){
  const {data}=b, n=data.length/9
  const p=new Float32Array(n*3), norm=new Int8Array(n*3), c=new Uint8Array(n*3), emit=new Uint8Array(n)
  for(let i=0,k=0,j=0;i<n;i++,k+=9,j+=3){
    const l=127/(Math.hypot(data[k+3],data[k+4],data[k+5])||1)
    const light=Math.max(data[k+6],data[k+7],data[k+8])>1.001
    emit[i]=light?255:0
    for(let a=0;a<3;a++){
      p[j+a]=data[k+a]
      norm[j+a]=Math.round(data[k+a+3]*l)
      c[j+a]=colors[Math.min(255,Math.round(data[k+a+6]*255))]
    }
  }
  const leaves=b.mask||canopyMask(b),sway=new Uint8Array(n)
  for(let i=0;i<leaves.length;i++)if(leaves[i])sway.fill(255,i*3,i*3+3)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('sway',new T.BufferAttribute(sway,1,true))
  geometry.setAttribute('position',new T.BufferAttribute(p,3))
  geometry.setAttribute('normal',new T.BufferAttribute(norm,3,true))
  geometry.setAttribute('color',new T.BufferAttribute(c,3,true))
  geometry.setAttribute('glow',new T.BufferAttribute(emit,1,true))
  geometry.computeBoundingSphere()
  return geometry
}

// Cut a feathered sightline through an obscuring roof, tower or foliage
// without globally hiding the landmark for other players.
function finish(material,u,procedural=false){
  material.customProgramCacheKey=()=>(procedural?'honey-':'prop-')+(u.lowLight?'paint':'base')
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,u)
    const color=procedural?'attribute float glow, sway; varying float lampGlow; uniform vec2 breeze;':''
    shader.vertexShader='varying vec3 pointWS; '+color+'\n'+shader.vertexShader
      .replace('#include <project_vertex>',`
      ${procedural?`
      if(sway>.5 && breeze.y>.0){
        float phase=breeze.x+dot(transformed.xz,vec2(.39,.16));
        float gust=sin(phase)+.38*sin(2.7*phase+transformed.y*1.8);
        float bend=breeze.y*smoothstep(.38,5.,transformed.y);
        transformed.xz+=vec2(.083*gust,.041*cos(phase*.91))*bend;
        transformed.y+=.025*sin(2.7*phase)*bend;
        vColor.rgb*=1.+.058*gust*bend;
      }`:''}
      #include <project_vertex>
      ${procedural?'lampGlow = glow;':''}
      vec4 sightPoint = vec4(transformed,1.);
      #ifdef USE_INSTANCING
       sightPoint = instanceMatrix * sightPoint;
      #endif
      pointWS = (modelMatrix * sightPoint).xyz;`)
    shader.fragmentShader='uniform vec3 focus; varying vec3 pointWS; '+(procedural?'varying float lampGlow;':'')+'\n'+shader.fragmentShader
      .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      vec3 viewRay=cameraPosition-focus;
      vec3 toPoint=pointWS-focus;
      float along=dot(toPoint,viewRay)/max(0.1,dot(viewRay,viewRay));
      if(along>.018 && pointWS.y>.22){
        vec3 offRay=toPoint-viewRay*along;
        float fade=smoothstep(.48,1.32,dot(offRay,offRay));
        float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
        if(fade<dither) discard;
      }`)
    if(procedural)shader.fragmentShader=shader.fragmentShader
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal *= faceDirection;')
    if(u.lowLight)surfacePaint(shader,procedural)
    else if(procedural)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.67, lampGlow);
        #include <opaque_fragment>`)
  }
  return material
}
export function workspace(id,atlas){
  const scene=new T.Group(), rng=random(761+id.length*419), instances=new Map(), extras=[], lod=[], anim=[]
  scene.name=id
  const breeze={value:new T.Vector2()}
  const uniforms={...atlas?.uniforms,breeze,focus:{value:new T.Vector3(10000,0,0)}}
  const painted=finish(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),uniforms,true)
  const b=builder(), f=frame(b,0,0)
  const lamps=[]
  function collect(batch,mesh){
    if(!atlas||!batch.halos)return
    if(mesh)mesh.updateMatrix()
    for(const [pos,r,c] of batch.halos){
      const p=new T.Vector3(...pos)
      if(mesh)p.applyMatrix4(mesh.matrix)
      const size=1.78*r
      lamps.push({p,size,c})
      atlas.pool(p.x,p.z,size,size,.64,c[0]>c[2]?1:2)
    }
    batch.halos.length=0
  }
  function flush(batch=b,name='streets',cast=true){
    if(!batch.data.length)return
    if(batch===b)collect(b)
    // Large static batches span multiple streets. Bound them by neighbourhood
    // rather than by whole island. Individual triangles stay intact, including
    // bridges across a cell boundary. Smaller objects keep a single draw.
    if(batch===b&&batch.data.length>27*6900){
      const cells=new Map(),raw=batch.data,mask=canopyMask(batch)
      for(let i=0;i<raw.length;i+=27){
        const key=8*Math.min(1,Math.max(-1,Math.round(raw[i]/16)))+
          Math.min(1,Math.max(-1,Math.round(raw[i+2]/16)))
        let cell=cells.get(key)
        if(!cell){cell={data:[],mask:[]};cells.set(key,cell)}
        cell.mask.push(mask[i/27])
        for(let k=i;k<i+27;k++)cell.data.push(raw[k])
      }
      batch.data.length=0;batch.foliage=null
      for(const [k,cell] of cells)flush(cell,name+' '+k,cast)
      return
    }
    const obj=new T.Mesh(buffer(batch),painted)
    batch.data.length=0;batch.foliage=null
    obj.castShadow=cast
    obj.receiveShadow=true
    obj.name=name
    scene.add(obj)
    return obj
  }
  function part(name,x,z,draw,sx=1,sy=sx,sz=sx,y=0,angle=0,cast=true){
    const local=builder()
    draw(frame(local,0,0),local)
    const mesh=flush(local,name,cast)
    if(!mesh)return
    mesh.position.set(x,y,z)
    mesh.scale.set(sx,sy,sz)
    mesh.rotation.y=angle
    collect(local,mesh)
    return mesh
  }
  // All instances of a supplied prop share their geometry and the packed atlas.
  // Geometry bounds are recomputed after the transforms are set for frustum culling.
  function put(key,x,z,h,y=0,a=0,width){
    const o=prop(key,h,width)
    if(!o)throw Error('World prop unavailable: '+key)
    o.position.x+=x; o.position.y+=y; o.position.z+=z
    o.rotation.y+=a
    o.updateMatrixWorld(true)
    o.traverse(m=>{
      if(!m.isMesh)return
      const ref=m.geometry.uuid+':'+m.material.uuid
      if(!instances.has(ref))instances.set(ref,{key,geo:m.geometry,mat:m.material,transforms:[]})
      instances.get(ref).transforms.push(m.matrixWorld.clone())
    })
    return o
  }
  // Restrict details with no impact on movement to their neighbourhood.
  // The shader dither ramp prevents a hard pop at the edge of the near field.
  function fine(x,z,draw,distance=22){
    const o=part('detail',x,z,draw,1,1,1,0,0,false)
    if(!o)return
    const mat=finish(painted.clone(),uniforms,true)
    mat.alphaHash=true
    o.material=mat
    lod.push({x,z,o,distance})
  }
  function finalize(){
    flush()
    const materials=new Map()
    for(const {key,geo,mat,transforms} of instances.values()){
      if(!materials.has(mat))materials.set(mat,finish(mat.clone(),uniforms))
      const m=new T.InstancedMesh(geo,materials.get(mat),transforms.length)
      transforms.forEach((t,i)=>m.setMatrixAt(i,t))
      m.name=key
      m.castShadow=true; m.receiveShadow=true
      m.computeBoundingSphere()
      scene.add(m)
    }
    instances.clear()
    glowGlass(scene,lamps,anim,uniforms.focus)
    scene.userData.update=(t,dt,p,camera,quality=1)=>{
      for(const fn of anim)fn(t,dt,p,camera)
      if(!p)return
      if(camera?.userData?.eyeLevel)uniforms.focus.value.copy(camera.position)
      else uniforms.focus.value.set(p.x,.92,p.z)
      breeze.value.set(t*1.39,scene.userData.reduceMotion?0:T.MathUtils.smoothstep(quality,.28,.72))
      const q=Number.isFinite(quality)?Math.min(1,Math.max(0,quality)):1
      for(const {x,z,o,distance} of lod){
        const edge=distance*(.66+.34*q), d=Math.hypot(p.x-x,p.z-z)
        o.visible=d<edge
        o.material.opacity=Math.min(1,Math.max(0,(edge-d)*.25))
      }
      for(const {mesh,visible} of extras)mesh.visible=visible(p)
    }
    return scene
  }
  return {id,scene,atlas,rng,b,f,put,part,fine,flush,finalize,extras,anim}
}
