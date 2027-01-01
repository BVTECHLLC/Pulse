import {tideMoon} from '../../../vale/light.js'
import * as T from 'three'
import {islands,bounds} from '../sea.js'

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

// Read lighting from the active scene at draw time. This also works with
// several independently clocked canvases and the offline renderer.
export function reflectedSky(mat,extra={}){
  const u={
    horizonTint:{value:new T.Color(0x9adcec)},topTint:{value:new T.Color(0x1375ba)},
    highSun:{value:new T.Color(0xffffff)},sunDir:{value:new T.Vector3(-.4,.22,-1).normalize()},
    storm:{value:0},day:{value:1},clockTime:{value:0},...extra
  }
  const keys=Object.keys(u)
  mat.onBeforeRender=(_renderer,scene)=>{
    const light=scene.userData.skyLight
    if(light)for(const k of keys)if(light[k])u[k].value=light[k].value
  }
  return u
}
export const reflection=`
  uniform vec3 horizonTint,topTint,highSun,sunDir;
  uniform float day,storm,detail,clockTime;
  ${tideMoon}
  uniform sampler2D tile;

  // Three independent swells share a filtered tile with the sky. Advect the
  // short wavelets along the slower surface, then suppress subpixel detail.
  vec3 wavelets(vec2 p,float time,float nearWeight){
    vec2 flow=p*vec2(.046,.092)+vec2(.007,-.018)*time;
    vec2 turn=vec2(dot(p,vec2(.034,.071)),dot(p,vec2(-.081,.13)));
    vec2 n=vec2(texture2D(tile,flow).r,texture2D(tile,turn+.014*time).r)-.5;
    vec2 drift=flow*2.68+.115*n.yx+vec2(-.035,.023)*time;
    float pulse=texture2D(tile,drift).r-.5;
    if(detail>.46){
      vec2 shortWave=vec2(dot(p,vec2(.092,-.21)),dot(p,vec2(.14,.235)));
      pulse+=.56*(texture2D(tile,shortWave+n*.09-time*.024).r-.5);
    }
    return vec3(n*vec2(.21,.31)+vec2(-.101,.16)*nearWeight*pulse,pulse);
  }
  vec3 mirrorSea(vec3 water,vec3 eye,vec3 normalWS){
    float fresnel=pow(1.-clamp(dot(eye,normalWS),0.,1.),3.);
    vec3 ref=reflect(-eye,normalWS);
    vec3 sky=mix(horizonTint,topTint,smoothstep(.0,.71,ref.y));
    if(detail>.51 && fresnel>.08){
      sky=paintedMoon(sky,ref,sunDir,day,clockTime,(1.-storm)*smoothstep(.08,.27,fresnel));
      // Fold both cloud banks into the ripples on coastal and open water.
      vec2 clouds=ref.xz*(.165/sqrt(.022+ref.y*ref.y))+vec2(clockTime*.00073,.38);
      float bank=smoothstep(.51-.16*storm,.75-.18*storm,texture2D(tile,clouds).r);
      sky=mix(sky,highSun*(.33+.66*day),bank*.4*smoothstep(.03,.22,ref.y));
    }
    float sun=clamp(dot(ref,sunDir),.0,1.);
    float sparkle=(pow(sun,65.)*.17+pow(sun,340.)*1.62)*(1.-storm*.74);
    vec3 result=mix(water*(.15+.85*day),sky,.025+.69*fresnel);
    // Cool subsurface light along crests facing away from the viewer.
    float rim=clamp(dot(-eye,sunDir),0.,1.)*fresnel;
    result+=vec3(.015,.16,.17)*rim*(1.-.6*storm);
    return result+highSun*sparkle;
  }
`

export function seaSurface({scene,anim,quality}){
  // Dense where the boat can sail, sparse towards the fog line. The chart's
  // coast distances are baked once, never evaluated per fragment.
  const n=quality>.63?264:166, geom=new T.PlaneGeometry(1,1,n,Math.floor(n*.78))
  geom.rotateX(-Math.PI/2)
  const pos=geom.attributes.position, shore=new Float32Array(pos.count), backwash=new Float32Array(pos.count)
  const expand=(v,lo,hi)=>(lo+hi)*.5+v*(hi-lo+9)/.86+Math.sign(v)*Math.max(0,Math.abs(v)-.43)**2*30000
  for(let j=0;j<shore.length;j++){
    const x=expand(pos.getX(j),bounds.left,bounds.right),z=expand(pos.getZ(j),bounds.top,bounds.bottom)
    pos.setXYZ(j,x,-.21,z)
    let d=34, shade=0
    for(const q of islands){
      const dx=x-q.x,dz=z-q.z
      if(Math.abs(dx)>34+q.r||Math.abs(dz)>34+q.r)continue
      d=Math.min(d,Math.sqrt(dx*dx+dz*dz)-q.r)
      // Bake contact shade into the shallows so the cliff still casts a
      // silhouette on low-end devices without an additional shadow pass.
      const h=Math.sqrt((dx-1.4)**2+(dz-1.9)**2)-q.r
      shade=Math.max(shade,1-Math.max(0,h)*.25)
    }
    shore[j]=d;backwash[j]=shade
  }
  geom.setAttribute('coast',new T.BufferAttribute(shore,1))
  geom.setAttribute('backwash',new T.BufferAttribute(backwash,1))
  const tide={value:0}
  const mat=new T.MeshBasicMaterial()
  // Reuse the sky's cloud tile. At low detail skip the extra texture samples.
  const lighting=reflectedSky(mat,{tile:{value:null},aurora:{value:0},detail:{value:0}})
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,lighting,{tide})
    shader.vertexShader=swell+`
      attribute float coast,backwash;
      varying float cliff;
      varying vec3 location;
      varying vec3 wave;
      varying float shoal;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      wave=waves(position.xz);
      transformed.y+=wave.x;
      location=transformed;
      shoal=coast;cliff=backwash;`)
    shader.fragmentShader=reflection+`
      uniform float tide,aurora;
      varying float cliff;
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
      vec3 curl=wavelets(p,tide,fine);
      vec2 wind=wave.yz+(curl.xy+.018*ripple)*(.22+.78*fine);
      wind*=1.+.44*storm;
      vec3 normalWS=normalize(vec3(-wind.x,1.,-wind.y));
      float d=shoal+wave.x*2.1+.13*(ripple.x+ripple.y)+curl.z*.62;
      vec3 reef=mix(vec3(.17,.79,.59),vec3(.004,.4,.43),smoothstep(-1.,5.,d));
      vec3 water=mix(reef,vec3(.006,.059,.21),smoothstep(2.,12.,d));
      float streaming=abs(ripple.x+ripple.y+.4*sin(2.*p.x+2.*p.y+tide));
      float caustics=(1.-smoothstep(.0,.13,streaming))*(1.-smoothstep(1.,7.,d));
      water*=.88+wave.x*.58+curl.z*.37;
      water+=vec3(.12,.28,.24)*caustics*fine*(.5+curl.z);
      vec3 reflected=reflect(-eye,normalWS);
      float grazing=pow(1.-clamp(dot(eye,normalWS),.0,1.),2.);
      // Tropical shelf, glacial shallows and warmer red basalt channels.
      float north=smoothstep(70.,148.,-p.y);
      float south=smoothstep(52.,133.,p.y);
      water=mix(water,water.bgr*vec3(.11,1.31,.51)+vec3(.005,.14,.42),north*.47);
      water=mix(water,water*vec3(.7,1.62,1.23),south*.57);
      float plankton=0.;
      if(detail>.51){
        vec2 uv=p*.042+vec2(.008,-.013)*tide;
        vec3 reefNoise=texture2D(tile,uv).rgb;
        float veil=texture2D(tile,p*.011+vec2(-tide*.0021,tide*.00046)).r;
        water*=.71+.36*veil+.21*reefNoise.r;
        float halo=1.-smoothstep(.12,.56,abs(reefNoise.r-.59));
        water+=vec3(.025,.14,.115)*halo*(1.-smoothstep(2.,9.,d));
        plankton=smoothstep(.42,.9,reefNoise.b)*fine;
      }
      water=mirrorSea(water,eye,normalWS);
      water*=1.-cliff*.52;
      float glow=sin(reflected.x*8.+reflected.z*5.+tide*.22)+.39*sin(24.*reflected.x);
      water+=vec3(.03,.49,.58)*exp(-14.*abs(reflected.y-.21-.063*glow))*aurora*grazing;
      water+=vec3(.018,.86,1.)*plankton*(1.-day);
      float glitter=smoothstep(.977,.999,dot(reflected,sunDir))*smoothstep(.46,1.,abs(ripple.y));
      water+=highSun*glitter*(1.-.85*storm);

      float stars=smoothstep(.35,.49,curl.z)*smoothstep(.012,.133,wave.x);
      water+=mix(vec3(.14,1.,.96),highSun*.48,day)*stars*fine;
      water+=vec3(.038,.45,.57)*caustics*(1.-day);
      // Two lace-edged breakers travel shoreward. Thin whitecaps break on
      // swells out past the shallows in place of repeating bands.
      float width=clamp(fwidth(d),.0,.33);
      float foam=1.-smoothstep(.06,.39+width,abs(d-.47));
      float breakers=smoothstep(.83,.995,cos(d*4.3+tide*2.1+ripple.x*.35));
      foam+=breakers*(1.-smoothstep(1.,3.,d))*(.55+ripple.y*.31);
      foam+=smoothstep(.103,.15,wave.x)*smoothstep(.1,.4,curl.z)*.54*fine;
      float lace=1.-smoothstep(.013,.116+width,abs(curl.z+.17*ripple.y));
      foam+=lace*breakers*fine*smoothstep(.42,1.2,d)*(1.-smoothstep(1.8,4.6,d))*.7;
      foam*=clamp(.82+curl.z,0.,1.);
      diffuseColor.rgb=mix(water,mix(vec3(.06,.85,1.),vec3(.86,1.,.99),day),clamp(foam,0.,1.));`)
  }
  const mesh=new T.Mesh(geom,mat)
  mesh.name='Tidebound waters'
  scene.add(mesh)
  anim.push(t=>{tide.value=t})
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
        float alpha=(crest*(.61+.21*froth)+wash*(.29+.133*froth))*fade*min(drive,1.);
        if(alpha<.01)discard;
        gl_FragColor=vec4(mix(vec3(.12,.88,.87),vec3(.95,1.,1.),crest)+vec3(.0,.28,.4)*max(.0,drive-1.),alpha);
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

// GPU arcs reuse a single seed buffer. Turning the skiff changes the launch
// direction. The ballistic age and falloff stay stable across frame rates.
const drops=new T.BufferGeometry()
const seed=[]
for(let i=0;i<92;i++)seed.push(i%2?1:-1,(i*.618034)%1,(i*.8861)%1)
drops.setAttribute('position',new T.Float32BufferAttribute(seed,3))
drops.boundingSphere=new T.Sphere(new T.Vector3(),4.3)
export function bowSpray(wake){
  const material=new T.ShaderMaterial({
    uniforms:wake.material.uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float drive,tide;
      varying float alpha;
      void main(){
        float f=fract(tide*(1.54+.64*position.z)+position.y);
        float k=position.z;
        vec3 p=vec3(position.x*(.56+.25*k+f*(.77+.72*k)),
                    -.14+f*(1.-f)*(1.45+1.17*k)*drive,
                    1.58-k*.94-f*(1.1+drive*1.63));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((24.+26.*k)*drive/max(-mv.z,1.),1.,7.);
        alpha=(1.-f)*min(1.,drive);
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        gl_FragColor=vec4(.68,1.,1.,alpha*(1.-smoothstep(.11,.50,length(gl_PointCoord-.5))));
        #include <colorspace_fragment>
      }`
  })
  const spray=new T.Points(drops,material)
  spray.name='Bow spray'
  return spray
}
