// Two texture reads give all painted architecture the same scale of grain,
// contact shade and lantern light. Neither pass creates draw calls per prop.
import * as T from 'three'
import {random} from './honeybell/geometry.js'

// A tile of broken brush strokes with a separate channel for long wood grain.
// Every octave wraps at the edge. Mips remove fine strokes in the distance.
let paint
function pigment(){
 if(paint)return paint
 const n=128, pixels=new Uint8Array(n*n*4),rng=random(837)
 function noise(w,h){
  const cells=Float32Array.from({length:w*h},()=>rng()-.5)
  return (x,y)=>{
   x*=w/n;y*=h/n
   let u=Math.floor(x),v=Math.floor(y)
   x-=u;y-=v
   u=(u+w)%w;v=(v+h)%h
   const a=v*w,b=(v+1)%h*w,k=(u+1)%w
   return (cells[a+u]*(1-x)+cells[a+k]*x)*(1-y)+(cells[b+u]*(1-x)+cells[b+k]*x)*y
  }
 }
 const wash=noise(6,6),dab=noise(23,21),fine=noise(49,53),fibres=noise(7,78)
 for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i+=4){
  const s=wash(x,y),d=dab(x,y),f=fine(x,y)
  pixels[i]=128+124*s+80*d+47*f
  pixels[i+1]=128+148*fibres(x,y+s*6+d*1.25)+68*d+37*f
  pixels[i+2]=128+128*d+81*f+42*(rng()-.5)
  pixels[i+3]=255
 }
 paint=new T.DataTexture(pixels,n,n)
 paint.wrapS=paint.wrapT=T.RepeatWrapping
 paint.magFilter=T.LinearFilter
 paint.minFilter=T.LinearMipmapLinearFilter
 paint.generateMipmaps=true
 paint.needsUpdate=true
 return paint
}
export function lightAtlas(id,inside,quality){
 const harbor=id==='harbor',low=quality<.64
 const span=harbor?222:inside?14:56
 const depth=harbor?128:inside?12:56
 const width=(harbor?1024:inside?256:512)/(low?2:1)
 const height=harbor?width/2:width
 const u=width/span,v=height/depth,mid=harbor?-.5*76:0
 const pixels=new Uint8Array(width*height*4)
 // R is occlusion, G is gold bounce, B is cool window bounce.
 function pool(x,z,rx,rz,strength=.58,channel=0){
  const cx=x*u+width/2-.5,cy=(z-mid)*v+height/2-.5
  const w=rx*u,h=rz*v,a=Math.max(0,Math.floor(cx-w)),b=Math.min(width-1,Math.ceil(cx+w))
  for(let j=Math.max(0,Math.floor(cy-h));j<=Math.min(height-1,cy+h);j++){
   const q=1-((j-cy)/h)**2
   for(let i=a;i<=b;i++){
    const d=q-((i-cx)/w)**2
    if(d>0){
     const at=(j*width+i)*4+channel
     pixels[at]=Math.max(pixels[at],strength*255*d*d)
    }
   }
  }
 }
 const texture=new T.DataTexture(pixels,width,height)
 texture.magFilter=texture.minFilter=T.LinearFilter
 texture.needsUpdate=true
 const uniforms={pigment:{value:pigment()},lowLight:{value:texture},
  lowRect:{value:new T.Vector4(1/span,1/depth,.5,.5-mid/depth)}}
 return {uniforms,pool,dispose:()=>texture.dispose()}
}

const declarations=`
 uniform sampler2D pigment;
 uniform sampler2D lowLight;
 uniform vec4 lowRect;
 vec3 poolLight(vec3 p, vec3 surface){
   vec3 ambient=texture2D(lowLight,p.xz*lowRect.xy+lowRect.zw).rgb;
   float foot=1.-smoothstep(0.,1.62,max(0.,p.y));
   vec3 shade=vec3(1.)-vec3(.96,.84,.66)*ambient.r*foot;
   vec3 bounce=ambient.g*vec3(.245,.114,.029)+ambient.b*vec3(.039,.119,.20);
   return surface*shade + bounce*(.2+surface)*(.42+.58*foot)*(1.-smoothstep(2.,4.25,p.y));
 }`

export function groundPaint(shader,atlas){
 Object.assign(shader.uniforms,atlas.uniforms)
 shader.vertexShader='varying vec3 soilPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  soilPoint=position;`)
 shader.fragmentShader=declarations+'\nvarying vec3 soilPoint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
  vec3 strokes=texture2D(pigment,soilPoint.xz*.117).rgb-.5;
  outgoingLight=poolLight(soilPoint,outgoingLight*(1.+strokes.r*.37+strokes.b*.17));
  #include <opaque_fragment>`)
}

// Project in object space to keep the grain attached to a moving beam, mill
// or ferry. The light field remains in world coordinates as it passes through.
export function surfacePaint(shader,procedural){
 const grain=procedural?`
  vec3 wet=texture2D(pigment,strokeUv).rgb-.5;
  float wood=smoothstep(.017,.14,diffuseColor.r-diffuseColor.g)*(1.-smoothstep(.26,.57,diffuseColor.g));
  float enamel=smoothstep(.41,.78,diffuseColor.r)*smoothstep(.06,.32,diffuseColor.g-diffuseColor.b);
  vec3 glazed=outgoingLight*(1.+mix(wet.r*.32,wet.g*.39,wood)+wet.b*.12);
  vec3 facing=normalize(vViewPosition);
  float rim=1.-abs(dot(normal,facing));
  float polish=max(0.,dot(reflect(-facing,normal),vec3(-.486,.61,.626)));
  outgoingLight=mix(poolLight(pointWS,glazed)+(1.-lampGlow)*(
   vec3(1.,.77,.39)*enamel*(.49*pow(polish,19.)+.12*rim*rim)+
   vec3(.038,.067,.095)*rim*rim*rim),diffuseColor.rgb*vec3(1.28,.93,1.16),lampGlow);`:
  'outgoingLight=poolLight(pointWS,outgoingLight);'
 if(procedural)shader.vertexShader='varying vec2 strokeUv;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 axis=abs(objectNormal);
   strokeUv=(axis.y>.64?position.xz:axis.x>axis.z?position.zy:position.xy)*.38;`)
 shader.fragmentShader=declarations+(procedural?'\nvarying vec2 strokeUv;\n':'\n')+shader.fragmentShader.replace('#include <opaque_fragment>',grain+'\n#include <opaque_fragment>')
}

// Each paper lantern contributes a soft pool to the atlas and a translucent
// camera-facing aureole. One instanced batch also covers windows and beacons.
export function glowGlass(scene,lamps,anim,focus){
 if(!lamps.length)return
 const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
 const centers=new Float32Array(lamps.length*4),colors=new Float32Array(lamps.length*3)
 for(const [index,{p,size,c}] of lamps.entries()){
  centers.set([p.x,p.y,p.z,size],index*4)
  colors.set(c,index*3)
 }
 geometry.setAttribute('lumen',new T.InstancedBufferAttribute(centers,4))
 geometry.setAttribute('tint',new T.InstancedBufferAttribute(colors,3))
 geometry.instanceCount=lamps.length
 const time={value:0}
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time,focus},
  vertexShader:`
   attribute vec4 lumen;
   attribute vec3 tint;
   varying vec3 lightColor;
   varying vec2 coord;
   uniform float time;
   uniform vec3 focus;
   void main(){
     vec4 p=modelViewMatrix*vec4(lumen.xyz,1.);
     float nearFade=smoothstep(1.,4.,-p.z);
     float falloff=1.-smoothstep(14.,38.,-p.z);
     vec3 line=cameraPosition-focus;
     vec3 offset=lumen.xyz-focus;
     float along=dot(line,offset)/max(.1,dot(line,line));
     float hidden=along>.018?smoothstep(.72,1.16,length(offset-along*line)):1.;
     float flutter=.94+.06*sin(time*3.1+lumen.x*7.3+lumen.z*2.6);
     lightColor=tint*falloff*nearFade*hidden*flutter;
     coord=position.xy*2.;
     p.xy+=position.xy*lumen.w*falloff;
     p.z+=.096*lumen.w;
     gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`
   varying vec3 lightColor;
   varying vec2 coord;
   void main(){
     float d=dot(coord,coord);
     float halo=max(0.,1.-d);
     gl_FragColor=vec4(lightColor,halo*halo*(.24/(1.+d*14.)+.24/(1.+d*75.)));
     #include <colorspace_fragment>
   }`
 })
 const body=new T.Mesh(geometry,material)
 body.frustumCulled=false
 body.name='Lantern glass'
 scene.add(body)
 anim.push(t=>time.value=t)
}
