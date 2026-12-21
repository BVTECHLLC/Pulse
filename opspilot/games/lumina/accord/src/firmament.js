import * as T from 'three'
import {random} from './models/honeybell/geometry.js'
import {horizon} from './models/horizon.js'

const zenith={
  rime:0x3053ad,cinder:0x5d2048,falls:0x226c88,solar:0x2a5783,orbit:0x100e45,
  sea:0x1375ba,harbor:0x317ed4,settlement:0x2893bc,orchid:0x319f94,
  frost:0x435da9,gale:0x20758f,arena:0x9b5a87,ember:0x642f5f,caldera:0x33175f,lagoon:0x08395e
}
const night=new T.Color(0x061031),dusk=new T.Color(0x56377c),rose=new T.Color(0xff9986)
const cold=new T.Color(0x253c6a),stormSky=new T.Color(0x38456b),haze=new T.Color(0x899ab0)
const moonlight=new T.Color(0x94dbff),sunset=new T.Color(0xffaf65)
const up=new T.Vector3(0,1,0),view=new T.Vector3()
const {sin,cos,PI}=Math

// A single seamless cloud tile. Red holds density, green the high-frequency
// flecks at cloud edges, blue the deterministic stars. No network fetch or
// render target. Bilinear filtering and mipmaps keep the horizon quiet.
function turbulence(){
  const n=128,data=new Uint8Array(n*n*4),rng=random(4623)
  const layers=[4,8,16,32,64].map(k=>{
    const sample=Float32Array.from({length:k*k},rng)
    return (u,v)=>{
      const x=u*k,y=v*k,a=Math.floor(x),b=Math.floor(y)
      const t=x-a,s=y-b,W=t*t*(3-2*t),H=s*s*(3-2*s)
      const row=j=>sample[(j%k)*k+a]*(1-W)+sample[(j%k)*k+(a+1)%k]*W
      return row(b)*(1-H)+row(b+1)*H
    }
  })
  for(let i=0;i<n*n;i++){
    const u=(i%n)/n,v=Math.floor(i/n)/n
    let f=0
    for(let j=0;j<layers.length;j++)f+=layers[j](u,v)*[.4,.26,.17,.11,.06][j]
    data[4*i]=Math.max(0,Math.min(255,(f-.17)*389))
    data[4*i+1]=rng()*255
    data[4*i+2]=rng()>.982?255:0
    data[4*i+3]=255
  }
  const tex=new T.DataTexture(data,n,n)
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;tex.needsUpdate=true
  return tex
}

// Render at far depth after opaque geometry, before transparent particles.
// Intersect rays with two independently drifting cloud planes, in one draw.
function canopy(uniforms){
  const mat=new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      varying vec3 dir;
      uniform sampler2D tile;
      uniform vec3 horizonTint,topTint,sunDir,highSun;
      uniform float clockTime,day,storm,aurora,submerged,bloom,rays,detail;
      float cloud(vec3 d,float h,vec2 wind,out float rim){
        vec2 uv=d.xz*(h/max(.06,d.y+.085))+wind;
        vec3 n=texture2D(tile,uv).rgb;
        float density=n.r+.31*texture2D(tile,uv*2.91-wind*1.27).r+.045*n.g;
        float v=smoothstep(.675-.20*storm,.85-.18*storm,density);
        rim=clamp(.64+(texture2D(tile,uv+sunDir.xz*.024).r-n.r)*4.3-.37*v,.01,1.);
        return v*smoothstep(-.016,.084,d.y);
      }
      void main(){
        vec3 d=normalize(dir);
        float y=max(d.y,.0),t=clockTime;
        float w=1.-exp(-y*3.4);
        vec3 c=mix(horizonTint,topTint,w);
        c=mix(c,horizonTint*.27,smoothstep(.0,.63,-d.y));
        float dist=length(d-sunDir);
        float disc=(1.-smoothstep(.031,.035,dist))*smoothstep(.0,.057,sunDir.y);
        float halo=.44*exp(-dist*13.)+.22*exp(-dist*3.35);
        float azimuth=atan(d.x,-d.z);
        vec2 uv=vec2(azimuth*.79,d.y*1.86);
        vec3 dots=texture2D(tile,uv).rgb;
        float stars=smoothstep(.31,.97,dots.b)*(.74+.23*sin(t*2.+dots.g*23.));
        stars+=smoothstep(.56,.97,texture2D(tile,uv*1.74).b)*.48;
        c+=vec3(.72,.86,1.)*stars*smoothstep(.015,.20,y)*(1.-day);
        if(aurora>.01){
          float folds=sin(azimuth*4.+t*.067)+.28*sin(azimuth*11.-t*.19);
          float stripe=y-.21-folds*.052;
          float ribbon=exp(-abs(stripe)*16.)*smoothstep(-.062,.0,stripe);
          c+=mix(vec3(.021,.69,.49),vec3(.51,.12,.86),smoothstep(.0,.19,stripe))
             *ribbon*(.72+.25*sin(azimuth*125.+t+folds*19.))*aurora;
        }
        c+=highSun*(disc*(1.15-day*.2)+halo*(.88+.66*bloom))*(1.-storm*.77);
        float rim;
        float high=cloud(d,.112,vec2(t*.00073,.38),rim);
        vec3 shade=mix(vec3(.062,.105,.192),horizonTint,.67);
        vec3 cap=mix(highSun,horizonTint,.32)*(1.-.51*storm);
        c=mix(c,mix(shade,cap,rim),high*.62);
        if(detail>.25){
          float low=cloud(d,.064,vec2(t*-.0021,t*.00046),rim);
          c=mix(c,mix(shade,cap+halo*.41,rim),low*.83);
        }
        vec2 q=vec2((d.x-sunDir.x)*.67+.16*(d.y-sunDir.y),d.y-sunDir.y);
        float beam=texture2D(tile,vec2(atan(q.x,-q.y)*.41,t*.012)).r;
        float fan=smoothstep(.45,.72,beam)*exp(-dist*1.78)*(1.-smoothstep(-.1,.29,q.y));
        c+=highSun*fan*rays*.28*smoothstep(-.11,.03,d.y);
        if(submerged>.0){
          vec2 a=d.xz*.102/(.14+y);
          float ripple=texture2D(tile,a+t*.005).r-texture2D(tile,a.yx-t*.01).r;
          float wave=1.-smoothstep(.01,.073,abs(ripple));
          c=c*vec3(.26,.82,.92)+vec3(.12,.43,.48)*wave*smoothstep(.054,.44,y);
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(new T.SphereGeometry(1,32,18),mat)
  mesh.frustumCulled=false;mesh.renderOrder=900
  mesh.name='Celestial vault'
  return mesh
}

export class Firmament{
  constructor(scene){
    this.scene=scene
    this.u={
      sunDir:{value:new T.Vector3()},topTint:{value:new T.Color()},
      horizonTint:{value:new T.Color()},highSun:{value:new T.Color()},
      tile:{value:turbulence()},
      day:{value:1},storm:{value:0},aurora:{value:0},submerged:{value:0},
      bloom:{value:0},rays:{value:1},detail:{value:1},clockTime:{value:0}
    }
    this.sky=canopy(this.u)
    scene.add(this.sky)
    // Reflect the same horizon and moving celestial body on every sea.
    scene.userData.skyLight=this.u
  }
  clear(){
    if(!this.land)return
    this.scene.remove(this.land)
    this.land.geometry.dispose()
    this.land.material.dispose()
    this.land=null
  }
  set(zone,deep){
    this.clear()
    this.zone=zone;this.deep=deep
    this.sky.visible=!!zone
    if(!zone)return
    this.u.submerged.value=Number(zone==='lagoon')
    this.land=horizon(zone,this.u,deep)
    this.scene.add(this.land)
  }
  update(s,t,q,cam,day,baseFog,baseSun,ash){
    const u=this.u,zone=this.zone
    const rain=s.weather==='Rain'||s.weather==='Squall'
    const storm=Math.min(1,(rain?.71:s.weather==='Mist'?.36:0)+.73*ash)
    const hour=s.hour,deep=this.deep
    const dawn=Math.max(0,1-Math.abs((hour%12)-6)/2.6)
    const cycle=(hour-12)*PI/12
    const duskLight=zone==='lagoon'?0:dawn
    const light=day*(deep?.65:zone==='orbit'?.61:1)
    const a=sin(cycle)*(2*day-1)*.63,height=-.1+.314*Math.pow(Math.abs(cos(cycle)),.35)
    u.sunDir.value.set(a,height,-1).normalize()
    u.highSun.value.setHex(baseSun).lerp(sunset,duskLight).lerp(moonlight,1-light)
    u.horizonTint.value.setHex(baseFog).lerp(cold,1-light).lerp(rose,.73*duskLight)
    u.horizonTint.value.lerp(haze,storm*.68*day)
    u.topTint.value.setHex(zenith[zone]||zenith.harbor).lerp(night,1-light).lerp(dusk,duskLight)
    u.topTint.value.lerp(stormSky,.76*storm)
    u.day.value=light;u.storm.value=storm;u.bloom.value=duskLight
    u.clockTime.value=t;u.detail.value=q
    u.aurora.value=(zone==='rime'||zone==='orbit'||zone==='frost'||zone==='caldera'?1-.48*light:zone==='sea'?.58*(1-light):0)*(1-storm)
    const pitch=cam?Math.abs(cam.getWorldDirection(view).dot(up)):0
    u.rays.value=(1-T.MathUtils.smoothstep(pitch,.21,.71))*(zone==='lagoon'?1.7:.42+.58*day)
    const at=cam?.position||s.self
    // Keep the ring out of reach on the expanded chart. Giving it a fraction
    // of the camera's velocity creates parallax without marked horizon drift.
    this.land.position.set(at.x*.91,deep?-2:0,at.z*.91)
    this.scene.fog.color.copy(u.horizonTint.value)
  }
  dispose(){
    this.clear()
    this.scene.remove(this.sky)
    this.sky.geometry.dispose();this.sky.material.dispose();this.u.tile.value.dispose()
    if(this.scene.userData.skyLight===this.u)delete this.scene.userData.skyLight
  }
}
