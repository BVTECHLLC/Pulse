import * as T from 'three'
import {Firmament} from './firmament.js'
import {depthTier} from './depth-plan.js'
import {caveLight} from './models/caverns.js'
import {indoors} from './sim.js'
const smoke=new T.Color(0x978c92),blueHour=new T.Color(0x9abaff)
const scenes={
 glassfin:[0x82cedd,0xfbead5,0xd8fffc,0x678ad6,.026],
 wicklight:[0x8e9acb,0xffd081,0xd9faff,0xab648e,.028],
 bellspire:[0x89abde,0xffdca4,0xe4fff9,0x8c8ed3,.024],
 registry:[0x153e51,0xc5fbff,0xbfeef5,0x48748e,.036],
 tideworks:[0x4b293a,0xffbf77,0xffdfc8,0x965866,.031],
 hourcourt:[0x394771,0xffc574,0xdaf6ff,0x80568a,.021],
 lanterncrown:[0x9593d7,0xffda96,0xfff4ee,0x8371c8,.018],
 gearhall:[0x27324d,0xffcea0,0xf3fdff,0x9282a3,.034],
 belfry:[0x464a88,0xffdd93,0xf6e3ff,0x9670c4,.025],
 rime:[0x8fbbdf,0xeeefff,0xe8fff8,0x989bd1,.028],
 cinder:[0xb87065,0xffc070,0xffdaae,0xa84054,.033],
 falls:[0x75c5be,0xffedad,0xe3ffff,0x638c60,.029],
 solar:[0x55a6b9,0xffdb7e,0xfffbe1,0x487794,.031],
 orbit:[0x453d80,0xf8ccff,0xf3e7ff,0x9b69c8,.024],
 sea:[0x75c3e5,0xffe5b9,0xdcf4ff,0x8faade,.016],
 orchid:[0xb7dcbe,0xffdfab,0xfff3df,0x839178,.033],
 gale:[0xa1c9d8,0xffdfba,0xffefe2,0x94778a,.028],
 lagoon:[0x0a536f,0x83ddf6,0x98d7ff,0x6254b0,.043],
 arena:[0xf6b99e,0xffdbab,0xfff8ec,0xad7389,.025],
 settlement:[0x91d3ea,0xffdeb0,0xe6f6ff,0x8492b4,.026],
 harbor:[0x8bcaec,0xffe6b9,0xdff4ff,0xa7809e,.027],
 ember:[0xda967d,0xffcf92,0xffefe1,0x8a526b,.034],
 caldera:[0x875b9e,0xffae8c,0xe3d9ff,0xb15a84,.036],
 frost:[0xa4c1d9,0xffefd6,0xecfbff,0xa09dd6,.038],
 interior:[0x203046,0xffdd9a,0xffecd5,0xcb826e,.024]
}
export class Sky{
 constructor(scene){
  this.scene=scene;this.vault=new Firmament(scene)
  this.hemi=new T.HemisphereLight();this.sun=new T.DirectionalLight()
  const sun=this.sun
  Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.5,far:80})
  sun.shadow.mapSize.set(1536,1536);sun.shadow.bias=-.00022;sun.shadow.normalBias=.024
  // A pale counterlight keeps carved surfaces readable when backlit.
  this.fill=new T.DirectionalLight(0xa5d9ff,.42)
  this.fill.position.set(9,4,15)
  this.ambient=new T.PointLight(0xffb454,0,14,1.6)
  scene.add(sun,sun.target,this.hemi,this.ambient,this.fill)
  const geo=new T.BufferGeometry(),coords=new Float32Array(1100*3)
  for(let i=0;i<coords.length;i++)coords[i]=Math.random()*36-18
  geo.setAttribute('position',new T.BufferAttribute(coords,3))
  this.dust=new T.Points(geo,new T.ShaderMaterial({uniforms:{t:{value:0},speed:{value:1},col:{value:new T.Color()},radius:{value:3},streak:{value:0}},transparent:true,depthWrite:false,
   vertexShader:`uniform float t, speed, radius, streak;varying float energy;void main(){
     vec3 p=position;p.y=mod(p.y-t*speed,16.)-.3;p.x+=.64*sin(t*.7+p.z);
     if(speed<.0){p.y+=.24*sin(t*1.37+p.x);p.z+=.61*cos(t*.87+p.y);}
     vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
     float z=max(-mv.z,1.);
     energy=smoothstep(.8,3.8,z)*(1.-smoothstep(15.,25.,z));
     if(speed<0.)energy*=.66+.32*sin(position.z*5.7+t*2.);
     gl_PointSize=clamp(radius*13./z,1.,8.+streak*10.);
   }`,
   fragmentShader:`uniform vec3 col;uniform float streak;varying float energy;
    void main(){
      vec2 uv=gl_PointCoord-.5;
      uv.x=(uv.x-.17*streak*uv.y)*(1.+streak*6.2);
      float r=length(uv);
      float edge=(1.-smoothstep(.08,.25,r))*.78+(1.-smoothstep(.04,.5,r))*.22;
      gl_FragColor=vec4(col,edge*energy);
      #include <colorspace_fragment>
    }`
  }))
  this.dust.frustumCulled=false;scene.add(this.dust)
 }
 set(zone,deep=false){
  this.deep=deep
  this.inside=indoors(zone);this.zone=zone;this.ash=0;this.lastAsh=undefined
  const [fog,key,sky,ground,thickness]=scenes[this.inside?'interior':zone]
  this.scene.fog=new T.FogExp2(fog,thickness)
  this.scene.background=new T.Color(fog)
  this.vault.set(this.inside?null:zone,deep)
  this.hemi.color.setHex(sky);this.hemi.groundColor.setHex(ground)
  this.sun.color.setHex(key)
  this.ambient.color.setHex(0xffb454)
  this.ambient.position.set(-1,3,0)
  this.ambient.intensity=this.inside?9:0
  this.dust.visible=!this.inside
 }
 update(s,t,q,cam){
  const {self:p,hour}=s,zone=this.zone
  const daylight=this.inside?.5:T.MathUtils.smoothstep(Math.cos((hour-12)*Math.PI/12),-.35,.36)
  this.fill.intensity=this.inside?.27:this.deep?.19:.37+.24*daylight
  this.hemi.intensity=1.14+.46*daylight
  this.sun.intensity=1.05+1.62*daylight
  this.sun.castShadow=q>.56
  this.sun.position.set(p.x-14,25,p.z+11);this.sun.target.position.set(p.x,0,p.z)
  if(this.inside){this.vault.u.clockTime.value=t;return}
  const snow=['glassfin','wicklight','bellspire'].includes(zone)||zone==='frost'||zone==='rime'||zone==='harbor'&&s.weather==='Snow',ember=zone==='caldera'||zone==='cinder'||zone==='ember',rain=(s.weather==='Rain'||s.weather==='Squall')&&!ember&&!snow
  const u=this.dust.material.uniforms
  u.col.value.setHex(snow?0xfeffff:ember?0xff993d:rain?0x91c8ff:0xffe58f)
  u.streak.value=rain&&!this.deep?1:0
  u.speed.value=ember?-.95:snow?1.8:rain?10:-.29;u.t.value=t;u.radius.value=rain?13:snow?5.3:3.2
  this.dust.geometry.setDrawRange(0,Math.floor((snow||rain?1050:ember?480:160)*q))
  if(zone==='gale'){
   // All observers see the same progression. Soot clears gradually when
   // the host resets the town, independently of the local frame rate.
   const raid=s.siege
   const target=raid?.left>0 && raid.hp?.length
     ? .26+.74*raid.hp.reduce((n,hp)=>n+Number(hp<=0),0)/raid.hp.length
     : 0
   const dt=this.lastAsh===undefined?0:Math.max(0,Math.min(.05,t-this.lastAsh))
   this.ash+=(target-this.ash)*(1-Math.exp(-dt*1.29))
   this.lastAsh=t
   if(this.ash>.05){
    u.col.value.setHex(0xffbf6c)
    u.speed.value=-1.34
    this.dust.geometry.setDrawRange(0,Math.floor((160+380*this.ash)*q))
   }
  }else if(zone==='lagoon'){
   u.col.value.setHex(0x8dfaf9)
   u.speed.value=-.72
   u.radius.value=4.8
   this.dust.geometry.setDrawRange(0,Math.floor(430*q))
  }else if(zone==='orchid'&&!rain)u.col.value.setHex(0xffbbdc)
  const [fog,key,sky,,density]=scenes[zone]
  this.vault.update(s,t,q,cam,daylight,fog,key,this.ash)
  const light=this.vault.u
  if(this.deep){
   // A moving lantern fills the player's silhouette even in a dark hall.
   // Reuse the interior light, never add a light or shadow pass per rune.
   const tier=depthTier(p.zone),[mist,glint]=caveLight[zone]
   const pulse=Math.sin(t*1.58+tier*.76)
   this.scene.fog.color.setHex(mist)
   this.scene.fog.density=.032+.0013*tier
   light.horizonTint.value.setHex(mist)
   light.topTint.value.setHex(mist).multiplyScalar(.3)
   light.highSun.value.setHex(glint)
   light.storm.value=light.rays.value=0
   this.sun.color.setHex(glint).lerp(blueHour,.3)
   this.sun.intensity=1.92
   this.hemi.intensity=1.54
   this.ambient.position.set(p.x+1,2.6,p.z+1.6)
   this.ambient.color.setHex(glint)
   this.ambient.intensity=9+tier*.58+.77*pulse
   u.col.value.setHex(glint)
   u.radius.value=3.86+.35*pulse
   u.speed.value=snow?.73:ember?-1.15:-.34
   this.dust.position.set(Math.round(p.x/12)*12,0,Math.round(p.z/12)*12)
   this.dust.geometry.setDrawRange(0,Math.floor((190+tier*30)*q))
   return
  }
  // A clear midground gives the skyline room to recede. Keep a slightly
  // stronger veil at low quality because the direct path blends fog in sRGB.
  const haze=zone==='sea'?.73:zone==='lagoon'?.68:.50
  this.scene.fog.density=density*((q>.69?haze:haze*1.13)+.37*light.storm.value+(s.weather==='Mist'?.33:0))
  this.sun.intensity*=1.-.39*light.storm.value
  this.hemi.intensity+=.19*light.storm.value
  this.ambient.position.set(p.x-1.33,2.25,p.z+1.32)
  this.ambient.color.setHex(zone==='lagoon'?0x8eeefa:0xffcb8b)
  this.ambient.intensity=(1.-daylight)*5.4
  this.sun.color.copy(light.highSun.value)
  this.hemi.color.setHex(sky).lerp(blueHour,.79*(1-light.day.value)).lerp(smoke,.36*this.ash)
  // Keep the key off-axis at noon. A diagonal sun gives faces an edge
  // and casts long, readable shadows across the piers at golden hour.
  this.sun.position.copy(light.sunDir.value).multiplyScalar(20)
  this.sun.position.x+=p.x-6;this.sun.position.z+=p.z
  this.sun.position.y+=10+11*(1.-light.bloom.value)
  if(daylight<.5&&!snow&&!rain&&!ember){
   u.col.value.setHex(zone==='orchid'?0xffbde9:0x7bffe9)
   u.speed.value=-.16;u.radius.value=5.7
  }
  this.dust.position.set(Math.round(p.x/14)*14,0,Math.round(p.z/14)*14)
 }
}
