import * as T from 'three'
import {islands} from '../sea.js'

// Same displacement for the ocean and every skiff's wake. Phase uses world
// coordinates so a turn does not rotate the water underneath the hull.
const swell=`
uniform float tide;
vec3 waves(vec2 p){
  vec3 phase=vec3(dot(p,vec2(.83,.39)) - tide*1.42,
                  dot(p,vec2(-.35,1.26)) - tide*1.92,
                  dot(p,vec2(.43,-.22)) + tide*.87);
  vec3 slope=cos(phase)*vec3(.063,.045,.061);
  return vec3(dot(sin(phase),vec3(.063,.045,.061)),
              dot(slope,vec3(.83,-.35,.43)),
              dot(slope,vec3(.39,1.26,-.22)));
}`

export function seaSurface({scene,anim,quality}){
  // Dense where the boat can sail, sparse towards the fog line. The chart's
  // coast distances are baked once, never evaluated per fragment.
  const n=quality>.63?184:114, geom=new T.PlaneGeometry(1,1,n,n)
  geom.rotateX(-Math.PI/2)
  const pos=geom.attributes.position, shore=new Float32Array(pos.count)
  const expand=x=>x*137+Math.sign(x)*Math.max(0,Math.abs(x)-.425)**2*18000
  for(let j=0;j<shore.length;j++){
    const x=expand(pos.getX(j)),z=expand(pos.getZ(j))-24
    pos.setXYZ(j,x,-.21,z)
    let d=34
    for(const q of islands)d=Math.min(d,Math.hypot(x-q.x,z-q.z)-q.r)
    shore[j]=d
  }
  geom.setAttribute('coast',new T.BufferAttribute(shore,1))
  const tide={value:0}, daylight={value:1}
  const mat=new T.MeshBasicMaterial()
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{tide,daylight})
    shader.vertexShader=swell+`
      attribute float coast;
      varying vec3 location;
      varying vec3 wave;
      varying float shoal;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      wave=waves(position.xz);
      transformed.y+=wave.x;
      location=transformed;
      shoal=coast;`)
    shader.fragmentShader=`
      uniform float tide, daylight;
      varying vec3 location;
      varying vec3 wave;
      varying float shoal;
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      vec3 eye=cameraPosition-location;
      float range=length(eye);
      eye/=max(.01,range);
      vec2 p=location.xz;
      vec2 drift=vec2(dot(p,vec2(.71,.63)),dot(p,vec2(-.51,.92)));
      vec2 ripple=sin(drift*vec2(3.3,4.8)+tide*vec2(-2.1,1.53)+1.34*sin(p.yx*2.1-tide));
      float fine=1.-smoothstep(18.,54.,range);
      vec2 wind=wave.yz+(ripple*.066+.029*sin(7.71*p.yx-tide*2.))*fine;
      vec3 normalWS=normalize(vec3(-wind.x,1.,-wind.y));
      float fresnel=pow(1.-clamp(dot(eye,normalWS),0.,1.),3.);
      float d=shoal+wave.x*2.1+.12*(ripple.x+ripple.y);
      vec3 reef=mix(vec3(.19,.88,.67),vec3(.007,.52,.53),smoothstep(-1.,5.,d));
      vec3 water=mix(reef,vec3(.008,.071,.236),smoothstep(2.,12.,d));
      float streaming=abs(ripple.x+ripple.y+.4*sin(2.*p.x+2.*p.y+tide));
      float caustics=(1.-smoothstep(.0,.13,streaming))*(1.-smoothstep(1.,7.,d));
      water*=.93+wave.x*.69;
      water+=vec3(.21,.38,.32)*caustics*fine;
      vec3 sky=mix(vec3(.12,.38,.59),vec3(.57,.86,.98),daylight);
      water=mix(water*(.33+.67*daylight),sky,.026+.84*fresnel);
      vec3 reflected=reflect(-eye,normalWS);
      float sun=clamp(dot(reflected,normalize(vec3(-.60,.56,.58))),0.,1.);
      float glitter=pow(sun,49.)*.29+pow(sun,276.)*1.68;
      float stars=smoothstep(1.83,1.99,ripple.x+ripple.y)*smoothstep(.012,.105,wave.x);
      water+=mix(vec3(.18,.69,1.),vec3(1.,.92,.69),daylight)*(glitter+.72*stars*fine);
      // Two lace-edged breakers travel shoreward. Thin whitecaps break on
      // swells out past the shallows in place of repeating bands.
      float foam=1.-smoothstep(.06,.39,abs(d-.47));
      float breakers=smoothstep(.83,.995,cos(d*4.3+tide*2.1+ripple.x*.35));
      foam+=breakers*(1.-smoothstep(1.,3.,d))*(.55+ripple.y*.31);
      foam+=smoothstep(.103,.15,wave.x)*smoothstep(.43,1.,ripple.x)*.43*fine;
      diffuseColor.rgb=mix(water,vec3(.86,1.,.99)*(.62+.45*daylight),clamp(foam,0.,1.));`)
  }
  const mesh=new T.Mesh(geom,mat)
  mesh.name='Tidebound waters'
  scene.add(mesh)
  anim.push(t=>{
    tide.value=t
    const hour=(9+t/40)%24
    daylight.value=T.MathUtils.smoothstep(Math.cos((hour-12)*Math.PI/12),-.35,.36)
  })
}

// A fan of broken foam behind the stern plus a pair of bow waves. The mesh
// and uniforms are per vessel so a stationary companion never leaves a wake.
const wakeGeom=new T.PlaneGeometry(6.7,9,15,26).rotateX(-Math.PI/2).translate(0,0,-2.6)
export function sternWake(){
  const uniforms={tide:{value:0},drive:{value:0}}
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:swell+`
      varying vec2 at;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        p.y=-.157+waves(p.xz).x;
        at=position.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform float tide, drive;
      varying vec2 at;
      void main(){
        float age=1.9-at.y;
        float flow=age-tide*6.;
        float slow=age*2.-tide*3.9+sin(at.x*4.);
        float froth=sin(flow*3.3+1.1*sin(5.*at.x))+sin(slow*2.1);
        float line=abs(at.x)-.29*age-.42*smoothstep(0.,1.1,age)+.12*sin(slow);
        float crest=1.-smoothstep(.01,.27+age*.044,abs(line+.076*froth));
        float wash=smoothstep(.06,.43,-line)*smoothstep(2.,4.,age);
        float fade=(1.-smoothstep(3.,8.85,age))*smoothstep(0.,.58,age);
        float alpha=(crest*(.61+.21*froth)+wash*(.29+.133*froth))*fade*drive;
        if(alpha<.01)discard;
        gl_FragColor=vec4(mix(vec3(.12,.88,.87),vec3(.95,1.,1.),crest),alpha);
        #include <colorspace_fragment>
      }`
  })
  const wake=new T.Mesh(wakeGeom,mat)
  wake.name='Foam ribbons'
  wake.userData.advance=(t,v)=>{
    wake.visible=v>.04
    uniforms.tide.value=t
    uniforms.drive.value=v
  }
  return wake
}
